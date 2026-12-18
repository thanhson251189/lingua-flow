import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import { findLeechWords, forecastReviewLoad, isDifficultWord } from "./fsrsPlan";

const NOW = new Date(2026, 11, 18, 12, 0, 0);

function word(id: string, due: Date | string, lapses = 0): SavedWord {
	const dueIso = typeof due === "string" ? due : due.toISOString();
	return {
		id,
		word: id,
		normalizedWord: id,
		translation: "nghĩa",
		ipa: "",
		partOfSpeech: "noun",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: dueIso,
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: "2026-12-01T00:00:00.000Z",
		srs: {
			due: dueIso,
			stability: 1,
			difficulty: 5,
			elapsedDays: 1,
			scheduledDays: 1,
			learningSteps: 0,
			reps: 2,
			lapses,
			state: 2,
			lastReview: "2026-12-17T00:00:00.000Z",
		},
	};
}

describe("forecastReviewLoad", () => {
	it("dồn quá hạn/hôm nay vào cột đầu và đếm đúng cửa sổ 7 ngày", () => {
		const words = [
			word("overdue", new Date(2026, 11, 17, 8)),
			word("laterToday", new Date(2026, 11, 18, 20)),
			word("tomorrow", new Date(2026, 11, 19, 9)),
			word("day3", new Date(2026, 11, 21, 9)),
			word("outside", new Date(2026, 11, 25, 9)),
			word("bad", "not-a-date"),
		];
		const result = forecastReviewLoad(words, NOW, 7);
		expect(result).toHaveLength(7);
		expect(result.map((day) => day.count)).toEqual([2, 1, 0, 1, 0, 0, 0]);
		expect(result[0]?.dayKey).toBe("2026-12-18");
		expect(result[1]?.dayKey).toBe("2026-12-19");
	});

	it("days=0 trả rỗng; days=1 chỉ có hôm nay", () => {
		const words = [word("a", new Date(2026, 11, 18, 20)), word("b", new Date(2026, 11, 19, 8))];
		expect(forecastReviewLoad(words, NOW, 0)).toEqual([]);
		expect(forecastReviewLoad(words, NOW, 1).map((day) => day.count)).toEqual([1]);
	});
});

describe("từ khó (leech)", () => {
	it("lọc theo ngưỡng, sắp giảm dần và không tự sửa dữ liệu", () => {
		const words = [word("ok", NOW, 1), word("hard", NOW, 6), word("harder", NOW, 8)];
		const before = JSON.stringify(words);
		expect(findLeechWords(words).map((item) => item.normalizedWord)).toEqual(["harder", "hard"]);
		expect(findLeechWords(words, 7).map((item) => item.normalizedWord)).toEqual(["harder"]);
		expect(isDifficultWord(words[1] as SavedWord)).toBe(true);
		expect(isDifficultWord(words[0] as SavedWord)).toBe(false);
		expect(JSON.stringify(words)).toBe(before);
	});
});
