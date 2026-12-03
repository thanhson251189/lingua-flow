import { describe, expect, it } from "vitest";
import { normalizeWord, splitRawTextToSentences, tokenizeSentence } from "./tokenizer";

describe("normalizeWord", () => {
	it("chuyển chữ thường và loại bỏ dấu câu hai đầu", () => {
		expect(normalizeWord('"Morning!"')).toBe("morning");
		expect(normalizeWord("  don’t, ")).toBe("don't");
		expect(normalizeWord("well-known.")).toBe("well-known");
	});
});

describe("tokenizeSentence", () => {
	it("giữ nguyên khoảng trắng, dấu câu và ghép chính xác thành câu gốc", () => {
		const input = `Wait — don't forget your well-known notebook!`;
		const tokens = tokenizeSentence(input);

		expect(tokens.map((t) => t.text).join("")).toBe(input);
		const words = tokens.filter((t) => t.isWord).map((t) => t.normalized);
		expect(words).toEqual(["wait", "don't", "forget", "your", "well-known", "notebook"]);
	});

	it("trả về mảng rỗng với chuỗi trống", () => {
		expect(tokenizeSentence("")).toEqual([]);
	});
});

describe("splitRawTextToSentences", () => {
	it("tách câu theo dấu kết câu và xuống dòng", () => {
		const raw = "First sentence. Second one! Is this third?\n\nNew paragraph here.";
		expect(splitRawTextToSentences(raw)).toEqual([
			"First sentence.",
			"Second one!",
			"Is this third?",
			"New paragraph here.",
		]);
	});
});
