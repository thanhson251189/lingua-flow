import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	answerPlacementQuestion,
	createPlacementSession,
	evaluatePlacement,
	loadPlacementRecord,
	PLACEMENT_BANK,
	PLACEMENT_BANK_VERSION,
	PLACEMENT_LEVELS,
	PLACEMENT_MAX_QUESTIONS,
	PLACEMENT_MIN_LEVEL_ANSWERS,
	PLACEMENT_PASS_RATIO,
	PLACEMENT_SKILLS,
	PLACEMENT_START_LEVEL,
	type PlacementAnswer,
	type PlacementLevel,
	type PlacementQuestion,
	type PlacementSession,
	type PlacementSkill,
	pickNextPlacementQuestion,
	savePlacementRecord,
} from "./placement";
import { MemoryStorage } from "./testHelpers";

type AnswerMode = "correct" | "wrong" | "dontKnow";

function pickNext(session: PlacementSession): PlacementQuestion {
	const question = pickNextPlacementQuestion(session);
	if (!question) {
		throw new Error("Hết câu hỏi ngoài dự kiến trong test.");
	}
	return question;
}

function wrongOption(question: PlacementQuestion): string {
	const option = question.options.find((item) => item !== question.answer);
	if (!option) {
		throw new Error("Câu hỏi thiếu đáp án sai.");
	}
	return option;
}

function answerOne(session: PlacementSession, correct: boolean | null): PlacementSession {
	const question = pickNext(session);
	const selected = correct === null ? null : correct ? question.answer : wrongOption(question);
	return answerPlacementQuestion(session, question, selected);
}

function chooseAnswer(question: PlacementQuestion, mode: AnswerMode): string | null {
	if (mode === "dontKnow") {
		return null;
	}
	return mode === "correct" ? question.answer : wrongOption(question);
}

function runPlacement(
	modes: readonly AnswerMode[],
	random?: () => number,
): { session: PlacementSession; questions: PlacementQuestion[] } {
	let session = createPlacementSession();
	const questions: PlacementQuestion[] = [];
	for (let index = 0; index < PLACEMENT_MAX_QUESTIONS; index += 1) {
		const question = pickNextPlacementQuestion(session, { random });
		if (!question) {
			break;
		}
		questions.push(question);
		const mode = modes[index % modes.length] ?? "correct";
		session = answerPlacementQuestion(session, question, chooseAnswer(question, mode));
	}
	return { session, questions };
}

function seededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

function testAnswer(
	level: PlacementLevel,
	skill: PlacementSkill,
	correct: boolean,
	selected: string | null = correct ? "correct" : "wrong",
): PlacementAnswer {
	return {
		questionId: "test-question",
		level,
		skill,
		selected,
		correct,
		dontKnow: selected === null,
	};
}

describe("PLACEMENT_BANK", () => {
	it("có đủ 48 câu, chia đều theo cấp và kỹ năng", () => {
		expect(PLACEMENT_BANK).toHaveLength(48);
		for (const level of PLACEMENT_LEVELS) {
			expect(PLACEMENT_BANK.filter((question) => question.level === level)).toHaveLength(12);
			for (const skill of PLACEMENT_SKILLS) {
				expect(
					PLACEMENT_BANK.filter((question) => question.level === level && question.skill === skill),
				).toHaveLength(4);
			}
		}
	});

	it("id và câu hỏi duy nhất; mỗi câu có 4 lựa chọn phân biệt và answer khớp đúng một lựa chọn", () => {
		expect(new Set(PLACEMENT_BANK.map((question) => question.id)).size).toBe(48);
		expect(new Set(PLACEMENT_BANK.map((question) => question.question)).size).toBe(48);
		for (const question of PLACEMENT_BANK) {
			expect(question.options).toHaveLength(4);
			expect(new Set(question.options).size).toBe(4);
			expect(question.options.filter((option) => option === question.answer)).toHaveLength(1);
			expect(question.explain.trim().length).toBeGreaterThan(0);
			expect(PLACEMENT_LEVELS).toContain(question.level);
			expect(PLACEMENT_SKILLS).toContain(question.skill);
		}
	});

	it("câu đọc hiểu có đoạn văn, câu từ vựng/ngữ pháp có chỗ trống và có mã phiên bản", () => {
		expect(PLACEMENT_BANK_VERSION.length).toBeGreaterThan(0);
		for (const question of PLACEMENT_BANK) {
			if (question.skill === "reading") {
				expect(question.question).toContain("\n\n");
			} else {
				expect(question.question).toContain("____");
			}
		}
	});
});

describe("createPlacementSession", () => {
	it("bắt đầu ở A2 với trạng thái rỗng", () => {
		const session = createPlacementSession();
		expect(PLACEMENT_START_LEVEL).toBe("A2");
		expect(session).toEqual({
			currentLevel: "A2",
			askedIds: [],
			answers: [],
			correctStreak: 0,
			wrongStreak: 0,
			done: false,
		});
		expect(createPlacementSession()).not.toBe(session);
	});
});

describe("pickNextPlacementQuestion", () => {
	it("xoay vòng đủ 3 kỹ năng, không lặp câu và dừng sau đúng 15 câu", () => {
		let session = createPlacementSession();
		const askedSkills: PlacementSkill[] = [];
		for (let index = 0; index < PLACEMENT_MAX_QUESTIONS; index += 1) {
			expect(session.done).toBe(false);
			const question = pickNext(session);
			expect(session.askedIds).not.toContain(question.id);
			expect(question.level).toBe(session.currentLevel);
			askedSkills.push(question.skill);
			session = answerPlacementQuestion(session, question, question.answer);
		}

		expect(session.answers).toHaveLength(PLACEMENT_MAX_QUESTIONS);
		expect(new Set(session.askedIds).size).toBe(PLACEMENT_MAX_QUESTIONS);
		expect(session.done).toBe(true);
		expect(pickNextPlacementQuestion(session)).toBeNull();

		for (const skill of PLACEMENT_SKILLS) {
			expect(askedSkills.filter((item) => item === skill)).toHaveLength(5);
		}
		expect(askedSkills.slice(0, 6)).toEqual([
			"vocabulary",
			"grammar",
			"reading",
			"vocabulary",
			"grammar",
			"reading",
		]);
	});

	it("mặc định tất định và không sửa session khi chọn câu", () => {
		const session = createPlacementSession();
		const snapshot = structuredClone(session);
		const first = pickNextPlacementQuestion(session);
		const second = pickNextPlacementQuestion(session);
		expect(first).not.toBeNull();
		expect(second).toEqual(first);
		expect(session).toEqual(snapshot);
	});

	it("tham số random tùy chọn đổi cách chọn nhưng cùng seed cho cùng kết quả", () => {
		const session = createPlacementSession();
		const deterministic = pickNextPlacementQuestion(session);
		const varied = pickNextPlacementQuestion(session, { random: () => 0.99 });
		expect(deterministic).not.toBeNull();
		expect(varied).not.toBeNull();
		expect(varied?.id).not.toBe(deterministic?.id);

		const first = runPlacement(["correct", "wrong", "dontKnow"], seededRandom(2026));
		const second = runPlacement(["correct", "wrong", "dontKnow"], seededRandom(2026));
		expect(second.questions.map((question) => question.id)).toEqual(
			first.questions.map((question) => question.id),
		);
		expect(second.session).toEqual(first.session);
	});

	it("hết câu ở cấp hiện tại thì fallback sang cấp gần nhất còn câu", () => {
		let session = createPlacementSession();
		for (let index = 0; index < 12; index += 1) {
			const question = pickNext(session);
			expect(question.level).toBe("A2");
			const selected = index % 2 === 0 ? question.answer : wrongOption(question);
			session = answerPlacementQuestion(session, question, selected);
		}

		expect(session.currentLevel).toBe("A2");
		expect(session.askedIds).toHaveLength(12);
		expect(session.done).toBe(false);
		const fallback = pickNext(session);
		expect(fallback.level).toBe("A1");
	});

	it("fallback ưu tiên cấp gần nhất khi chỉ còn cấp xa hơn", () => {
		const a1 = PLACEMENT_BANK.find((question) => question.level === "A1");
		const b1 = PLACEMENT_BANK.find((question) => question.level === "B1");
		if (!a1 || !b1) {
			throw new Error("Thiếu câu A1/B1 trong ngân hàng.");
		}
		const session: PlacementSession = { ...createPlacementSession(), currentLevel: "B2" };
		const next = pickNextPlacementQuestion(session, { bank: [a1, b1] });
		expect(next?.level).toBe("B1");
	});

	it("không còn câu chưa hỏi thì trả về null", () => {
		const exhausted: PlacementSession = {
			...createPlacementSession(),
			askedIds: PLACEMENT_BANK.map((question) => question.id),
		};
		expect(pickNextPlacementQuestion(exhausted)).toBeNull();
	});

	it("hết câu trong ngân hàng nhỏ thì đánh dấu done và trả về null", () => {
		const bank = PLACEMENT_BANK.filter(
			(question) => question.level === "A2" && question.skill === "vocabulary",
		);
		let session = createPlacementSession();
		for (let index = 0; index < bank.length; index += 1) {
			const question = pickNextPlacementQuestion(session, { bank });
			if (!question) {
				throw new Error("Hết câu quá sớm.");
			}
			session = answerPlacementQuestion(
				session,
				question,
				index % 2 === 0 ? question.answer : wrongOption(question),
				{ bank },
			);
		}
		expect(session.answers).toHaveLength(4);
		expect(session.done).toBe(true);
		expect(pickNextPlacementQuestion(session, { bank })).toBeNull();
	});
});

describe("answerPlacementQuestion", () => {
	it("2 câu đúng liên tiếp lên một cấp, tối đa B2", () => {
		let session = createPlacementSession();
		session = answerOne(session, true);
		expect(session.currentLevel).toBe("A2");
		expect(session.correctStreak).toBe(1);
		expect(session.wrongStreak).toBe(0);

		session = answerOne(session, true);
		expect(session.currentLevel).toBe("B1");
		expect(session.correctStreak).toBe(0);

		session = answerOne(session, true);
		expect(session.currentLevel).toBe("B1");
		session = answerOne(session, true);
		expect(session.currentLevel).toBe("B2");

		session = answerOne(session, true);
		session = answerOne(session, true);
		expect(session.currentLevel).toBe("B2");
	});

	it("2 câu sai liên tiếp xuống một cấp, không xuống dưới A1", () => {
		let session = createPlacementSession();
		session = answerOne(session, false);
		expect(session.currentLevel).toBe("A2");
		expect(session.wrongStreak).toBe(1);
		expect(session.correctStreak).toBe(0);

		session = answerOne(session, false);
		expect(session.currentLevel).toBe("A1");
		expect(session.wrongStreak).toBe(0);

		session = answerOne(session, false);
		session = answerOne(session, false);
		expect(session.currentLevel).toBe("A1");
	});

	it("câu trái dấu làm mất chuỗi liên tiếp", () => {
		let session = createPlacementSession();
		session = answerOne(session, true);
		session = answerOne(session, false);
		session = answerOne(session, true);
		expect(session.currentLevel).toBe("A2");
		expect(session.correctStreak).toBe(1);
		expect(session.wrongStreak).toBe(0);
		session = answerOne(session, false);
		expect(session.currentLevel).toBe("A2");
		expect(session.wrongStreak).toBe(1);
	});

	it("Không biết (null) tính như sai để điều hướng, vẫn ghi rõ dontKnow", () => {
		let session = createPlacementSession();
		const firstQuestion = pickNext(session);
		session = answerPlacementQuestion(session, firstQuestion, null);
		expect(session.answers[0]).toMatchObject({
			questionId: firstQuestion.id,
			selected: null,
			correct: false,
			dontKnow: true,
		});
		expect(session.wrongStreak).toBe(1);
		expect(session.currentLevel).toBe("A2");

		const secondQuestion = pickNext(session);
		session = answerPlacementQuestion(session, secondQuestion, null);
		expect(session.answers[1]?.dontKnow).toBe(true);
		expect(session.currentLevel).toBe("A1");
		expect(session.wrongStreak).toBe(0);
		expect(session.done).toBe(false);
	});

	it("trả phiên mới và không mutate session/câu hỏi đầu vào", () => {
		const session = createPlacementSession();
		const question = pickNext(session);
		const sessionBefore = structuredClone(session);
		const questionBefore = structuredClone(question);
		const next = answerPlacementQuestion(session, question, question.answer);

		expect(session).toEqual(sessionBefore);
		expect(question).toEqual(questionBefore);
		expect(next).not.toBe(session);
		expect(next.answers).not.toBe(session.answers);
		expect(next.askedIds).not.toBe(session.askedIds);
		expect(next.askedIds).toEqual([question.id]);
		expect(session.askedIds).toEqual([]);
		expect(session.answers).toEqual([]);
	});

	it("từ chối lựa chọn ngoài options, câu đã trả lời và phiên đã xong", () => {
		const session = createPlacementSession();
		const question = pickNext(session);
		expect(() => answerPlacementQuestion(session, question, "not an option")).toThrow(/Lựa chọn/);
		const answered = answerPlacementQuestion(session, question, question.answer);
		expect(() => answerPlacementQuestion(answered, question, question.answer)).toThrow(
			/đã được trả lời/,
		);
		const { session: finished } = runPlacement(["correct"]);
		expect(finished.done).toBe(true);
		expect(() => answerPlacementQuestion(finished, question, question.answer)).toThrow(/kết thúc/);
	});
});

describe("evaluatePlacement", () => {
	it("không có dữ liệu → A1, profile 0, không kỹ năng nào yếu", () => {
		const result = evaluatePlacement([]);
		expect(result.level).toBe("A1");
		expect(result.hasEnoughData).toBe(false);
		expect(result.answered).toBe(0);
		expect(result.correct).toBe(0);
		expect(result.score).toBe(0);
		expect(result.skillProfile).toEqual({ vocabulary: 0, grammar: 0, reading: 0 });
		expect(result.weakSkills).toEqual([]);
		expect(result.dontKnow).toBe(0);
		expect(result.bankVersion).toBe(PLACEMENT_BANK_VERSION);
	});

	it("cần tối thiểu 2 câu ở một cấp; không đủ dữ liệu thì A1", () => {
		const oneCorrect = evaluatePlacement([testAnswer("B2", "grammar", true)]);
		expect(oneCorrect.level).toBe("A1");
		expect(oneCorrect.hasEnoughData).toBe(false);
		expect(PLACEMENT_MIN_LEVEL_ANSWERS).toBe(2);
		const onePerLevel = evaluatePlacement(
			PLACEMENT_LEVELS.map((level) => testAnswer(level, "reading", true)),
		);
		expect(onePerLevel.level).toBe("A1");
		expect(onePerLevel.hasEnoughData).toBe(false);

		const twoAnswers = evaluatePlacement([
			testAnswer("B2", "grammar", true),
			testAnswer("B2", "vocabulary", false),
		]);
		expect(twoAnswers.level).toBe("A1");
		expect(twoAnswers.hasEnoughData).toBe(true);
	});

	it("60% là ngưỡng biên: 3/5 đạt, 2/4 không đạt", () => {
		const exactlySixty = [
			testAnswer("B2", "reading", true),
			testAnswer("B2", "reading", true),
			testAnswer("B2", "reading", true),
			testAnswer("B2", "reading", false),
			testAnswer("B2", "reading", false),
		];
		expect(PLACEMENT_PASS_RATIO).toBe(0.6);
		expect(evaluatePlacement(exactlySixty).level).toBe("B2");
		expect(evaluatePlacement(exactlySixty.slice(1)).level).toBe("A1");
	});

	it("chọn cấp cao nhất đạt, không phải cấp có tỉ lệ đúng cao nhất", () => {
		const result = evaluatePlacement([
			testAnswer("A2", "grammar", true),
			testAnswer("A2", "grammar", true),
			testAnswer("B1", "grammar", true),
			testAnswer("B1", "grammar", true),
			testAnswer("B1", "grammar", true),
			testAnswer("B1", "grammar", true),
			testAnswer("B1", "grammar", false),
			testAnswer("B2", "grammar", true),
			testAnswer("B2", "grammar", true),
			testAnswer("B2", "grammar", false),
			testAnswer("B2", "grammar", false),
			testAnswer("B2", "grammar", false),
		]);
		expect(result.level).toBe("B1");
		expect(result.levelStats.B2).toEqual({ answered: 5, correct: 2, accuracy: 0.4 });
		expect(result.levelStats.B1).toEqual({ answered: 5, correct: 4, accuracy: 0.8 });
	});

	it("tính score, skillProfile, weakSkills và dontKnow", () => {
		const result = evaluatePlacement([
			testAnswer("A2", "vocabulary", true),
			testAnswer("A2", "vocabulary", true),
			testAnswer("A2", "grammar", false, null),
			testAnswer("A2", "grammar", false),
			testAnswer("A2", "reading", true),
		]);
		expect(result.level).toBe("A2");
		expect(result.answered).toBe(5);
		expect(result.correct).toBe(3);
		expect(result.score).toBe(0.6);
		expect(result.dontKnow).toBe(1);
		expect(result.skillProfile).toEqual({ vocabulary: 1, grammar: 0, reading: 1 });
		expect(result.weakSkills).toEqual(["grammar"]);
	});

	it("tất định: cùng mảng câu trả lời cho cùng kết quả", () => {
		const answers = [
			testAnswer("A2", "vocabulary", true),
			testAnswer("B1", "grammar", false),
			testAnswer("B1", "reading", true),
		];
		expect(evaluatePlacement(answers)).toEqual(evaluatePlacement(answers));
	});
});

describe("toàn bộ phiên", () => {
	it("chuỗi trả lời hỗn hợp cho đúng 15 câu và kết quả ổn định giữa hai lần chạy", () => {
		const modes: AnswerMode[] = ["correct", "wrong", "dontKnow", "correct", "wrong"];
		const first = runPlacement(modes);
		const second = runPlacement(modes);

		expect(first.questions).toHaveLength(PLACEMENT_MAX_QUESTIONS);
		expect(first.session.answers).toHaveLength(PLACEMENT_MAX_QUESTIONS);
		expect(first.session.done).toBe(true);
		expect(pickNextPlacementQuestion(first.session)).toBeNull();
		expect(second.questions.map((question) => question.id)).toEqual(
			first.questions.map((question) => question.id),
		);
		expect(second.session).toEqual(first.session);
		expect(evaluatePlacement(first.session.answers)).toEqual(
			evaluatePlacement(second.session.answers),
		);

		for (const answer of first.session.answers) {
			const question = first.questions.find((item) => item.id === answer.questionId);
			expect(question).toBeDefined();
			expect(answer.correct).toBe(answer.selected === question?.answer);
			expect(answer.dontKnow).toBe(answer.selected === null);
		}
	});
});

describe("placementRecord", () => {
	beforeEach(() => vi.stubGlobal("localStorage", new MemoryStorage()));
	afterEach(() => vi.unstubAllGlobals());

	it("lưu và đọc lại kết quả hợp lệ", () => {
		const saved = savePlacementRecord(
			{
				level: "B1",
				score: 0.6,
				answered: 15,
				correct: 9,
				dontKnow: 1,
				skillProfile: { vocabulary: 0.8, grammar: 0.6, reading: 0.4 },
				weakSkills: ["reading"],
				hasEnoughData: true,
				levelStats: {
					A1: { answered: 3, correct: 3, accuracy: 1 },
					A2: { answered: 4, correct: 3, accuracy: 0.75 },
					B1: { answered: 4, correct: 2, accuracy: 0.5 },
					B2: { answered: 2, correct: 1, accuracy: 0.5 },
				},
				bankVersion: "1.0.0",
			},
			new Date("2026-12-18T09:00:00.000Z"),
		);
		expect(saved.level).toBe("B1");
		expect(loadPlacementRecord()).toMatchObject({
			level: "B1",
			completedAt: "2026-12-18T09:00:00.000Z",
			bankVersion: "1.0.0",
		});
	});

	it("dữ liệu hỏng hoặc sai level trả null; giá trị kỹ năng được kẹp 0..1", () => {
		localStorage.setItem("linguaflow.placement.v1", "{bad");
		expect(loadPlacementRecord()).toBeNull();
		localStorage.setItem(
			"linguaflow.placement.v1",
			JSON.stringify({ level: "C2", skillProfile: {} }),
		);
		expect(loadPlacementRecord()).toBeNull();
		localStorage.setItem(
			"linguaflow.placement.v1",
			JSON.stringify({ level: "A2", skillProfile: { vocabulary: 9, grammar: -2 }, score: 2 }),
		);
		const loaded = loadPlacementRecord();
		expect(loaded?.skillProfile).toEqual({ vocabulary: 1, grammar: 0, reading: 0 });
		expect(loaded?.score).toBe(1);
	});
});
