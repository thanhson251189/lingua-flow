import { readRaw, STORAGE_KEYS, writeJson } from "../../lib/storage";
import type { Book, Chapter, Sentence } from "../../types/models";

export interface BookPosition {
	chapterIndex: number;
	sentenceIndex: number;
}

export interface ReaderOutlineEntry {
	id: string;
	label: string;
	chapterIndex: number;
	sentenceIndex: number;
	/** 0 = đầu chương; 2+ = cấp tiêu đề mục trong chương. */
	level: number;
	/** Dòng xem trước ngắn (dùng cho danh sách trang dự phòng). */
	hint?: string;
}

/** Tổng số câu của cả sách (gồm cả tiêu đề) để quy đổi tiến độ và vị trí. */
export function countBookSentences(book: Book): number {
	return book.chapters.reduce((total, chapter) => total + chapter.sentences.length, 0);
}

/** Phần trăm vị trí đang đọc, khớp với cách ReadingProgress lưu tiến độ (tính cả câu hiện tại). */
export function readingPercentFor(book: Book, chapterIndex: number, sentenceIndex: number): number {
	const total = countBookSentences(book);
	if (total <= 0) {
		return 0;
	}
	const safeChapter = Math.min(Math.max(chapterIndex, 0), Math.max(book.chapters.length - 1, 0));
	const completedBefore = book.chapters
		.slice(0, safeChapter)
		.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
	const chapterLength = book.chapters[safeChapter]?.sentences.length ?? 0;
	const safeSentence = Math.min(Math.max(sentenceIndex, 0), Math.max(chapterLength - 1, 0));
	return Math.min(100, Math.max(0, ((completedBefore + safeSentence + 1) / total) * 100));
}

/** Đổi phần trăm kéo trên thanh tiến độ về đúng chương + câu cần mở. */
export function resolvePositionAtPercent(book: Book, percent: number): BookPosition {
	const total = countBookSentences(book);
	if (total <= 0 || book.chapters.length === 0) {
		return { chapterIndex: 0, sentenceIndex: 0 };
	}
	const safePercent = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
	const targetGlobal = Math.min(
		total - 1,
		Math.max(0, Math.round((safePercent / 100) * total) - 1),
	);
	let remaining = targetGlobal;
	for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex += 1) {
		const length = book.chapters[chapterIndex]?.sentences.length ?? 0;
		if (remaining < length) {
			return { chapterIndex, sentenceIndex: remaining };
		}
		remaining -= length;
	}
	const lastChapter = book.chapters.length - 1;
	return {
		chapterIndex: lastChapter,
		sentenceIndex: Math.max(0, (book.chapters[lastChapter]?.sentences.length ?? 1) - 1),
	};
}

/**
 * Mục lục thực tế cho sách EWA một dòng: các tiêu đề mục (h2+) trong sách.
 * Sách nhiều chương có thêm mỗi chương một mục; sách không có tiêu đề mục trả về rỗng
 * để UI dùng danh sách trang làm phương án dự phòng.
 */
export function buildReaderOutline(book: Book): ReaderOutlineEntry[] {
	const entries: ReaderOutlineEntry[] = [];
	const multiChapter = book.chapters.length > 1;
	book.chapters.forEach((chapter: Chapter, chapterIndex: number) => {
		const chapterTitle = chapter.title.trim();
		const chapterLabel = chapterTitle || `Chương ${chapterIndex + 1}`;
		if (multiChapter) {
			entries.push({
				id: `chapter-${chapterIndex}-0`,
				label: chapterLabel,
				chapterIndex,
				sentenceIndex: 0,
				level: 0,
			});
		}
		chapter.sentences.forEach((sentence: Sentence, sentenceIndex: number) => {
			const level = sentence.headingLevel ?? 2;
			// h1 thường là tên sách (lặp lại tên sách ở đầu), không cần thành một dòng mục lục.
			if (!sentence.isHeading || level <= 1) {
				return;
			}
			const label = sentence.original.trim();
			if (!label || (multiChapter && label === chapterTitle)) {
				return;
			}
			entries.push({
				id: `heading-${chapterIndex}-${sentenceIndex}`,
				label,
				chapterIndex,
				sentenceIndex,
				level,
			});
		});
	});
	return entries;
}

/** Đọc trạng thái đã ẩn mẹo dùng trình đọc (tương thích cả chuỗi `"1"` cũ). */
export function loadReaderHintDismissed(): boolean {
	const raw = readRaw(STORAGE_KEYS.readerHintDismissed);
	return raw === "1" || raw === "true";
}

export function saveReaderHintDismissed(): void {
	writeJson(STORAGE_KEYS.readerHintDismissed, true);
}
