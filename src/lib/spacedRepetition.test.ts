import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import { isMasteredWord, previewSrsGrades, reviewWordWithFsrs } from "./fsrs";
import { isDueForReview, reviewWord, selectDueWords } from "./spacedRepetition";

const NOW = new Date("2026-12-17T08:00:00.000Z");

function word(overrides: Partial<SavedWord> = {}): SavedWord {
	return {
		id: "word-1",
		word: "government",
		normalizedWord: "government",
		translation: "chính phủ",
		ipa: "ˈɡʌvənmənt",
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
		expect(isDueForReview(word({ nextReviewAt: "2026-12-18T08:00:00.000Z" }), NOW)).toBe(false);
	});

	it("ưu tiên due của FSRS khi đã migrate", () => {
		const migrated = word();
		const { word: reviewed } = reviewWordWithFsrs(migrated, 3, NOW);
		expect(isDueForReview(reviewed, NOW)).toBe(false); // Good → 3 ngày nữa
		expect(isDueForReview(reviewed, new Date("2026-12-20T08:00:00.000Z"))).toBe(true);
	});
});

describe("selectDueWords — bỏ lọc mastery cũ", () => {
	it("từ đã thuộc vẫn được chọn khi đến hạn, cũ nhất trước", () => {
		const words = [
			word({ id: "a", nextReviewAt: "2026-12-15T00:00:00.000Z" }),
			word({ id: "b", nextReviewAt: "2026-12-25T00:00:00.000Z" }),
			word({ id: "c", masteryLevel: 3, nextReviewAt: "2026-12-10T00:00:00.000Z" }),
		];
		expect(selectDueWords(words, 20, NOW).map((item) => item.id)).toEqual(["c", "a"]);
	});
});

describe("reviewWord (tương thích boolean)", () => {
	it("nhớ → Good, quên → Again; luôn tạo srs và field cũ hợp lệ", () => {
		const good = reviewWord(word(), true, NOW);
		expect(good.intervalDays).toBe(3);
		expect(good.srs?.state).toBe(2);
		expect(good.nextReviewAt).toBe("2026-12-20T08:00:00.000Z");

		const again = reviewWord(good, false, new Date("2026-12-20T08:00:00.000Z"));
		expect(again.intervalDays).toBe(1);
		expect(again.srs?.lapses).toBe(1);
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

describe("preview + mastered", () => {
	it("từ mới: Again 1, Hard 2, Good 3, Easy 8 ngày", () => {
		expect(previewSrsGrades(word(), NOW).map((item) => item.intervalDays)).toEqual([1, 2, 3, 8]);
	});

	it("Good liên tiếp: 3 → 14 → 57 → 180 ngày rồi vẫn còn ôn (không bị khóa bởi mastery)", () => {
		let current = word();
		let when = NOW;
		const days: number[] = [];
		for (let i = 0; i < 4; i += 1) {
			const outcome = reviewWordWithFsrs(current, 3, when);
			current = outcome.word;
			when = new Date(outcome.word.nextReviewAt);
			days.push(outcome.word.intervalDays);
		}
		expect(days).toEqual([3, 14, 57, 180]);
		expect(isMasteredWord(current)).toBe(true);
		expect(isDueForReview(current, when)).toBe(true);
	});
});
