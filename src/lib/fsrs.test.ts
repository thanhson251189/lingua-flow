import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import {
	getWordRetrievability,
	isMasteredWord,
	migrateLegacyWord,
	normalizeSrsCardState,
	previewSrsGrades,
	reviewWordWithFsrs,
	setWordMastered,
} from "./fsrs";

const NOW = new Date("2026-12-17T08:00:00.000Z");

function word(overrides: Partial<SavedWord> = {}): SavedWord {
	return {
		id: "word-1",
		word: "study",
		normalizedWord: "study",
		translation: "học",
		ipa: "",
		partOfSpeech: "verb",
		contextSentence: "I study English.",
		masteryLevel: 0,
		nextReviewAt: NOW.toISOString(),
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: NOW.toISOString(),
		...overrides,
	};
}

describe("normalizeSrsCardState", () => {
	it("nhận card hợp lệ và từ chối giá trị hỏng", () => {
		const state = migrateLegacyWord(word(), NOW).srs;
		expect(state).toBeTruthy();
		expect(normalizeSrsCardState(state)).toEqual(state);
		expect(normalizeSrsCardState({ ...state, state: 9 })).toBeNull();
		expect(normalizeSrsCardState({ ...state, due: "bad" })).toBeNull();
		expect(normalizeSrsCardState(null)).toBeNull();
	});
});

describe("migrateLegacyWord", () => {
	it("mastery 0 → New, giữ nguyên due", () => {
		const migrated = migrateLegacyWord(word({ masteryLevel: 0 }), NOW);
		expect(migrated.srs?.state).toBe(0);
		expect(migrated.srs?.stability).toBe(0);
		expect(migrated.srs?.due).toBe(NOW.toISOString());
		expect(migrated.srsSchema).toBe(1);
	});

	it("mastery 2 → Review, stability = interval, difficulty suy từ ease", () => {
		const migrated = migrateLegacyWord(
			word({
				masteryLevel: 2,
				intervalDays: 5,
				easeFactor: 2.5,
				nextReviewAt: "2026-12-20T08:00:00.000Z",
			}),
			NOW,
		);
		expect(migrated.srs?.state).toBe(2);
		expect(migrated.srs?.stability).toBe(5);
		expect(migrated.srs?.difficulty).toBeCloseTo(3.647, 2);
		expect(migrated.srs?.due).toBe("2026-12-20T08:00:00.000Z");
		expect(migrated.srs?.lastReview).toBe("2026-12-15T08:00:00.000Z");
		expect(migrated.srs?.reps).toBe(2);
	});

	it("mastery 3 vẫn là 'đã thuộc' sau migration (stability ≥ 21)", () => {
		const migrated = migrateLegacyWord(
			word({ masteryLevel: 3, intervalDays: 22, easeFactor: 2.8 }),
			NOW,
		);
		expect(migrated.srs?.stability).toBeGreaterThanOrEqual(21);
		expect(isMasteredWord(migrated)).toBe(true);
	});

	it("idempotent: từ đã có srs không bị đổi", () => {
		const once = migrateLegacyWord(word({ masteryLevel: 1 }), NOW);
		const twice = migrateLegacyWord(once, new Date("2027-01-01T00:00:00.000Z"));
		expect(twice).toBe(once);
	});
});

describe("reviewWordWithFsrs + log", () => {
	it("Good từ thẻ mới: due 3 ngày, nâng stability, log đủ trường", () => {
		const outcome = reviewWordWithFsrs(word(), 3, NOW, {
			mode: "flashcard",
			durationMs: 1234,
		});
		expect(outcome.word.intervalDays).toBe(3);
		expect(outcome.word.srs?.state).toBe(2);
		expect(outcome.word.srs?.stability).toBeGreaterThan(0);
		expect(outcome.log.rating).toBe(3);
		expect(outcome.log.stateBefore).toBe(0);
		expect(outcome.log.wordKey).toBe("study");
		expect(outcome.log.mode).toBe("flashcard");
		expect(outcome.log.durationMs).toBe(1234);
		expect(outcome.log.early).toBe(false);
		expect(Date.parse(outcome.log.dueAfter)).toBe(Date.parse(outcome.word.nextReviewAt));
		expect(outcome.log.stabilityAfter).toBeCloseTo(outcome.word.srs?.stability ?? 0, 5);
	});

	it("Again trên thẻ đã đến hạn: early đúng, lapses tăng", () => {
		const reviewed = reviewWordWithFsrs(word(), 3, NOW).word;
		const early = new Date("2026-12-19T08:00:00.000Z");
		const outcome = reviewWordWithFsrs(reviewed, 1, early, { mode: "cloze", source: "auto" });
		expect(outcome.log.early).toBe(true);
		expect(outcome.log.source).toBe("auto");
		expect(outcome.word.srs?.lapses).toBe(1);
	});

	it("bốn mức cho bốn lịch khác nhau", () => {
		const dueDays = previewSrsGrades(word(), NOW).map((item) => item.intervalDays);
		expect(new Set(dueDays).size).toBeGreaterThan(1);
	});
});

describe("mastered + retrievability", () => {
	it("đánh dấu thủ công đã thuộc rồi bỏ đánh dấu", () => {
		const mastered = setWordMastered(word(), true, NOW);
		expect(isMasteredWord(mastered)).toBe(true);
		expect(new Date(mastered.srs?.due ?? "").getTime()).toBeGreaterThanOrEqual(
			NOW.getTime() + 21 * 86_400_000,
		);
		const unmastered = setWordMastered(mastered, false, NOW);
		expect(isMasteredWord(unmastered)).toBe(false);
		// Bỏ đánh dấu thì từ phải quay lại hàng đợi ôn ngay, không giữ lịch hẹn 21 ngày cũ.
		expect(new Date(unmastered.srs?.due ?? "").getTime()).toBeLessThanOrEqual(NOW.getTime());
		expect(new Date(unmastered.nextReviewAt).getTime()).toBeLessThanOrEqual(NOW.getTime());
	});

	it("getWordRetrievability: null cho thẻ mới, trong 0..1 sau khi ôn", () => {
		expect(getWordRetrievability(word(), NOW)).toBeNull();
		const reviewed = reviewWordWithFsrs(word(), 3, NOW).word;
		const value = getWordRetrievability(reviewed, NOW);
		expect(value).not.toBeNull();
		expect(value ?? -1).toBeGreaterThanOrEqual(0);
		expect(value ?? 2).toBeLessThanOrEqual(1);
	});
});
