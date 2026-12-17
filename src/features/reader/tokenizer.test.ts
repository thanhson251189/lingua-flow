import { describe, expect, it } from "vitest";
import {
	groupTokensForLineBreaks,
	normalizeWord,
	splitRawTextToSentences,
	tokenizeSentence,
} from "./tokenizer";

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

describe("groupTokensForLineBreaks", () => {
	it("giữ dấu phẩy/chấm bám từ đứng trước để không rớt đầu dòng", () => {
		const input = "Winston Smith is a small, tired man of thirty-nine.";
		const groups = groupTokensForLineBreaks(tokenizeSentence(input));
		const rendered = groups.map((group) => group.map((token) => token.text).join(""));

		expect(rendered.join("")).toBe(input);
		expect(rendered).toContain("small,");
		expect(rendered).toContain("thirty-nine.");
		expect(rendered.some((group) => group.startsWith(","))).toBe(false);
	});

	it("gom dấu mở/đóng ngoặc kép cùng từ, vẫn giữ nguyên văn bản gốc", () => {
		const input = 'He said, "Hello," she said.';
		const groups = groupTokensForLineBreaks(tokenizeSentence(input));
		const rendered = groups.map((group) => group.map((token) => token.text).join(""));

		expect(rendered.join("")).toBe(input);
		expect(rendered).toContain('"Hello,"');
		expect(rendered).toContain("said.");
	});

	it("gom ngoặc đơn và giữ các khoảng trắng làm chỗ ngắt dòng", () => {
		const input = "A word (note) next.";
		const groups = groupTokensForLineBreaks(tokenizeSentence(input));
		const rendered = groups.map((group) => group.map((token) => token.text).join(""));

		expect(rendered.join("")).toBe(input);
		expect(rendered).toContain("(note)");
		expect(rendered.filter((group) => group.trim() === "")).toHaveLength(3);
	});
});
