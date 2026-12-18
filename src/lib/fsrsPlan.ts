import type { SavedWord } from "../types/models";
import { formatDayKey } from "./storage";

export interface ForecastDay {
	dayKey: string;
	count: number;
}

export const LEECH_LAPSE_THRESHOLD = 4;

function dueTimeOf(word: SavedWord): number | null {
	const time = new Date(word.srs?.due ?? word.nextReviewAt).getTime();
	return Number.isFinite(time) ? time : null;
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
	const endOfToday = new Date(dayAnchor);
	endOfToday.setDate(dayAnchor.getDate() + 1);
	const endOfTodayMs = endOfToday.getTime();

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
