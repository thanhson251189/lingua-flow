import { describe, expect, it } from "vitest";
import {
	dictationNorm,
	dictationPositions,
	diffDictation,
	evaluateDictationFix,
	missingDictationWords,
} from "./dictation";

describe("diffDictation", () => {
	it("câu gõ đúng hoàn toàn: accuracy 1, isPerfect", () => {
		const result = diffDictation("She has a book.", "she has a book");
		expect(result.accuracy).toBe(1);
		expect(result.passed).toBe(true);
		expect(result.isPerfect).toBe(true);
		expect(result.totalWords).toBe(4);
		expect(result.expected.every((w) => w.status === "correct")).toBe(true);
	});

	it("bỏ qua hoa/thường, dấu câu, apostrophe (don't = dont)", () => {
		const result = diffDictation("Don't stop!", "dont stop");
		expect(result.isPerfect).toBe(true);
		expect(dictationNorm("Don’t")).toBe("dont");
	});

	it("thiếu từ → accuracy < 0.75, đánh dấu missing", () => {
		const result = diffDictation(
			"We should breakfast together tomorrow",
			"we should breakfas tomorrow",
		);
		expect(result.correctWords).toBe(3);
		expect(result.accuracy).toBeCloseTo(0.6);
		expect(result.passed).toBe(false);
		expect(missingDictationWords(result).map((w) => w.text)).toEqual(["breakfast", "together"]);
	});

	it("gõ thừa từ: vẫn tính accuracy theo từ mẫu nhưng không isPerfect", () => {
		const result = diffDictation("hello world", "hello big world");
		expect(result.correctWords).toBe(2);
		expect(result.accuracy).toBe(1);
		expect(result.passed).toBe(true);
		expect(result.isPerfect).toBe(false);
		expect(result.typed.filter((w) => w.status === "wrong").map((w) => w.text)).toEqual(["big"]);
	});

	it("giữ start của từ để tra hint EWA", () => {
		const result = diffDictation("She has a book.", "");
		const chars = result.expected.map((w) =>
			"She has a book.".slice(w.start, w.start + w.text.length),
		);
		expect(chars).toEqual(["She", "has", "a", "book"]);
	});
});

describe("evaluateDictationFix", () => {
	it("chỉ chấm các từ sai và chịu hoa/thường", () => {
		expect(evaluateDictationFix(["breakfast", "together"], ["Breakfast", "together"])).toEqual({
			allCorrect: true,
			results: [true, true],
		});
		expect(evaluateDictationFix(["breakfast"], ["breakfas"])).toEqual({
			allCorrect: false,
			results: [false],
		});
	});
});

describe("dictationPositions", () => {
	it("lấy tối đa 5 câu từ vị trí đang đọc và không vượt cuối sách", () => {
		expect(dictationPositions(10, 2)).toEqual([2, 3, 4, 5, 6]);
		expect(dictationPositions(4, 2)).toEqual([2, 3]);
		expect(dictationPositions(0, 0)).toEqual([]);
	});
});
