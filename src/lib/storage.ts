import type {
	AppSettings,
	Book,
	ReaderTheme,
	ReadingProgress,
	SavedWord,
	SentenceExplanation,
	WordLookupResult,
} from "../types/models";
import { READER_AUDIO_SPEEDS, READER_FONT_SIZES } from "./designTokens";
import { migrateLegacyWord, normalizeSrsCardState } from "./fsrs";
import { normalizeWordStates, type WordStatesMap } from "./wordStates";

export const STORAGE_KEYS = {
	customBooks: "linguaflow.custom_books.v1",
	deletedBooks: "linguaflow.deleted_books.v1",
	pendingChapterSync: "linguaflow.pending_chapter_sync.v1",
	savedWords: "linguaflow.saved_words.v1",
	wordStates: "linguaflow.word_states.v1",
	reviewLogs: "linguaflow.review_logs.v1",
	mined: "linguaflow.mined.v1",
	progress: "linguaflow.reading_progress.v1",
	wordCache: "linguaflow.word_cache.v1",
	sentenceExplainCache: "linguaflow.sentence_explain_cache.v1",
	settings: "linguaflow.settings.v1",
	chapterTranslations: "linguaflow.chapter_translations.v1",
	stats: "linguaflow.stats.v1",
	course: "linguaflow.course.v1",
	shop: "linguaflow.shop.v1",
	favorites: "linguaflow.favorites.v1",
	mistakes: "linguaflow.mistakes.v1",
	memento: "linguaflow.memento.v1",
	chats: "linguaflow.chats.v1",
	challenge: "linguaflow.challenge.v1",
	identity: "linguaflow.identity.v1",
	reminder: "linguaflow.reminder.v1",
	onboarding: "linguaflow.onboarding.v1",
	placement: "linguaflow.placement.v1",
	rating: "linguaflow.rating.v1",
	updateDismissed: "linguaflow.update_dismissed.v1",
	// Bộ nhớ đệm MP3 sách dùng chung thiết bị (không xoá khi đăng xuất, giống gói Harper).
	offlineAudio: "linguaflow.offlineAudio.v1",
} as const;

const KEYS = STORAGE_KEYS;

/** Chuỗi ngày cục bộ chuẩn YYYY-MM-DD (luôn có số 0 đứng trước để so sánh chuỗi luôn đúng thứ tự). */
export function formatDayKey(date: Date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/** Chuẩn hóa khóa ngày cũ `YYYY-M-D` hoặc `YYYY-MM-DD` về `YYYY-MM-DD` (rỗng nếu sai định dạng). */
export function normalizeDayKey(raw: string): string {
	const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim());
	if (!match) {
		return "";
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const parsed = new Date(year, month - 1, day);
	if (
		parsed.getFullYear() !== year ||
		parsed.getMonth() !== month - 1 ||
		parsed.getDate() !== day
	) {
		return "";
	}
	return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Chuyển khóa ngày về mốc 00:00 cục bộ (ms) để so sánh chính xác, trả null nếu hỏng. */
export function parseDayKeyMs(raw: string): number | null {
	const normalized = normalizeDayKey(raw);
	if (!normalized) {
		return null;
	}
	const [year, month, day] = normalized.split("-").map(Number);
	return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).getTime();
}

export const TRANSLATE_BATCH_RANGE = { min: 20, max: 120, defaultValue: 80 } as const;

let lastStorageQuotaExceededAt = 0;
export const STORAGE_QUOTA_EVENT = "linguaflow:storage-quota";

/** Trả timestamp lần ghi localStorage bị đầy gần nhất để UI có thể cảnh báo người dùng nếu cần. */
export function getLastStorageQuotaExceededAt(): number {
	return lastStorageQuotaExceededAt;
}

function markStorageQuotaExceeded(): void {
	lastStorageQuotaExceededAt = Date.now();
	if (typeof window !== "undefined") {
		window.dispatchEvent(new Event(STORAGE_QUOTA_EVENT));
	}
}

function isQuotaError(error: unknown): boolean {
	if (error instanceof DOMException) {
		return (
			error.name === "QuotaExceededError" ||
			error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
			error.code === 22 ||
			error.code === 1014
		);
	}
	return error instanceof Error && /quota/i.test(error.message);
}

/**
 * Dọn bớt dữ liệu cache có thể tải/dịch lại (cache chương dịch, cache tra từ)
 * khi bộ nhớ trình duyệt chạm trần (~5MB), giúp dữ liệu học tập chính không bị mất.
 */
function reclaimStorageSpace(protectedKey: string): boolean {
	const evictableKeys: string[] = [
		KEYS.chapterTranslations,
		KEYS.sentenceExplainCache,
		KEYS.wordCache,
	].filter((key) => key !== protectedKey);
	let freed = false;
	for (const key of evictableKeys) {
		try {
			const raw = localStorage.getItem(key);
			if (!raw) continue;
			const parsed = JSON.parse(raw) as unknown;
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				const entries = Object.entries(parsed as Record<string, unknown>);
				if (entries.length > 5) {
					const kept = Object.fromEntries(entries.slice(Math.floor(entries.length / 2)));
					localStorage.setItem(key, JSON.stringify(kept));
					freed = true;
					continue;
				}
			}
			localStorage.removeItem(key);
			freed = true;
		} catch {
			try {
				localStorage.removeItem(key);
				freed = true;
			} catch {
				// Bỏ qua nếu trình duyệt chặn hoàn toàn storage
			}
		}
	}
	return freed;
}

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

export function readJson<T>(key: string, fallback: T): T {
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

export function writeJson<T>(key: string, value: T): boolean {
	const serialized = JSON.stringify(value);
	try {
		localStorage.setItem(key, serialized);
		return true;
	} catch (error) {
		if (isQuotaError(error) && reclaimStorageSpace(key)) {
			try {
				localStorage.setItem(key, serialized);
				return true;
			} catch (retryError) {
				markStorageQuotaExceeded();
				console.error(`Bộ nhớ cục bộ đã đầy, không thể lưu khóa ${key}:`, retryError);
				return false;
			}
		}
		if (isQuotaError(error)) {
			markStorageQuotaExceeded();
		}
		console.error(`Không lưu được dữ liệu cục bộ tại khóa ${key}:`, error);
		return false;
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

/** Danh sách id sách người dùng đã xóa nhưng chưa xóa xong trên mây (tombstone). */
export function loadDeletedBookIds(): string[] {
	const value = readJson<unknown>(KEYS.deletedBooks, []);
	if (!Array.isArray(value)) {
		return [];
	}
	const ids = value.filter(
		(item): item is string => typeof item === "string" && item.trim().length > 0,
	);
	return [...new Set(ids)];
}

export function saveDeletedBookIds(ids: string[]): void {
	writeJson(KEYS.deletedBooks, ids);
}

export interface PendingChapterSync {
	bookId: string;
	chapterId: string;
	updatedAt: string;
}

/** Chương đã dịch AI trên máy nhưng chưa đẩy được lên mây (mất mạng) — chờ đẩy bù. */
export function loadPendingChapterSyncs(): PendingChapterSync[] {
	const value = readJson<unknown>(KEYS.pendingChapterSync, []);
	if (!Array.isArray(value)) {
		return [];
	}
	const result: PendingChapterSync[] = [];
	for (const item of value) {
		if (!item || typeof item !== "object") continue;
		const record = item as Record<string, unknown>;
		if (
			typeof record.bookId === "string" &&
			record.bookId.trim().length > 0 &&
			typeof record.chapterId === "string" &&
			record.chapterId.trim().length > 0
		) {
			result.push({
				bookId: record.bookId,
				chapterId: record.chapterId,
				updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
			});
		}
	}
	return result;
}

export function savePendingChapterSyncs(entries: PendingChapterSync[]): void {
	writeJson(KEYS.pendingChapterSync, entries);
}

export function loadSavedWords(): SavedWord[] {
	const nowIso = new Date().toISOString();
	const now = new Date(nowIso);
	return readJsonArray<SavedWord>(
		KEYS.savedWords,
		(item) =>
			typeof item === "object" &&
			item !== null &&
			typeof (item as SavedWord).normalizedWord === "string" &&
			Boolean((item as SavedWord).normalizedWord),
	)
		.map((item, idx) => ({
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
				typeof item.nextReviewAt === "string" &&
				!Number.isNaN(new Date(item.nextReviewAt).getTime())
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
			srs: normalizeSrsCardState(item.srs) ?? undefined,
			srsUpdatedAt:
				typeof item.srsUpdatedAt === "string" &&
				!Number.isNaN(new Date(item.srsUpdatedAt).getTime())
					? item.srsUpdatedAt
					: undefined,
			srsSchema: item.srsSchema === 1 ? (1 as const) : undefined,
		}))
		.map((word) => migrateLegacyWord(word, now));
}

export function saveSavedWords(words: SavedWord[]): void {
	writeJson(KEYS.savedWords, words);
}

/** Trạng thái known/ignored người học tự đánh dấu (tách khỏi sổ từ). */
export function loadWordStates(): WordStatesMap {
	return normalizeWordStates(readJson<unknown>(KEYS.wordStates, {}));
}

export function saveWordStates(states: WordStatesMap): void {
	writeJson(KEYS.wordStates, states);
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
		...(Array.isArray(stored.fsrsWeights) &&
		stored.fsrsWeights.length === 21 &&
		stored.fsrsWeights.every(
			(value) => typeof value === "number" && Number.isFinite(value) && value >= 0,
		)
			? { fsrsWeights: stored.fsrsWeights.map(Number) }
			: {}),
		...(typeof stored.fsrsOptimizedAt === "string" &&
		Number.isFinite(Date.parse(stored.fsrsOptimizedAt))
			? { fsrsOptimizedAt: stored.fsrsOptimizedAt }
			: {}),
	};
}

export function saveSettings(settings: AppSettings): void {
	writeJson(KEYS.settings, settings);
}

const MAX_WORD_CACHE_ENTRIES = 400;
const MAX_EXPLAIN_CACHE_ENTRIES = 120;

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

export function getCachedSentenceExplanation(cacheKey: string): SentenceExplanation | null {
	const cache = readPlainRecord<SentenceExplanation>(KEYS.sentenceExplainCache);
	return Object.hasOwn(cache, cacheKey) ? (cache[cacheKey] ?? null) : null;
}

export function setCachedSentenceExplanation(cacheKey: string, result: SentenceExplanation): void {
	const cache = readPlainRecord<SentenceExplanation>(KEYS.sentenceExplainCache);
	delete cache[cacheKey];
	trimCacheRecord(cache, MAX_EXPLAIN_CACHE_ENTRIES - 1);
	cache[cacheKey] = result;
	writeJson(KEYS.sentenceExplainCache, cache);
}

/**
 * Các khóa dữ liệu gắn với tài khoản người học.
 * Được xóa sạch khi đăng xuất để tuyệt đối không trộn dữ liệu sang tài khoản khác trên cùng máy.
 */
const USER_LOCAL_STORAGE_KEYS = [
	KEYS.customBooks,
	KEYS.deletedBooks,
	KEYS.pendingChapterSync,
	KEYS.savedWords,
	KEYS.wordStates,
	KEYS.reviewLogs,
	KEYS.mined,
	KEYS.progress,
	KEYS.wordCache,
	KEYS.sentenceExplainCache,
	KEYS.chapterTranslations,
	KEYS.stats,
	KEYS.course,
	KEYS.shop,
	KEYS.favorites,
	KEYS.mistakes,
	KEYS.memento,
	KEYS.chats,
	KEYS.challenge,
	KEYS.identity,
	KEYS.onboarding,
	KEYS.placement,
	KEYS.reminder,
	KEYS.rating,
] as const;

/** Danh sách sách yêu thích lưu cục bộ (không cần đăng nhập). */
export function loadFavorites(): string[] {
	const parsed = readJson<unknown>(KEYS.favorites, []);
	return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
}

export function saveFavorites(ids: string[]): void {
	writeJson(KEYS.favorites, ids);
}

export function clearAllLocalUserData(options?: { clearApiKey?: boolean }): void {
	for (const key of USER_LOCAL_STORAGE_KEYS) {
		try {
			localStorage.removeItem(key);
		} catch (error) {
			console.warn(`Không xóa được khóa cục bộ ${key}:`, error);
		}
	}
	if (options?.clearApiKey) {
		const current = loadSettings();
		if (current.geminiApiKey) {
			saveSettings({ ...current, geminiApiKey: "" });
		}
	}
}
