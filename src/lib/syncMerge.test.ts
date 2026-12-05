import { describe, expect, it } from "vitest";
import type { ReadingProgress, SavedWord } from "../types/models";
import { mergeProgress, mergeWordLists } from "./syncMerge";

function makeWord(
	normalizedWord: string,
	createdAt: string,
	overrides: Partial<SavedWord> = {},
): SavedWord {
	return {
		id: `word-${normalizedWord}`,
		word: normalizedWord,
		normalizedWord,
		translation: `nghĩa ${normalizedWord}`,
		ipa: "",
		partOfSpeech: "",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: createdAt,
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt,
		...overrides,
	};
}

function makeProgress(bookId: string, percent: number, updatedAt: string): ReadingProgress {
	return { bookId, chapterId: "", sentenceIndex: 0, percent, updatedAt };
}

describe("mergeWordLists", () => {
	it("hợp nhất từ cục bộ và cloud theo normalizedWord", () => {
		const local = [makeWord("apple", "2026-01-01T00:00:00.000Z")];
		const cloudWord = {
			...makeWord("apple", "2026-01-02T00:00:00.000Z"),
			translation: "quả táo (cloud)",
		};
		const merged = mergeWordLists(local, [
			cloudWord,
			makeWord("banana", "2026-01-01T00:00:00.000Z"),
		]);

		expect(merged).toHaveLength(2);
		expect(merged.find((word) => word.normalizedWord === "apple")?.translation).toBe(
			"quả táo (cloud)",
		);
	});

	it("giữ bản có lịch ôn SRS xa hơn khi trùng từ (không mất tiến độ học offline)", () => {
		const local = [
			makeWord("apple", "2026-01-01T00:00:00.000Z", {
				translation: "táo (local)",
				masteryLevel: 4,
				intervalDays: 30,
				nextReviewAt: "2026-03-01T00:00:00.000Z",
			}),
		];
		const cloud = [
			makeWord("apple", "2026-01-05T00:00:00.000Z", {
				translation: "táo (cloud)",
				masteryLevel: 1,
				intervalDays: 2,
				nextReviewAt: "2026-01-10T00:00:00.000Z",
			}),
		];

		const [merged] = mergeWordLists(local, cloud);
		expect(merged?.translation).toBe("táo (local)");
	});

	it("hòa nextReviewAt thì so masteryLevel rồi intervalDays", () => {
		const local = [
			makeWord("apple", "2026-01-01T00:00:00.000Z", {
				masteryLevel: 2,
				intervalDays: 10,
				nextReviewAt: "2026-02-01T00:00:00.000Z",
				translation: "táo (local)",
			}),
		];
		const cloud = [
			makeWord("apple", "2026-01-02T00:00:00.000Z", {
				masteryLevel: 3,
				intervalDays: 1,
				nextReviewAt: "2026-02-01T00:00:00.000Z",
				translation: "táo (cloud)",
			}),
		];

		expect(mergeWordLists(local, cloud)[0]?.translation).toBe("táo (cloud)");
	});

	it("sắp xếp từ mới tạo lên trước", () => {
		const merged = mergeWordLists(
			[makeWord("old", "2026-01-01T00:00:00.000Z")],
			[makeWord("new", "2026-02-01T00:00:00.000Z")],
		);
		expect(merged.map((word) => word.normalizedWord)).toEqual(["new", "old"]);
	});
});

describe("mergeProgress", () => {
	it("giữ tiến độ có updatedAt mới hơn cho từng sách", () => {
		const local = {
			bookA: makeProgress("bookA", 10, "2026-01-01T00:00:00.000Z"),
			bookB: makeProgress("bookB", 20, "2026-03-01T00:00:00.000Z"),
		};
		const cloud = {
			bookA: makeProgress("bookA", 90, "2026-02-01T00:00:00.000Z"),
			bookB: makeProgress("bookB", 30, "2026-01-15T00:00:00.000Z"),
		};

		const merged = mergeProgress(local, cloud);
		expect(merged.bookA?.percent).toBe(90);
		expect(merged.bookB?.percent).toBe(20);
	});

	it("so sánh updatedAt bằng getTime thay vì so chuỗi (Z vs +offset)", () => {
		// Bản cloud trông "mới hơn" khi so chuỗi (15 > 10) nhưng thực tế cũ hơn theo thời gian.
		const local = { bookA: makeProgress("bookA", 80, "2026-01-05T10:00:00.000Z") };
		const cloud = { bookA: makeProgress("bookA", 20, "2026-01-05T15:00:00+09:00") };

		expect(mergeProgress(local, cloud).bookA?.percent).toBe(80);
	});
});
