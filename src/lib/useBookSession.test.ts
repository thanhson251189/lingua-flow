import { describe, expect, it, vi } from "vitest";
import type { Book, Chapter } from "../types/models";
import { createBookSessionStore } from "./useBookSession";

function makeChapter(id: string, text = "Hello world."): Chapter {
	return {
		id,
		orderIndex: 0,
		title: "Ch 1",
		sentences: [{ id: "s1", original: text, translation: "" }],
	};
}

function makeBook(id: string, chapters: Chapter[] = []): Book {
	return {
		id,
		title: `Book ${id}`,
		author: "Author",
		description: "",
		level: "A2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		createdAt: "2026-01-01T00:00:00.000Z",
		chapters,
	};
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe("createBookSessionStore", () => {
	it("openBookDetail chọn biến thể tiến độ cao nhất (trừ khi tắt autoPick) và chống race tải chương", async () => {
		const firstReq = deferred<Chapter[]>();
		const secondReq = deferred<Chapter[]>();
		const loadChapters = vi.fn((book: Book) =>
			book.id === "v2" ? firstReq.promise : secondReq.promise,
		);
		const store = createBookSessionStore({
			loadChapters,
			navigate: (_dir, update) => update(),
			onRecordReadingMinutes: vi.fn(),
		});

		const v1 = makeBook("v1");
		const v2 = makeBook("v2");
		store.openBookDetail(v1, () => v2);
		expect(store.getSnapshot().detailBook?.id).toBe("v2");
		expect(store.getSnapshot().loadingDetailChapters).toBe(true);

		store.openBookDetail(v1, () => v2, { autoPickProgressedVariant: false });
		expect(store.getSnapshot().detailBook?.id).toBe("v1");

		// Kết quả cũ của v2 về sau phải bị bỏ qua.
		firstReq.resolve([makeChapter("old")]);
		await Promise.resolve();
		await Promise.resolve();
		expect(store.getSnapshot().detailBook?.id).toBe("v1");
		expect(store.getSnapshot().detailBook?.chapters).toEqual([]);
		expect(store.getSnapshot().loadingDetailChapters).toBe(true);

		secondReq.resolve([makeChapter("fresh")]);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(store.getSnapshot().detailBook?.chapters[0]?.id).toBe("fresh");
		expect(store.getSnapshot().loadingDetailChapters).toBe(false);
	});

	it("startReading tải chương, hủy khi closeBooks giữa chừng và báo lỗi khi thất bại", async () => {
		const pending = deferred<Chapter[]>();
		const failReq = deferred<Chapter[]>();
		const loadChapters = vi.fn((book: Book) =>
			book.id === "b1" ? pending.promise : failReq.promise,
		);
		const store = createBookSessionStore({
			loadChapters,
			navigate: (_dir, update) => update(),
			onRecordReadingMinutes: vi.fn(),
		});

		const p1 = store.startReading(makeBook("b1"), true);
		expect(store.getSnapshot().loadingBook).toBe(true);
		expect(store.getSnapshot().readerAutoPlay).toBe(true);

		store.closeBooks();
		pending.resolve([makeChapter("c1")]);
		await p1;
		expect(store.getSnapshot().activeBook).toBeNull();
		expect(store.getSnapshot().loadingBook).toBe(false);

		const p2 = store.startReading(makeBook("b2"), false);
		failReq.reject(new Error("Mất mạng"));
		await p2;
		expect(store.getSnapshot().activeBook).toBeNull();
		expect(store.getSnapshot().bookLoadError).toBe("Mất mạng");
		expect(store.getSnapshot().loadingBook).toBe(false);
	});

	it("đồng hồ đọc ghi phút khi thoát/thảo luận/ẩn tab và không cộng lúc máy ngủ", async () => {
		let currentMs = 1_000_000;
		const onRecord = vi.fn();
		const store = createBookSessionStore({
			loadChapters: async () => [],
			navigate: (_dir, update) => update(),
			onRecordReadingMinutes: onRecord,
			now: () => currentMs,
		});

		const book = makeBook("b1", [makeChapter("c1")]);
		await store.startReading(book);

		currentMs += 120_000;
		store.handleVisibilityChange(true);
		expect(onRecord).toHaveBeenCalledTimes(1);
		expect(onRecord).toHaveBeenLastCalledWith(2);

		// Đang ẩn tab 10 phút thì không cộng ảo khi quay lại.
		currentMs += 600_000;
		store.handleVisibilityChange(false);
		currentMs += 180_000;
		store.discussActiveBook();
		expect(onRecord).toHaveBeenCalledTimes(2);
		expect(onRecord).toHaveBeenLastCalledWith(3);
		expect(store.getSnapshot().activeBook).toBeNull();
		expect(store.getSnapshot().detailBook?.id).toBe("b1");
		expect(store.getSnapshot().openBookInDiscussion).toBe(true);

		await store.startReading(book);
		currentMs += 60_000;
		store.backFromReader();
		expect(onRecord).toHaveBeenCalledTimes(3);
		expect(onRecord).toHaveBeenLastCalledWith(1);
	});

	it("handleBookMigrated và handleChapterUpdatedInView chỉ cập nhật đúng bookId", async () => {
		const store = createBookSessionStore({
			loadChapters: async () => [],
			navigate: (_dir, update) => update(),
			onRecordReadingMinutes: vi.fn(),
		});
		const localBook = makeBook("local-1", [makeChapter("c1", "Old")]);
		const cloudBook = makeBook("cloud-1", [makeChapter("c1", "Cloud")]);

		store.openBookDetail(localBook, (b) => b);
		await store.startReading(localBook);

		store.handleBookMigrated("other-id", makeBook("wrong"));
		expect(store.getSnapshot().activeBook?.id).toBe("local-1");

		store.handleBookMigrated("local-1", cloudBook);
		expect(store.getSnapshot().activeBook?.id).toBe("cloud-1");
		expect(store.getSnapshot().detailBook?.id).toBe("cloud-1");

		store.handleChapterUpdatedInView("cloud-1", (chapters) =>
			chapters.map((ch) => ({ ...ch, title: "Updated" })),
		);
		expect(store.getSnapshot().activeBook?.chapters[0]?.title).toBe("Updated");
		expect(store.getSnapshot().detailBook?.chapters[0]?.title).toBe("Updated");
	});
});
