import { describe, expect, it } from "vitest";
import type { Sentence } from "../../types/models";
import { computeShadowingDelayMs, getSentenceAudioRange } from "./listeningMode";

function makeSentence(id: string, original: string, audioStart?: number): Sentence {
	return { id, original, translation: "", audioStart };
}

describe("getSentenceAudioRange", () => {
	it("ưu tiên mốc audioStart từ playmap cho câu giữa và cuối", () => {
		const spoken = [
			{ index: 1, sentence: makeSentence("s1", "Hello there.", 1000) },
			{ index: 2, sentence: makeSentence("s2", "How are you?", 3200) },
		];
		expect(getSentenceAudioRange(spoken, 0, 10, [0, 0.5])).toEqual({
			startMs: 1000,
			endMs: 3200,
		});
		expect(getSentenceAudioRange(spoken, 1, 10, [0, 0.5])).toEqual({
			startMs: 3200,
			endMs: 10000,
		});
	});

	it("ước lượng theo tỉ lệ ký tự và thời lượng khi chưa có playmap", () => {
		const spoken = [
			{ index: 0, sentence: makeSentence("s1", "First.") },
			{ index: 1, sentence: makeSentence("s2", "Second.") },
		];
		expect(getSentenceAudioRange(spoken, 0, 20, [0, 0.4])).toEqual({
			startMs: 0,
			endMs: 8000,
		});
		expect(getSentenceAudioRange(spoken, 1, 20, [0, 0.4])).toEqual({
			startMs: 8000,
			endMs: 20000,
		});
	});

	it("trả endMs = null cho câu cuối khi chưa biết duration", () => {
		const spoken = [{ index: 0, sentence: makeSentence("s1", "Only one.", 500) }];
		expect(getSentenceAudioRange(spoken, 0, 0, [0])).toEqual({
			startMs: 500,
			endMs: null,
		});
	});
});

describe("computeShadowingDelayMs", () => {
	it("kẹp khoảng nghỉ trong [2000, 7000] ms theo độ dài câu và tốc độ", () => {
		expect(computeShadowingDelayMs("Hi.", 1)).toBe(2000);
		expect(computeShadowingDelayMs("A".repeat(300), 0.5)).toBe(7000);
		const normal = computeShadowingDelayMs("She walked slowly down the quiet street.", 1);
		const slow = computeShadowingDelayMs("She walked slowly down the quiet street.", 0.75);
		expect(normal).toBeGreaterThan(2000);
		expect(normal).toBeLessThan(7000);
		expect(slow).toBeGreaterThan(normal);
	});
});
