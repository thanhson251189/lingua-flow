import type { Book, ReadingProgress } from "../types/models";

/** Vị trí đọc quy về chương + câu; dùng cho cả sách một dòng liền mạch và sách cũ nhiều chương. */
export interface ReadingPosition {
	chapterIndex: number;
	sentenceIndex: number;
}

/**
 * Suy ra vị trí đọc từ tiến độ đã lưu.
 * - Dữ liệu mới: `chapterId` còn tồn tại → dùng đúng chương/câu đã lưu.
 * - Dữ liệu cũ khi sách EWA còn bị chia chương: `chapterId` không còn (sách nay là một dòng
 *   liền mạch) → ước lượng theo % đã đọc để không mở lại từ đầu hoặc nhảy sai chỗ.
 */
export function resolveReadingPosition(book: Book, progress?: ReadingProgress): ReadingPosition {
	const fallback: ReadingPosition = { chapterIndex: 0, sentenceIndex: 0 };
	if (!progress) {
		return fallback;
	}

	const savedChapter = book.chapters.findIndex((chapter) => chapter.id === progress.chapterId);
	if (savedChapter >= 0) {
		const sentenceCount = book.chapters[savedChapter]?.sentences.length ?? 0;
		const safeIndex = Number.isFinite(progress.sentenceIndex)
			? Math.floor(progress.sentenceIndex)
			: 0;
		return {
			chapterIndex: savedChapter,
			sentenceIndex: Math.min(Math.max(safeIndex, 0), Math.max(sentenceCount - 1, 0)),
		};
	}

	const total = book.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
	if (total === 0) {
		return fallback;
	}
	const percent = Number.isFinite(progress.percent)
		? Math.min(Math.max(progress.percent, 0), 100)
		: 0;
	const target = Math.min(total - 1, Math.max(0, Math.round((percent / 100) * total) - 1));
	let remaining = target;
	for (let index = 0; index < book.chapters.length; index += 1) {
		const length = book.chapters[index]?.sentences.length ?? 0;
		if (remaining < length) {
			return { chapterIndex: index, sentenceIndex: remaining };
		}
		remaining -= length;
	}
	const last = book.chapters.length - 1;
	return {
		chapterIndex: last,
		sentenceIndex: Math.max(0, (book.chapters[last]?.sentences.length ?? 1) - 1),
	};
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
		if (
			!progress ||
			!Number.isFinite(progress.percent) ||
			progress.percent <= 0 ||
			progress.percent >= 100
		) {
			continue;
		}
		const updatedMs = new Date(progress.updatedAt).getTime();
		items.push({
			id: book.id,
			percent: progress.percent,
			updatedAt: Number.isNaN(updatedMs) ? 0 : updatedMs,
		});
	}
	return items
		.sort((a, b) => b.updatedAt - a.updatedAt)
		.slice(0, maxItems)
		.map((item) => ({ id: item.id, percent: item.percent }));
}
