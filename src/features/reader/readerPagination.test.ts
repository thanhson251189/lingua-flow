import { describe, expect, it } from "vitest";
import type { Sentence } from "../../types/models";
import {
	buildFallbackPageOutline,
	findExactPageForSentence,
	findFirstSpokenSentenceIndex,
	findPageForSentence,
	getVisibleSentences,
	paginateSentences,
} from "./readerPagination";

function makeSentence(id: string, text: string, extra: Partial<Sentence> = {}): Sentence {
	return { id, original: text, translation: "", ...extra };
}

describe("readerPagination", () => {
	it("bỏ số thứ tự đứng đầu chương khi chương còn câu khác nhưng giữ khi là câu duy nhất", () => {
		const multi = [makeSentence("s1", "4."), makeSentence("s2", "Hello world.")];
		expect(getVisibleSentences(multi).map((i) => i.index)).toEqual([1]);

		const single = [makeSentence("s1", "4.")];
		expect(getVisibleSentences(single).map((i) => i.index)).toEqual([0]);
	});

	it("desktop chứa nhiều câu trên mỗi trang hơn màn hình điện thoại", () => {
		const items = getVisibleSentences(
			Array.from({ length: 20 }, (_, i) =>
				makeSentence(`s-${i}`, `This is a medium length sentence number ${i + 1} for pagination.`),
			),
		);
		const mobilePages = paginateSentences({
			items,
			containerWidth: 375,
			containerHeight: 620,
			fontSize: 20,
			showChapterHeading: false,
			chapterTitle: "",
		});
		const desktopPages = paginateSentences({
			items,
			containerWidth: 1200,
			containerHeight: 820,
			fontSize: 20,
			showChapterHeading: false,
			chapterTitle: "",
		});
		expect(desktopPages.length).toBeLessThan(mobilePages.length);
		expect(desktopPages.flat().length).toBe(20);
	});

	it("tạo mục lục dự phòng từ câu nội dung đầu tiên của mỗi trang và tìm đúng trang theo câu", () => {
		const items = getVisibleSentences([
			makeSentence("h1", "Chapter One", { isHeading: true, headingLevel: 1 }),
			makeSentence("s1", "First content sentence."),
			makeSentence("s2", "Second content sentence."),
		]);
		const [first, second, third] = items;
		if (!first || !second || !third) {
			throw new Error("Thiếu dữ liệu test phân trang");
		}
		const pages = [[first, second], [third]];
		const outline = buildFallbackPageOutline(pages, 0);
		expect(outline).toHaveLength(2);
		expect(outline[0]?.label).toBe("Trang 1");
		expect(outline[0]?.hint).toBe("First content sentence.");
		expect(findExactPageForSentence(pages, 2)).toBe(1);
		expect(findExactPageForSentence(pages, 99)).toBe(-1);
		expect(findPageForSentence(pages, 2)).toBe(1);
		expect(findPageForSentence(pages, 99)).toBe(1);
	});

	it("findFirstSpokenSentenceIndex bỏ qua tiêu đề và fallback về fromIndex khi không có câu đọc", () => {
		const list = [
			makeSentence("h1", "Title", { isHeading: true, headingLevel: 1 }),
			makeSentence("s1", "Body 1"),
		];
		expect(findFirstSpokenSentenceIndex(list, 0)).toBe(1);
		expect(
			findFirstSpokenSentenceIndex([makeSentence("h1", "Only Title", { isHeading: true })], 0),
		).toBe(0);
	});
});
