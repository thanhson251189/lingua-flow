import { describe, expect, it } from "vitest";
import { evaluateSpokenSentence } from "./stt";

describe("evaluateSpokenSentence", () => {
	it("chấm 100% khi nói đúng câu mẫu (bỏ qua thẻ RichText, dấu câu và hoa thường)", () => {
		const result = evaluateSpokenSentence("<b>Hello</b>, I'm going home!", "hello im going home");
		expect(result.score).toBe(100);
		expect(result.passed).toBe(true);
		expect(result.words.every((item) => item.matched)).toBe(true);
	});

	it("đánh dấu đúng/sai từng từ và chấp nhận sai lệch 1 ký tự cho từ dài", () => {
		const result = evaluateSpokenSentence(
			"We should breakfast together tomorrow",
			"we should breakfas tomorrow",
		);
		expect(result.score).toBe(80);
		expect(result.passed).toBe(true);
		expect(result.words).toEqual([
			{ word: "We", matched: true },
			{ word: "should", matched: true },
			{ word: "breakfast", matched: true },
			{ word: "together", matched: false },
			{ word: "tomorrow", matched: true },
		]);
	});

	it("trả điểm 0 và passed = false khi không nói được từ nào khớp", () => {
		const result = evaluateSpokenSentence("Good morning everyone", "banana apple");
		expect(result.score).toBe(0);
		expect(result.passed).toBe(false);
		expect(result.words.every((item) => !item.matched)).toBe(true);
	});
});
