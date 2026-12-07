import { describe, expect, it } from "vitest";
import { createSavedWord } from "./text";
import {
	buildClozeSentence,
	buildVocabTrainingQuestions,
	selectTrainingWords,
} from "./vocabTraining";

describe("buildClozeSentence", () => {
	it("che đúng từ mục tiêu trong câu ngữ cảnh theo ranh giới từ", () => {
		expect(buildClozeSentence("habit", "Reading daily is a great habit for everyone.")).toBe(
			"Reading daily is a great _____ for everyone.",
		);
		expect(buildClozeSentence("walk", "She walked home slowly.")).toBe("She _____ home slowly.");
	});

	it("không thay thế nhầm bên trong từ khác và trả null khi không khớp", () => {
		expect(buildClozeSentence("art", "Start the engine now.")).toBeNull();
		expect(buildClozeSentence("book", "")).toBeNull();
	});
});

describe("selectTrainingWords", () => {
	it("ưu tiên từ đến hạn SRS trước rồi mới bù các từ khác", () => {
		const now = new Date("2026-12-07T10:00:00.000Z");
		const due = {
			...createSavedWord({ word: "due", translation: "đến hạn" }),
			nextReviewAt: "2026-12-06T10:00:00.000Z",
			masteryLevel: 1,
		};
		const futureLearning = {
			...createSavedWord({ word: "later", translation: "sau" }),
			nextReviewAt: "2026-12-20T10:00:00.000Z",
			masteryLevel: 1,
		};
		const mastered = {
			...createSavedWord({ word: "done", translation: "đã thuộc" }),
			nextReviewAt: "2026-12-01T10:00:00.000Z",
			masteryLevel: 3,
		};

		const selected = selectTrainingWords([mastered, futureLearning, due], 2, now);
		expect(selected.map((item) => item.word)).toEqual(["due", "later"]);
	});
});

describe("buildVocabTrainingQuestions", () => {
	it("tạo câu hỏi cloze khi có câu ngữ cảnh và giữ đủ 4 từ tối thiểu", () => {
		const words = [
			createSavedWord({
				word: "bright",
				translation: "sáng",
				contextSentence: "The morning sun is very bright today.",
			}),
			createSavedWord({
				word: "calm",
				translation: "bình tĩnh",
				contextSentence: "Stay calm during the storm.",
			}),
			createSavedWord({
				word: "fresh",
				translation: "tươi mới",
				contextSentence: "Open the window for fresh air.",
			}),
			createSavedWord({
				word: "quiet",
				translation: "yên tĩnh",
				contextSentence: "The library is always quiet.",
			}),
			createSavedWord({
				word: "brave",
				translation: "dũng cảm",
				contextSentence: "Be brave when facing change.",
			}),
		];

		const questions = buildVocabTrainingQuestions(words, 5);
		expect(questions).toHaveLength(5);
		const cloze = questions.find((q) => q.kind === "cloze");
		expect(cloze).toBeDefined();
		expect(cloze?.clozeSentence).toContain("_____");
		expect(cloze?.options).toContain(cloze?.word);
	});
});
