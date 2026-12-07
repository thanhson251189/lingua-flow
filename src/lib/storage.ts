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

export const TRANSLATE_BATCH_RANGE = { min: 20, max: 120, defaultValue: 80 } as const;

const DEFAULT_SETTINGS: AppSettings = {
	speechRate: 0.95,
	readerTheme: "light",
	fontSize: 20,
	geminiApiKey: "",
	voiceLang: "en-US",
	voiceUri: "",
	translateBatchSize: TRANSLATE_BATCH_RANGE.defaultValue,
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
	).map((book) => ({
		...book,
		chapters: book.chapters
			.filter((chapter) => chapter && typeof chapter === "object")
			.map((chapter, chapterIdx) => ({
				id: typeof chapter.id === "string" ? chapter.id : `ch-${chapterIdx}`,
				orderIndex: Number.isFinite(chapter.orderIndex) ? chapter.orderIndex : chapterIdx,
				title: typeof chapter.title === "string" ? chapter.title : "",
				sentences: Array.isArray(chapter.sentences)
					? chapter.sentences
							.filter(
								(sentence) =>
									sentence && typeof sentence === "object" && typeof sentence.original === "string",
							)
							.map((sentence, sentenceIdx) => ({
								...sentence,
								id: typeof sentence.id === "string" ? sentence.id : `s-${sentenceIdx + 1}`,
								original: sentence.original,
								translation: typeof sentence.translation === "string" ? sentence.translation : "",
							}))
					: [],
			})),
	}));
}

export function saveCustomBooks(books: Book[]): void {
	writeJson(KEYS.customBooks, books);
}

export function loadSavedWords(): SavedWord[] {
	const nowIso = new Date().toISOString();
	return readJsonArray<SavedWord>(
		KEYS.savedWords,
		(item) =>
			typeof item === "object" &&
			item !== null &&
			typeof (item as SavedWord).normalizedWord === "string" &&
			Boolean((item as SavedWord).normalizedWord),
	).map((item, idx) => ({
		id: typeof item.id === "string" && item.id ? item.id : `word-local-${idx}`,
		word: typeof item.word === "string" && item.word ? item.word : item.normalizedWord,
		normalizedWord: item.normalizedWord,
		translation: typeof item.translation === "string" ? item.translation : "",
		ipa: typeof item.ipa === "string" ? item.ipa : "",
		partOfSpeech: typeof item.partOfSpeech === "string" ? item.partOfSpeech : "",
		contextSentence: typeof item.contextSentence === "string" ? item.contextSentence : "",
		bookId: typeof item.bookId === "string" ? item.bookId : undefined,
		masteryLevel:
			typeof item.masteryLevel === "number" &&
			Number.isFinite(item.masteryLevel) &&
			item.masteryLevel >= 0
				? Math.min(3, Math.floor(item.masteryLevel))
				: 0,
		nextReviewAt:
			typeof item.nextReviewAt === "string" && !Number.isNaN(new Date(item.nextReviewAt).getTime())
				? item.nextReviewAt
				: nowIso,
		intervalDays:
			typeof item.intervalDays === "number" &&
			Number.isFinite(item.intervalDays) &&
			item.intervalDays >= 1
				? Math.round(item.intervalDays)
				: 1,
		easeFactor:
			typeof item.easeFactor === "number" &&
			Number.isFinite(item.easeFactor) &&
			item.easeFactor >= 1.3 &&
			item.easeFactor <= 3
				? item.easeFactor
				: 2.5,
		createdAt:
			typeof item.createdAt === "string" && !Number.isNaN(new Date(item.createdAt).getTime())
				? item.createdAt
				: nowIso,
	}));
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
		translateBatchSize: isNumberInRange(
			stored.translateBatchSize,
			TRANSLATE_BATCH_RANGE.min,
			TRANSLATE_BATCH_RANGE.max,
		)
			? Math.round(stored.translateBatchSize)
			: DEFAULT_SETTINGS.translateBatchSize,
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

function readPlainRecord<T>(key: string): Record<string, T> {
	const value = readJson<unknown>(key, {});
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return {};
	}
	return value as Record<string, T>;
}

export function getCachedWordLookup(cacheKey: string): WordLookupResult | null {
	const cache = readPlainRecord<WordLookupResult>(KEYS.wordCache);
	return Object.hasOwn(cache, cacheKey) ? (cache[cacheKey] ?? null) : null;
}

export function setCachedWordLookup(cacheKey: string, result: WordLookupResult): void {
	const cache = readPlainRecord<WordLookupResult>(KEYS.wordCache);
	// Xóa rồi chèn lại để từ vừa tra được coi là mới nhất khi cắt bớt cache.
	delete cache[cacheKey];
	trimCacheRecord(cache, MAX_WORD_CACHE_ENTRIES - 1);
	cache[cacheKey] = result;
	writeJson(KEYS.wordCache, cache);
}

/**
 * Các khóa dữ liệu gắn với tài khoản người học (không bao gồm cài đặt hiển thị/API key).
 * Được xóa sạch khi đăng xuất để tuyệt đối không trộn dữ liệu sang tài khoản khác trên cùng máy.
 */
export const USER_LOCAL_STORAGE_KEYS = [
	KEYS.customBooks,
	KEYS.savedWords,
	KEYS.progress,
	KEYS.wordCache,
	"linguaflow.chapter_translations.v1",
	"linguaflow.stats.v1",
	"linguaflow.course.v1",
	"linguaflow.shop.v1",
	"linguaflow.favorites.v1",
	"linguaflow.mistakes.v1",
	"linguaflow.memento.v1",
	"linguaflow.chats.v1",
	"linguaflow.challenge.v1",
	"linguaflow.identity.v1",
] as const;

export function clearAllLocalUserData(): void {
	for (const key of USER_LOCAL_STORAGE_KEYS) {
		try {
			localStorage.removeItem(key);
		} catch (error) {
			console.warn(`Không xóa được khóa cục bộ ${key}:`, error);
		}
	}
}
