import type { ReadingProgress } from "../types/models";

function toDayKey(date: Date): string {
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/**
 * Số ngày đọc liên tiếp dựa trên thời điểm cập nhật tiến độ gần nhất của các sách.
 * Hôm nay chưa đọc vẫn giữ chuỗi tính tới hôm qua (giống cách app học ngôn ngữ tính streak).
 */
export function computeReadingStreak(
	progressMap: Record<string, ReadingProgress>,
	now: Date = new Date(),
): number {
	const days = new Set<string>();
	for (const progress of Object.values(progressMap)) {
		const updated = new Date(progress.updatedAt);
		if (!Number.isNaN(updated.getTime())) {
			days.add(toDayKey(updated));
		}
	}

	const cursor = new Date(now);
	if (!days.has(toDayKey(cursor))) {
		cursor.setDate(cursor.getDate() - 1);
	}

	let streak = 0;
	while (days.has(toDayKey(cursor))) {
		streak += 1;
		cursor.setDate(cursor.getDate() - 1);
	}
	return streak;
}

/** Danh sách sách đang đọc dở 1–99%, mới đọc gần nhất đứng đầu. */
export function listContinueReading(
	books: Array<{ id: string }>,
	progressMap: Record<string, ReadingProgress>,
	maxItems = 6,
): Array<{ id: string; percent: number }> {
	const items: Array<{ id: string; percent: number; updatedAt: number }> = [];
	for (const book of books) {
		const progress = progressMap[book.id];
		if (!progress || progress.percent <= 0 || progress.percent >= 100) {
			continue;
		}
		items.push({
			id: book.id,
			percent: progress.percent,
			updatedAt: new Date(progress.updatedAt).getTime(),
		});
	}
	return items
		.sort((a, b) => b.updatedAt - a.updatedAt)
		.slice(0, maxItems)
		.map((item) => ({ id: item.id, percent: item.percent }));
}
