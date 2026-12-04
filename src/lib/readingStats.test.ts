import { describe, expect, it } from "vitest";
import type { ReadingProgress } from "../types/models";
import { computeReadingStreak, listContinueReading } from "./readingStats";

function progress(updatedAt: string, percent = 20): ReadingProgress {
	return {
		bookId: "book-1",
		chapterId: "ch-0",
		sentenceIndex: 0,
		percent,
		updatedAt,
	};
}

describe("computeReadingStreak", () => {
	const now = new Date("2026-12-04T21:00:00+07:00");

	it("đếm chuỗi ngày đọc liên tiếp gồm cả hôm nay", () => {
		const map = {
			a: progress("2026-12-04T20:00:00+07:00"),
			b: progress("2026-12-03T20:00:00+07:00"),
			c: progress("2026-12-02T20:00:00+07:00"),
		};
		expect(computeReadingStreak(map, now)).toBe(3);
	});

	it("hôm nay chưa đọc vẫn giữ chuỗi tới hôm qua", () => {
		const map = {
			a: progress("2026-12-03T20:00:00+07:00"),
			b: progress("2026-12-02T20:00:00+07:00"),
		};
		expect(computeReadingStreak(map, now)).toBe(2);
	});

	it("đứt chuỗi khi hụt ngày", () => {
		const map = {
			a: progress("2026-12-02T20:00:00+07:00"),
			b: progress("2026-11-30T20:00:00+07:00"),
		};
		expect(computeReadingStreak(map, now)).toBe(0);
	});

	it("trả 0 khi chưa có tiến độ", () => {
		expect(computeReadingStreak({}, now)).toBe(0);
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
