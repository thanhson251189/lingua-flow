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

describe("evaluateSpokenSentence — báo cáo shadowing", () => {
	it("tách completeness/pronunciation/fluency và liệt kê weak words", () => {
		const result = evaluateSpokenSentence(
			"We should breakfast together tomorrow",
			"we should breakfas tomorrow",
		);
		expect(result.score).toBe(80);
		expect(result.completeness).toBe(80);
		expect(result.pronunciation).toBe(74); // 3 từ đúng + 1 từ gần đúng (0.7)
		expect(result.fluency).toBe(100);
		expect(result.weakWords).toEqual(["together"]);
		expect(result.extraWords).toEqual([]);
		expect(result.paceLabel).toBeNull();
		expect(result.overall).toBe(82);
	});

	it("phạt từ nói thừa bằng fluency và liệt kê extraWords", () => {
		const result = evaluateSpokenSentence("hello world", "hello big world");
		expect(result.completeness).toBe(100);
		expect(result.fluency).toBe(67);
		expect(result.weakWords).toEqual([]);
		expect(result.extraWords).toEqual(["big"]);
	});

	it("đo tốc độ: 5 từ trong 2 giây ≈ 150 từ/phút → vừa, điểm tổng 100", () => {
		const result = evaluateSpokenSentence(
			"one two three four five",
			"one two three four five",
			70,
			{ durationMs: 2000 },
		);
		expect(result.wordsPerMinute).toBe(150);
		expect(result.paceLabel).toBe("vừa");
		expect(result.overall).toBe(100);
	});

	it("nói quá chậm bị đánh dấu chậm và hạ paceScore", () => {
		const result = evaluateSpokenSentence(
			"one two three four five",
			"one two three four five",
			70,
			{ durationMs: 10_000 },
		);
		expect(result.paceLabel).toBe("chậm");
		expect(result.overall).toBe(88);
	});

	it("câu rỗng / không nói được vẫn trả đủ trường mới", () => {
		const empty = evaluateSpokenSentence("", "");
		expect(empty.overall).toBe(100);
		expect(empty.paceLabel).toBeNull();
		const silent = evaluateSpokenSentence("Good morning", "");
		expect(silent.overall).toBe(0);
		expect(silent.weakWords).toEqual(["Good", "morning"]);
	});
});
