import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../types/models";
import {
	decodeAppewaBookPayload,
	fetchCatalogIndex,
	loadBookChapters,
	saveLocalChapterTranslation,
} from "./catalog";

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

const BOOK_PAYLOAD = {
	chapters: [
		{
			id: "ch-0",
			orderIndex: 0,
			title: "Chapter 1",
			sentences: [
				{
					id: "0-0",
					original: "Hello.",
					translation: "Xin chào.",
					words: [["hello", "intj", "xin chào", "həˈləʊ", 0, 5]],
				},
				{ id: "0-1", original: "Bye.", translation: "Tạm biệt." },
			],
		},
	],
};

function appewaBook(id: string): Book {
	return {
		id,
		title: "Test book",
		author: "EWA",
		description: "",
		level: "A2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		isAppewa: true,
		chapters: [],
		createdAt: "2026-01-01T00:00:00.000Z",
	};
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("decodeAppewaBookPayload", () => {
	it("chuyển từ điển dạng mảng rút gọn thành WordHint", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "Chapter 1",
					sentences: [
						{
							id: "0-0",
							original: "Pride and Prejudice",
							translation: "Kiêu hãnh và định kiến",
							words: [
								["pride", "noun", "sự kiêu", "praɪd", 0, 5],
								["and", "cconj", "và", "ənd", 6, 9],
							],
						},
					],
				},
			],
		});

		expect(chapters).toHaveLength(1);
		expect(chapters[0]?.sentences[0]?.words).toEqual([
			{
				word: "pride",
				partOfSpeech: "noun",
				translation: "sự kiêu",
				ipa: "praɪd",
				textStart: 0,
			},
			{
				word: "and",
				partOfSpeech: "cconj",
				translation: "và",
				ipa: "ənd",
				textStart: 6,
			},
		]);
	});

	it("bỏ qua từ rỗng và không tạo words khi danh sách trống", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "Chapter 1",
					sentences: [
						{
							id: "0-0",
							original: "Hello.",
							translation: "Xin chào.",
							words: [["", "", "", "", 0, 0]],
						},
						{ id: "0-1", original: "Bye.", translation: "Tạm biệt." },
					],
				},
			],
		});

		expect(chapters[0]?.sentences[0]?.words).toBeUndefined();
		expect(chapters[0]?.sentences[1]?.words).toBeUndefined();
	});

	it("đánh dấu câu tiêu đề sách/chương trong dòng đọc liền mạch", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "",
					sentences: [
						{
							id: "s-0",
							original: "A Scandal in Bohemia",
							translation: "Vụ tai tiếng xứ Bohemia",
							isHeading: true,
							headingLevel: 1,
						},
						{
							id: "s-1",
							original: "Chapter 1. A Visitor with a Mask",
							translation: "Chương 1. Một vị khách đeo mặt nạ",
							isHeading: true,
							headingLevel: 2,
						},
						{
							id: "s-2",
							original: "To Sherlock Holmes...",
							translation: "Đối với Sherlock Holmes...",
						},
					],
				},
			],
		});

		const sentences = chapters[0]?.sentences ?? [];
		expect(sentences[0]).toMatchObject({ isHeading: true, headingLevel: 1 });
		expect(sentences[1]).toMatchObject({ isHeading: true, headingLevel: 2 });
		expect(sentences[2]?.isHeading).toBeUndefined();
	});

	it("đọc được mốc thời gian audio từng câu (playmap) nếu có", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "",
					sentences: [
						{
							id: "s-0",
							original: "Hello.",
							translation: "Xin chào.",
							audioStart: 1500,
						},
						{ id: "s-1", original: "Bye.", translation: "Tạm biệt." },
					],
				},
			],
		});

		const sentences = chapters[0]?.sentences ?? [];
		expect(sentences[0]?.audioStart).toBe(1500);
		expect(sentences[1]?.audioStart).toBeUndefined();
	});

	it("đọc mốc kết thúc audio (audioEnd) nếu là số hữu hạn không nhỏ hơn audioStart", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "",
					sentences: [
						{
							id: "s-0",
							original: "Hello.",
							translation: "Xin chào.",
							audioStart: 1500,
							audioEnd: 3200,
						},
						{
							id: "s-1",
							original: "Again.",
							translation: "Lần nữa.",
							audioStart: 3200,
							audioEnd: 3200,
						},
						{
							id: "s-2",
							original: "End only.",
							translation: "Chỉ có mốc kết thúc.",
							audioEnd: 5000,
						},
					],
				},
			],
		});

		const sentences = chapters[0]?.sentences ?? [];
		expect(sentences[0]).toMatchObject({ audioStart: 1500, audioEnd: 3200 });
		expect(sentences[1]).toMatchObject({ audioStart: 3200, audioEnd: 3200 });
		expect(sentences[2]?.audioStart).toBeUndefined();
		expect(sentences[2]?.audioEnd).toBe(5000);
	});

	it("bỏ audioEnd không hợp lệ (nhỏ hơn audioStart, âm, không hữu hạn hoặc sai kiểu)", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "",
					sentences: [
						{ id: "s-0", original: "A.", translation: "", audioStart: 1500, audioEnd: 1499 },
						{ id: "s-1", original: "B.", translation: "", audioStart: 1500, audioEnd: Number.NaN },
						{
							id: "s-2",
							original: "C.",
							translation: "",
							audioStart: 1500,
							audioEnd: Number.POSITIVE_INFINITY,
						},
						{ id: "s-3", original: "D.", translation: "", audioStart: 1500, audioEnd: "3200" },
						{ id: "s-4", original: "E.", translation: "", audioEnd: -1 },
					],
				},
			],
		});

		const sentences = chapters[0]?.sentences ?? [];
		for (const sentence of sentences) expect(sentence.audioEnd).toBeUndefined();
		expect(sentences[0]?.audioStart).toBe(1500);
		expect(sentences[4]?.audioStart).toBeUndefined();
	});

	it("ném lỗi khi payload sai định dạng", () => {
		expect(() => decodeAppewaBookPayload({})).toThrow("không đúng định dạng");
	});
});

describe("loadBookChapters", () => {
	it("ghép bản dịch AI đã lưu khi mở lại sách từ cache chương", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(BOOK_PAYLOAD)))),
		);
		const book = appewaBook("appewa-cache-merge");

		const first = await loadBookChapters(book);
		expect(first[0]?.sentences[0]?.translation).toBe("Xin chào.");

		saveLocalChapterTranslation(book.id, 0, [
			{ id: "0-0", original: "Hello.", translation: "Chào bạn." },
			{ id: "0-1", original: "Bye.", translation: "Tạm biệt nhé." },
		]);
		const second = await loadBookChapters(book);

		expect(second[0]?.sentences[0]?.translation).toBe("Chào bạn.");
		// Bản dịch chỉ có {id, original, translation}: từ điển theo vị trí của bản gốc phải được giữ.
		expect(second[0]?.sentences[0]?.words?.[0]?.word).toBe("hello");
	});

	it("ghép bản dịch đã lưu ngay lần tải đầu từ file sách", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(BOOK_PAYLOAD)))),
		);
		const book = appewaBook("appewa-decode-merge");
		saveLocalChapterTranslation(book.id, 0, [
			{ id: "0-0", original: "Hello.", translation: "Chào bạn." },
			{ id: "0-1", original: "Bye.", translation: "Tạm biệt nhé." },
		]);

		const chapters = await loadBookChapters(book);
		expect(chapters[0]?.sentences.map((sentence) => sentence.translation)).toEqual([
			"Chào bạn.",
			"Tạm biệt nhé.",
		]);
	});

	it("bỏ qua bản dịch lệch số câu hoặc lệch id", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(BOOK_PAYLOAD)))),
		);
		const shortBook = appewaBook("appewa-short-translation");
		saveLocalChapterTranslation(shortBook.id, 0, [
			{ id: "0-0", original: "Hello.", translation: "Chào bạn." },
		]);
		expect((await loadBookChapters(shortBook))[0]?.sentences[0]?.translation).toBe("Xin chào.");

		const mismatchBook = appewaBook("appewa-id-mismatch");
		saveLocalChapterTranslation(mismatchBook.id, 0, [
			{ id: "x-0", original: "Hello.", translation: "Chào bạn." },
			{ id: "x-1", original: "Bye.", translation: "Tạm biệt nhé." },
		]);
		expect((await loadBookChapters(mismatchBook))[0]?.sentences[0]?.translation).toBe("Xin chào.");
	});
});

describe("fetchCatalogIndex", () => {
	it("lỗi mạng thì báo lỗi và không cache kết quả rỗng", async () => {
		const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
		vi.stubGlobal("fetch", fetchMock);

		await expect(fetchCatalogIndex()).rejects.toThrow();
		await expect(fetchCatalogIndex()).rejects.toThrow();
		// Mỗi lần gọi là 1 request index; lần hai vẫn thử lại chứ không dùng cache rỗng.
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
