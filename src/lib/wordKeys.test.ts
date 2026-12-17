import { describe, expect, it } from "vitest";
import type { Sentence } from "../types/models";
import { canonicalWordKey, hintLemmaAt, wordKeysForToken } from "./wordKeys";

const sentence: Sentence = {
	id: "s1",
	original: "She was running.",
	translation: "",
	words: [{ word: "be", partOfSpeech: "verb", translation: "là", ipa: "", textStart: 4 }],
};

describe("wordKeysForToken", () => {
	it("ưu tiên lemma hint của EWA rồi mới tới surface và lemma suy ra", () => {
		expect(hintLemmaAt(sentence, 4)).toBe("be");
		expect(hintLemmaAt(sentence, 0)).toBeNull();
		expect(canonicalWordKey(sentence, 4, "was")).toBe("be");
		expect(canonicalWordKey(sentence, 8, "running")).toBe("running");
		expect(wordKeysForToken(sentence, 4, "was")).toEqual(expect.arrayContaining(["be", "was"]));
	});
});
