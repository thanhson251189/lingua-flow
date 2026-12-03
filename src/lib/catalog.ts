import type { Book, CefrLevel, Chapter, Sentence } from "../types/models";
import { trimCacheRecord } from "./storage";
import { supabase } from "./supabase";

const LOCAL_TRANSLATION_KEY = "linguaflow.chapter_translations.v1";
const MAX_CHAPTER_TRANSLATION_ENTRIES = 60;

interface CatalogIndexItem extends Omit<Book, "chapters"> {
	chapterCount: number;
	sentenceCount: number;
	isCatalog: true;
}

let indexCache: Book[] | null = null;
const levelChaptersCache = new Map<CefrLevel, Record<string, Chapter[]>>();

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
 * Tải danh mục 500 truyện kinh điển Public Domain (chỉ metadata, ~190KB)
 * để hiển thị nhanh toàn bộ thư viện mà không làm nặng bundle khởi động.
 */
export async function fetchCatalogIndex(): Promise<Book[]> {
	if (indexCache) {
		return indexCache;
	}

	const url = `${import.meta.env.BASE_URL}catalog/index.json`;
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Không tải được danh mục thư viện (HTTP ${response.status})`);
	}

	const items = (await response.json()) as CatalogIndexItem[];
	indexCache = items.map((item) => ({ ...item, chapters: [] }));
	return indexCache;
}

/**
 * Tải nội dung các chương của 1 truyện khi người dùng mở đọc,
 * đồng thời ghép sẵn bản dịch tiếng Việt đã lưu trên Supabase hoặc máy cục bộ.
 */
export async function loadBookChapters(book: Book): Promise<Chapter[]> {
	if (book.chapters.length > 0) {
		return book.chapters;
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
