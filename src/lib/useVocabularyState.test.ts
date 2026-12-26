import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedWord } from "../types/models";
import { isMasteredWord } from "./fsrs";
import { loadReviewLogs } from "./reviewLogs";
import { createFakeSyncCloud, createFakeSyncSession, MemoryStorage } from "./testHelpers";
import { createVocabularyStore } from "./useVocabularyState";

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

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createVocabularyStore", () => {
	it("lưu từ mới, gộp trường trống khi trùng mà không mất tiến độ SRS, và đồng bộ cloud", () => {
		const { session, syncWrites } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		const initial = makeWord("focus", { translation: "", masteryLevel: 2, intervalDays: 7 });
		store.handleSaveWord(initial);
		expect(store.getSnapshot().savedWords).toHaveLength(1);
		expect(cloud.upsertCloudWord).toHaveBeenCalledTimes(1);

		store.handleSaveWord(
			makeWord("focus", {
				translation: "tập trung",
				ipa: "/ˈfəʊkəs/",
				masteryLevel: 0,
				intervalDays: 1,
			}),
		);
		const merged = store.getSnapshot().savedWords[0];
		expect(merged?.translation).toBe("tập trung");
		expect(merged?.ipa).toBe("/ˈfəʊkəs/");
		expect(merged?.intervalDays).toBe(7);
		expect(cloud.upsertCloudWord).toHaveBeenCalledTimes(2);
		expect(syncWrites).toHaveLength(2);
	});

	it("thêm lô chống trùng và xóa từ gọi đúng adapter cloud", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		store.handleSaveWord(makeWord("apple"));
		store.handleAddWordsBatch([makeWord("apple"), makeWord("banana"), makeWord("banana")]);
		expect(store.getSnapshot().savedWords.map((w) => w.normalizedWord)).toEqual([
			"banana",
			"apple",
		]);
		expect(cloud.upsertCloudWordsBatch).toHaveBeenCalledTimes(1);

		store.handleRemoveWord("apple");
		expect(store.getSnapshot().savedWords.map((w) => w.normalizedWord)).toEqual(["banana"]);
		expect(cloud.deleteCloudWord).toHaveBeenCalledWith("user-1", "apple", { throwOnError: true });
	});

	it("chấm FSRS + hoàn tác khôi phục nguyên trạng và chặn hoàn tác khi từ đã đổi tiếp", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		const original = makeWord("brave");
		store.handleSaveWord(original);
		store.handleReviewWord(original, 3, "flashcard");

		const afterReview = store.getSnapshot().savedWords[0];
		expect(afterReview?.intervalDays).toBeGreaterThan(1);
		expect(store.getSnapshot().reviewUndo?.word).toBe("brave");
		expect(loadReviewLogs()).toHaveLength(1);

		store.handleUndoLastReview();
		const restored = store.getSnapshot().savedWords[0];
		expect(restored).toEqual({
			...original,
			srsUpdatedAt: expect.any(String),
		});
		expect(Date.parse(restored?.srsUpdatedAt ?? "")).toBeGreaterThanOrEqual(
			Date.parse(afterReview?.srsUpdatedAt ?? ""),
		);
		expect(store.getSnapshot().reviewUndo).toBeNull();
		expect(loadReviewLogs()[0]?.undone).toBe(true);

		// Chặn hoàn tác nếu snapshot đã cũ (ví dụ đã đổi trạng thái thuộc).
		store.handleReviewWord(original, 3, "flashcard");
		expect(store.getSnapshot().reviewUndo).not.toBeNull();
		store.handleToggleMastered("brave");
		const toggled = store.getSnapshot().savedWords[0];
		expect(toggled).toBeDefined();
		expect(toggled ? isMasteredWord(toggled) : false).toBe(true);
		expect(store.getSnapshot().reviewUndo).toBeNull();
	});

	it("chấm theo lô và giãn tải đều cập nhật storage, xóa undo và đẩy cloud", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		const a = makeWord("alpha");
		const b = makeWord("beta");
		store.handleAddWordsBatch([a, b]);
		store.handleReviewWordsBatch([
			{ word: a, grade: 3, mode: "meaning" },
			{ word: b, grade: 1, mode: "meaning" },
		]);
		expect(loadReviewLogs()).toHaveLength(2);
		expect(cloud.upsertCloudWordsBatch).toHaveBeenCalledTimes(2);
		expect(cloud.pushReviewLogs).toHaveBeenCalledTimes(1);

		const rescheduled = store
			.getSnapshot()
			.savedWords.map((w) => ({ ...w, nextReviewAt: "2027-01-10T00:00:00.000Z" }));
		store.handleRescheduleWords(rescheduled, rescheduled);
		expect(store.getSnapshot().savedWords[0]?.nextReviewAt).toBe("2027-01-10T00:00:00.000Z");
		expect(cloud.upsertCloudWordsBatch).toHaveBeenCalledTimes(3);
	});

	it("getSyncSlice, applySyncPatch, handleWordStatesChange và resetState hoạt động đúng", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		const nextStates = {
			known: { state: "known" as const, updatedAt: "2026-01-01T00:00:00.000Z" },
		};
		store.handleWordStatesChange(nextStates);
		expect(store.getSyncSlice().wordStates).toEqual(nextStates);
		expect(cloud.upsertUserState).toHaveBeenCalledWith("user-1", "wordStates", nextStates, {
			throwOnError: true,
		});

		store.applySyncPatch({ savedWords: [makeWord("cloud")] });
		expect(store.getSnapshot().savedWords[0]?.normalizedWord).toBe("cloud");

		store.resetState();
		expect(store.getSnapshot().savedWords).toEqual([]);
		expect(store.getSnapshot().wordStates).toEqual({});
	});

	it("reloadFromStorage đọc lại dữ liệu mới mà không ghi ngược localStorage", () => {
		const { session } = createFakeSyncSession(null);
		const cloud = createFakeSyncCloud();
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });

		localStorage.setItem("linguaflow.saved_words.v1", JSON.stringify([makeWord("reload")]));
		localStorage.setItem(
			"linguaflow.word_states.v1",
			JSON.stringify({ reload: { state: "known", updatedAt: "2026-01-01T00:00:00.000Z" } }),
		);

		const setItemSpy = vi.spyOn(localStorage, "setItem");
		store.reloadFromStorage();

		expect(store.getSnapshot().savedWords.map((w) => w.normalizedWord)).toEqual(["reload"]);
		expect(store.getSnapshot().wordStates.reload?.state).toBe("known");
		expect(setItemSpy).not.toHaveBeenCalled();
	});

	it("truyền fsrsWeights tùy chỉnh chỉ ảnh hưởng store đó, không làm bẩn store khác", () => {
		const customWeights = [
			0.2, 0.5, 2.0, 12.0, 6.4, 0.8, 3.0, 0.01, 1.8, 0.16, 0.8, 1.48, 0.06, 0.26, 1.64, 0.6, 1.87,
			0.54, 0.09, 0.06, 0.1,
		];
		const { session } = createFakeSyncSession(null);
		const cloud = createFakeSyncCloud();
		const customStore = createVocabularyStore({
			getSession: () => session,
			getCloud: () => cloud,
			getFsrsWeights: () => customWeights,
		});
		const defaultStore = createVocabularyStore({
			getSession: () => session,
			getCloud: () => cloud,
		});
		const word = makeWord("weight");
		customStore.handleSaveWord(word);
		defaultStore.handleSaveWord(word);

		customStore.handleReviewWord(word, 3, "flashcard");
		defaultStore.handleReviewWord(word, 3, "flashcard");

		const customAfter = customStore.getSnapshot().savedWords[0];
		const defaultAfter = defaultStore.getSnapshot().savedWords[0];
		expect(customAfter?.srs?.stability).toBeCloseTo(2.0, 5);
		expect(customAfter?.srs?.stability).not.toBe(defaultAfter?.srs?.stability);
	});

	it("handleRemoveWord giữ tombstone deletedWordKeys khi xóa cloud lỗi và gỡ khi thành công hoặc lưu lại", async () => {
		const { session, hasError } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud({
			deleteCloudWord: vi
				.fn()
				.mockRejectedValueOnce(new Error("offline"))
				.mockResolvedValueOnce(undefined),
		});
		const store = createVocabularyStore({ getSession: () => session, getCloud: () => cloud });
		const word = makeWord("ghost");
		store.handleSaveWord(word);

		store.handleRemoveWord("ghost");
		await Promise.resolve();
		await Promise.resolve();
		expect(store.getSyncSlice().deletedWordKeys?.has("ghost")).toBe(true);
		expect(hasError()).toBe(true);

		// Lưu lại từ thì gỡ tombstone ngay.
		store.handleSaveWord(word);
		expect(store.getSyncSlice().deletedWordKeys?.has("ghost")).toBe(false);

		// Xóa lần 2 thành công thì gỡ tombstone.
		store.handleRemoveWord("ghost");
		await Promise.resolve();
		await Promise.resolve();
		expect(store.getSyncSlice().deletedWordKeys?.has("ghost")).toBe(false);
	});
});
