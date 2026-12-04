import { describe, expect, it } from "vitest";
import { reviewAnswerOffline, TUTOR_SCENARIOS } from "./tutor";

const STEP = {
	tutor: "What do you do in your free time?",
	hint: "Kể một hoạt động yêu thích.",
	sampleAnswer: "I usually read books and listen to music.",
};

describe("reviewAnswerOffline", () => {
	it("nhắc khi câu trả lời quá ngắn", () => {
		expect(reviewAnswerOffline("yes", STEP)).toContain("ngắn");
	});

	it("gợi ý câu mẫu khi câu trả lời trung bình", () => {
		const review = reviewAnswerOffline("I like reading books", STEP);
		expect(review).toContain("Ổn rồi");
		expect(review).toContain(STEP.sampleAnswer);
	});

	it("khen khi câu trả lời đủ dài", () => {
		const answer = "I usually read detective stories and listen to music every weekend";
		expect(reviewAnswerOffline(answer, STEP)).toContain("Tốt lắm");
	});

	it("nhắc nhập câu trả lời khi rỗng", () => {
		expect(reviewAnswerOffline("   ", STEP)).toContain("chưa nhập");
	});
});

describe("TUTOR_SCENARIOS", () => {
	it("mỗi kịch bản có ít nhất 3 bước và đủ thông tin", () => {
		expect(TUTOR_SCENARIOS.length).toBeGreaterThanOrEqual(3);
		for (const scenario of TUTOR_SCENARIOS) {
			expect(scenario.id).toBeTruthy();
			expect(scenario.title).toBeTruthy();
			expect(scenario.steps.length).toBeGreaterThanOrEqual(3);
			for (const step of scenario.steps) {
				expect(step.tutor.length).toBeGreaterThan(0);
				expect(step.hint.length).toBeGreaterThan(0);
				expect(step.sampleAnswer.length).toBeGreaterThan(0);
			}
		}
	});
});
