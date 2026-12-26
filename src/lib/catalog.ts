import type { Book, Chapter, Sentence, WordHint } from "../types/models";
import { createCachedLoader, fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";
import { readJson, STORAGE_KEYS, trimCacheRecord, writeJson } from "./storage";

const LOCAL_TRANSLATION_KEY = STORAGE_KEYS.chapterTranslations;
/** Giới hạn 25 chương bản dịch gọn (chỉ lưu id + translation) để không chạm trần ~5MB localStorage. */
const MAX_CHAPTER_TRANSLATION_ENTRIES = 25;
/** Chỉ giữ vài sách đã mở gần nhất trong RAM để không phình bộ nhớ trên máy yếu. */
const MAX_CHAPTER_CACHE_ENTRIES = 3;

type StoredSentenceTranslation = Pick<Sentence, "id" | "translation">;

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
	/** Mốc kết thúc thật của câu trong file audio (mili giây). */
	audioEnd?: number;
}

interface AppewaChapterPayload {
	id: string;
	orderIndex: number;
	title: string;
	sentences: AppewaSentencePayload[];
}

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

/** Đọc cache bản dịch chương AI đã lưu trên máy (khóa `bookId:chapterIndex`). */
function readLocalTranslations(): Record<string, StoredSentenceTranslation[]> {
	const parsed = readJson<unknown>(LOCAL_TRANSLATION_KEY, null);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		return {};
	}
	return parsed as Record<string, StoredSentenceTranslation[]>;
}

/**
 * Lưu bản dịch chương AI (khóa `bookId:chapterIndex`) chỉ gồm id + translation
 * để tiết kiệm dung lượng localStorage; `applySavedTranslations` đọc lại cache này khi tải nội dung.
 */
export function saveLocalChapterTranslation(
	bookId: string,
	chapterIndex: number,
	sentences: Sentence[],
): void {
	const all = readLocalTranslations();
	const key = `${bookId}:${chapterIndex}`;
	delete all[key];
	trimCacheRecord(all, MAX_CHAPTER_TRANSLATION_ENTRIES - 1);
	all[key] = sentences.map((sentence) => ({
		id: sentence.id,
		translation: sentence.translation,
	}));
	writeJson(LOCAL_TRANSLATION_KEY, all);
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

export interface CatalogGenre {
	id: string;
	origin: string;
	label: string;
	subforms: string[];
	bookIds: string[];
}

export interface CatalogCompilation {
	id: string;
	title: string;
	origin: string;
	image: string | null;
	bookIds: string[];
}

export interface CatalogShelf {
	id: string;
	title: string;
	bookIds: string[];
}

/** Tải danh mục thư viện EWA (gộp request trùng). Lỗi được ném ra để tầng trên báo lỗi. */
export const fetchCatalogIndex: () => Promise<Book[]> = createCachedLoader(
	async () => {
		const file = await fetchCatalogFile("index.json");
		if (!file) {
			throw new Error("Không tải được danh mục thư viện (kiểm tra kết nối mạng).");
		}
		const items = (await file.response.json()) as Array<Omit<Book, "chapters">>;
		if (!Array.isArray(items)) {
			throw new Error("Danh mục thư viện sai định dạng");
		}
		return items.map((item) => ({ ...item, chapters: [] }));
	},
	(items) => items.length > 0,
);

const loadCatalogGenresNullable = createCachedLoader<CatalogGenre[] | null>(async () => {
	const file = await fetchCatalogFile("genres.json");
	if (!file) return null;
	try {
		const raw: unknown = await file.response.json();
		if (!Array.isArray(raw)) return null;
		return raw.filter(
			(item): item is CatalogGenre =>
				Boolean(item) &&
				typeof item === "object" &&
				typeof (item as CatalogGenre).id === "string" &&
				typeof (item as CatalogGenre).label === "string" &&
				Array.isArray((item as CatalogGenre).bookIds),
		);
	} catch (error) {
		console.warn("Không đọc được danh sách thể loại:", error);
		return null;
	}
});

/** Tải danh sách thể loại sách EWA (`genres.json`), cache RAM khi đọc hợp lệ. */
export async function fetchCatalogGenres(): Promise<CatalogGenre[]> {
	return (await loadCatalogGenresNullable()) ?? [];
}

const loadCatalogCompilationsNullable = createCachedLoader<CatalogCompilation[] | null>(
	async () => {
		const file = await fetchCatalogFile("compilations.json");
		if (!file) return null;
		try {
			const raw: unknown = await file.response.json();
			if (!Array.isArray(raw)) return null;
			return raw.filter(
				(item): item is CatalogCompilation =>
					Boolean(item) &&
					typeof item === "object" &&
					typeof (item as CatalogCompilation).id === "string" &&
					typeof (item as CatalogCompilation).title === "string" &&
					Array.isArray((item as CatalogCompilation).bookIds),
			);
		} catch (error) {
			console.warn("Không đọc được danh sách tuyển tập:", error);
			return null;
		}
	},
);

/** Tải tuyển tập sách EWA (`compilations.json`), cache RAM khi đọc hợp lệ. */
export async function fetchCatalogCompilations(): Promise<CatalogCompilation[]> {
	return (await loadCatalogCompilationsNullable()) ?? [];
}

const loadCatalogShelvesNullable = createCachedLoader<CatalogShelf[] | null>(async () => {
	const file = await fetchCatalogFile("shelves.json");
	if (!file) return null;
	try {
		const raw: unknown = await file.response.json();
		if (!Array.isArray(raw)) return null;
		return raw.filter(
			(item): item is CatalogShelf =>
				Boolean(item) &&
				typeof item === "object" &&
				typeof (item as CatalogShelf).id === "string" &&
				typeof (item as CatalogShelf).title === "string" &&
				Array.isArray((item as CatalogShelf).bookIds),
		);
	} catch (error) {
		console.warn("Không đọc được danh sách kệ sách:", error);
		return null;
	}
});

/** Tải 34 kệ sách chủ đề EWA (`shelves.json`), cache RAM khi đọc hợp lệ. */
export async function fetchCatalogShelves(): Promise<CatalogShelf[]> {
	return (await loadCatalogShelvesNullable()) ?? [];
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
			if (
				typeof sentence.audioEnd === "number" &&
				Number.isFinite(sentence.audioEnd) &&
				sentence.audioEnd >= 0 &&
				(decoded.audioStart === undefined || sentence.audioEnd >= decoded.audioStart)
			) {
				decoded.audioEnd = sentence.audioEnd;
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
