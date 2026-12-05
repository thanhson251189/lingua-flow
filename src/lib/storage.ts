import type {
	AppSettings,
	Book,
	ReaderTheme,
	ReadingProgress,
	SavedWord,
	WordLookupResult,
} from "../types/models";
import { READER_AUDIO_SPEEDS, READER_FONT_SIZES } from "./designTokens";

const KEYS = {
	customBooks: "linguaflow.custom_books.v1",
	savedWords: "linguaflow.saved_words.v1",
	progress: "linguaflow.reading_progress.v1",
	wordCache: "linguaflow.word_cache.v1",
	settings: "linguaflow.settings.v1",
} as const;

const DEFAULT_SETTINGS: AppSettings = {
	speechRate: 0.95,
	readerTheme: "light",
	fontSize: 20,
	geminiApiKey: "",
	voiceLang: "en-US",
	voiceUri: "",
};

const READER_THEMES: ReaderTheme[] = ["light", "sepia", "dark"];
const FONT_SIZE_RANGE = {
	min: READER_FONT_SIZES[0] ?? 12,
	max: READER_FONT_SIZES[READER_FONT_SIZES.length - 1] ?? 26,
};
const SPEECH_RATE_RANGE = {
	min: READER_AUDIO_SPEEDS[0] ?? 0.5,
	max: READER_AUDIO_SPEEDS[READER_AUDIO_SPEEDS.length - 1] ?? 1.5,
};

/** Chỉ nhận số hữu hạn trong khoảng hợp lệ, tránh NaN/giá trị lạ từ localStorage lan vào UI. */
function isNumberInRange(value: unknown, min: number, max: number): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function asString(value: unknown, fallback: string): string {
	return typeof value === "string" ? value : fallback;
}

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

function readJsonArray<T>(key: string, isValid: (item: unknown) => boolean): T[] {
	const value = readJson<unknown>(key, []);
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter(isValid) as T[];
}

export function loadCustomBooks(): Book[] {
	return readJsonArray<Book>(
		KEYS.customBooks,
		(item) =>
			typeof item === "object" &&
			item !== null &&
			typeof (item as Book).id === "string" &&
			typeof (item as Book).title === "string" &&
			Array.isArray((item as Book).chapters),
	);
}

export function saveCustomBooks(books: Book[]): void {
	writeJson(KEYS.customBooks, books);
}

export function loadSavedWords(): SavedWord[] {
	return readJsonArray<SavedWord>(
		KEYS.savedWords,
		(item) =>
			typeof item === "object" &&
			item !== null &&
			typeof (item as SavedWord).normalizedWord === "string" &&
			Boolean((item as SavedWord).normalizedWord),
	);
}

export function saveSavedWords(words: SavedWord[]): void {
	writeJson(KEYS.savedWords, words);
}

export function loadReadingProgress(): Record<string, ReadingProgress> {
	const value = readJson<unknown>(KEYS.progress, {});
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return {};
	}
	const progress: Record<string, ReadingProgress> = {};
	for (const [bookId, item] of Object.entries(value as Record<string, unknown>)) {
		if (!item || typeof item !== "object") continue;
		const record = item as Partial<ReadingProgress>;
		if (typeof record.chapterId !== "string") continue;
		progress[bookId] = {
			bookId,
			chapterId: record.chapterId,
			sentenceIndex: Number.isFinite(record.sentenceIndex) ? Number(record.sentenceIndex) : 0,
			percent: Number.isFinite(record.percent) ? Number(record.percent) : 0,
			updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString(),
		};
	}
	return progress;
}

export function saveReadingProgress(progress: Record<string, ReadingProgress>): void {
	writeJson(KEYS.progress, progress);
}

/**
 * Đọc cài đặt đã lưu; dữ liệu cũ vẫn đọc được nhưng chỉ nhận giá trị đúng kiểu/khoảng,
 * còn lại dùng mặc định (không để fontSize/speechRate hỏng hay theme lạ lan vào UI).
 */
export function loadSettings(): AppSettings {
	const parsed = readJson<unknown>(KEYS.settings, {});
	const stored = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
	const theme = stored.readerTheme;
	return {
		speechRate: isNumberInRange(stored.speechRate, SPEECH_RATE_RANGE.min, SPEECH_RATE_RANGE.max)
			? stored.speechRate
			: DEFAULT_SETTINGS.speechRate,
		readerTheme:
			typeof theme === "string" && (READER_THEMES as string[]).includes(theme)
				? (theme as ReaderTheme)
				: DEFAULT_SETTINGS.readerTheme,
		fontSize: isNumberInRange(stored.fontSize, FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max)
			? stored.fontSize
			: DEFAULT_SETTINGS.fontSize,
		geminiApiKey: asString(stored.geminiApiKey, DEFAULT_SETTINGS.geminiApiKey),
		voiceLang:
			typeof stored.voiceLang === "string" && stored.voiceLang.trim()
				? stored.voiceLang
				: DEFAULT_SETTINGS.voiceLang,
		voiceUri: asString(stored.voiceUri, DEFAULT_SETTINGS.voiceUri),
	};
}

export function saveSettings(settings: AppSettings): void {
	writeJson(KEYS.settings, settings);
}

const MAX_WORD_CACHE_ENTRIES = 400;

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
