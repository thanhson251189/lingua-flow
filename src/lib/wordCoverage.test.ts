import { describe, expect, it } from "vitest";
import type { Chapter, SavedWord } from "../types/models";
import { computeWordCoverage, coverageDifficultyLabel } from "./wordCoverage";
import type { WordStatesMap } from "./wordStates";

const sentence = {
	id: "s1",
	original: "She was running and studies hard. They studied the book.",
	translation: "",
	words: [
		{ word: "be", partOfSpeech: "verb", translation: "là", ipa: "", textStart: 4 },
		{ word: "run", partOfSpeech: "verb", translation: "chạy", ipa: "", textStart: 8 },
		{ word: "study", partOfSpeech: "verb", translation: "học", ipa: "", textStart: 20 },
		{ word: "hard", partOfSpeech: "adverb", translation: "chăm chỉ", ipa: "", textStart: 28 },
	],
};

const chapters: Chapter[] = [
	{
		id: "c1",
		orderIndex: 0,
		title: "",
		sentences: [sentence, { id: "s2", original: "A heading", translation: "", isHeading: true }],
	},
];

function savedWord(normalizedWord: string, masteryLevel: number): SavedWord {
	return {
		id: normalizedWord,
		word: normalizedWord,
		normalizedWord,
		translation: "nghĩa",
		ipa: "",
		partOfSpeech: "",
		contextSentence: "",
		masteryLevel,
		nextReviewAt: new Date(0).toISOString(),
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: new Date(0).toISOString(),
	};
}

describe("computeWordCoverage", () => {
	it("dùng lemma hint của EWA: was→be, running→run, studies→study", () => {
		const states: WordStatesMap = {
			be: { state: "known", updatedAt: "2026-01-01T00:00:00.000Z" },
			run: { state: "known", updatedAt: "2026-01-01T00:00:00.000Z" },
			and: { state: "known", updatedAt: "2026-01-01T00:00:00.000Z" },
		};
		const saved = [savedWord("study", 0), savedWord("hard", 3)];
		const result = computeWordCoverage(chapters, states, saved);
		// 10 token (bỏ câu heading): she, was, running, and, studies, hard, they, studied, the, book
		expect(result.totalTokens).toBe(10);
		expect(result.knownTokens).toBe(4); // was, running, and, hard
		expect(result.coverage).toBe(40);
		expect(result.knownWords).toBe(4);
		// "study" (từ hint studies) và "studied" (không hint, khớp nhờ lemma) đều là learning.
		expect(result.learningWords).toBe(2);
		expect(result.newWords).toBe(4); // she, they, the, book
		expect(result.newWordKeys).toEqual(expect.arrayContaining(["she", "they", "the", "book"]));
		expect(result.newWordKeys).not.toContain("study");
	});

	it("sổ từ đã lưu dạng surface vẫn khớp với lemma hint (was ↔ be)", () => {
		const states: WordStatesMap = {};
		const saved = [savedWord("was", 3)];
		const result = computeWordCoverage(chapters, states, saved);
		expect(result.knownWords).toBeGreaterThanOrEqual(1);
		// was (be) + running (run) + studies (study) khớp lemma của 'was'? Chỉ 'was' là trực tiếp.
		expect(result.knownTokens).toBe(1);
	});

	it("trả 0 an toàn với sách rỗng và gắn nhãn đúng ngưỡng", () => {
		const empty = computeWordCoverage([], {}, []);
		expect(empty.coverage).toBe(0);
		expect(empty.totalTokens).toBe(0);
		expect(coverageDifficultyLabel({ ...empty, coverage: 96 })).toBe("Dễ");
		expect(coverageDifficultyLabel({ ...empty, coverage: 86 })).toBe("Vừa sức");
		expect(coverageDifficultyLabel({ ...empty, coverage: 70 })).toBe("Khó");
	});
});
