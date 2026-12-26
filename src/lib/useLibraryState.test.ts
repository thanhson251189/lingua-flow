import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, Chapter } from "../types/models";
import { loadDeletedBookIds, loadPendingChapterSyncs } from "./storage";
import { createFakeSyncCloud, createFakeSyncSession, MemoryStorage } from "./testHelpers";
import { createLibraryStore } from "./useLibraryState";

const CLOUD_BOOK_ID = "11111111-1111-4111-8111-111111111111";
const CLOUD_CHAPTER_ID = "22222222-2222-4222-8222-222222222222";

function makeChapter(id: string, title = "Ch 1"): Chapter {
	return {
		id,
		orderIndex: 0,
		title,
		sentences: [{ id: "s1", original: "Hello.", translation: "" }],
	};
}

function makeBook(
	id: string,
	title = "Test Book",
	chapters: Chapter[] = [makeChapter("c1")],
): Book {
	return {
		id,
		title,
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

async function flushPromises() {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createLibraryStore", () => {
	it("thêm sách local rồi migrate sang UUID cloud, chuyển tiếp tiến độ và yêu thích qua syncCloudWrite", async () => {
		const localBook = makeBook("local-1", "My Story");
		const cloudBook = makeBook(CLOUD_BOOK_ID, "My Story", [makeChapter(CLOUD_CHAPTER_ID)]);
		const onBookMigrated = vi.fn();
		const { session, syncWrites } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud({ saveCloudBook: vi.fn(async () => cloudBook) });
		const store = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloud,
			getOnBookMigrated: () => onBookMigrated,
			getOnChapterUpdatedInView: () => () => {},
		});

		store.handleSaveProgress({
			bookId: "local-1",
			chapterId: "c1",
			sentenceIndex: 0,
			percent: 40,
			updatedAt: "2026-01-01T00:00:00.000Z",
		});
		store.handleToggleFavorite("local-1");
		store.handleAddBook(localBook);

		await flushPromises();

		expect(onBookMigrated).toHaveBeenCalledWith("local-1", cloudBook);
		expect(store.getSnapshot().customBooks[0]?.id).toBe(CLOUD_BOOK_ID);
		expect(store.getSnapshot().progressMap[CLOUD_BOOK_ID]?.percent).toBe(40);
		expect(store.getSnapshot().progressMap["local-1"]).toBeUndefined();
		expect(store.getSnapshot().favorites).toEqual([CLOUD_BOOK_ID]);
		expect(cloud.upsertUserState).toHaveBeenCalledWith(
			"user-1",
			"readingProgress",
			expect.objectContaining({ [CLOUD_BOOK_ID]: expect.objectContaining({ percent: 40 }) }),
			{ throwOnError: true },
		);
		expect(cloud.upsertUserState).toHaveBeenCalledWith("user-1", "favorites", [CLOUD_BOOK_ID], {
			throwOnError: true,
		});
		expect(syncWrites).toContain("Không đồng bộ được tiến độ đọc sau khi tạo sách");
		expect(syncWrites).toContain("Không đồng bộ được danh sách yêu thích sau khi tạo sách");
	});

	it("đánh dấu sync error và không throw unhandled rejection khi saveCloudBook thất bại", async () => {
		const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
		const { session, hasError } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud({
			saveCloudBook: vi.fn(async () => {
				throw new Error("network down");
			}),
		});
		const store = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloud,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => () => {},
		});

		store.handleAddBook(makeBook("local-err", "Offline Book"));
		await flushPromises();

		expect(hasError()).toBe(true);
		expect(warnSpy).toHaveBeenCalledWith(
			"Không đồng bộ được sách mới lên cloud:",
			expect.any(Error),
		);
		warnSpy.mockRestore();
	});

	it("xóa sách ghi tombstone: xóa thành công thì gỡ tombstone, lỗi thì giữ và báo sync error", async () => {
		const { session, hasError } = createFakeSyncSession("user-1");
		const cloudOk = createFakeSyncCloud();
		const storeOk = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloudOk,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => () => {},
		});
		storeOk.applySyncPatch({ customBooks: [makeBook(CLOUD_BOOK_ID)] });
		storeOk.handleDeleteBook(CLOUD_BOOK_ID);
		await flushPromises();
		expect(loadDeletedBookIds()).toEqual([]);

		const { session: errSession, hasError: errFlag } = createFakeSyncSession("user-1");
		const cloudErr = createFakeSyncCloud({
			deleteCloudBook: vi.fn(async () => {
				throw new Error("offline");
			}),
		});
		const storeErr = createLibraryStore({
			getSession: () => errSession,
			getCloud: () => cloudErr,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => () => {},
		});
		storeErr.applySyncPatch({ customBooks: [makeBook(CLOUD_BOOK_ID)] });
		storeErr.handleDeleteBook(CLOUD_BOOK_ID);
		await flushPromises();
		expect(loadDeletedBookIds()).toContain(CLOUD_BOOK_ID);
		expect(errFlag()).toBe(true);
		expect(hasError()).toBe(false);
	});

	it("gom yêu thích theo bản đại diện và chọn biến thể có tiến độ cao nhất", () => {
		const v1 = makeBook("v1");
		const v2 = makeBook("v2");
		const { session } = createFakeSyncSession(null);
		const cloud = createFakeSyncCloud();
		const store = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloud,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => () => {},
		});
		store.setBookGrouping(
			(id) => (id === "v1" || id === "v2" ? "v1" : id),
			new Map([["v1", [v1, v2]]]),
		);

		store.handleToggleFavorite("v2");
		expect(store.getSnapshot().favorites).toEqual(["v1"]);
		store.handleToggleFavorite("v1");
		expect(store.getSnapshot().favorites).toEqual([]);

		store.handleSaveProgress({
			bookId: "v1",
			chapterId: "c1",
			sentenceIndex: 0,
			percent: 20,
			updatedAt: "2026-01-01T00:00:00.000Z",
		});
		store.handleSaveProgress({
			bookId: "v2",
			chapterId: "c1",
			sentenceIndex: 0,
			percent: 75,
			updatedAt: "2026-01-02T00:00:00.000Z",
		});
		expect(store.pickBestProgressedVariant(v1).id).toBe("v2");
	});

	it("cập nhật chương sách cloud ghi hàng đợi đồng bộ và resetState xóa sạch", async () => {
		const onChapterUpdatedInView = vi.fn();
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloud,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => onChapterUpdatedInView,
		});
		const chapter = makeChapter(CLOUD_CHAPTER_ID);
		const updatedChapter: Chapter = {
			...chapter,
			sentences: [{ id: "s1", original: "Hello.", translation: "Xin chào." }],
		};

		store.applySyncPatch({ customBooks: [makeBook(CLOUD_BOOK_ID, "Cloud", [chapter])] });
		store.handleUpdateBookChapter(CLOUD_BOOK_ID, 0, updatedChapter);
		await flushPromises();

		expect(onChapterUpdatedInView).toHaveBeenCalledTimes(1);
		expect(cloud.updateCloudChapter).toHaveBeenCalledWith(CLOUD_CHAPTER_ID, updatedChapter, {
			throwOnError: true,
		});
		expect(loadPendingChapterSyncs()).toEqual([]);

		store.resetState();
		expect(store.getSyncSlice().customBooks).toEqual([]);
		expect(store.getSyncSlice().favorites).toEqual([]);
		expect(store.getSyncSlice().progressMap).toEqual({});
	});

	it("reloadFromStorage đọc lại cả deletedBookIds mà không ghi ngược localStorage", () => {
		const { session } = createFakeSyncSession(null);
		const cloud = createFakeSyncCloud();
		const store = createLibraryStore({
			getSession: () => session,
			getCloud: () => cloud,
			getOnBookMigrated: () => () => {},
			getOnChapterUpdatedInView: () => () => {},
		});
		localStorage.setItem("linguaflow.deleted_books.v1", JSON.stringify([CLOUD_BOOK_ID]));
		localStorage.setItem("linguaflow.favorites.v1", JSON.stringify(["b-fav"]));
		localStorage.setItem(
			"linguaflow.custom_books.v1",
			JSON.stringify([makeBook("b-new", "New Book")]),
		);
		localStorage.setItem(
			"linguaflow.reading_progress.v1",
			JSON.stringify({
				"b-new": {
					bookId: "b-new",
					chapterId: "c1",
					sentenceIndex: 2,
					percent: 50,
					updatedAt: "2026-01-03T00:00:00.000Z",
				},
			}),
		);

		const setItemSpy = vi.spyOn(localStorage, "setItem");
		store.reloadFromStorage();

		expect(store.getSnapshot().favorites).toEqual(["b-fav"]);
		expect(store.getSnapshot().customBooks.map((b) => b.id)).toEqual(["b-new"]);
		expect(store.getSnapshot().progressMap["b-new"]?.percent).toBe(50);
		expect(store.getSyncSlice().deletedBookIds).toContain(CLOUD_BOOK_ID);
		expect(setItemSpy).not.toHaveBeenCalled();
	});
});
