import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	applyWritingSuggestion,
	HARPER_WASM_URL,
	toWritingIssues,
	type WritingIssue,
} from "./writingCheck";

function fakeLint(
	kind: string,
	start: number,
	end: number,
	problem: string,
	message: string,
	suggestions: Array<{ text: string; kind: number }>,
) {
	return {
		span: () => ({ start, end }),
		get_problem_text: () => problem,
		message: () => message,
		lint_kind: () => kind,
		suggestions: () =>
			suggestions.map((item) => ({
				get_replacement_text: () => item.text,
				kind: () => item.kind,
			})),
	};
}

describe("toWritingIssues", () => {
	it("lọc nhóm lỗi cơ học, sắp theo vị trí và giới hạn 5", () => {
		const lints = [
			fakeLint("Style", 0, 1, "x", "style", []),
			fakeLint("Agreement", 15, 18, "has", "agreement", [{ text: "have", kind: 0 }]),
			fakeLint("Spelling", 2, 4, "wrld", "spelling", [{ text: "world", kind: 0 }]),
			fakeLint("Punctuation", 8, 9, ".", "period", [{ text: ".", kind: 0 }]),
			fakeLint("Typo", 20, 21, "a", "typo", [{ text: "an", kind: 0 }]),
			fakeLint("WordOrder", 22, 23, "b", "order", []),
			fakeLint("Grammar", 25, 26, "c", "grammar", []),
		];
		const issues = toWritingIssues(lints);
		expect(issues.map((item) => item.kind)).toEqual([
			"Spelling",
			"Punctuation",
			"Agreement",
			"Typo",
			"WordOrder",
		]);
		expect(issues[2]).toEqual({
			start: 15,
			end: 18,
			original: "has",
			message: "agreement",
			kind: "Agreement",
			suggestions: [{ label: "have", kind: "replace" }],
		});
	});
});

describe("applyWritingSuggestion", () => {
	const base: WritingIssue = {
		start: 5,
		end: 8,
		original: "bad",
		message: "x",
		kind: "Spelling",
		suggestions: [],
	};
	it("replace/remove/insert đúng span", () => {
		expect(applyWritingSuggestion("This bad text", base, { label: "good", kind: "replace" })).toBe(
			"This good text",
		);
		expect(applyWritingSuggestion("This bad text", base, { label: "", kind: "remove" })).toBe(
			"This  text",
		);
		expect(applyWritingSuggestion("This bad text", base, { label: " very", kind: "insert" })).toBe(
			"This bad very text",
		);
	});
	it("span theo code point: emoji trước lỗi không làm lệch vị trí thay", () => {
		expect(
			applyWritingSuggestion(
				"😀 I has a pen.",
				{ start: 4, end: 7 },
				{ label: "have", kind: "replace" },
			),
		).toBe("😀 I have a pen.");
	});

	it("span hỏng thì giữ nguyên text", () => {
		expect(
			applyWritingSuggestion("abc", { start: 5, end: 8 }, { label: "x", kind: "replace" }),
		).toBe("abc");
		expect(
			applyWritingSuggestion("abc", { start: 2, end: 1 }, { label: "x", kind: "replace" }),
		).toBe("abc");
	});
});

describe("HARPER_WASM_URL", () => {
	it("trỏ đúng file WASM theo version harper.js khai báo trong package.json", () => {
		const pkg = JSON.parse(
			readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
		) as { dependencies?: Record<string, string> };
		const expectedVersion = (pkg.dependencies?.["harper.js"] ?? "").replace(/^[~^]/, "").trim();
		expect(expectedVersion.length).toBeGreaterThan(0);
		expect(HARPER_WASM_URL).toBe(
			`https://cdn.jsdelivr.net/npm/harper.js@${expectedVersion}/dist/harper_wasm_bg.wasm`,
		);
	});
});
