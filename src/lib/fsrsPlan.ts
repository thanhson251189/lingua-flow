import type { SavedWord, WordReviewLog } from "../types/models";
import { formatDayKey } from "./dayKey";

export interface ForecastDay {
	dayKey: string;
	count: number;
}

export const LEECH_LAPSE_THRESHOLD = 4;
export const MAX_DAILY_REVIEW_LIMIT = 500;
export const DAILY_REVIEW_LIMIT_OPTIONS = [0, 15, 25, 40, 60] as const;
export const BACKLOG_SPREAD_DAY_OPTIONS = [3, 5, 7] as const;
/** Không dời lịch thẻ mới học có khoảng ôn < 3 ngày để tránh đứt mạch trí nhớ ngắn hạn. */
export const MIN_SPREAD_INTERVAL_DAYS = 3;
const SRS_STATE_REVIEW = 2;

export interface TodayReviewBudget {
	totalDue: number;
	reviewedToday: number;
	remainingBudget: number | null;
	effectiveDueToday: number;
	cappedByLimit: boolean;
}

export interface BacklogSpreadUpdate {
	normalizedWord: string;
	newDueIso: string;
}

export interface SpreadUndoEntry {
	normalizedWord: string;
	nextReviewAt: string;
	srsDue?: string;
}

export interface BacklogSpreadPlan {
	todayCount: number;
	protectedCount: number;
	movedCount: number;
	updates: BacklogSpreadUpdate[];
	previewBuckets: ForecastDay[];
}

function dueTimeOf(word: SavedWord): number | null {
	const time = new Date(word.srs?.due ?? word.nextReviewAt).getTime();
	return Number.isFinite(time) ? time : null;
}

function endOfLocalDayMs(now: Date): number {
	const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
	return endOfToday.getTime();
}

function cardIntervalDays(word: SavedWord): number {
	const raw = word.srs?.scheduledDays ?? word.intervalDays ?? 0;
	return Number.isFinite(raw) ? Math.max(0, raw) : 0;
}

/** Chỉ cho phép giãn tải thẻ đang ở trạng thái Review (2) và có khoảng ôn >= 3 ngày. */
export function isEligibleForSpread(word: SavedWord): boolean {
	if (cardIntervalDays(word) < MIN_SPREAD_INTERVAL_DAYS) {
		return false;
	}
	if (word.srs && word.srs.state !== SRS_STATE_REVIEW) {
		return false;
	}
	return true;
}

/** Định dạng nhãn cột ngày cho biểu đồ dự báo tải ôn và xem trước giãn tải. */
export function formatForecastDayLabel(
	dayKey: string,
	index: number,
	todayLabel = "Hôm nay",
): string {
	if (index === 0) return todayLabel;
	if (index === 1) return "Mai";
	const parts = dayKey.split("-");
	return parts.length === 3 ? `${parts[2]}/${parts[1]}` : dayKey;
}

/**
 * Số thẻ đến hạn theo lịch hiện tại trong `days` ngày tới (0 = hôm nay).
 * Quá hạn và các thẻ đến hạn sau thời điểm `now` nhưng vẫn trong hôm nay được dồn vào cột
 * hôm nay. Đây chỉ là ảnh chụp lịch hiện tại, không mô phỏng các lần chấm trong tương lai.
 */
export function forecastReviewLoad(
	words: readonly SavedWord[],
	now: Date = new Date(),
	days = 7,
): ForecastDay[] {
	const count = Math.max(0, Math.floor(days));
	if (count === 0) return [];
	const buckets: ForecastDay[] = [];
	const keyToIndex = new Map<string, number>();
	const dayAnchor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	for (let index = 0; index < count; index += 1) {
		const date = new Date(dayAnchor);
		date.setDate(dayAnchor.getDate() + index);
		const dayKey = formatDayKey(date);
		buckets.push({ dayKey, count: 0 });
		keyToIndex.set(dayKey, index);
	}
	const endOfTodayMs = endOfLocalDayMs(now);

	for (const word of words) {
		const dueMs = dueTimeOf(word);
		if (dueMs === null) continue;
		// Quá hạn hoặc đến hạn sau `now` nhưng vẫn trong hôm nay → cột hôm nay.
		if (dueMs < endOfTodayMs) {
			const first = buckets[0];
			if (first) first.count += 1;
			continue;
		}
		const index = keyToIndex.get(formatDayKey(new Date(dueMs)));
		const bucket = index === undefined ? undefined : buckets[index];
		if (bucket) bucket.count += 1;
	}
	return buckets;
}

/** Từ có nhiều lần quên (lapses) — chỉ gắn cờ để gợi ý, không tự treo lịch ôn. */
export function findLeechWords(
	words: readonly SavedWord[],
	threshold = LEECH_LAPSE_THRESHOLD,
): SavedWord[] {
	const safeThreshold = Number.isFinite(threshold) ? Math.max(1, Math.floor(threshold)) : 4;
	return words
		.filter((word) => (word.srs?.lapses ?? 0) >= safeThreshold)
		.sort((a, b) => (b.srs?.lapses ?? 0) - (a.srs?.lapses ?? 0));
}

export function isDifficultWord(word: SavedWord, threshold = LEECH_LAPSE_THRESHOLD): boolean {
	return (word.srs?.lapses ?? 0) >= Math.max(1, Math.floor(threshold));
}

/** Đếm số từ duy nhất đã ôn trong ngày hôm nay (bỏ qua lượt đã hoàn tác). */
export function countReviewedToday(logs: readonly WordReviewLog[], now: Date = new Date()): number {
	const todayKey = formatDayKey(now);
	const seen = new Set<string>();
	for (const log of logs) {
		if (log.undone) continue;
		const time = new Date(log.reviewedAt);
		if (Number.isNaN(time.getTime())) continue;
		if (formatDayKey(time) === todayKey) {
			seen.add(log.wordKey);
		}
	}
	return seen.size;
}

/** Tính ngân sách ôn hôm nay khi bật giới hạn "Ngày nhẹ". */
export function computeTodayReviewBudget(
	words: readonly SavedWord[],
	logs: readonly WordReviewLog[],
	dailyLimit = 0,
	now: Date = new Date(),
): TodayReviewBudget {
	const endOfTodayMs = endOfLocalDayMs(now);

	let totalDue = 0;
	for (const word of words) {
		const dueMs = dueTimeOf(word);
		if (dueMs !== null && dueMs < endOfTodayMs) {
			totalDue += 1;
		}
	}

	const reviewedToday = countReviewedToday(logs, now);
	const safeLimit =
		Number.isFinite(dailyLimit) && dailyLimit > 0
			? Math.min(MAX_DAILY_REVIEW_LIMIT, Math.round(dailyLimit))
			: 0;
	if (safeLimit === 0) {
		return {
			totalDue,
			reviewedToday,
			remainingBudget: null,
			effectiveDueToday: totalDue,
			cappedByLimit: false,
		};
	}
	const remainingBudget = Math.max(0, safeLimit - reviewedToday);
	const effectiveDueToday = Math.min(totalDue, remainingBudget);
	return {
		totalDue,
		reviewedToday,
		remainingBudget,
		effectiveDueToday,
		cappedByLimit: totalDue > remainingBudget,
	};
}

function stabilityScore(word: SavedWord): number {
	const stability = word.srs?.stability;
	if (typeof stability === "number" && Number.isFinite(stability)) {
		return stability;
	}
	return Math.max(0, word.intervalDays || 0);
}

function allocateSpreadUpdates(
	toMove: readonly SavedWord[],
	futureLoads: readonly number[],
	targetDates: readonly Date[],
): { updates: BacklogSpreadUpdate[]; addedLoads: number[] } {
	const spreadDays = targetDates.length;
	const updates: BacklogSpreadUpdate[] = [];
	const addedLoads = new Array<number>(spreadDays).fill(0);

	for (const word of toMove) {
		let bestIdx = 0;
		let bestTotal = (futureLoads[0] ?? 0) + (addedLoads[0] ?? 0);
		for (let i = 1; i < spreadDays; i += 1) {
			const total = (futureLoads[i] ?? 0) + (addedLoads[i] ?? 0);
			if (total < bestTotal) {
				bestTotal = total;
				bestIdx = i;
			}
		}
		const targetDate = targetDates[bestIdx] ?? targetDates[0];
		if (!targetDate) continue;
		addedLoads[bestIdx] = (addedLoads[bestIdx] ?? 0) + 1;
		updates.push({
			normalizedWord: word.normalizedWord,
			newDueIso: targetDate.toISOString(),
		});
	}
	return { updates, addedLoads };
}

function buildSpreadPreviewBuckets(
	words: readonly SavedWord[],
	now: Date,
	spreadDays: number,
	finalTodayCount: number,
	addedLoads: readonly number[],
): ForecastDay[] {
	const baseForecast = forecastReviewLoad(words, now, Math.max(7, spreadDays + 1));
	return baseForecast.map((bucket, idx) => {
		if (idx === 0) {
			return { ...bucket, count: finalTodayCount };
		}
		if (idx <= spreadDays) {
			return { ...bucket, count: bucket.count + (addedLoads[idx - 1] ?? 0) };
		}
		return bucket;
	});
}

/**
 * Lập kế hoạch giãn tải thẻ quá hạn/đến hạn hôm nay sang `spreadDays` ngày tới:
 * - Bảo vệ tuyệt đối thẻ `interval < 3` ngày và thẻ chưa ở trạng thái Review.
 * - Trong nhóm đủ điều kiện dời, giữ lại thẻ dễ quên nhất (stability thấp nhất) cho hôm nay.
 * - Sắp phần cần dời theo `interval` tăng dần để thẻ interval ngắn được ưu tiên ngày gần nhất
 *   (giảm chi phí tương đối `|day − original_due| / original_interval`), đồng thời tránh dồn đỉnh.
 */
export function buildBacklogSpreadPlan(
	words: readonly SavedWord[],
	options?: { spreadDays?: number; dailyCap?: number; now?: Date },
): BacklogSpreadPlan {
	const now = options?.now ?? new Date();
	const spreadDays = Math.min(14, Math.max(1, Math.floor(options?.spreadDays ?? 5)));
	const dayAnchor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const endOfTodayMs = endOfLocalDayMs(now);

	const protectedToday: SavedWord[] = [];
	const movableToday: SavedWord[] = [];
	const futureLoads = new Array<number>(spreadDays).fill(0);
	const targetDates: Date[] = [];
	const keyToIndex = new Map<string, number>();

	for (let i = 1; i <= spreadDays; i += 1) {
		const d = new Date(dayAnchor);
		d.setDate(dayAnchor.getDate() + i);
		d.setHours(9, 0, 0, 0);
		targetDates.push(d);
		keyToIndex.set(formatDayKey(d), i - 1);
	}

	for (const word of words) {
		const dueMs = dueTimeOf(word);
		if (dueMs === null) continue;
		if (dueMs < endOfTodayMs) {
			if (isEligibleForSpread(word)) {
				movableToday.push(word);
			} else {
				protectedToday.push(word);
			}
		} else {
			const idx = keyToIndex.get(formatDayKey(new Date(dueMs)));
			if (idx !== undefined) {
				futureLoads[idx] = (futureLoads[idx] ?? 0) + 1;
			}
		}
	}

	const totalDueToday = protectedToday.length + movableToday.length;
	const rawCap = options?.dailyCap;
	const keepToday =
		typeof rawCap === "number" && Number.isFinite(rawCap) && rawCap >= 0
			? Math.round(rawCap)
			: Math.max(10, Math.ceil(totalDueToday / (spreadDays + 1)));

	// Ưu tiên giữ lại thẻ dễ quên nhất (stability thấp, sau đó interval ngắn).
	movableToday.sort((a, b) => {
		const diff = stabilityScore(a) - stabilityScore(b);
		if (Math.abs(diff) > 0.0001) return diff;
		return cardIntervalDays(a) - cardIntervalDays(b);
	});

	const movableKeepCount = Math.max(0, keepToday - protectedToday.length);
	const keptMovable = movableToday.slice(0, movableKeepCount);
	const toMove = movableToday.slice(movableKeepCount);

	// Khi phân bổ, thẻ interval ngắn đi trước để nhận ngày gần nhất khi tải bằng nhau.
	toMove.sort((a, b) => {
		const intervalDiff = cardIntervalDays(a) - cardIntervalDays(b);
		if (intervalDiff !== 0) return intervalDiff;
		return stabilityScore(a) - stabilityScore(b);
	});

	const { updates, addedLoads } = allocateSpreadUpdates(toMove, futureLoads, targetDates);
	const finalTodayCount = protectedToday.length + keptMovable.length;
	const previewBuckets = buildSpreadPreviewBuckets(
		words,
		now,
		spreadDays,
		finalTodayCount,
		addedLoads,
	);

	return {
		todayCount: finalTodayCount,
		protectedCount: protectedToday.length,
		movedCount: updates.length,
		updates,
		previewBuckets,
	};
}

/** Ghi lại mốc hạn cũ của đúng tập thẻ sắp dời để hoàn tác mà không đụng thẻ khác. */
export function captureSpreadUndoEntries(
	words: readonly SavedWord[],
	updates: readonly BacklogSpreadUpdate[],
): SpreadUndoEntry[] {
	const movedKeySet = new Set(updates.map((u) => u.normalizedWord));
	const entries: SpreadUndoEntry[] = [];
	for (const item of words) {
		if (!movedKeySet.has(item.normalizedWord)) continue;
		entries.push({
			normalizedWord: item.normalizedWord,
			nextReviewAt: item.nextReviewAt,
			...(item.srs ? { srsDue: item.srs.due } : {}),
		});
	}
	return entries;
}

/** Khôi phục đúng các thẻ đã dời trên danh sách hiện tại để không ghi đè thay đổi sync xen giữa. */
export function restoreBacklogSpread(
	words: readonly SavedWord[],
	entries: readonly SpreadUndoEntry[],
	now: Date = new Date(),
): { nextWords: SavedWord[]; changedWords: SavedWord[] } {
	if (entries.length === 0) {
		return { nextWords: [...words], changedWords: [] };
	}
	const entryMap = new Map(entries.map((entry) => [entry.normalizedWord, entry]));
	const nowIso = now.toISOString();
	const changedWords: SavedWord[] = [];
	const nextWords = words.map((item) => {
		const entry = entryMap.get(item.normalizedWord);
		if (!entry) return item;
		const restored: SavedWord = {
			...item,
			nextReviewAt: entry.nextReviewAt,
			srsUpdatedAt: nowIso,
			...(item.srs && entry.srsDue ? { srs: { ...item.srs, due: entry.srsDue } } : {}),
		};
		changedWords.push(restored);
		return restored;
	});
	return { nextWords, changedWords };
}

/** Áp dụng kế hoạch giãn tải: chỉ dời ngày đến hạn và cập nhật `srsUpdatedAt` (giữ nguyên độ ổn định FSRS). */
export function applyBacklogSpread(
	words: readonly SavedWord[],
	updates: readonly BacklogSpreadUpdate[],
	now: Date = new Date(),
): { nextWords: SavedWord[]; changedWords: SavedWord[] } {
	if (updates.length === 0) {
		return { nextWords: [...words], changedWords: [] };
	}
	const updateMap = new Map(updates.map((u) => [u.normalizedWord, u.newDueIso]));
	const updatedAtIso = now.toISOString();
	const changedWords: SavedWord[] = [];
	const nextWords = words.map((item) => {
		const newDueIso = updateMap.get(item.normalizedWord);
		if (!newDueIso) return item;
		const nextItem: SavedWord = {
			...item,
			nextReviewAt: newDueIso,
			srsUpdatedAt: updatedAtIso,
			...(item.srs ? { srs: { ...item.srs, due: newDueIso } } : {}),
		};
		changedWords.push(nextItem);
		return nextItem;
	});
	return { nextWords, changedWords };
}
