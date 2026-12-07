import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	clearAllLocalUserData,
	getCachedWordLookup,
	loadSavedWords,
	loadSettings,
	saveSettings,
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

	it("không crash khi cache bị ghi thành null và chuẩn hóa sổ từ thiếu trường số", () => {
		localStorage.setItem("linguaflow.word_cache.v1", "null");
		expect(getCachedWordLookup("en:vi:hello")).toBeNull();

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
