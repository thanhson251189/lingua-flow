import { describe, expect, it } from "vitest";
import { buildQuizQuestion, shuffle, type WordEntry } from "./wordBank";

/** Random giả lập cố định để test kết quả trộn ổn định. */
function seededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
		return state / 2_147_483_648;
	};
}

const BANK: WordEntry[] = [
	{ word: "apple", pos: "n", translation: "quả táo", ipa: "" },
	{ word: "banana", pos: "n", translation: "quả chuối", ipa: "" },
	{ word: "cherry", pos: "n", translation: "quả anh đào", ipa: "" },
	{ word: "grape", pos: "n", translation: "quả nho", ipa: "" },
	{ word: "lemon", pos: "n", translation: "quả chanh", ipa: "" },
];

describe("shuffle", () => {
	it("không sửa mảng gốc và giữ đủ phần tử", () => {
		const items = [1, 2, 3, 4, 5];
		const merged = shuffle(items, seededRandom(7));

		expect(items).toEqual([1, 2, 3, 4, 5]);
		expect([...merged].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
	});
});

describe("buildQuizQuestion", () => {
	it("trộn 4 đáp án (Fisher–Yates) và luôn có đáp án đúng", () => {
		const question = buildQuizQuestion(BANK, seededRandom(42));

		expect(question).not.toBeNull();
		expect(question?.options).toHaveLength(4);
		expect(question?.options).toContain(question?.correctTranslation);
		expect(new Set(question?.options).size).toBe(4);
	});
});
