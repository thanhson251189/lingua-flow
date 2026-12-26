import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import {
	isDueForReview,
	isMasteredWord,
	migrateLegacyWord,
	normalizeSrsCardState,
	previewSrsGrades,
	reviewWordWithFsrs,
	selectDueWords,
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

describe("mastered", () => {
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
});

describe("isDueForReview & selectDueWords", () => {
	it("đến hạn khi nextReviewAt không ở tương lai", () => {
		expect(isDueForReview(word({ nextReviewAt: NOW.toISOString() }), NOW)).toBe(true);
		expect(isDueForReview(word({ nextReviewAt: "2026-12-18T08:00:00.000Z" }), NOW)).toBe(false);
	});

	it("ưu tiên due của FSRS khi đã migrate", () => {
		const { word: reviewed } = reviewWordWithFsrs(word(), 3, NOW);
		expect(isDueForReview(reviewed, NOW)).toBe(false);
		expect(isDueForReview(reviewed, new Date("2026-12-20T08:00:00.000Z"))).toBe(true);
	});

	it("từ đã thuộc vẫn được chọn khi đến hạn, cũ nhất trước", () => {
		const words = [
			word({ id: "a", nextReviewAt: "2026-12-15T00:00:00.000Z" }),
			word({ id: "b", nextReviewAt: "2026-12-25T00:00:00.000Z" }),
			word({ id: "c", masteryLevel: 3, nextReviewAt: "2026-12-10T00:00:00.000Z" }),
		];
		expect(selectDueWords(words, 20, NOW).map((item) => item.id)).toEqual(["c", "a"]);
	});
});

describe("reviewWordWithFsrs (Good/Again và dữ liệu cũ hỏng)", () => {
	it("Good/Again luôn tạo srs và field cũ hợp lệ", () => {
		const good = reviewWordWithFsrs(word(), 3, NOW).word;
		expect(good.intervalDays).toBe(3);
		expect(good.srs?.state).toBe(2);
		expect(good.nextReviewAt).toBe("2026-12-20T08:00:00.000Z");

		const again = reviewWordWithFsrs(good, 1, new Date("2026-12-20T08:00:00.000Z")).word;
		expect(again.intervalDays).toBe(1);
		expect(again.srs?.lapses).toBe(1);
	});

	it("không crash khi dữ liệu cũ thiếu hoặc hỏng easeFactor/intervalDays", () => {
		const broken = word({
			easeFactor: Number.NaN,
			intervalDays: Number.NaN,
			masteryLevel: Number.NaN,
		});
		const next = reviewWordWithFsrs(broken, 3, NOW).word;
		expect(Number.isFinite(next.easeFactor)).toBe(true);
		expect(next.intervalDays).toBeGreaterThanOrEqual(1);
		expect(Number.isNaN(new Date(next.nextReviewAt).getTime())).toBe(false);
	});

	it("từ mới: Again 1, Hard 2, Good 3, Easy 8 ngày; Good liên tiếp vẫn quay lại ôn", () => {
		expect(previewSrsGrades(word(), NOW).map((item) => item.intervalDays)).toEqual([1, 2, 3, 8]);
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

	it("truyền weights tường minh hoạt động độc lập và không đổi scheduler toàn cục", () => {
		const basePreview = previewSrsGrades(word(), NOW).map((item) => item.intervalDays);
		const customWeights = Array.from({ length: 21 }, (_, idx) => (idx === 2 ? 12 : 1));
		const customPreview = previewSrsGrades(word(), NOW, { weights: customWeights }).map(
			(item) => item.intervalDays,
		);
		expect(customPreview).not.toEqual(basePreview);

		const afterPreview = previewSrsGrades(word(), NOW).map((item) => item.intervalDays);
		expect(afterPreview).toEqual(basePreview);

		const customReview = reviewWordWithFsrs(word(), 3, NOW, { weights: customWeights });
		const defaultReview = reviewWordWithFsrs(word(), 3, NOW);
		expect(customReview.word.intervalDays).not.toBe(defaultReview.word.intervalDays);
	});
});
