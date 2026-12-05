import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSettings, saveSettings } from "./storage";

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
			}),
		);

		expect(loadSettings()).toEqual({
			speechRate: 0.95,
			readerTheme: "light",
			fontSize: 20,
			geminiApiKey: "",
			voiceLang: "en-US",
			voiceUri: "voice-1",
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
		});
		expect(loadSettings()).toEqual({
			speechRate: 1.2,
			readerTheme: "dark",
			fontSize: 24,
			geminiApiKey: "key",
			voiceLang: "en-GB",
			voiceUri: "voice-2",
		});
	});
});
