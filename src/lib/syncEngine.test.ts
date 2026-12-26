import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book, Chapter, ReadingProgress, SavedWord, WordReviewLog } from "../types/models";
import type { RealtimeSyncCallbacks } from "./cloudSync";
import { emptyCourseProgress } from "./courseProgress";
import { defaultInventory } from "./shop";
import type { PendingChapterSync } from "./storage";
import {
	attachUserRealtimeSync,
	enqueueAndSyncChapterUpdate,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncLocalStoreAdapter,
	syncUserAccountOnLogin,
} from "./syncEngine";
import { defaultStats } from "./userStats";

const CLOUD_BOOK_ID = "11111111-1111-4111-8111-111111111111";
const CLOUD_BOOK_ID_2 = "22222222-2222-4222-8222-222222222222";
const CLOUD_CHAPTER_ID = "33333333-3333-4333-8333-333333333333";

function makeWord(word: string, overrides: Partial<SavedWord> = {}): SavedWord {
	return {
		id: `w-${word}`,
		word,
		normalizedWord: word.toLowerCase(),
		translation: `nghĩa ${word}`,
		ipa: "",
		partOfSpeech: "",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: "2026-01-01T00:00:00.000Z",
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function makeBook(id: string, title: string, chapters: Chapter[] = []): Book {
	return {
		id,
		title,
		author: "Test",
		description: "",
		level: "A2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		createdAt: "2026-01-01T00:00:00.000Z",
		chapters,
	};
}

function createMemoryLocal(initial: Partial<SyncableUserState> = {}) {
	let state: SyncableUserState = {
		savedWords: [],
		wordStates: {},
		customBooks: [],
		progressMap: {},
		courseProgress: emptyCourseProgress(),
		stats: defaultStats(),
		favorites: [],
		inventory: defaultInventory(),
		deletedBookIds: new Set<string>(),
		...initial,
	};
	let reviewLogs: WordReviewLog[] = [];
	let pendingSyncs: PendingChapterSync[] = [];
	const migratedBooks = new Map<string, Book>();

	const adapter: SyncLocalStoreAdapter = {
		getState: () => state,
		applyPatch: (patch) => {
			if (patch.migratedBooks) {
				for (const [oldId, book] of patch.migratedBooks) {
					migratedBooks.set(oldId, book);
				}
			}
			const { migratedBooks: _mb, ...rest } = patch;
			state = { ...state, ...rest };
		},
		loadReviewLogs: () => reviewLogs,
		saveReviewLogs: (logs) => {
			reviewLogs = logs;
		},
		loadPendingChapterSyncs: () => pendingSyncs,
		savePendingChapterSyncs: (entries) => {
			pendingSyncs = entries;
		},
	};

	return {
		adapter,
		getState: () => state,
		getPending: () => pendingSyncs,
		setPending: (entries: PendingChapterSync[]) => {
			pendingSyncs = entries;
		},
		getMigratedBooks: () => migratedBooks,
	};
}

function createFakeCloud(overrides: Partial<SyncCloudAdapter> = {}) {
	let capturedCallbacks: RealtimeSyncCallbacks | null = null;
	const unsubscribe = vi.fn();
	const adapter: SyncCloudAdapter = {
		fetchCloudWords: vi.fn(async () => []),
		upsertCloudWord: vi.fn(async () => {}),
		deleteCloudWord: vi.fn(async () => {}),
		upsertCloudWordsBatch: vi.fn(async () => {}),
		fetchCloudReviewLogs: vi.fn(async () => []),
		pushReviewLogs: vi.fn(async () => {}),
		fetchUserState: vi.fn(async () => null),
		upsertUserState: vi.fn(async () => {}),
		updateCloudChapter: vi.fn(async () => {}),
		deleteCloudBook: vi.fn(async () => {}),
		fetchCloudBooks: vi.fn(async () => []),
		saveCloudBook: vi.fn(async (_u, book) => book),
		fetchCloudProgress: vi.fn(async () => ({})),
		subscribeUserRealtime: vi.fn((_u, callbacks) => {
			capturedCallbacks = callbacks;
			return unsubscribe;
		}),
		...overrides,
	};
	return {
		adapter,
		getCallbacks: () => capturedCallbacks,
		unsubscribe,
	};
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("syncEngine", () => {
	describe("syncUserAccountOnLogin", () => {
		it("gộp hai chiều toàn bộ loại dữ liệu và chỉ đẩy phần lệch", async () => {
			const localWord = makeWord("apple");
			const cloudWord = makeWord("banana");
			const local = createMemoryLocal({
				savedWords: [localWord],
				wordStates: { known1: { state: "known", updatedAt: "2026-01-02T00:00:00.000Z" } },
				progressMap: {
					b1: {
						bookId: "b1",
						chapterId: "c1",
						sentenceIndex: 5,
						percent: 50,
						updatedAt: "2026-01-02T00:00:00.000Z",
					},
				},
				courseProgress: { lessons: { "l-1": 80 }, claimedSections: [] },
				stats: { ...defaultStats(), xp: 120, coins: 40 },
				favorites: ["b1"],
				inventory: { hintTokens: 2, xpBoostUntil: null },
			});
			const cloud = createFakeCloud({
				fetchCloudWords: vi.fn(async () => [cloudWord]),
				fetchUserState: vi.fn(async (_u, key) => {
					if (key === "wordStates") {
						return { ignored1: { state: "ignored", updatedAt: "2026-01-01T00:00:00.000Z" } };
					}
					if (key === "readingProgress") {
						return {
							b2: {
								bookId: "b2",
								chapterId: "c2",
								sentenceIndex: 2,
								percent: 20,
								updatedAt: "2026-01-01T00:00:00.000Z",
							},
						};
					}
					if (key === "courseProgress") {
						return { lessons: { "l-2": 90 }, claimedSections: [] };
					}
					if (key === "userStats") {
						return { ...defaultStats(), xp: 80, coins: 100 };
					}
					if (key === "favorites") return ["b2"];
					if (key === "shopInventory") return { hintTokens: 5, xpBoostUntil: null };
					return null;
				}),
			});

			const result = await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(result.hadError).toBe(false);
			const state = local.getState();
			expect(state.savedWords.map((w) => w.normalizedWord).sort()).toEqual(["apple", "banana"]);
			expect(Object.keys(state.wordStates).sort()).toEqual(["ignored1", "known1"]);
			expect(Object.keys(state.progressMap).sort()).toEqual(["b1", "b2"]);
			expect(Object.keys(state.courseProgress.lessons).sort()).toEqual(["l-1", "l-2"]);
			expect(state.stats.xp).toBe(120);
			// coins ưu tiên bản có xp cao hơn (local) để không hồi sinh xu đã tiêu
			expect(state.stats.coins).toBe(40);
			expect(state.favorites.sort()).toEqual(["b1", "b2"]);
			expect(state.inventory.hintTokens).toBe(5);
			expect(cloud.adapter.upsertCloudWordsBatch).toHaveBeenCalledTimes(1);
			expect(cloud.adapter.upsertUserState).toHaveBeenCalledWith(
				"user-1",
				"readingProgress",
				expect.objectContaining({ b1: expect.anything(), b2: expect.anything() }),
				{ throwOnError: true },
			);
		});

		it("gộp nhật ký ôn tập (union theo id) và bỏ qua lỗi bảng chưa migrate mà không set hadError", async () => {
			const localLog: WordReviewLog = {
				id: "log-local",
				wordKey: "apple",
				reviewedAt: "2026-01-01T00:00:00.000Z",
				rating: 3,
				stateBefore: 0,
				dueBefore: "2026-01-01T00:00:00.000Z",
				scheduledDaysBefore: 0,
				elapsedDays: 0,
				stabilityBefore: 0,
				difficultyBefore: 0,
				stabilityAfter: 3,
				difficultyAfter: 5,
				dueAfter: "2026-01-04T00:00:00.000Z",
				scheduledDaysAfter: 3,
				early: false,
				mode: "flashcard",
				source: "manual",
			};
			const cloudLog: WordReviewLog = {
				...localLog,
				id: "log-cloud",
				wordKey: "banana",
			};
			const local = createMemoryLocal();
			local.adapter.saveReviewLogs([localLog]);
			const pushReviewLogs = vi.fn(async () => {});
			const cloud = createFakeCloud({
				fetchCloudReviewLogs: vi.fn(async () => [cloudLog]),
				pushReviewLogs,
			});

			const okResult = await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});
			expect(okResult.hadError).toBe(false);
			expect(
				local.adapter
					.loadReviewLogs()
					.map((l) => l.id)
					.sort(),
			).toEqual(["log-cloud", "log-local"]);
			expect(pushReviewLogs).toHaveBeenCalledWith("user-1", [localLog]);

			const missingTableCloud = createFakeCloud({
				fetchCloudReviewLogs: vi.fn(async () => {
					throw new Error("relation word_review_logs does not exist");
				}),
			});
			const warnResult = await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: missingTableCloud.adapter,
			});
			expect(warnResult.hadError).toBe(false);
		});

		it("gộp 1 chiều bảng reading_progress cũ với user_state['readingProgress'] và local", async () => {
			const local = createMemoryLocal({
				progressMap: {
					bLocal: {
						bookId: "bLocal",
						chapterId: "c1",
						sentenceIndex: 1,
						percent: 10,
						updatedAt: "2026-01-01T00:00:00.000Z",
					},
				},
			});
			const cloud = createFakeCloud({
				fetchCloudProgress: vi.fn(async () => ({
					bLegacy: {
						bookId: "bLegacy",
						chapterId: "c2",
						sentenceIndex: 3,
						percent: 30,
						updatedAt: "2026-01-02T00:00:00.000Z",
					},
				})),
				fetchUserState: vi.fn(async (_u, key) =>
					key === "readingProgress"
						? {
								bState: {
									bookId: "bState",
									chapterId: "c3",
									sentenceIndex: 6,
									percent: 60,
									updatedAt: "2026-01-03T00:00:00.000Z",
								},
							}
						: null,
				),
			});

			await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(Object.keys(local.getState().progressMap).sort()).toEqual([
				"bLegacy",
				"bLocal",
				"bState",
			]);
		});

		it("đẩy bù pendingChapterSyncs TRƯỚC khi fetchCloudBooks và giữ lại nếu lỗi", async () => {
			const order: string[] = [];
			const chapter: Chapter = {
				id: CLOUD_CHAPTER_ID,
				orderIndex: 0,
				title: "Ch 1",
				sentences: [{ id: "s1", original: "Hi", translation: "Xin chào" }],
			};
			const local = createMemoryLocal({
				customBooks: [makeBook(CLOUD_BOOK_ID, "Book 1", [chapter])],
			});
			local.setPending([
				{ bookId: CLOUD_BOOK_ID, chapterId: CLOUD_CHAPTER_ID, updatedAt: "2026-01-01T00:00:00Z" },
			]);
			const cloud = createFakeCloud({
				updateCloudChapter: vi.fn(async () => {
					order.push("updateCloudChapter");
					throw new Error("Mất mạng");
				}),
				fetchCloudBooks: vi.fn(async () => {
					order.push("fetchCloudBooks");
					return [];
				}),
			});

			const result = await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(result.hadError).toBe(true);
			expect(order).toEqual(["updateCloudChapter", "fetchCloudBooks"]);
			expect(local.getPending()).toHaveLength(1);
		});

		it("upload sách local sang cloud UUID, migrate progressMap, favorites và migratedBooks", async () => {
			const localBook = makeBook("local-1", "Offline Story");
			const syncedBook = makeBook(CLOUD_BOOK_ID, "Offline Story");
			const local = createMemoryLocal({
				customBooks: [localBook],
				progressMap: {
					"local-1": {
						bookId: "local-1",
						chapterId: "c1",
						sentenceIndex: 3,
						percent: 30,
						updatedAt: "2026-01-02T00:00:00.000Z",
					},
				},
				favorites: ["local-1"],
			});
			const cloud = createFakeCloud({
				saveCloudBook: vi.fn(async () => syncedBook),
			});

			await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(local.getState().customBooks.map((b) => b.id)).toEqual([CLOUD_BOOK_ID]);
			expect(local.getState().progressMap[CLOUD_BOOK_ID]?.bookId).toBe(CLOUD_BOOK_ID);
			expect(local.getState().progressMap["local-1"]).toBeUndefined();
			expect(local.getState().favorites).toEqual([CLOUD_BOOK_ID]);
			expect(local.getMigratedBooks().get("local-1")?.id).toBe(CLOUD_BOOK_ID);
		});

		it("dọn sách mồ côi trên cloud nếu người dùng xóa sách trong lúc đang upload", async () => {
			const localBook = makeBook("local-1", "Will Delete");
			const syncedBook = makeBook(CLOUD_BOOK_ID, "Will Delete");
			const local = createMemoryLocal({ customBooks: [localBook] });
			const cloud = createFakeCloud({
				saveCloudBook: vi.fn(async () => {
					local.adapter.applyPatch({ deletedBookIds: new Set(["local-1"]) });
					return syncedBook;
				}),
			});

			await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(cloud.adapter.deleteCloudBook).toHaveBeenCalledWith("user-1", CLOUD_BOOK_ID, {
				throwOnError: true,
			});
			expect(local.getState().deletedBookIds.size).toBe(0);
			expect(local.getState().customBooks).toHaveLength(0);
		});

		it("chỉ gỡ tombstone deletedBookIds khi deleteCloudBook thành công", async () => {
			const local = createMemoryLocal({
				deletedBookIds: new Set([CLOUD_BOOK_ID, CLOUD_BOOK_ID_2]),
			});
			const cloud = createFakeCloud({
				deleteCloudBook: vi.fn(async (_u, id) => {
					if (id === CLOUD_BOOK_ID_2) throw new Error("Xóa thất bại");
				}),
			});

			const result = await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(result.hadError).toBe(true);
			expect(local.getState().deletedBookIds.has(CLOUD_BOOK_ID)).toBe(false);
			expect(local.getState().deletedBookIds.has(CLOUD_BOOK_ID_2)).toBe(true);
		});

		it("không ghi đè state cục bộ khi phiên bị hủy giữa chừng", async () => {
			let active = true;
			const local = createMemoryLocal({ savedWords: [makeWord("keep")] });
			const cloud = createFakeCloud({
				fetchCloudWords: vi.fn(async () => {
					active = false;
					return [makeWord("stale")];
				}),
			});

			await syncUserAccountOnLogin({
				userId: "user-1",
				isCurrent: () => active,
				local: local.adapter,
				cloud: cloud.adapter,
			});

			expect(local.getState().savedWords.map((w) => w.normalizedWord)).toEqual(["keep"]);
		});
	});

	describe("attachUserRealtimeSync", () => {
		it("gộp user_state, word upsert, word delete (giữ từ mới tạo <30s) và debounce/retry sách", async () => {
			vi.useFakeTimers();
			const now = Date.parse("2026-06-01T12:00:00.000Z");
			const freshWord = makeWord("fresh", {
				createdAt: new Date(now - 5_000).toISOString(),
			});
			const oldWord = makeWord("old", {
				createdAt: new Date(now - 120_000).toISOString(),
			});
			const local = createMemoryLocal({
				savedWords: [freshWord, oldWord],
				customBooks: [makeBook("local-only", "Local")],
			});

			let bookFetchCount = 0;
			const cloud = createFakeCloud({
				fetchCloudWords: vi.fn(async () => [makeWord("remote")]),
				fetchCloudBooks: vi.fn(async () => {
					bookFetchCount += 1;
					if (bookFetchCount === 1) {
						return [makeBook(CLOUD_BOOK_ID, "Pending", [])];
					}
					return [
						makeBook(CLOUD_BOOK_ID, "Ready", [
							{
								id: CLOUD_CHAPTER_ID,
								orderIndex: 0,
								title: "Ch 1",
								sentences: [{ id: "s1", original: "Hi", translation: "" }],
							},
						]),
					];
				}),
			});

			const cleanup = attachUserRealtimeSync({
				userId: "user-1",
				isCurrent: () => true,
				local: local.adapter,
				cloud: cloud.adapter,
				booksDebounceMs: 100,
				emptyChapterRetryMs: 200,
				nowMs: () => now,
			});

			const callbacks = cloud.getCallbacks();
			expect(callbacks).not.toBeNull();

			// readingProgress realtime
			const remoteProgress: Record<string, ReadingProgress> = {
				b1: {
					bookId: "b1",
					chapterId: "c1",
					sentenceIndex: 4,
					percent: 40,
					updatedAt: "2026-06-01T11:59:00.000Z",
				},
			};
			callbacks?.onUserStateChange("readingProgress", remoteProgress);
			expect(local.getState().progressMap.b1?.percent).toBe(40);

			callbacks?.onUserStateChange("courseProgress", {
				lessons: { "l-rt": 95 },
				claimedSections: [],
			});
			expect(local.getState().courseProgress.lessons["l-rt"]).toBe(95);

			callbacks?.onUserStateChange("userStats", { ...defaultStats(), xp: 250, coins: 15 });
			expect(local.getState().stats.xp).toBe(250);

			callbacks?.onUserStateChange("favorites", ["fav-1", "fav-2"]);
			expect(local.getState().favorites).toEqual(["fav-1", "fav-2"]);

			callbacks?.onUserStateChange("wordStates", {
				knownRt: { state: "known", updatedAt: "2026-06-01T12:00:00.000Z" },
			});
			expect(local.getState().wordStates.knownRt?.state).toBe("known");

			callbacks?.onUserStateChange("shopInventory", { hintTokens: 9, xpBoostUntil: null });
			expect(local.getState().inventory.hintTokens).toBe(9);

			callbacks?.onWordUpsert(makeWord("cherry"));
			expect(local.getState().savedWords.some((w) => w.normalizedWord === "cherry")).toBe(true);

			callbacks?.onWordDelete("cherry");
			expect(local.getState().savedWords.some((w) => w.normalizedWord === "cherry")).toBe(false);

			// word delete fallback (normalizedWord rỗng) giữ từ mới tạo <30s
			callbacks?.onWordDelete("");
			await Promise.resolve();
			await Promise.resolve();
			expect(
				local
					.getState()
					.savedWords.map((w) => w.normalizedWord)
					.sort(),
			).toEqual(["fresh", "remote"]);

			// onBooksChange debounce + retry khi sách chưa có chương
			callbacks?.onBooksChange();
			callbacks?.onBooksChange();
			await vi.advanceTimersByTimeAsync(100);
			expect(bookFetchCount).toBe(1);
			await vi.advanceTimersByTimeAsync(200);
			expect(bookFetchCount).toBe(2);
			expect(local.getState().customBooks.map((b) => b.id)).toEqual(["local-only", CLOUD_BOOK_ID]);

			cleanup();
			expect(cloud.unsubscribe).toHaveBeenCalledTimes(1);
		});
	});

	describe("enqueueAndSyncChapterUpdate", () => {
		it("ghi pending trước khi đẩy, xóa khi thành công và giữ lại khi lỗi", async () => {
			let pending: PendingChapterSync[] = [];
			const chapter: Chapter = {
				id: CLOUD_CHAPTER_ID,
				orderIndex: 0,
				title: "Ch 1",
				sentences: [{ id: "s1", original: "Hi", translation: "Chào" }],
			};
			const okCloud = createFakeCloud({
				updateCloudChapter: vi.fn(async () => {
					expect(pending).toHaveLength(1);
				}),
			});

			const okRes = await enqueueAndSyncChapterUpdate({
				bookId: CLOUD_BOOK_ID,
				chapter,
				isCurrent: () => true,
				cloud: okCloud.adapter,
				loadPending: () => pending,
				savePending: (entries) => {
					pending = entries;
				},
			});
			expect(okRes.ok).toBe(true);
			expect(pending).toHaveLength(0);

			const failCloud = createFakeCloud({
				updateCloudChapter: vi.fn(async () => {
					throw new Error("Offline");
				}),
			});
			const failRes = await enqueueAndSyncChapterUpdate({
				bookId: CLOUD_BOOK_ID,
				chapter,
				isCurrent: () => true,
				cloud: failCloud.adapter,
				loadPending: () => pending,
				savePending: (entries) => {
					pending = entries;
				},
			});
			expect(failRes.ok).toBe(false);
			expect(pending).toHaveLength(1);
		});
	});
});
