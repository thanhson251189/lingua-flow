import type { ReadingProgress } from "../types/models";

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
