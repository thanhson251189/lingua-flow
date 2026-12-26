import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeTutorReview, parseJsonObjectLoose, reviewTutorAnswer } from "./ai";
import { type AiTransport, createDefaultAiTransport } from "./aiTransport";

vi.mock("./supabase", () => ({
	isSupabaseConfigured: false,
	hasStoredSupabaseSession: () => false,
	getCachedSupabaseClient: () => null,
	getSupabaseClient: async () => null,
	subscribeSupabaseClientReady: () => () => {},
}));

function geminiResponse(text: string): Response {
	return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), {
		status: 200,
		headers: { "Content-Type": "application/json" },
	});
}

let transport: AiTransport;

beforeEach(() => {
	transport = createDefaultAiTransport();
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("parseJsonObjectLoose", () => {
	it("đọc JSON thuần, fenced markdown và JSON lẫn văn bản", () => {
		expect(parseJsonObjectLoose('{"a": 1}')).toEqual({ a: 1 });
		expect(parseJsonObjectLoose('```json\n{"a": 2}\n```')).toEqual({ a: 2 });
		expect(parseJsonObjectLoose('Kết quả: {"a": 3} nhé')).toEqual({ a: 3 });
		expect(parseJsonObjectLoose("[1,2]")).toBeNull();
		expect(parseJsonObjectLoose("không phải json")).toBeNull();
	});
});

describe("normalizeTutorReview", () => {
	const answer = "Last weekend I has go to the beach.";

	it("clamp điểm, giữ correction khớp câu, bỏ correction bịa và trùng", () => {
		const review = normalizeTutorReview(
			{
				score: 14,
				feedback: "  Bạn kể được hoạt động, cần chú ý thì.  ",
				improved: "Last weekend I went to the beach.",
				corrections: [
					{
						original: "I has go",
						correction: "I went",
						explanation: "Quá khứ đơn.",
						type: "grammar",
					},
					{
						original: "không có trong câu",
						correction: "xxx",
						explanation: "bịa",
						type: "grammar",
					},
					{
						original: "I has go",
						correction: "I has go",
						explanation: "giống nhau",
						type: "grammar",
					},
					{ original: "beach", correction: "seaside", explanation: "từ vựng", type: "bad-type" },
				],
				note: "Học thêm động từ bất quy tắc nhé.",
			},
			answer,
		);
		expect(review).not.toBeNull();
		expect(review?.score).toBe(10);
		expect(review?.feedback).toBe("Bạn kể được hoạt động, cần chú ý thì.");
		// Theo hợp đồng Tutor, chỉ giữ tối đa 1 lỗi chính.
		expect(review?.corrections.map((c) => c.original)).toEqual(["I has go"]);
		expect(review?.note).toBe("Học thêm động từ bất quy tắc nhé.");

		const badTypeReview = normalizeTutorReview(
			{
				score: 6,
				feedback: "Góp ý.",
				corrections: [
					{ original: "beach", correction: "seaside", explanation: "từ vựng", type: "bad-type" },
				],
			},
			answer,
		);
		expect(badTypeReview?.corrections[0]?.type).toBe("grammar");
	});

	it("thiếu feedback → null; thiếu improved → giữ câu trả lời", () => {
		expect(normalizeTutorReview({ score: 5 }, answer)).toBeNull();
		const review = normalizeTutorReview({ feedback: "Ổn.", score: 7 }, answer);
		expect(review?.improved).toBe(answer);
		expect(review?.corrections).toEqual([]);
	});
});

describe("reviewTutorAnswer — contract + retry", () => {
	it("trả review đã validate từ JSON fenced; chỉ giữ correction có thật trong câu", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				geminiResponse(
					"```json\n" +
						JSON.stringify({
							score: "8",
							feedback: "Câu rõ ý, nhưng động từ cần chia quá khứ.",
							improved: "Last weekend I went to the beach.",
							corrections: [
								{
									original: "I has go",
									correction: "I went",
									explanation: "Dùng quá khứ đơn.",
									type: "grammar",
								},
							],
							note: "Chú ý động từ bất quy tắc.",
						}) +
						"\n```",
				),
			),
		);
		const outcome = await reviewTutorAnswer({
			question: "What did you do last weekend?",
			answer: "Last weekend I has go to the beach.",
			level: "A2",
			geminiApiKey: "fake-key",
			transport,
		});
		expect(outcome.review?.score).toBe(8);
		expect(outcome.review?.corrections).toHaveLength(1);
		expect(outcome.review?.corrections[0]?.correction).toBe("I went");
	});

	it("JSON hợp lệ nhưng thiếu feedback thì gọi lại một lần rồi nhận", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(geminiResponse(JSON.stringify({ score: 5 })))
			.mockResolvedValueOnce(
				geminiResponse(
					JSON.stringify({
						score: 7,
						feedback: "Đã sửa xong.",
						improved: "I went to the beach.",
						corrections: [],
					}),
				),
			);
		vi.stubGlobal("fetch", fetchMock);
		const outcome = await reviewTutorAnswer({
			question: "What did you do?",
			answer: "I went to the beach.",
			geminiApiKey: "fake-key",
			transport,
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(outcome.review?.feedback).toBe("Đã sửa xong.");
	});
});

describe("normalizeTutorReview — usedWords từ mục tiêu", () => {
	const focus = [{ word: "beach", normalizedWord: "beach", translation: "bãi biển" }];

	it("chỉ nhận quote có thật trong câu, word thuộc focus, và bỏ trùng", () => {
		const answer = "I went to the beach and played on the beach.";
		const review = normalizeTutorReview(
			{
				feedback: "Tốt.",
				usedWords: [
					{ word: "beach", quote: "to the beach" },
					{ word: "beach", quote: "on the beach" },
					{ word: "mountain", quote: "the mountain" },
					{ word: "beach", quote: "không có trong câu" },
				],
			},
			answer,
			{ focusWords: focus, assistedText: "What did you do last weekend?" },
		);
		expect(review?.usedWords).toEqual([
			{ word: "beach", normalizedWord: "beach", quote: "to the beach", independent: true },
		]);
	});

	it("hạ xuống assisted khi từ nằm trong câu hỏi/gợi ý; không có focus thì bỏ qua", () => {
		const answer = "The beach is nice.";
		const assisted = normalizeTutorReview(
			{ feedback: "Ổn.", usedWords: [{ word: "beach", quote: "The beach" }] },
			answer,
			{ focusWords: focus, assistedText: "Did you visit a beach?" },
		);
		expect(assisted?.usedWords?.[0]?.independent).toBe(false);
		const noFocus = normalizeTutorReview(
			{ feedback: "Ổn.", usedWords: [{ word: "beach", quote: "The beach" }] },
			answer,
		);
		expect(noFocus?.usedWords).toBeUndefined();
	});

	it("từ chối quote không chứa từ mục tiêu hoặc chỉ khớp chuỗi con", () => {
		const missing = normalizeTutorReview(
			{ feedback: "Ổn.", usedWords: [{ word: "beach", quote: "I went home" }] },
			"I went home after lunch.",
			{ focusWords: focus },
		);
		expect(missing?.usedWords).toBeUndefined();
		const art = findFocus("art");
		const substring = normalizeTutorReview(
			{ feedback: "Ổn.", usedWords: [{ word: "art", quote: "I start early." }] },
			"I start early.",
			{ focusWords: art },
		);
		expect(substring?.usedWords).toBeUndefined();
	});

	it("chấp nhận biến thể hợp lệ như studied cho study", () => {
		const review = normalizeTutorReview(
			{ feedback: "Tốt.", usedWords: [{ word: "study", quote: "I studied all night." }] },
			"I studied all night.",
			{ focusWords: findFocus("study") },
		);
		expect(review?.usedWords?.[0]).toMatchObject({
			word: "study",
			normalizedWord: "study",
			quote: "I studied all night.",
			independent: true,
		});
	});
});

function findFocus(word: string) {
	return [{ word, normalizedWord: word, translation: "nghĩa" }];
}
