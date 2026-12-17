import { describe, expect, it } from "vitest";
import { expandWordForms, lemmatizeCandidates } from "./lemma";

describe("lemmatizeCandidates", () => {
	it("khiển khai bất quy tắc thường gặp", () => {
		expect(lemmatizeCandidates("went")).toContain("go");
		expect(lemmatizeCandidates("children")).toContain("child");
		expect(lemmatizeCandidates("better")).toContain("good");
		expect(lemmatizeCandidates("said")).toContain("say");
		expect(lemmatizeCandidates("was")).toContain("be");
	});

	it("xử lý quy tắc hậu tố: -ies, -ing, -ed, -er/-est, -es", () => {
		expect(lemmatizeCandidates("studies")).toContain("study");
		expect(lemmatizeCandidates("running")).toContain("run");
		expect(lemmatizeCandidates("making")).toContain("make");
		expect(lemmatizeCandidates("stopped")).toContain("stop");
		expect(lemmatizeCandidates("boxes")).toContain("box");
		expect(lemmatizeCandidates("watches")).toContain("watch");
		expect(lemmatizeCandidates("bigger")).toContain("big");
		expect(lemmatizeCandidates("heavier")).toContain("heavy");
	});

	it("co contraction và sở hữu cách", () => {
		expect(lemmatizeCandidates("don't")).toContain("do");
		expect(lemmatizeCandidates("student's")).toContain("student");
	});

	it("không trả lại chính từ gốc và chịu được đầu vào rỗng/ký tự lạ", () => {
		expect(lemmatizeCandidates("go")).not.toContain("go");
		expect(lemmatizeCandidates("")).toEqual([]);
		expect(lemmatizeCandidates("   ... ")).toEqual([]);
		expect(lemmatizeCandidates("123")).toEqual([]);
	});

	it("expandWordForms giữ nguyên từ gốc ở vị trí đầu", () => {
		expect(expandWordForms("Studies")).toEqual(["studies", ...lemmatizeCandidates("studies")]);
	});
});
