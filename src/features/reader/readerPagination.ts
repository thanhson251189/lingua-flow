import type { Sentence } from "../../types/models";
import type { ReaderOutlineEntry } from "./readingNavigation";

export interface ReaderPageItem {
	sentence: Sentence;
	index: number;
}

/**
 * Câu đầu chương đôi khi chỉ là số thứ tự ("4.") — EWA coi đó là tiêu đề, không phải câu đọc.
 * Chỉ bỏ khi chương còn câu khác; chương chỉ có đúng số thứ tự thì vẫn phải hiện.
 */
export function getVisibleSentences(sentences: Sentence[]): ReaderPageItem[] {
	return sentences
		.map((sentence, index) => ({ sentence, index }))
		.filter(
			({ sentence, index }) =>
				!(index === 0 && sentences.length > 1 && /^\d+\.?$/.test(sentence.original.trim())),
		);
}

/**
 * Ước lượng chiều cao thực tế từng câu dựa trên chiều rộng cột chữ và chiều cao vùng đọc hiện tại
 * để tự động nhét kín vừa vặn màn hình (tránh để trống lớn trên desktop).
 */
export function paginateSentences({
	items,
	containerWidth,
	containerHeight,
	fontSize,
	showChapterHeading,
	chapterTitle,
}: {
	items: ReaderPageItem[];
	containerWidth: number;
	containerHeight: number;
	fontSize: number;
	showChapterHeading: boolean;
	chapterTitle: string;
}): ReaderPageItem[][] {
	const width = containerWidth > 0 ? containerWidth : 390;
	const height = containerHeight > 0 ? containerHeight : 620;
	// Khung nội dung max-w-[640px] px-5 (40px), cộng nút dịch 36px + gap 12px = 88px ngoài phần chữ.
	const textWidth = Math.max(200, Math.min(width, 640) - 88);
	// Vùng chiều cao khả dụng sau khi trừ pt-6 + pb-8 (56px) và dự phòng an toàn ~14% cho thanh phát.
	const usableHeight = Math.max(180, (height - 56) * 0.86);
	const avgCharWidth = fontSize * 0.51;
	const charsPerLine = Math.max(18, Math.floor(textWidth / avgCharWidth));
	const bodyLineHeight = Math.round(fontSize * 1.45);
	const rowGap = 28;

	const estimateSentenceHeight = (sentence: Sentence): number => {
		if (sentence.isHeading) {
			const hSize = Math.round(fontSize * (sentence.headingLevel === 1 ? 1.7 : 1.5));
			const hCharsPerLine = Math.max(12, Math.floor(textWidth / (hSize * 0.55)));
			const hLines = Math.max(1, Math.ceil(sentence.original.length / hCharsPerLine));
			return hLines * Math.round(hSize * 1.15);
		}
		const lines = Math.max(1, Math.ceil(sentence.original.length / charsPerLine));
		return Math.max(36, lines * bodyLineHeight);
	};

	const result: ReaderPageItem[][] = [];
	let current: ReaderPageItem[] = [];
	let usedHeight = 0;
	if (showChapterHeading) {
		const hLines = Math.max(
			1,
			Math.ceil(chapterTitle.length / Math.max(12, Math.floor(textWidth / 17.5))),
		);
		usedHeight += hLines * 36 + 16;
	}

	for (const item of items) {
		const itemHeight = estimateSentenceHeight(item.sentence);
		const gap = current.length > 0 ? rowGap : 0;
		if (current.length > 0 && usedHeight + gap + itemHeight > usableHeight) {
			result.push(current);
			current = [];
			usedHeight = 0;
		}
		current.push(item);
		usedHeight += (current.length > 1 ? rowGap : 0) + itemHeight;
	}
	if (current.length > 0) {
		result.push(current);
	}
	return result;
}

/** Mục lục dự phòng theo trang khi sách không có tiêu đề mục/chương thật. */
export function buildFallbackPageOutline(
	pages: ReaderPageItem[][],
	chapterIndex: number,
): ReaderOutlineEntry[] {
	return pages.map((page, index) => {
		const first = page.find((item) => !item.sentence.isHeading) ?? page[0];
		const preview = (first?.sentence.original ?? "").replace(/\s+/g, " ").trim();
		return {
			id: `page-${chapterIndex}-${index}`,
			label: `Trang ${index + 1}`,
			chapterIndex,
			sentenceIndex: page[0]?.index ?? 0,
			level: 0,
			hint: preview.length > 110 ? `${preview.slice(0, 109)}…` : preview,
		};
	});
}

/** Tìm chính xác trang chứa câu; trả -1 nếu không tìm thấy. */
export function findExactPageForSentence(pages: ReaderPageItem[][], sentenceIndex: number): number {
	return pages.findIndex((page) => page.some((item) => item.index === sentenceIndex));
}

/** Tìm trang chứa câu, hoặc trang gần nhất có câu >= sentenceIndex, hoặc trang cuối. */
export function findPageForSentence(pages: ReaderPageItem[][], sentenceIndex: number): number {
	const exact = findExactPageForSentence(pages, sentenceIndex);
	if (exact >= 0) {
		return exact;
	}
	const after = pages.findIndex((page) => page.some((item) => item.index >= sentenceIndex));
	if (after >= 0) {
		return after;
	}
	return Math.max(0, pages.length - 1);
}

/** Tìm câu đầu tiên không phải tiêu đề kể từ `fromIndex`; không có thì giữ nguyên `fromIndex`. */
export function findFirstSpokenSentenceIndex(sentences: Sentence[], fromIndex: number): number {
	for (let index = fromIndex; index < sentences.length; index += 1) {
		if (!sentences[index]?.isHeading) {
			return index;
		}
	}
	return fromIndex;
}
