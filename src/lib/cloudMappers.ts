import type {
	Book,
	CefrLevel,
	Chapter,
	CoverAccent,
	ReadingProgress,
	SavedWord,
	Sentence,
	WordReviewLog,
} from "../types/models";
import { CEFR_LEVELS } from "./bookSets";
import { normalizeDayKey } from "./dayKey";
import { normalizeSrsCardState } from "./fsrs";
import { normalizeReviewLog } from "./reviewLogs";
import type { ShopInventory } from "./shop";
import { defaultStats, resetIfNewDay, type UserStats } from "./userStats";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];

export function isCloudId(id: string): boolean {
	return UUID_PATTERN.test(id);
}

export function mapWordRow(row: Record<string, unknown>): SavedWord {
	return {
		id: String(row.id),
		word: String(row.word ?? ""),
		normalizedWord: String(row.normalized_word ?? ""),
		translation: String(row.translation ?? ""),
		ipa: String(row.ipa ?? ""),
		partOfSpeech: String(row.part_of_speech ?? ""),
		contextSentence: String(row.context_sentence ?? ""),
		bookId: row.book_id ? String(row.book_id) : undefined,
		masteryLevel: Number.isFinite(Number(row.mastery_level)) ? Number(row.mastery_level) : 0,
		nextReviewAt: String(row.next_review_at ?? row.created_at ?? new Date().toISOString()),
		intervalDays: Number.isFinite(Number(row.interval_days)) ? Number(row.interval_days) : 1,
		easeFactor: Number.isFinite(Number(row.ease_factor)) ? Number(row.ease_factor) : 2.5,
		createdAt: String(row.created_at ?? row.next_review_at ?? new Date().toISOString()),
		srs: normalizeSrsCardState(row.srs) ?? undefined,
		srsUpdatedAt:
			typeof row.srs_updated_at === "string" &&
			!Number.isNaN(new Date(row.srs_updated_at).getTime())
				? row.srs_updated_at
				: undefined,
		srsSchema: normalizeSrsCardState(row.srs) ? 1 : undefined,
	};
}

export function toSavedWordRow(userId: string, word: SavedWord) {
	return {
		user_id: userId,
		word: word.word,
		normalized_word: word.normalizedWord,
		translation: word.translation,
		ipa: word.ipa,
		part_of_speech: word.partOfSpeech,
		context_sentence: word.contextSentence,
		// Không ghi cứng book_id lên cloud để tránh lỗi FK nếu sách cá nhân đã bị xóa ở máy khác.
		mastery_level: Math.max(0, Math.min(5, Math.round(word.masteryLevel))),
		next_review_at: word.nextReviewAt,
		interval_days: Math.max(0, Math.round(word.intervalDays)),
		ease_factor: word.easeFactor,
		srs: word.srs ?? null,
		srs_updated_at: word.srsUpdatedAt ?? null,
	};
}

function mapChapterRow(row: Record<string, unknown>): Chapter {
	const rawSentences = Array.isArray(row.sentences) ? row.sentences : [];
	const sentences: Sentence[] = rawSentences
		.map((item, index) => {
			const record = item as Record<string, unknown>;
			return {
				id: String(record.id ?? `s-${index + 1}`),
				original: String(record.original ?? ""),
				translation: String(record.translation ?? ""),
			};
		})
		.filter((sentence) => sentence.original.trim().length > 0);

	return {
		id: String(row.id),
		orderIndex: Number(row.order_index ?? 0),
		title: String(row.title ?? ""),
		sentences,
	};
}

export function mapBookRow(row: Record<string, unknown>): Book {
	const level = CEFR_LEVELS.includes(row.level as CefrLevel) ? (row.level as CefrLevel) : "A2";
	const accent = ACCENTS.includes(row.cover_accent as CoverAccent)
		? (row.cover_accent as CoverAccent)
		: "amber";
	const rawChapters = Array.isArray(row.chapters) ? row.chapters : [];
	const chapters = rawChapters
		.map((item) => mapChapterRow(item as Record<string, unknown>))
		.sort((a, b) => a.orderIndex - b.orderIndex);
	const sentenceCount = chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);

	return {
		id: String(row.id),
		title: String(row.title ?? "Bài đọc của bạn"),
		author: String(row.author ?? "Bài đọc của bạn"),
		description: String(row.description ?? ""),
		level,
		sourceLang: String(row.source_lang ?? "en"),
		targetLang: String(row.target_lang ?? "vi"),
		coverAccent: accent,
		sentenceCount,
		chapters,
		createdAt: String(row.created_at ?? new Date().toISOString()),
	};
}

export function mapReviewLogRow(row: Record<string, unknown>): WordReviewLog | null {
	return normalizeReviewLog({
		id: row.id,
		wordKey: row.word_key,
		reviewedAt: row.reviewed_at,
		rating: row.rating,
		stateBefore: row.state_before,
		dueBefore: row.due_before,
		scheduledDaysBefore: row.scheduled_days_before,
		elapsedDays: row.elapsed_days,
		stabilityBefore: row.stability_before,
		difficultyBefore: row.difficulty_before,
		stabilityAfter: row.stability_after,
		difficultyAfter: row.difficulty_after,
		dueAfter: row.due_after,
		scheduledDaysAfter: row.scheduled_days_after,
		durationMs: row.duration_ms ?? undefined,
		mode: row.mode ?? undefined,
		source: row.source,
		early: row.early,
		undone: row.undone,
	});
}

/** Đọc bản đồ tiến độ đọc (bao gồm cả sách EWA và sách cá nhân) từ bảng `user_state`. */
export function parseCloudReadingProgress(value: unknown): Record<string, ReadingProgress> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const result: Record<string, ReadingProgress> = {};
	for (const [bookId, item] of Object.entries(value as Record<string, unknown>)) {
		if (!item || typeof item !== "object") continue;
		const record = item as Partial<ReadingProgress>;
		if (typeof record.chapterId !== "string") continue;
		result[bookId] = {
			bookId,
			chapterId: record.chapterId,
			sentenceIndex: Number.isFinite(record.sentenceIndex)
				? Math.max(0, Math.floor(Number(record.sentenceIndex)))
				: 0,
			percent: Number.isFinite(record.percent)
				? Math.min(100, Math.max(0, Number(record.percent)))
				: 0,
			updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString(),
		};
	}
	return result;
}

/** Đọc hồ sơ thống kê học tập (XP, coin, streak, mục tiêu ngày) từ `user_state`. */
export function parseCloudStats(value: unknown, now: Date = new Date()): UserStats | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const defaults = defaultStats(now);
	const record = value as Record<string, unknown>;
	const nonNeg = (raw: unknown, fallback: number) =>
		typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : fallback;
	const dailyGoalMinutes = nonNeg(record.dailyGoalMinutes, defaults.dailyGoalMinutes);
	const lastActiveDay =
		typeof record.lastActiveDay === "string" ? normalizeDayKey(record.lastActiveDay) : "";
	const updatedAt =
		typeof record.updatedAt === "string" && !Number.isNaN(new Date(record.updatedAt).getTime())
			? record.updatedAt
			: undefined;
	const stats: UserStats = {
		xp: nonNeg(record.xp, defaults.xp),
		coins: nonNeg(record.coins, defaults.coins),
		streak: lastActiveDay === "" ? 0 : nonNeg(record.streak, defaults.streak),
		lastActiveDay,
		dailyGoalMinutes: dailyGoalMinutes > 0 ? dailyGoalMinutes : defaults.dailyGoalMinutes,
		todayMinutes: nonNeg(record.todayMinutes, defaults.todayMinutes),
		todayDay: typeof record.todayDay === "string" ? normalizeDayKey(record.todayDay) : "",
		totalMinutes: nonNeg(record.totalMinutes, defaults.totalMinutes),
		streakShields: nonNeg(record.streakShields, defaults.streakShields),
		...(updatedAt ? { updatedAt } : {}),
	};
	return resetIfNewDay(stats, now);
}

/** Đọc danh sách sách yêu thích từ `user_state`. */
export function parseCloudFavorites(value: unknown): string[] | null {
	if (!Array.isArray(value)) {
		return null;
	}
	return [
		...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0)),
	];
}

/** Đọc kho đồ (gợi ý, XP ×2) từ `user_state`. */
export function parseCloudInventory(value: unknown): ShopInventory | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const record = value as Record<string, unknown>;
	const hintTokens =
		typeof record.hintTokens === "number" &&
		Number.isFinite(record.hintTokens) &&
		record.hintTokens >= 0
			? Math.floor(record.hintTokens)
			: 0;
	const xpBoostUntil =
		typeof record.xpBoostUntil === "string" &&
		!Number.isNaN(new Date(record.xpBoostUntil).getTime())
			? record.xpBoostUntil
			: null;
	const updatedAt =
		typeof record.updatedAt === "string" && !Number.isNaN(new Date(record.updatedAt).getTime())
			? record.updatedAt
			: undefined;
	return updatedAt ? { hintTokens, xpBoostUntil, updatedAt } : { hintTokens, xpBoostUntil };
}
