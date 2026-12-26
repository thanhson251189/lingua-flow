import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, Sentence } from "../../types/models";
import {
	buildReaderOutline,
	countBookSentences,
	loadReaderHintDismissed,
	readingPercentFor,
	resolvePositionAtPercent,
	saveReaderHintDismissed,
} from "./readingNavigation";

function sentence(id: string, text: string, extra: Partial<Sentence> = {}): Sentence {
	return { id, original: text, translation: "", ...extra };
}

function makeBook(chapters: Sentence[][]): Book {
	return {
		id: "book-test",
		title: "Test Book",
		author: "Test",
		description: "",
		level: "A1",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "indigo",
		createdAt: "2026-01-01T00:00:00.000Z",
		chapters: chapters.map((sentences, index) => ({
			id: `ch-${index}`,
			orderIndex: index,
			title: index === 0 ? "Phần đầu" : `Chương ${index + 1}`,
			sentences,
		})),
	};
}

describe("readingNavigation", () => {
	const book = makeBook([
		[sentence("a0", "A0"), sentence("a1", "A1")],
		[sentence("b0", "B0"), sentence("b1", "B1"), sentence("b2", "B2")],
		[sentence("c0", "C0"), sentence("c1", "C1")],
	]);

	it("tính phần trăm theo vị trí câu toàn sách", () => {
		expect(countBookSentences(book)).toBe(7);
		expect(readingPercentFor(book, 0, 0)).toBeCloseTo(100 / 7);
		expect(readingPercentFor(book, 1, 0)).toBeCloseTo(300 / 7);
		expect(readingPercentFor(book, 2, 1)).toBe(100);
	});

	it("đổi phần trăm về chương/câu và quay vòng đúng mọi vị trí", () => {
		expect(resolvePositionAtPercent(book, 0)).toEqual({ chapterIndex: 0, sentenceIndex: 0 });
		expect(resolvePositionAtPercent(book, 100)).toEqual({ chapterIndex: 2, sentenceIndex: 1 });
		expect(resolvePositionAtPercent(book, 50)).toEqual({ chapterIndex: 1, sentenceIndex: 1 });
		for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex += 1) {
			const count = book.chapters[chapterIndex]?.sentences.length ?? 0;
			for (let sentenceIndex = 0; sentenceIndex < count; sentenceIndex += 1) {
				const percent = readingPercentFor(book, chapterIndex, sentenceIndex);
				expect(resolvePositionAtPercent(book, percent)).toEqual({ chapterIndex, sentenceIndex });
			}
		}
	});

	it("dựng mục lục từ tiêu đề mục, bỏ h1 tên sách", () => {
		const outlined = makeBook([
			[
				sentence("h1", "Test Book", { isHeading: true, headingLevel: 1 }),
				sentence("h2a", "Phần một", { isHeading: true, headingLevel: 2 }),
				sentence("p1", "Nội dung."),
				sentence("h2b", "Phần hai", { isHeading: true, headingLevel: 2 }),
			],
		]);
		const entries = buildReaderOutline(outlined);
		expect(entries.map((entry) => entry.label)).toEqual(["Phần một", "Phần hai"]);
		expect(entries[1]).toMatchObject({ chapterIndex: 0, sentenceIndex: 3, level: 2 });
	});

	it("sách một dòng không có tiêu đề mục trả rỗng để UI dùng danh sách trang", () => {
		const plain = makeBook([[sentence("a", "Một câu."), sentence("b", "Câu hai.")]]);
		expect(buildReaderOutline(plain)).toEqual([]);
	});

	it("sách nhiều chương có mục chương và tiêu đề con", () => {
		const outlined = makeBook([
			[sentence("c0", "Mở đầu"), sentence("h2", "Ý chính", { isHeading: true, headingLevel: 2 })],
			[sentence("c1", "Chương hai"), sentence("h2b", "Kết", { isHeading: true, headingLevel: 2 })],
		]);
		const entries = buildReaderOutline(outlined);
		expect(entries.map((entry) => entry.label)).toEqual(["Phần đầu", "Ý chính", "Chương 2", "Kết"]);
		expect(entries[2]).toMatchObject({ chapterIndex: 1, sentenceIndex: 0, level: 0 });
	});
});

describe("reader hint preference", () => {
	const store = new Map<string, string>();
	beforeEach(() => {
		store.clear();
		vi.stubGlobal("localStorage", {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => {
				store.set(k, v);
			},
			removeItem: (k: string) => {
				store.delete(k);
			},
			clear: () => store.clear(),
			key: (i: number) => [...store.keys()][i] ?? null,
			get length() {
				return store.size;
			},
		} satisfies Storage);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("loadReaderHintDismissed tương thích chuỗi '1' cũ và JSON true", () => {
		expect(loadReaderHintDismissed()).toBe(false);
		localStorage.setItem("linguaflow.readerHintDismissed.v1", "1");
		expect(loadReaderHintDismissed()).toBe(true);
		localStorage.removeItem("linguaflow.readerHintDismissed.v1");
		saveReaderHintDismissed();
		expect(loadReaderHintDismissed()).toBe(true);
	});
});
