import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	clearAllLocalUserData,
	loadDeletedBookIds,
	loadPendingChapterSyncs,
	loadSavedWords,
	loadSettings,
	readRaw,
	STORAGE_KEYS,
	saveDeletedBookIds,
	savePendingChapterSyncs,
	saveSettings,
	writeRaw,
} from "./storage";

const SETTINGS_KEY = "linguaflow.settings.v1";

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

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("loadSettings", () => {
	it("trả cài đặt mặc định khi chưa có dữ liệu", () => {
		expect(loadSettings()).toEqual({
			speechRate: 0.95,
			readerTheme: "light",
			fontSize: 20,
			geminiApiKey: "",
			voiceLang: "en-US",
			voiceUri: "",
			translateBatchSize: 80,
		});
	});

	it("bỏ giá trị sai kiểu hoặc ngoài khoảng, giữ giá trị hợp lệ", () => {
		localStorage.setItem(
			SETTINGS_KEY,
			JSON.stringify({
				speechRate: 2,
				readerTheme: "neon",
				fontSize: 999,
				geminiApiKey: 123,
				voiceLang: "",
				voiceUri: "voice-1",
				translateBatchSize: 500,
			}),
		);

		expect(loadSettings()).toEqual({
			speechRate: 0.95,
			readerTheme: "light",
			fontSize: 20,
			geminiApiKey: "",
			voiceLang: "en-US",
			voiceUri: "voice-1",
			translateBatchSize: 80,
		});
	});

	it("giữ nguyên cài đặt hợp lệ đã lưu", () => {
		saveSettings({
			speechRate: 1.2,
			readerTheme: "dark",
			fontSize: 24,
			geminiApiKey: "key",
			voiceLang: "en-GB",
			voiceUri: "voice-2",
			translateBatchSize: 60,
		});
		expect(loadSettings()).toEqual({
			speechRate: 1.2,
			readerTheme: "dark",
			fontSize: 24,
			geminiApiKey: "key",
			voiceLang: "en-GB",
			voiceUri: "voice-2",
			translateBatchSize: 60,
		});
	});

	it("chỉ giữ cài đặt theo dõi câu đang nghe khi đúng kiểu boolean", () => {
		localStorage.setItem(
			SETTINGS_KEY,
			JSON.stringify({ readerFollowAudio: false, readerShowCurrentSentence: false }),
		);
		expect(loadSettings().readerFollowAudio).toBe(false);
		expect(loadSettings().readerShowCurrentSentence).toBe(false);

		localStorage.setItem(
			SETTINGS_KEY,
			JSON.stringify({ readerFollowAudio: "yes", readerShowCurrentSentence: 0 }),
		);
		expect(loadSettings().readerFollowAudio).toBeUndefined();
		expect(loadSettings().readerShowCurrentSentence).toBeUndefined();
	});

	it("chuẩn hóa sổ từ thiếu trường số và đọc/ghi raw an toàn", () => {
		expect(writeRaw(STORAGE_KEYS.updateDismissed, "1.0.0")).toBe(true);
		expect(readRaw(STORAGE_KEYS.updateDismissed)).toBe("1.0.0");

		localStorage.setItem(
			"linguaflow.saved_words.v1",
			JSON.stringify([{ normalizedWord: "apple", word: "apple", translation: "quả táo" }]),
		);
		const words = loadSavedWords();
		expect(words).toHaveLength(1);
		expect(words[0]?.easeFactor).toBe(2.5);
		expect(words[0]?.intervalDays).toBe(1);
		expect(words[0]?.masteryLevel).toBe(0);
	});

	it("clearAllLocalUserData xóa sạch dữ liệu tài khoản nhưng giữ cài đặt máy", () => {
		saveSettings({
			speechRate: 1.1,
			readerTheme: "sepia",
			fontSize: 22,
			geminiApiKey: "k",
			voiceLang: "en-US",
			voiceUri: "",
			translateBatchSize: 40,
		});
		localStorage.setItem("linguaflow.saved_words.v1", "[]");
		localStorage.setItem("linguaflow.stats.v1", "{}");
		localStorage.setItem("linguaflow.course.v1", "{}");

		clearAllLocalUserData();

		expect(localStorage.getItem("linguaflow.saved_words.v1")).toBeNull();
		expect(localStorage.getItem("linguaflow.stats.v1")).toBeNull();
		expect(localStorage.getItem("linguaflow.course.v1")).toBeNull();
		expect(loadSettings().translateBatchSize).toBe(40);
	});
});

describe("deleted book tombstones", () => {
	it("lưu và đọc lại danh sách sách đã xóa, bỏ trùng và giá trị rác", () => {
		saveDeletedBookIds(["book-a", "book-a", "book-b"]);
		expect(loadDeletedBookIds()).toEqual(["book-a", "book-b"]);

		localStorage.setItem("linguaflow.deleted_books.v1", JSON.stringify(["ok", 42, "", "  ", null]));
		expect(loadDeletedBookIds()).toEqual(["ok"]);

		localStorage.setItem("linguaflow.deleted_books.v1", "not-json");
		expect(loadDeletedBookIds()).toEqual([]);
	});

	it("clearAllLocalUserData xóa cả danh sách sách đã xóa", () => {
		saveDeletedBookIds(["book-a"]);
		clearAllLocalUserData();
		expect(localStorage.getItem("linguaflow.deleted_books.v1")).toBeNull();
		expect(loadDeletedBookIds()).toEqual([]);
	});
});

describe("pending chapter syncs", () => {
	it("đọc lại được hàng chờ đẩy bù chương và bỏ bản ghi hỏng", () => {
		savePendingChapterSyncs([
			{ bookId: "b1", chapterId: "c1", updatedAt: "2026-12-19T00:00:00.000Z" },
		]);
		expect(loadPendingChapterSyncs()).toEqual([
			{ bookId: "b1", chapterId: "c1", updatedAt: "2026-12-19T00:00:00.000Z" },
		]);

		localStorage.setItem(
			"linguaflow.pending_chapter_sync.v1",
			JSON.stringify([
				{ bookId: "b1", chapterId: "c1" },
				{ bookId: "", chapterId: "c2", updatedAt: "" },
				{ bookId: "b2", chapterId: 42 },
				null,
			]),
		);
		expect(loadPendingChapterSyncs()).toEqual([{ bookId: "b1", chapterId: "c1", updatedAt: "" }]);
	});

	it("clearAllLocalUserData xóa cả hàng chờ chương", () => {
		savePendingChapterSyncs([
			{ bookId: "b1", chapterId: "c1", updatedAt: "2026-12-19T00:00:00.000Z" },
		]);
		clearAllLocalUserData();
		expect(localStorage.getItem("linguaflow.pending_chapter_sync.v1")).toBeNull();
	});
});

describe("ui preference & user keys cleanup", () => {
	it("clearAllLocalUserData xóa cả 3 khóa giao diện đã đăng ký", () => {
		localStorage.setItem(STORAGE_KEYS.listeningPractice, "{}");
		localStorage.setItem(STORAGE_KEYS.readerHintDismissed, "true");
		localStorage.setItem(STORAGE_KEYS.courseViewMode, '"list"');

		clearAllLocalUserData();

		expect(localStorage.getItem(STORAGE_KEYS.listeningPractice)).toBeNull();
		expect(localStorage.getItem(STORAGE_KEYS.readerHintDismissed)).toBeNull();
		expect(localStorage.getItem(STORAGE_KEYS.courseViewMode)).toBeNull();
	});

	it("clearAllLocalUserData xóa deletedWords và 3 trường FSRS gắn tài khoản nhưng giữ theme/font", () => {
		saveSettings({
			speechRate: 1.0,
			readerTheme: "sepia",
			fontSize: 22,
			geminiApiKey: "k",
			voiceLang: "en-US",
			voiceUri: "",
			translateBatchSize: 80,
			fsrsWeights: Array.from({ length: 21 }, () => 1),
			fsrsOptimizedAt: "2026-12-20T00:00:00.000Z",
			dailyReviewLimit: 25,
		});
		localStorage.setItem(STORAGE_KEYS.deletedWords, JSON.stringify(["apple"]));

		clearAllLocalUserData();

		expect(localStorage.getItem(STORAGE_KEYS.deletedWords)).toBeNull();
		const cleaned = loadSettings();
		expect(cleaned.fsrsWeights).toBeUndefined();
		expect(cleaned.fsrsOptimizedAt).toBeUndefined();
		expect(cleaned.dailyReviewLimit).toBeUndefined();
		expect(cleaned.readerTheme).toBe("sepia");
		expect(cleaned.fontSize).toBe(22);
	});
});
