import { describe, expect, it } from "vitest";
import type { Book, Chapter, ReadingProgress, Sentence } from "../types/models";
import { listContinueReading, resolveReadingPosition } from "./readingStats";

function progress(updatedAt: string, percent = 20): ReadingProgress {
	return {
		bookId: "book-1",
		chapterId: "ch-0",
		sentenceIndex: 0,
		percent,
		updatedAt,
	};
}

function chapter(id: string, sentenceCount: number): Chapter {
	const sentences: Sentence[] = Array.from({ length: sentenceCount }, (_, index) => ({
		id: `${id}-s${index}`,
		original: `Câu ${index}`,
		translation: `Câu ${index}`,
	}));
	return { id, orderIndex: 0, title: "", sentences };
}

function book(chapters: Chapter[]): Book {
	return {
		id: "book-1",
		title: "Book",
		author: "EWA",
		description: "",
		level: "B2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		isAppewa: true,
		chapters,
		createdAt: "2026-01-01T00:00:00.000Z",
	};
}

describe("resolveReadingPosition", () => {
	it("dùng đúng chương/câu khi tiến độ còn khớp dữ liệu", () => {
		const target = book([chapter("ch-0", 3), chapter("ch-1", 5)]);
		expect(
			resolveReadingPosition(target, {
				...progress("2026-12-04T10:00:00+07:00", 40),
				chapterId: "ch-1",
				sentenceIndex: 2,
			}),
		).toEqual({ chapterIndex: 1, sentenceIndex: 2 });
	});

	it("tiến độ cũ (chương không còn tồn tại) được quy theo % đã đọc", () => {
		const target = book([chapter("ch-0", 6), chapter("ch-1", 4)]);
		const legacy = { ...progress("2026-12-04T10:00:00+07:00", 50), chapterId: "ch-2" };
		// 50% của 10 câu = câu thứ 5 (index 4) → chương 0, câu 4.
		expect(resolveReadingPosition(target, legacy)).toEqual({
			chapterIndex: 0,
			sentenceIndex: 4,
		});
	});

	it("không có tiến độ thì mở từ đầu sách", () => {
		expect(resolveReadingPosition(book([chapter("ch-0", 3)]))).toEqual({
			chapterIndex: 0,
			sentenceIndex: 0,
		});
	});

	it("chặn chỉ số câu vượt quá độ dài chương", () => {
		const target = book([chapter("ch-0", 3)]);
		expect(
			resolveReadingPosition(target, {
				...progress("2026-12-04T10:00:00+07:00", 80),
				chapterId: "ch-0",
				sentenceIndex: 99,
			}),
		).toEqual({ chapterIndex: 0, sentenceIndex: 2 });
	});
});

describe("listContinueReading", () => {
	it("chỉ lấy sách đọc dở 1–99%, mới nhất trước", () => {
		const books = [{ id: "a" }, { id: "b" }, { id: "c" }];
		const map = {
			a: progress("2026-12-04T10:00:00+07:00", 40),
			b: progress("2026-12-04T12:00:00+07:00", 70),
			c: progress("2026-12-04T12:00:00+07:00", 100),
		};
		expect(listContinueReading(books, map)).toEqual([
			{ id: "b", percent: 70 },
			{ id: "a", percent: 40 },
		]);
	});
});
