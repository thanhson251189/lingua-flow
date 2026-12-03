import type {
	AppSettings,
	Book,
	ReadingProgress,
	SavedWord,
	WordLookupResult,
} from "../types/models";

const KEYS = {
	customBooks: "linguaflow.custom_books.v1",
	savedWords: "linguaflow.saved_words.v1",
	progress: "linguaflow.reading_progress.v1",
	wordCache: "linguaflow.word_cache.v1",
	settings: "linguaflow.settings.v1",
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
	speechRate: 0.95,
	readerTheme: "sepia",
	fontSize: 19,
	showTranslations: true,
	geminiApiKey: "",
	voiceLang: "en-US",
};

function readJson<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) {
			return fallback;
		}
		return JSON.parse(raw) as T;
	} catch (error) {
		console.error(`Không đọc được dữ liệu cục bộ tại khóa ${key}:`, error);
		return fallback;
	}
}

function writeJson<T>(key: string, value: T): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch (error) {
		console.error(`Không lưu được dữ liệu cục bộ tại khóa ${key}:`, error);
	}
}

export function loadCustomBooks(): Book[] {
	return readJson<Book[]>(KEYS.customBooks, []);
}

export function saveCustomBooks(books: Book[]): void {
	writeJson(KEYS.customBooks, books);
}

export function loadSavedWords(): SavedWord[] {
	return readJson<SavedWord[]>(KEYS.savedWords, []);
}

export function saveSavedWords(words: SavedWord[]): void {
	writeJson(KEYS.savedWords, words);
}

export function loadReadingProgress(): Record<string, ReadingProgress> {
	return readJson<Record<string, ReadingProgress>>(KEYS.progress, {});
}

export function saveReadingProgress(progress: Record<string, ReadingProgress>): void {
	writeJson(KEYS.progress, progress);
}

export function loadSettings(): AppSettings {
	return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: AppSettings): void {
	writeJson(KEYS.settings, settings);
}

export const MAX_WORD_CACHE_ENTRIES = 400;

/** Giữ số phần tử tối đa, xóa các khóa cũ nhất (thứ tự chèn của object). */
export function trimCacheRecord<T>(record: Record<string, T>, maxEntries: number): void {
	const keys = Object.keys(record);
	const overflow = keys.length - maxEntries;
	if (overflow <= 0) {
		return;
	}
	for (const key of keys.slice(0, overflow)) {
		delete record[key];
	}
}

export function getCachedWordLookup(cacheKey: string): WordLookupResult | null {
	const cache = readJson<Record<string, WordLookupResult>>(KEYS.wordCache, {});
	return cache[cacheKey] ?? null;
}

export function setCachedWordLookup(cacheKey: string, result: WordLookupResult): void {
	const cache = readJson<Record<string, WordLookupResult>>(KEYS.wordCache, {});
	// Xóa rồi chèn lại để từ vừa tra được coi là mới nhất khi cắt bớt cache.
	delete cache[cacheKey];
	trimCacheRecord(cache, MAX_WORD_CACHE_ENTRIES - 1);
	cache[cacheKey] = result;
	writeJson(KEYS.wordCache, cache);
}
