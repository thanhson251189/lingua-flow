import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import { selectTutorFocusWords } from "./tutorEvidence";

const NOW = new Date("2026-12-18T10:00:00.000Z");

function word(normalizedWord: string, due: string, extra: Partial<SavedWord> = {}): SavedWord {
	return {
		id: normalizedWord,
		word: normalizedWord,
		normalizedWord,
		translation: "nghĩa",
		ipa: "",
		partOfSpeech: "noun",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: due,
		intervalDays: 0,
		easeFactor: 2.5,
		createdAt: "2026-12-01T00:00:00.000Z",
		srs: {
			due,
			stability: 1,
			difficulty: 5,
			elapsedDays: 0,
			scheduledDays: 1,
			learningSteps: 0,
			reps: 1,
			lapses: 0,
			state: 2,
			lastReview: "2026-12-17T00:00:00.000Z",
		},
		...extra,
	};
}

describe("selectTutorFocusWords", () => {
	it("chọn từ đến hạn cũ nhất trước, giới hạn số lượng", () => {
		const dueLater = word("later", "2026-12-20T00:00:00.000Z");
		const overdueMost = word("oldest", "2026-12-15T00:00:00.000Z");
		const overdueLess = word("newer", "2026-12-17T00:00:00.000Z");
		const result = selectTutorFocusWords([dueLater, overdueLess, overdueMost], {}, NOW, 2);
		expect(result.map((item) => item.normalizedWord)).toEqual(["oldest", "newer"]);
		expect(result[0]).toEqual({ word: "oldest", normalizedWord: "oldest", translation: "nghĩa" });
	});

	it("bỏ từ đã biết/bỏ qua và từ chưa đến hạn", () => {
		const words = [
			word("known", "2026-12-15T00:00:00.000Z"),
			word("ignored", "2026-12-15T00:00:00.000Z"),
			word("future", "2026-12-20T00:00:00.000Z"),
			word("due", "2026-12-18T00:00:00.000Z"),
		];
		const states = {
			known: { state: "known" as const, updatedAt: "2026-12-17T00:00:00.000Z" },
			ignored: { state: "ignored" as const, updatedAt: "2026-12-17T00:00:00.000Z" },
		};
		expect(selectTutorFocusWords(words, states, NOW).map((item) => item.normalizedWord)).toEqual([
			"due",
		]);
	});

	it("trả mảng rỗng khi limit 0 hoặc không có từ đến hạn", () => {
		expect(selectTutorFocusWords([word("future", "2026-12-20T00:00:00.000Z")], {}, NOW)).toEqual(
			[],
		);
		expect(selectTutorFocusWords([word("due", "2026-12-18T00:00:00.000Z")], {}, NOW, 0)).toEqual(
			[],
		);
	});
});
