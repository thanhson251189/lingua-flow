import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import { isDueForReview, reviewWord, selectDueWords } from "./spacedRepetition";

const NOW = new Date("2026-12-04T21:00:00+07:00");

function word(overrides: Partial<SavedWord> = {}): SavedWord {
	return {
		id: "word-1",
		word: "government",
		normalizedWord: "government",
		translation: "chính phủ",
		ipa: "ˈɡʌvəmənt",
		partOfSpeech: "noun",
		contextSentence: "The government is called Big Brother.",
		masteryLevel: 0,
		nextReviewAt: NOW.toISOString(),
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: NOW.toISOString(),
		...overrides,
	};
}

describe("isDueForReview", () => {
	it("đến hạn khi nextReviewAt không ở tương lai", () => {
		expect(isDueForReview(word({ nextReviewAt: NOW.toISOString() }), NOW)).toBe(true);
		expect(isDueForReview(word({ nextReviewAt: "2026-12-05T21:00:00+07:00" }), NOW)).toBe(false);
	});
});

describe("selectDueWords", () => {
	it("chỉ lấy từ chưa thuộc và đã đến hạn, cũ nhất trước", () => {
		const words = [
			word({ id: "a", nextReviewAt: "2026-12-01T00:00:00+07:00" }),
			word({ id: "b", nextReviewAt: "2026-12-10T00:00:00+07:00" }),
			word({ id: "c", masteryLevel: 3, nextReviewAt: "2026-12-01T00:00:00+07:00" }),
		];
		const due = selectDueWords(words, 20, NOW);
		expect(due.map((item) => item.id)).toEqual(["a"]);
	});
});

describe("reviewWord", () => {
	it("nhớ: tăng interval theo ease và tăng mastery", () => {
		const next = reviewWord(word(), true, NOW);
		expect(next.intervalDays).toBe(3);
		expect(next.masteryLevel).toBe(1);
		expect(next.easeFactor).toBe(2.6);
	});

	it("quên: ôn lại sau 1 ngày và giảm mastery/ease", () => {
		const next = reviewWord(word({ masteryLevel: 1, intervalDays: 5 }), false, NOW);
		expect(next.intervalDays).toBe(1);
		expect(next.masteryLevel).toBe(0);
		expect(next.easeFactor).toBeCloseTo(2.3, 2);
	});

	it("không crash khi dữ liệu cũ thiếu hoặc hỏng easeFactor/intervalDays", () => {
		const broken = word({
			easeFactor: Number.NaN,
			intervalDays: Number.NaN,
			masteryLevel: Number.NaN,
		});
		const next = reviewWord(broken, true, NOW);
		expect(Number.isFinite(next.easeFactor)).toBe(true);
		expect(next.intervalDays).toBeGreaterThanOrEqual(1);
		expect(Number.isNaN(new Date(next.nextReviewAt).getTime())).toBe(false);
	});
});
