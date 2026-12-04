import type { Book, CefrLevel, Chapter, Sentence, WordHint } from "../types/models";
import { trimCacheRecord } from "./storage";
import { supabase } from "./supabase";
import { isNativePlatform } from "./tts";

const LOCAL_TRANSLATION_KEY = "linguaflow.chapter_translations.v1";
const MAX_CHAPTER_TRANSLATION_ENTRIES = 60;

interface CatalogIndexItem extends Omit<Book, "chapters"> {
	chapterCount: number;
	sentenceCount: number;
	isCatalog: true;
}

/** Từ điển EWA lưu dạng mảng rút gọn để file nén nhỏ: [từ, từ loại, nghĩa, IPA, bắt đầu, kết thúc]. */
type AppewaWordTuple = [string, string, string, string, number, number];

interface AppewaSentencePayload {
	id: string;
	original: string;
	translation: string;
	words?: AppewaWordTuple[];
}

interface AppewaChapterPayload {
	id: string;
	orderIndex: number;
	title: string;
	sentences: AppewaSentencePayload[];
}

let indexCache: Book[] | null = null;
let shelfCache: AppewaShelf[] | null = null;
const levelChaptersCache = new Map<CefrLevel, Record<string, Chapter[]>>();
const appewaChaptersCache = new Map<string, Chapter[]>();

function mapAppewaWords(words: AppewaWordTuple[] | undefined): WordHint[] | undefined {
	if (!Array.isArray(words) || words.length === 0) {
		return undefined;
	}
	const hints: WordHint[] = [];
	for (const [word, partOfSpeech, translation, ipa, textStart, textEnd] of words) {
		if (!word) {
			continue;
		}
		hints.push({ word, partOfSpeech, translation, ipa, textStart, textEnd });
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

function readLocalTranslations(): Record<string, Sentence[]> {
	try {
		const raw = localStorage.getItem(LOCAL_TRANSLATION_KEY);
		return raw ? (JSON.parse(raw) as Record<string, Sentence[]>) : {};
	} catch (error) {
		console.error("Không đọc được cache dịch chương cục bộ:", error);
		return {};
	}
}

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
 * Tải danh mục sách: 500 truyện kinh điển Public Domain (chỉ metadata, ~190KB)
 * cộng thư viện EWA (~500 sách/bài song ngữ sẵn bản dịch), hiển thị thư viện
 * ngay mà không làm nặng bundle khởi động.
 */
export async function fetchCatalogIndex(): Promise<Book[]> {
	if (indexCache) {
		return indexCache;
	}

	const classicUrl = `${import.meta.env.BASE_URL}catalog/index.json`;
	const response = await fetch(classicUrl);
	if (!response.ok) {
		throw new Error(`Không tải được danh mục thư viện (HTTP ${response.status})`);
	}
	const items = (await response.json()) as CatalogIndexItem[];
	const classicBooks = items.map((item) => ({ ...item, chapters: [] }));
	const appewaBooks = await fetchAppewaIndex();
	indexCache = [...classicBooks, ...appewaBooks];
	return indexCache;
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
		const response = await fetch(url);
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

/** Danh mục EWA là nguồn phụ: lỗi tải không được chặn thư viện kinh điển. */
async function fetchAppewaIndex(): Promise<Book[]> {
	const url = `${import.meta.env.BASE_URL}catalog/appewa/index.json`;
	try {
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}`);
		}
		const items = (await response.json()) as CatalogIndexItem[];
		return items.map((item) => ({ ...item, chapters: [] }));
	} catch (error) {
		console.warn("Không tải được danh mục thư viện EWA, chỉ hiển thị truyện kinh điển:", error);
		return [];
	}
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
		const response = await fetch(`${base}${extension}`);
		if (response.ok) {
			return response;
		}
		lastStatus = response.status;
	}
	throw new Error(`Không tải được nội dung sách EWA (HTTP ${lastStatus || "lỗi mạng"})`);
}

/** Tải nội dung 1 sách EWA từ file JSON (đã nén hoặc thô tùy nền tảng). */
async function loadAppewaBookChapters(book: Book): Promise<Chapter[]> {
	const cached = appewaChaptersCache.get(book.id);
	if (cached) {
		return cached;
	}

	const response = await fetchAppewaBookFile(book.id);
	const text = await readBookPayload(response);
	const chapters = decodeAppewaBookPayload(JSON.parse(text) as unknown);
	appewaChaptersCache.set(book.id, chapters);
	return chapters;
}

/**
 * Chuyển payload JSON của sách EWA (từ điển dạng mảng rút gọn) sang model Chapter.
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
		sentences: chapter.sentences.map((sentence) => ({
			id: sentence.id,
			original: sentence.original,
			translation: sentence.translation,
			words: mapAppewaWords(sentence.words),
		})),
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

	if (book.isAppewa) {
		return loadAppewaBookChapters(book);
	}

	let levelMap = levelChaptersCache.get(book.level);
	if (!levelMap) {
		const url = `${import.meta.env.BASE_URL}catalog/${book.level}.json`;
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error(`Không tải được kho truyện trình độ ${book.level} (HTTP ${response.status})`);
		}
		levelMap = (await response.json()) as Record<string, Chapter[]>;
		levelChaptersCache.set(book.level, levelMap);
	}

	const rawChapters = levelMap[book.id] ?? [];
	const localCache = readLocalTranslations();
	const cloudMap = new Map<number, Sentence[]>();

	if (supabase && book.isCatalog) {
		const { data, error } = await supabase
			.from("story_translations")
			.select("chapter_index, sentences")
			.eq("book_slug", book.id)
			.eq("target_lang", book.targetLang);

		if (error) {
			console.warn("Không đọc được bản dịch dùng chung từ Supabase:", error.message);
		} else if (data) {
			for (const row of data) {
				if (Array.isArray(row.sentences)) {
					cloudMap.set(Number(row.chapter_index), row.sentences as Sentence[]);
				}
			}
		}
	}

	return rawChapters.map((ch) => {
		const cachedSentences =
			cloudMap.get(ch.orderIndex) ?? localCache[`${book.id}:${ch.orderIndex}`];
		if (!cachedSentences || cachedSentences.length !== ch.sentences.length) {
			return ch;
		}
		return { ...ch, sentences: cachedSentences };
	});
}
