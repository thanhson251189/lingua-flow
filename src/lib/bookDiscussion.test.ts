import { describe, expect, it } from "vitest";
import type { Book, SavedWord } from "../types/models";
import { buildBookDiscussionDialogue, selectBookDiscussionWords } from "./bookDiscussion";

const SAMPLE_BOOK: Book = {
	id: "b1",
	title: "The Little Prince",
	author: "Antoine de Saint-Exupéry",
	description: "A philosophical tale about friendship.",
	level: "B1",
	sourceLang: "en",
	targetLang: "vi",
	coverAccent: "amber",
	chapters: [
		{
			id: "c1",
			title: "Chapter 1",
			orderIndex: 0,
			sentences: [
				{
					id: "s1",
					original: "What is essential is invisible to the eye.",
					translation: "Điều cốt lõi thì mắt thường không nhìn thấy.",
				},
			],
		},
	],
	createdAt: "2026-01-01T00:00:00.000Z",
};

function saved(word: string, translation: string, bookId?: string): SavedWord {
	return {
		id: `id-${word}`,
		word,
		normalizedWord: word.toLowerCase(),
		translation,
		ipa: "",
		partOfSpeech: "adj",
		contextSentence: "",
		bookId,
		masteryLevel: 1,
		nextReviewAt: "2026-01-01T00:00:00.000Z",
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: "2026-01-01T00:00:00.000Z",
	};
}

describe("buildBookDiscussionDialogue", () => {
	it("sinh đủ 3 nhiệm vụ thảo luận gắn tên sách và cấp độ", () => {
		const dialogue = buildBookDiscussionDialogue(SAMPLE_BOOK);
		expect(dialogue.title).toContain("The Little Prince");
		expect(dialogue.tasks.length).toBe(3);
		expect(dialogue.tasks.every((task) => task.includes("The Little Prince"))).toBe(true);
		expect(dialogue.level).toBe("B1");
	});

	it("lồng tối đa 5 từ gợi ý không trùng vào mô tả và nhiệm vụ 3", () => {
		const dialogue = buildBookDiscussionDialogue(SAMPLE_BOOK, {
			bookWords: ["essential", "Essential", "tame", "fox", "rose", "planet", "extra"],
		});
		expect(dialogue.description).toContain("essential, tame, fox, rose, planet");
		expect(dialogue.description).not.toContain("extra");
		expect(dialogue.tasks[2]).toContain("essential, tame, fox, rose, planet");
	});
});

describe("selectBookDiscussionWords", () => {
	it("ưu tiên từ lưu từ chính sách trước, sau đó mới bổ sung từ xuất hiện trong chương", () => {
		const words = [
			saved("invisible", "vô hình"),
			saved("tame", "thuần hóa", "b1"),
			saved("unrelated", "không liên quan", "other"),
			saved("essential", "cốt lõi"),
		];
		const picked = selectBookDiscussionWords(SAMPLE_BOOK, words, 3);
		expect(picked.words).toEqual(["tame", "invisible", "essential"]);
		expect(picked.focusWords.map((w) => w.normalizedWord)).toEqual([
			"tame",
			"invisible",
			"essential",
		]);
	});
});
