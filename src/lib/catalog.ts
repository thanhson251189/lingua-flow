import type { Book, Chapter, Sentence, WordHint } from "../types/models";
import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";
import { trimCacheRecord } from "./storage";

const LOCAL_TRANSLATION_KEY = "linguaflow.chapter_translations.v1";
const MAX_CHAPTER_TRANSLATION_ENTRIES = 60;
/** Chỉ giữ vài sách đã mở gần nhất trong RAM để không phình bộ nhớ trên máy yếu. */
const MAX_CHAPTER_CACHE_ENTRIES = 3;

/** Từ điển EWA lưu dạng mảng rút gọn: [từ, từ loại, nghĩa, IPA, vị trí bắt đầu]. */
type AppewaWordTuple = [string, string, string, string, number];

interface AppewaSentencePayload {
	id: string;
	original: string;
	translation: string;
	words?: AppewaWordTuple[];
	/** Tiêu đề sách/chương nằm trong dòng đọc (EWA không tách chương). */
	isHeading?: boolean;
	headingLevel?: number;
	/** Mốc bắt đầu của câu trong file audio (mili giây). */
	audioStart?: number;
}

interface AppewaChapterPayload {
	id: string;
	orderIndex: number;
	title: string;
	sentences: AppewaSentencePayload[];
}

let indexCache: Book[] | null = null;
let shelfCache: AppewaShelf[] | null = null;
const appewaChaptersCache = new Map<string, Chapter[]>();

function mapAppewaWords(words: AppewaWordTuple[] | undefined): WordHint[] | undefined {
	if (!Array.isArray(words) || words.length === 0) {
		return undefined;
	}
	const hints: WordHint[] = [];
	for (const entry of words) {
		if (!Array.isArray(entry) || typeof entry[0] !== "string" || !entry[0]) {
			continue;
		}
		const [word, partOfSpeech = "", translation = "", ipa = "", textStart = 0] = entry;
		hints.push({
			word,
			partOfSpeech: String(partOfSpeech),
			translation: String(translation),
			ipa: String(ipa),
			textStart: Number.isFinite(textStart) ? textStart : 0,
		});
	}
	return hints.length > 0 ? hints : undefined;
}

/** Đọc JSON từ catalog, cache trong bộ nhớ; lỗi thì trả fallback để không chặn app. */
async function loadCatalogJson<T>(
	path: string,
	validate: (value: unknown) => value is T,
	fallback: T,
): Promise<T> {
	try {
		const file = await fetchCatalogFile(path);
		if (!file) {
			throw new Error("không tải được file");
		}
		const data: unknown = JSON.parse(await readMaybeGzipText(file.response));
		if (!validate(data)) {
			throw new Error("dữ liệu sai định dạng");
		}
		return data as T;
	} catch (error) {
		console.warn(`Không tải được ${path}:`, error);
		return fallback;
	}
}

/** Đọc cache bản dịch chương AI đã lưu trên máy (khóa `bookId:chapterIndex`). */
function readLocalTranslations(): Record<string, Sentence[]> {
	try {
		const raw = localStorage.getItem(LOCAL_TRANSLATION_KEY);
		if (!raw) {
			return {};
		}
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {};
		}
		return parsed as Record<string, Sentence[]>;
	} catch (error) {
		console.error("Không đọc được cache dịch chương cục bộ:", error);
		return {};
	}
}

/**
 * Lưu bản dịch chương AI (khóa `bookId:chapterIndex`) để lần mở sách sau dùng lại
 * thay vì gọi API lần nữa; `applySavedTranslations` đọc lại cache này khi tải nội dung.
 */
export function saveLocalChapterTranslation(
	bookId: string,
	chapterIndex: number,
	sentences: Sentence[],
): void {
	try {
		const all = readLocalTranslations();
		const key = `${bookId}:${chapterIndex}`;
		delete all[key];
		trimCacheRecord(all, MAX_CHAPTER_TRANSLATION_ENTRIES - 1);
		all[key] = sentences;
		localStorage.setItem(LOCAL_TRANSLATION_KEY, JSON.stringify(all));
	} catch (error) {
		console.error("Không lưu được cache dịch chương cục bộ:", error);
	}
}

/**
 * Ghép bản dịch vào đúng câu gốc, giữ nguyên `words` (từ điển/IPA theo vị trí)
 * của sách; chỉ nhận khi số câu khớp và id theo thứ tự khớp (nếu có id).
 * Dùng chung cho cache đã lưu và kết quả AI trả về để không có hai cách ghép khác nhau.
 */
export function mergeSentenceTranslations(
	original: Sentence[],
	translated: Array<Pick<Sentence, "id" | "translation">>,
	requireSameIds = true,
): Sentence[] {
	if (translated.length !== original.length) {
		return original;
	}
	if (requireSameIds) {
		const sameIds = original.every((sentence, index) => translated[index]?.id === sentence.id);
		if (!sameIds) {
			return original;
		}
	}
	return original.map((sentence, index) => {
		const translation = translated[index]?.translation?.trim();
		return translation ? { ...sentence, translation } : sentence;
	});
}

/**
 * Ghép bản dịch đã lưu vào nội dung gốc của từng chương.
 * Lệch số câu hoặc lệch id theo thứ tự thì bỏ qua chương đó để không ghép lệch câu.
 */
function applySavedTranslations(bookId: string, chapters: Chapter[]): Chapter[] {
	const saved = readLocalTranslations();
	return chapters.map((chapter) => {
		const translated = saved[`${bookId}:${chapter.orderIndex}`];
		if (!Array.isArray(translated)) {
			return chapter;
		}
		return { ...chapter, sentences: mergeSentenceTranslations(chapter.sentences, translated) };
	});
}

/** Tải danh mục thư viện EWA. Lỗi được ném ra để tầng trên báo lỗi thay vì cache rỗng. */
export async function fetchCatalogIndex(): Promise<Book[]> {
	if (indexCache) {
		return indexCache;
	}
	const file = await fetchCatalogFile("index.json");
	if (!file) {
		throw new Error("Không tải được danh mục thư viện (kiểm tra kết nối mạng).");
	}
	const items = (await file.response.json()) as Array<Omit<Book, "chapters">>;
	if (!Array.isArray(items)) {
		throw new Error("Danh mục thư viện sai định dạng");
	}
	indexCache = items.map((item) => ({ ...item, chapters: [] }));
	return indexCache;
}

/** Kệ sách chủ đề lấy từ thư viện EWA (bookshelves). */
export interface AppewaShelf {
	id: string;
	title: string;
	bookIds: string[];
}

const isShelfList = (value: unknown): value is AppewaShelf[] =>
	Array.isArray(value) &&
	value.every(
		(shelf) =>
			shelf &&
			typeof shelf.id === "string" &&
			typeof shelf.title === "string" &&
			Array.isArray(shelf.bookIds),
	);

/** Tải kệ sách chủ đề EWA; lỗi tải không được chặn thư viện chính và không cache rỗng. */
export async function fetchAppewaShelves(): Promise<AppewaShelf[]> {
	if (shelfCache) {
		return shelfCache;
	}
	const loaded = await loadCatalogJson<AppewaShelf[] | null>("shelves.json", isShelfList, null);
	if (loaded === null) {
		return [];
	}
	shelfCache = loaded;
	return shelfCache;
}

/**
 * Tải file nội dung 1 sách EWA. AAPT có thể bỏ đuôi .gz khi đóng gói APK nên
 * thử lần lượt cả hai đuôi trên mọi nền tảng (magic bytes xử lý phần còn lại).
 * APK ưu tiên bản trên GitHub Pages để sách mới có ngay, rơi về file trong APK khi offline.
 */
async function fetchAppewaBookFile(bookId: string): Promise<Response> {
	const base = `books/${bookId}`;
	for (const extension of [".json.gz", ".json"]) {
		const file = await fetchCatalogFile(`${base}${extension}`);
		if (file) {
			return file.response;
		}
	}
	throw new Error("Không tải được nội dung sách EWA (kiểm tra kết nối mạng).");
}

/**
 * Tải nội dung 1 sách EWA từ file JSON (đã nén hoặc thô tùy nền tảng).
 * Cache chỉ giữ nội dung gốc, bản dịch đã lưu được ghép lại mỗi lần trả ra
 * để bản dịch tạo sau khi cache không bị mất khi đóng/mở lại sách.
 */
async function loadAppewaBookChapters(book: Book): Promise<Chapter[]> {
	const cached = appewaChaptersCache.get(book.id);
	if (cached) {
		return applySavedTranslations(book.id, cached);
	}

	const response = await fetchAppewaBookFile(book.id);
	const text = await readMaybeGzipText(response);
	const chapters = decodeAppewaBookPayload(JSON.parse(text) as unknown);
	appewaChaptersCache.set(book.id, chapters);
	if (appewaChaptersCache.size > MAX_CHAPTER_CACHE_ENTRIES) {
		const oldest = appewaChaptersCache.keys().next().value;
		if (oldest !== undefined) {
			appewaChaptersCache.delete(oldest);
		}
	}
	return applySavedTranslations(book.id, chapters);
}

/**
 * Chuyển payload JSON của sách EWA sang model Chapter, có kiểm tra/coerce phòng thủ
 * để một câu hỏng từ dữ liệu nguồn không làm trắng cả trình đọc.
 * Sách EWA là MỘT chương liền mạch; tiêu đề sách/chương có cờ `isHeading`.
 */
export function decodeAppewaBookPayload(payload: unknown): Chapter[] {
	if (!payload || typeof payload !== "object") {
		throw new Error("Dữ liệu sách EWA không đúng định dạng.");
	}
	const raw = payload as { chapters?: AppewaChapterPayload[] };
	if (!Array.isArray(raw.chapters)) {
		throw new Error("Dữ liệu sách EWA không đúng định dạng.");
	}

	const chapters: Chapter[] = [];
	for (const chapter of raw.chapters) {
		if (!chapter || typeof chapter !== "object") {
			continue;
		}
		const sentences: Sentence[] = [];
		for (const sentence of Array.isArray(chapter.sentences) ? chapter.sentences : []) {
			if (!sentence || typeof sentence !== "object") {
				continue;
			}
			const original = typeof sentence.original === "string" ? sentence.original : "";
			if (!original.trim()) {
				continue;
			}
			const decoded: Sentence = {
				id: typeof sentence.id === "string" ? sentence.id : `s-${sentences.length}`,
				original,
				translation: typeof sentence.translation === "string" ? sentence.translation : "",
				words: mapAppewaWords(sentence.words),
			};
			if (sentence.isHeading) {
				decoded.isHeading = true;
				decoded.headingLevel = sentence.headingLevel === 1 ? 1 : 2;
			}
			if (
				typeof sentence.audioStart === "number" &&
				Number.isFinite(sentence.audioStart) &&
				sentence.audioStart >= 0
			) {
				decoded.audioStart = sentence.audioStart;
			}
			sentences.push(decoded);
		}
		if (sentences.length === 0) {
			continue;
		}
		chapters.push({
			id: typeof chapter.id === "string" ? chapter.id : `ch-${chapters.length}`,
			orderIndex: Number.isFinite(chapter.orderIndex) ? chapter.orderIndex : chapters.length,
			title: typeof chapter.title === "string" ? chapter.title : "",
			sentences,
		});
	}
	if (chapters.length === 0) {
		throw new Error("Sách EWA không có câu nào đọc được.");
	}
	return chapters;
}

/**
 * Tải nội dung các chương của 1 truyện khi người dùng mở đọc,
 * đồng thời ghép sẵn bản dịch tiếng Việt đã lưu trên máy.
 */
export async function loadBookChapters(book: Book): Promise<Chapter[]> {
	if (book.chapters.length > 0) {
		return book.chapters;
	}

	if (!book.isAppewa) {
		throw new Error("Cuốn sách này không còn trong thư viện.");
	}

	return loadAppewaBookChapters(book);
}
