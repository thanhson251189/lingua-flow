import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	type AiTransport,
	createStoryBook,
	explainSentenceInContext,
	lookupWordInContext,
	reviewTutorAnswer,
	translateChapterSentences,
	verifyGeminiApiKey,
} from "./ai";

class MemoryStorage implements Storage {
	private store = new Map<string, string>();
	get length(): number {
		return this.store.size;
	}
	clear(): void {
		this.store.clear();
	}
	getItem(key: string): string | null {
		return this.store.get(key) ?? null;
	}
	key(index: number): string | null {
		return [...this.store.keys()][index] ?? null;
	}
	removeItem(key: string): void {
		this.store.delete(key);
	}
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

function createFakeTransport(overrides: Partial<AiTransport> = {}): AiTransport {
	return {
		canInvokeEdge: vi.fn(async () => false),
		invokeEdge: vi.fn(async () => ({ data: null, errorMessage: "Edge không khả dụng" })),
		callGeminiJson: vi.fn(async () => {
			throw new Error("Gemini không được gọi trong bài test này");
		}),
		updateCloudChapterSentences: vi.fn(async () => {}),
		...overrides,
	};
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("AiTransport seam", () => {
	describe("lookupWordInContext", () => {
		it("ưu tiên Edge Function và lưu cache để lần sau không gọi lại", async () => {
			const invokeEdge = vi.fn(async () => ({
				data: {
					word: "resilient",
					translation: "kiên cường",
					ipa: "/rɪˈzɪljənt/",
					partOfSpeech: "tính từ",
					example: "She is resilient. (Cô ấy kiên cường.)",
					source: "ai" as const,
				},
				errorMessage: null,
			}));
			const callGeminiJson = vi.fn();
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				callGeminiJson,
			});

			const first = await lookupWordInContext({
				word: "resilient",
				contextSentence: "She stayed resilient during the storm.",
				geminiApiKey: "fake-key",
				transport,
			});
			const second = await lookupWordInContext({
				word: "resilient",
				contextSentence: "She stayed resilient during the storm.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(first.translation).toBe("kiên cường");
			expect(second.source).toBe("cache");
			expect(invokeEdge).toHaveBeenCalledTimes(1);
			expect(callGeminiJson).not.toHaveBeenCalled();
		});

		it("tự fallback sang Gemini khi Edge lỗi", async () => {
			const callGeminiJson = vi.fn(async () => ({
				translation: "bền bỉ",
				ipa: "/rɪˈzɪljənt/",
				partOfSpeech: "tính từ",
				example: "Resilient teams adapt quickly.",
			}));
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: async () => ({ data: null, errorMessage: "Hết hạn mức Edge" }),
				callGeminiJson: callGeminiJson as AiTransport["callGeminiJson"],
			});

			const result = await lookupWordInContext({
				word: "resilient",
				contextSentence: "Resilient teams adapt quickly.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(result.source).toBe("ai");
			expect(result.translation).toBe("bền bỉ");
			expect(callGeminiJson).toHaveBeenCalledTimes(1);
		});

		it("rơi về từ điển offline khi cả Edge lẫn Gemini đều lỗi", async () => {
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: async () => ({ data: null, errorMessage: "Edge lỗi" }),
				callGeminiJson: async () => {
					throw new Error("Gemini lỗi");
				},
			});

			const result = await lookupWordInContext({
				word: "abandon",
				contextSentence: "Never abandon your daily reading habit.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(result.source).toBe("dictionary");
			expect(result.translation).toContain("từ bỏ");
		});
	});

	describe("verifyGeminiApiKey", () => {
		it("xác thực thông qua transport mà không gọi mạng thật", async () => {
			const transport = createFakeTransport({
				callGeminiJson: vi.fn(async () => ({ ok: true })) as AiTransport["callGeminiJson"],
			});
			const result = await verifyGeminiApiKey(" valid-key ", transport);
			expect(result.ok).toBe(true);
		});
	});

	describe("reviewTutorAnswer", () => {
		it("retry đúng 1 lần khi phản hồi đầu thiếu feedback và thành công ở lần 2", async () => {
			const callGeminiJson = vi.fn().mockResolvedValueOnce({ score: 8 }).mockResolvedValueOnce({
				score: 8,
				feedback: "Câu trả lời rõ ràng và tự nhiên.",
				improved: "I went to the park yesterday.",
				corrections: [],
			});
			const transport = createFakeTransport({
				callGeminiJson: callGeminiJson as AiTransport["callGeminiJson"],
			});

			const outcome = await reviewTutorAnswer({
				question: "What did you do yesterday?",
				answer: "I went to the park yesterday.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(outcome.review?.feedback).toBe("Câu trả lời rõ ràng và tự nhiên.");
			expect(outcome.error).toBeUndefined();
			expect(callGeminiJson).toHaveBeenCalledTimes(2);
		});

		it("trả review: null kèm thông báo lỗi khi transport ném lỗi", async () => {
			const transport = createFakeTransport({
				callGeminiJson: async () => {
					throw new Error("Mất kết nối AI.");
				},
			});

			const outcome = await reviewTutorAnswer({
				question: "How are you?",
				answer: "I am fine.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(outcome.review).toBeNull();
			expect(outcome.error).toContain("Mất kết nối AI.");
		});
	});

	describe("translateChapterSentences", () => {
		it("chia 2 đợt, Edge lỗi đợt 1 tự fallback sang Gemini và gọi onProgress 2 lần", async () => {
			const sentences = Array.from({ length: 25 }, (_, i) => ({
				id: `s-${i + 1}`,
				original: `Sentence ${i + 1}.`,
				translation: "",
			}));
			let edgeCall = 0;
			const invokeEdge = vi.fn(async (_fn, body: Record<string, unknown>) => {
				edgeCall += 1;
				if (edgeCall === 1) {
					return { data: null, errorMessage: "Edge bận ở đợt 1" };
				}
				const batch = body.sentences as Array<{ id: string; original: string }>;
				return {
					data: {
						sentences: batch.map((s) => ({ ...s, translation: `Edge: ${s.original}` })),
					},
					errorMessage: null,
				};
			});
			const callGeminiJson = vi.fn(async () => ({
				translations: Array.from({ length: 20 }, (_, i) => `Gemini: Sentence ${i + 1}.`),
			}));
			const updateCloudChapterSentences = vi.fn(async () => {});
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				callGeminiJson: callGeminiJson as AiTransport["callGeminiJson"],
				updateCloudChapterSentences,
			});
			const progressCalls: number[] = [];

			const result = await translateChapterSentences({
				bookId: "11111111-1111-4111-8111-111111111111",
				bookTitle: "Test Story",
				chapterId: "22222222-2222-4222-8222-222222222222",
				chapterIndex: 0,
				sentences,
				batchSize: 20,
				geminiApiKey: "fake-key",
				onProgress: (info) => progressCalls.push(info.completedBatches),
				transport,
			});

			expect(progressCalls).toEqual([1, 2]);
			expect(result[0]?.translation).toBe("Gemini: Sentence 1.");
			expect(result[20]?.translation).toBe("Edge: Sentence 21.");
			expect(invokeEdge).toHaveBeenCalledTimes(2);
			expect(callGeminiJson).toHaveBeenCalledTimes(1);
			// Có onProgress thì caller (ReaderView) tự đồng bộ tuần tự qua hàng đợi thay vì ghi đè trực tiếp.
			expect(updateCloudChapterSentences).not.toHaveBeenCalled();
		});

		it("tự gọi updateCloudChapterSentences khi không truyền onProgress", async () => {
			const sentences = Array.from({ length: 22 }, (_, i) => ({
				id: `s-${i + 1}`,
				original: `Sentence ${i + 1}.`,
				translation: "",
			}));
			const invokeEdge = vi.fn(async (_fn, body: Record<string, unknown>) => {
				const batch = body.sentences as Array<{ id: string; original: string }>;
				return {
					data: {
						sentences: batch.map((s) => ({ ...s, translation: `Edge: ${s.original}` })),
					},
					errorMessage: null,
				};
			});
			const updateCloudChapterSentences = vi.fn(async () => {});
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				updateCloudChapterSentences,
			});

			await translateChapterSentences({
				bookId: "11111111-1111-4111-8111-111111111111",
				bookTitle: "Test Story",
				chapterId: "22222222-2222-4222-8222-222222222222",
				chapterIndex: 0,
				sentences,
				batchSize: 20,
				transport,
			});

			expect(updateCloudChapterSentences).toHaveBeenCalledTimes(1);
		});
	});

	describe("createStoryBook", () => {
		it("ưu tiên Edge ở chế độ topic", async () => {
			const invokeEdge = vi.fn(async () => ({
				data: {
					title: "Morning Walk",
					description: "A short story.",
					chapterTitle: "Chapter 1",
					sentences: [{ original: "The sun rose.", translation: "Mặt trời mọc." }],
				},
				errorMessage: null,
			}));
			const callGeminiJson = vi.fn();
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				callGeminiJson,
			});

			const book = await createStoryBook({
				mode: "topic",
				topic: "Morning",
				level: "A2",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(book.title).toBe("Morning Walk");
			expect(book.chapters[0]?.sentences).toHaveLength(1);
			expect(callGeminiJson).not.toHaveBeenCalled();
		});

		it("chế độ review ưu tiên Edge kèm focusWords", async () => {
			const invokeEdge = vi.fn(async () => ({
				data: {
					title: "Review Story",
					description: "Using due words.",
					chapterTitle: "Chapter 1",
					sentences: [
						{ original: "A resilient habit helps.", translation: "Thói quen bền bỉ giúp ích." },
					],
				},
				errorMessage: null,
			}));
			const callGeminiJson = vi.fn();
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				callGeminiJson,
			});

			const book = await createStoryBook({
				mode: "review",
				focusWords: ["resilient", "habit"],
				level: "B1",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(book.description).toContain("resilient, habit");
			expect(invokeEdge).toHaveBeenCalledWith(
				"generate-story",
				expect.objectContaining({ mode: "review", focusWords: ["resilient", "habit"] }),
				expect.any(Number),
			);
			expect(callGeminiJson).not.toHaveBeenCalled();
		});

		it("chế độ review fallback sang Gemini kèm focusWords khi Edge lỗi", async () => {
			const invokeEdge = vi.fn(async () => ({ data: null, errorMessage: "Edge lỗi" }));
			const callGeminiJson = vi.fn(async (_key: string, prompt: string) => {
				expect(prompt).toContain('"resilient"');
				expect(prompt).toContain('"habit"');
				return {
					title: "Review Story",
					description: "Using due words.",
					chapterTitle: "Chapter 1",
					sentences: [
						{ original: "A resilient habit helps.", translation: "Thói quen bền bỉ giúp ích." },
					],
				};
			});
			const transport = createFakeTransport({
				canInvokeEdge: async () => true,
				invokeEdge: invokeEdge as AiTransport["invokeEdge"],
				callGeminiJson: callGeminiJson as AiTransport["callGeminiJson"],
			});

			const book = await createStoryBook({
				mode: "review",
				focusWords: ["resilient", "habit"],
				level: "B1",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(book.description).toContain("resilient, habit");
			expect(invokeEdge).toHaveBeenCalledTimes(1);
			expect(callGeminiJson).toHaveBeenCalledTimes(1);
		});
	});

	describe("explainSentenceInContext", () => {
		it("chuẩn hóa translation, grammarPoints, phrases và lưu cache ở lần gọi thứ 2", async () => {
			const callGeminiJson = vi.fn(async () => ({
				translation: "  Cô ấy quyết định bỏ cuộc sớm.  ",
				grammarPoints: ["  Dùng quá khứ đơn  ", "", "Cấu trúc decide to + V"],
				phrases: [
					{ phrase: "give up", meaning: "từ bỏ", type: "cụm động từ" },
					{ phrase: "", meaning: "bị bỏ qua", type: "" },
				],
			}));
			const transport = createFakeTransport({
				callGeminiJson: callGeminiJson as AiTransport["callGeminiJson"],
			});

			const first = await explainSentenceInContext({
				sentence: "She decided to give up early.",
				geminiApiKey: "fake-key",
				transport,
			});
			const second = await explainSentenceInContext({
				sentence: "She decided to give up early.",
				geminiApiKey: "fake-key",
				transport,
			});

			expect(first.source).toBe("ai");
			expect(first.translation).toBe("Cô ấy quyết định bỏ cuộc sớm.");
			expect(first.grammarPoints).toEqual(["Dùng quá khứ đơn", "Cấu trúc decide to + V"]);
			expect(first.phrases).toEqual([{ phrase: "give up", meaning: "từ bỏ", type: "cụm động từ" }]);
			expect(second.source).toBe("cache");
			expect(callGeminiJson).toHaveBeenCalledTimes(1);
		});

		it("báo lỗi rõ ràng khi thiếu Gemini API Key", async () => {
			const transport = createFakeTransport();
			await expect(
				explainSentenceInContext({
					sentence: "Hello world.",
					geminiApiKey: "",
					transport,
				}),
			).rejects.toThrow(/Gemini API Key/);
		});
	});
});
