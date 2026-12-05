import { describe, expect, it } from "vitest";
import type { ReadingProgress } from "../types/models";
import { listContinueReading } from "./readingStats";

function progress(updatedAt: string, percent = 20): ReadingProgress {
	return {
		bookId: "book-1",
		chapterId: "ch-0",
		sentenceIndex: 0,
		percent,
		updatedAt,
	};
}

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
