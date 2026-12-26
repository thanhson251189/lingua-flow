import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createStoryBook,
	explainSentenceInContext,
	lookupWordInContext,
	translateChapterSentences,
	verifyGeminiApiKey,
} from "./ai";
import { type AiTransport, createDefaultAiTransport } from "./aiTransport";
import { STORAGE_KEYS } from "./storage";

vi.mock("./supabase", () => ({
	isSupabaseConfigured: false,
	hasStoredSupabaseSession: () => false,
	getCachedSupabaseClient: () => null,
	getSupabaseClient: async () => null,
	subscribeSupabaseClientReady: () => () => {},
}));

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

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

let transport: AiTransport;

beforeEach(() => {
	transport = createDefaultAiTransport();
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("lookupWordInContext", () => {
	it("rơi về từ điển offline khi Gemini API lỗi thay vì ném lỗi", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(jsonResponse({ error: { message: "quota exceeded" } }, 429));
		vi.stubGlobal("fetch", fetchMock);

		const result = await lookupWordInContext({
			word: "abandon",
			contextSentence: "Never abandon your daily reading habit.",
			geminiApiKey: "fake-key",
			transport,
		});

		expect(result.source).toBe("dictionary");
		expect(result.translation).toContain("từ bỏ");
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("lưu kết quả vào cache để lần tra sau không gọi lại từ điển", async () => {
		vi.stubGlobal("fetch", vi.fn());

		const first = await lookupWordInContext({
			word: "arrived",
			contextSentence: "She arrived at the station early.",
			transport,
		});
		const second = await lookupWordInContext({
			word: "arrived",
			contextSentence: "She arrived at the station early.",
			transport,
		});

		expect(first.source).toBe("dictionary");
		expect(second.source).toBe("cache");
	});

	it("thử model kế tiếp khi model ưu tiên bị gỡ bỏ (404)", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ error: { message: "model not found" } }, 404))
			.mockResolvedValueOnce(
				jsonResponse({
					candidates: [
						{
							content: {
								parts: [
									{
										text: JSON.stringify({
											translation: "bỏ cuộc",
											ipa: "/əˈbændən/",
											partOfSpeech: "động từ",
											example: "Don't abandon hope.",
										}),
									},
								],
							},
						},
					],
				}),
			);
		vi.stubGlobal("fetch", fetchMock);

		const result = await lookupWordInContext({
			word: "abandon",
			contextSentence: "Never abandon hope.",
			geminiApiKey: "fake-key",
			transport,
		});

		expect(result.source).toBe("ai");
		expect(result.translation).toBe("bỏ cuộc");
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("nhớ model hoạt động để lần gọi sau không thử lại model 404 trước đó", async () => {
		const okPayload = () =>
			jsonResponse({
				candidates: [
					{
						content: {
							parts: [
								{
									text: JSON.stringify({
										translation: "kiên trì",
										ipa: "",
										partOfSpeech: "động từ",
										example: "",
									}),
								},
							],
						},
					},
				],
			});
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ error: { message: "model not found" } }, 404))
			.mockResolvedValueOnce(okPayload())
			.mockResolvedValueOnce(okPayload());
		vi.stubGlobal("fetch", fetchMock);

		const first = await lookupWordInContext({
			word: "persist",
			contextSentence: "You must persist.",
			geminiApiKey: "fake-key",
			transport,
		});
		const second = await lookupWordInContext({
			word: "persevere",
			contextSentence: "Always persevere.",
			geminiApiKey: "fake-key",
			transport,
		});

		expect(first.translation).toBe("kiên trì");
		expect(second.translation).toBe("kiên trì");
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it("không bị lỗi prototype lookup khi tra 'constructor', 'toString', 'valueOf'", async () => {
		vi.stubGlobal("fetch", vi.fn());
		for (const word of ["constructor", "toString", "valueOf"]) {
			const res = await lookupWordInContext({
				word,
				contextSentence: `The ${word} is important.`,
				transport,
			});
			expect(res.source).toBe("fallback");
			expect(res.translation).toBe("");
		}
	});
});

describe("createStoryBook", () => {
	it("chế độ dán văn bản vẫn tách câu được khi Gemini lỗi", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(jsonResponse({ error: { message: "overloaded" } }, 503)),
		);

		const book = await createStoryBook({
			mode: "import",
			rawText: "Hello there. This is a second sentence.",
			level: "A2",
			geminiApiKey: "fake-key",
			transport,
		});

		expect(book.chapters[0]?.sentences).toHaveLength(2);
		expect(book.chapters[0]?.sentences[0]?.original).toBe("Hello there.");
	});

	it("chế độ truyện ôn từ đưa từ mục tiêu vào prompt và mô tả sách", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			jsonResponse({
				candidates: [
					{
						content: {
							parts: [
								{
									text: JSON.stringify({
										title: "A morning walk",
										description: "Truyện ngắn",
										chapterTitle: "Chapter 1",
										sentences: [
											{ original: "I go to the beach.", translation: "Tôi đi biển." },
											{ original: "It is a nice day.", translation: "Hôm nay đẹp trời." },
										],
									}),
								},
							],
						},
					},
				],
			}),
		);
		vi.stubGlobal("fetch", fetchMock);
		const book = await createStoryBook({
			mode: "review",
			topic: "A morning walk",
			focusWords: ["go", "beach"],
			level: "A2",
			geminiApiKey: "fake-key",
			transport,
		});
		const sentBody = String(fetchMock.mock.calls[0]?.[1]?.body ?? "");
		expect(sentBody).toContain("go");
		expect(sentBody).toContain("beach");
		expect(sentBody).toContain("ít nhất một lần");
		expect(book.description).toContain("Từ mục tiêu: go, beach");
		expect(book.chapters[0]?.sentences).toHaveLength(2);
	});

	it("chế độ truyện ôn từ yêu cầu ít nhất một từ mục tiêu", async () => {
		await expect(
			createStoryBook({
				mode: "review",
				level: "A2",
				focusWords: [],
				geminiApiKey: "fake-key",
				transport,
			}),
		).rejects.toThrow(/Chưa có từ nào đến hạn/);
	});
});

describe("translateChapterSentences", () => {
	it("ném lỗi khi Gemini trả thiếu câu dịch thay vì ghép lệch câu", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				jsonResponse({
					candidates: [
						{
							content: {
								parts: [{ text: JSON.stringify({ translations: ["Một câu"] }) }],
							},
						},
					],
				}),
			),
		);

		await expect(
			translateChapterSentences({
				bookId: "book-1",
				bookTitle: "Test book",
				chapterIndex: 0,
				sentences: [
					{ id: "s-1", original: "One.", translation: "" },
					{ id: "s-2", original: "Two.", translation: "" },
				],
				geminiApiKey: "fake-key",
				transport,
			}),
		).rejects.toThrow("không trả về đủ bản dịch");
	});

	it("tự chia nhỏ thành nhiều đợt theo batchSize cấu hình và gọi onProgress từng đợt", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				jsonResponse({
					candidates: [
						{
							content: {
								parts: [{ text: JSON.stringify({ translations: Array(20).fill("Dịch 1") }) }],
							},
						},
					],
				}),
			)
			.mockResolvedValueOnce(
				jsonResponse({
					candidates: [
						{
							content: {
								parts: [{ text: JSON.stringify({ translations: Array(5).fill("Dịch 2") }) }],
							},
						},
					],
				}),
			);
		vi.stubGlobal("fetch", fetchMock);

		const sentences = Array.from({ length: 25 }, (_, idx) => ({
			id: `s-${idx + 1}`,
			original: `Sentence ${idx + 1}.`,
			translation: "",
		}));
		const progressBatches: number[] = [];

		const result = await translateChapterSentences({
			bookId: "book-batch",
			bookTitle: "Batch book",
			chapterIndex: 0,
			sentences,
			geminiApiKey: "fake-key",
			batchSize: 20,
			onProgress: (info) => progressBatches.push(info.completedBatches),
			transport,
		});

		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(progressBatches).toEqual([1, 2]);
		expect(result).toHaveLength(25);
		expect(result[0]?.translation).toBe("Dịch 1");
		expect(result[24]?.translation).toBe("Dịch 2");
	});
});

describe("verifyGeminiApiKey", () => {
	it("trả thông báo thân thiện khi khóa rỗng hoặc sai (400/403)", async () => {
		const empty = await verifyGeminiApiKey("   ", transport);
		expect(empty.ok).toBe(false);

		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(jsonResponse({ error: { message: "API key not valid" } }, 400)),
		);
		const invalid = await verifyGeminiApiKey("bad-key", transport);
		expect(invalid.ok).toBe(false);
		expect(invalid.message).toContain("chưa đúng");
		expect(invalid.message).not.toContain("HTTP 400");
	});
});

describe("explainSentenceInContext", () => {
	it("báo lỗi rõ ràng khi chưa có Gemini API key", async () => {
		await expect(
			explainSentenceInContext({
				sentence: "I look forward to seeing you.",
				transport,
			}),
		).rejects.toThrow("Gemini API Key");
	});

	it("phân tích cụm từ + ngữ pháp qua Gemini và đọc lại từ cache ở lần thứ 2", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			jsonResponse({
				candidates: [
					{
						content: {
							parts: [
								{
									text: JSON.stringify({
										translation: "Tôi mong đợi được gặp bạn.",
										phrases: [
											{
												phrase: "look forward to",
												meaning: "mong đợi, háo hức",
												type: "cụm động từ",
											},
										],
										grammarPoints: ["Sau 'look forward to' dùng động từ thêm -ing (seeing)."],
									}),
								},
							],
						},
					},
				],
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		const first = await explainSentenceInContext({
			sentence: "I look forward to seeing you.",
			geminiApiKey: "fake-key",
			transport,
		});
		const second = await explainSentenceInContext({
			sentence: "I look forward to seeing you.",
			geminiApiKey: "fake-key",
			transport,
		});

		expect(first.source).toBe("ai");
		expect(first.phrases).toHaveLength(1);
		expect(first.phrases[0]?.phrase).toBe("look forward to");
		expect(first.grammarPoints).toHaveLength(1);
		expect(second.source).toBe("cache");
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("không crash khi cache tra từ trong localStorage bị ghi thành null", async () => {
		vi.stubGlobal("fetch", vi.fn());
		localStorage.setItem(STORAGE_KEYS.wordCache, "null");

		const result = await lookupWordInContext({
			word: "abandon",
			contextSentence: "Never abandon your daily reading habit.",
			transport,
		});

		expect(result.source).toBe("dictionary");
		expect(result.translation).toContain("từ bỏ");
	});

	it("ưu tiên Edge Function translate-word (mode: explain) trước BYOK và fallback khi lỗi", async () => {
		const invokeEdge = vi.fn().mockResolvedValueOnce({
			data: {
				translation: "Tôi mong đợi gặp bạn.",
				phrases: [{ phrase: "look forward to", meaning: "mong đợi", type: "cụm động từ" }],
				grammarPoints: ["Sau look forward to dùng V-ing."],
			},
			errorMessage: null,
		});
		const callGeminiJson = vi.fn();
		const edgeTransport: AiTransport = {
			...transport,
			canInvokeEdge: async () => true,
			invokeEdge: invokeEdge as AiTransport["invokeEdge"],
			callGeminiJson,
		};

		const fromEdge = await explainSentenceInContext({
			sentence: "I look forward to meeting you.",
			geminiApiKey: "fake-key",
			transport: edgeTransport,
		});
		expect(fromEdge.source).toBe("ai");
		expect(invokeEdge).toHaveBeenCalledWith(
			"translate-word",
			expect.objectContaining({ mode: "explain", sentence: "I look forward to meeting you." }),
			expect.any(Number),
		);
		expect(callGeminiJson).not.toHaveBeenCalled();

		const fallbackInvoke = vi
			.fn()
			.mockResolvedValueOnce({ data: null, errorMessage: "Edge tạm lỗi" });
		const fallbackGemini = vi.fn().mockResolvedValueOnce({
			translation: "Anh ấy bỏ cuộc.",
			phrases: [],
			grammarPoints: ["Quá khứ đơn."],
		});
		const fallbackRes = await explainSentenceInContext({
			sentence: "He gave up quickly.",
			geminiApiKey: "fake-key",
			transport: {
				...transport,
				canInvokeEdge: async () => true,
				invokeEdge: fallbackInvoke as AiTransport["invokeEdge"],
				callGeminiJson: fallbackGemini as AiTransport["callGeminiJson"],
			},
		});
		expect(fallbackRes.translation).toBe("Anh ấy bỏ cuộc.");
		expect(fallbackInvoke).toHaveBeenCalledTimes(1);
		expect(fallbackGemini).toHaveBeenCalledTimes(1);
	});
});
