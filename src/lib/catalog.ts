import type { Book, Chapter, Sentence, WordHint } from "../types/models";
import { fetchWithTimeout } from "./http";
import { trimCacheRecord } from "./storage";
import { isNativePlatform } from "./tts";

const LOCAL_TRANSLATION_KEY = "linguaflow.chapter_translations.v1";
const MAX_CHAPTER_TRANSLATION_ENTRIES = 60;

/** Từ điển EWA lưu dạng mảng rút gọn để file nén nhỏ: [từ, từ loại, nghĩa, IPA, bắt đầu, kết thúc]. */
type AppewaWordTuple = [string, string, string, string, number, number];

interface AppewaSentencePayload {
	id: string;
	original: string;
	translation: string;
	words?: AppewaWordTuple[];
	/** Tiêu đề sách/chương nằm trong dòng đọc (EWA không tách chương). */
	isHeading?: boolean;
	headingLevel?: number;
	/** Mốc thời gian của câu trong file audio (mili giây). */
	audioStart?: number;
	audioEnd?: number;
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
	for (const [word, partOfSpeech, translation, ipa, textStart] of words) {
		if (!word) {
			continue;
		}
		hints.push({ word, partOfSpeech, translation, ipa, textStart });
	}
	return hints.length > 0 ? hints : undefined;
}

/**
 * Đọc body của file sách EWA. Tùy static server mà body là JSON thô hay gzip:
 * Vite preview/nginx tự giải nén file .gz và gửi Content-Encoding: gzip,
 * còn GitHub Pages và Capacitor trả nguyên byte nén — nhận biết bằng magic bytes.
 */
async function readBookPayload(response: Response): Promise<string> {
	const buffer = await response.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
	if (!isGzip) {
		return new TextDecoder().decode(bytes);
	}
	if (typeof DecompressionStream === "undefined") {
		throw new Error("Trình duyệt/WebView chưa hỗ trợ giải nén gzip.");
	}
	const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
	return new Response(stream).text();
}

/** Đọc cache bản dịch chương AI đã lưu trên máy (khóa `bookId:chapterIndex`). */
function readLocalTranslations(): Record<string, Sentence[]> {
	try {
		const raw = localStorage.getItem(LOCAL_TRANSLATION_KEY);
		return raw ? (JSON.parse(raw) as Record<string, Sentence[]>) : {};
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
 * Ghép bản dịch đã lưu vào nội dung gốc của từng chương.
 * Bản dịch AI chỉ có {id, original, translation} nên giữ nguyên `original` + `words`
 * (từ điển/IPA theo vị trí) của bản gốc, chỉ thay `translation`; lệch số câu hoặc lệch id
 * theo thứ tự thì bỏ qua chương đó để không ghép lệch câu.
 */
function applySavedTranslations(bookId: string, chapters: Chapter[]): Chapter[] {
	const saved = readLocalTranslations();
	return chapters.map((chapter) => {
		const translated = saved[`${bookId}:${chapter.orderIndex}`];
		if (!Array.isArray(translated) || translated.length !== chapter.sentences.length) {
			return chapter;
		}
		const sameIds = chapter.sentences.every(
			(sentence, index) => translated[index]?.id === sentence.id,
		);
		if (!sameIds) {
			return chapter;
		}
		return {
			...chapter,
			sentences: chapter.sentences.map((sentence, index) => {
				const translation = translated[index]?.translation;
				return translation ? { ...sentence, translation } : sentence;
			}),
		};
	});
}

/**
 * Tải danh mục thư viện: giờ chỉ còn thư viện EWA (~500 sách/bài song ngữ sẵn bản dịch).
 * Kho truyện kinh điển (Gutenberg) và sách mẫu cũ đã bị bỏ.
 */
export async function fetchCatalogIndex(): Promise<Book[]> {
	if (indexCache) {
		return indexCache;
	}

	try {
		const books = await fetchAppewaIndex();
		// Chỉ cache khi tải thành công: lỗi mạng một lần không được làm thư viện rỗng cả phiên.
		indexCache = books;
		return books;
	} catch (error) {
		console.warn("Không tải được danh mục thư viện EWA:", error);
		return [];
	}
}

/** Kệ sách chủ đề lấy từ thư viện EWA (bookshelves). */
export interface AppewaShelf {
	id: string;
	title: string;
	bookIds: string[];
}

/** Tải kệ sách chủ đề EWA; lỗi tải không được chặn thư viện chính. */
export async function fetchAppewaShelves(): Promise<AppewaShelf[]> {
	if (shelfCache) {
		return shelfCache;
	}
	const url = `${import.meta.env.BASE_URL}catalog/appewa/shelves.json`;
	try {
		const response = await fetchWithTimeout(url);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}`);
		}
		const items = (await response.json()) as AppewaShelf[];
		if (!Array.isArray(items)) {
			throw new Error("dữ liệu kệ sách sai định dạng");
		}
		shelfCache = items.filter((shelf) => shelf.id && Array.isArray(shelf.bookIds));
		return shelfCache;
	} catch (error) {
		console.warn("Không tải được kệ sách EWA:", error);
		return [];
	}
}

/** Một mục trong catalog/appewa/index.json: metadata sách, chưa có nội dung chương. */
interface AppewaIndexItem extends Omit<Book, "chapters"> {
	chapterCount: number;
	sentenceCount: number;
}

/** Danh sách file MP3 đọc sẵn của EWA (id sách → URL trên CDN của họ). */
async function fetchAppewaAudioIndex(): Promise<Map<string, string>> {
	const url = `${import.meta.env.BASE_URL}catalog/appewa/audio.json`;
	try {
		const response = await fetchWithTimeout(url);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}`);
		}
		const items = (await response.json()) as Array<{ id: string; audioUrl: string }>;
		return new Map(
			items.filter((item) => item.id && item.audioUrl).map((item) => [item.id, item.audioUrl]),
		);
	} catch (error) {
		console.warn("Không tải được danh sách giọng đọc EWA:", error);
		return new Map();
	}
}

/** Tải danh mục gốc của EWA; lỗi tải ném ra để nơi gọi không cache kết quả rỗng. */
async function fetchAppewaIndex(): Promise<Book[]> {
	const url = `${import.meta.env.BASE_URL}catalog/appewa/index.json`;
	const [response, audioMap] = await Promise.all([fetchWithTimeout(url), fetchAppewaAudioIndex()]);
	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`);
	}
	const items = (await response.json()) as AppewaIndexItem[];
	return items.map((item) => ({
		...item,
		chapters: [],
		// id trong index có tiền tố "appewa-", còn manifest giọng đọc dùng uuid gốc của EWA.
		audioUrl: audioMap.get(item.id.replace(/^appewa-/, "")) ?? null,
	}));
}

/**
 * Tải file nội dung 1 sách EWA.
 *
 * AAPT khi đóng gói APK tự giải nén file .gz và bỏ đuôi, nên trên Android file
 * nằm trong assets là `<id>.json`; trên web (GitHub Pages) vẫn là `<id>.json.gz`.
 * Thử theo thứ tự của từng nền tảng để tránh 1 request 404 không cần thiết.
 */
async function fetchAppewaBookFile(bookId: string): Promise<Response> {
	const extensions = isNativePlatform() ? [".json", ".json.gz"] : [".json.gz", ".json"];
	const base = `${import.meta.env.BASE_URL}catalog/appewa/books/${bookId}`;
	let lastStatus = 0;
	for (const extension of extensions) {
		const response = await fetchWithTimeout(`${base}${extension}`);
		if (response.ok) {
			return response;
		}
		lastStatus = response.status;
	}
	throw new Error(`Không tải được nội dung sách EWA (HTTP ${lastStatus || "lỗi mạng"})`);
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
	const text = await readBookPayload(response);
	const chapters = decodeAppewaBookPayload(JSON.parse(text) as unknown);
	appewaChaptersCache.set(book.id, chapters);
	return applySavedTranslations(book.id, chapters);
}

/**
 * Chuyển payload JSON của sách EWA (từ điển dạng mảng rút gọn) sang model Chapter.
 * Sách EWA được xuất thành MỘT chương liền mạch; câu tiêu đề sách/chương có cờ `isHeading`.
 * Vẫn đọc được payload cũ (nhiều chương, không có cờ) để không làm hỏng dữ liệu đã tải trước đó.
 * Tách riêng để test được mà không cần fetch/giải nén.
 */
export function decodeAppewaBookPayload(payload: unknown): Chapter[] {
	const raw = payload as { chapters?: AppewaChapterPayload[] };
	if (!Array.isArray(raw.chapters)) {
		throw new Error("Dữ liệu sách EWA không đúng định dạng.");
	}

	return raw.chapters.map((chapter) => ({
		id: chapter.id,
		orderIndex: chapter.orderIndex,
		title: chapter.title,
		sentences: chapter.sentences.map((sentence) => {
			const decoded: Sentence = {
				id: sentence.id,
				original: sentence.original,
				translation: sentence.translation,
				words: mapAppewaWords(sentence.words),
			};
			if (sentence.isHeading) {
				decoded.isHeading = true;
				decoded.headingLevel = sentence.headingLevel === 1 ? 1 : 2;
			}
			if (typeof sentence.audioStart === "number" && typeof sentence.audioEnd === "number") {
				decoded.audioStart = sentence.audioStart;
				decoded.audioEnd = sentence.audioEnd;
			}
			return decoded;
		}),
	}));
}

/**
 * Tải nội dung các chương của 1 truyện khi người dùng mở đọc,
 * đồng thời ghép sẵn bản dịch tiếng Việt đã lưu trên Supabase hoặc máy cục bộ.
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
