import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStoryBook, lookupWordInContext, translateChapterSentences } from "./ai";

vi.mock("./supabase", () => ({
	supabase: null,
	isSupabaseConfigured: false,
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

beforeEach(() => {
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
		});
		const second = await lookupWordInContext({
			word: "arrived",
			contextSentence: "She arrived at the station early.",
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
		});

		expect(result.source).toBe("ai");
		expect(result.translation).toBe("bỏ cuộc");
		expect(fetchMock).toHaveBeenCalledTimes(2);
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
		});

		expect(book.chapters[0]?.sentences).toHaveLength(2);
		expect(book.chapters[0]?.sentences[0]?.original).toBe("Hello there.");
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
			}),
		).rejects.toThrow("không trả về đủ bản dịch");
	});
});
