import { describe, expect, it } from "vitest";
import type { WordReviewLog } from "../types/models";
import {
	buildFsrsTrainingSet,
	FSRS_OPTIMIZER_MIN_REVIEWS,
	FSRS_WEIGHT_COUNT,
} from "./fsrsOptimizer";

const BASE = new Date(2026, 10, 1, 9, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function log(word: string, index: number, when: number, undone = false): WordReviewLog {
	return {
		id: `${word}-${index}`,
		wordKey: word,
		reviewedAt: new Date(when).toISOString(),
		rating: ((index % 4) + 1) as 1 | 2 | 3 | 4,
		stateBefore: index === 0 ? 0 : 2,
		dueBefore: new Date(when - DAY).toISOString(),
		scheduledDaysBefore: 1,
		elapsedDays: 1,
		stabilityBefore: 1,
		difficultyBefore: 5,
		stabilityAfter: 2,
		difficultyAfter: 5,
		dueAfter: new Date(when + DAY).toISOString(),
		scheduledDaysAfter: 1,
		source: "manual",
		early: false,
		...(undone ? { undone: true } : {}),
	};
}

function enoughLogs(): WordReviewLog[] {
	const logs: WordReviewLog[] = [];
	for (let wordIndex = 0; wordIndex < 40; wordIndex += 1) {
		for (let reviewIndex = 0; reviewIndex < 10; reviewIndex += 1) {
			const when = BASE.getTime() + (wordIndex + reviewIndex * 3) * DAY + wordIndex * 1000;
			logs.push(log(`w${wordIndex}`, reviewIndex, when));
		}
	}
	return logs.sort((a, b) => Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt));
}

describe("buildFsrsTrainingSet", () => {
	it("gom đủ 400 lượt / 40 từ / ≥30 ngày thành mảng phẳng đúng", () => {
		const built = buildFsrsTrainingSet(enoughLogs(), new Date(2027, 2, 1));
		expect(built.ok).toBe(true);
		if (!built.ok) return;
		expect(built.data.reviews).toBe(FSRS_OPTIMIZER_MIN_REVIEWS);
		expect(built.data.words).toBe(40);
		expect(built.data.spanDays).toBeGreaterThanOrEqual(30);
		// Mỗi card 10 review → 9 tiền tố dài 2..10; tổng rating lặp = 40 × (2+…+10) = 2160.
		expect(built.data.lengths.length).toBe(360);
		expect(built.data.ratings.length).toBe(2160);
		expect(built.data.deltaTs.length).toBe(2160);
		expect(built.data.lengths.reduce((a, b) => a + b, 0)).toBe(2160);
		expect(built.data.lengths.every((length) => length >= 2 && length <= 10)).toBe(true);
		expect(built.data.lengths.filter((length) => length === 10)).toHaveLength(40);
		// Mỗi prefix item phải bắt đầu bằng delta_t = 0.
		let start = 0;
		for (const length of built.data.lengths) {
			expect(built.data.deltaTs[start]).toBe(0);
			start += length;
		}
		expect(FSRS_WEIGHT_COUNT).toBe(21);
	});

	it("bỏ log undone và log đơn lẻ; thiếu dữ liệu thì trả lý do cụ thể", () => {
		const logs = enoughLogs().map((item, index) =>
			index === 0 ? { ...item, undone: true } : item,
		);
		const built = buildFsrsTrainingSet(logs, new Date(2027, 2, 1));
		expect(built.ok).toBe(false);
		if (built.ok) return;
		expect(built.reviews).toBe(399);
		expect(built.reason).toContain("400");

		const singles = Array.from({ length: 500 }, (_, index) =>
			log(`single-${index}`, 0, BASE.getTime() + index * 1000),
		);
		const noPairs = buildFsrsTrainingSet(singles, new Date(2027, 2, 1));
		expect(noPairs.ok).toBe(false);
		if (!noPairs.ok) expect(noPairs.words).toBe(0);
	});

	it("bỏ log ở tương lai và log hỏng", () => {
		const logs = enoughLogs().map((item, index) =>
			index === 1 ? { ...item, reviewedAt: "not-a-date" } : item,
		);
		const built = buildFsrsTrainingSet(logs, new Date(2026, 10, 2));
		expect(built.ok).toBe(false);
		if (!built.ok) expect(built.reviews).toBeLessThan(400);
	});
});
