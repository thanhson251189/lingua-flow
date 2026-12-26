import { afterEach, describe, expect, it, vi } from "vitest";
import {
	applyBackup,
	BACKUP_FORMAT,
	BACKUP_VERSION,
	type BackupFile,
	buildBackup,
	parseBackup,
	serializeBackup,
	summarizeBackup,
} from "./backup";
import { STORAGE_KEYS } from "./storage";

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

	dump(): Record<string, string> {
		return Object.fromEntries(this.store);
	}
}

class FlakyQuotaStorage extends MemoryStorage {
	writes = 0;
	failOnWrite = Number.POSITIVE_INFINITY;

	override setItem(key: string, value: string): void {
		this.writes += 1;
		if (this.writes === this.failOnWrite) throw new Error("QuotaExceededError");
		super.setItem(key, value);
	}
}

const NOW = new Date("2026-01-02T03:04:05.000Z");

function makeBackup(
	data: Record<string, unknown> = {},
	overrides: Partial<BackupFile> = {},
): BackupFile {
	return {
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		appVersion: "1.2.3",
		exportedAt: NOW.toISOString(),
		data,
		...overrides,
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("buildBackup", () => {
	it("gom đủ dữ liệu học tập, đúng metadata và bỏ cache", () => {
		const storage = new MemoryStorage();
		const entries: [keyof typeof STORAGE_KEYS, unknown][] = [
			["customBooks", [{ id: "b1" }]],
			["savedWords", [{ normalizedWord: "hello" }, { normalizedWord: "world" }]],
			["wordStates", { hello: { state: "known", updatedAt: NOW.toISOString() } }],
			["reviewLogs", [{ id: "r1" }]],
			["mined", { hello: { minedAt: NOW.toISOString() } }],
			["progress", { b1: { chapterId: "c1" } }],
			["stats", { xp: 10 }],
			["course", { lesson: 1 }],
			["shop", { coins: 3 }],
			["favorites", ["hello"]],
			["mistakes", { hello: 2 }],
			["memento", { note: "a" }],
			["chats", 3],
			["challenge", { best: 5 }],
			["identity", { name: "An" }],
			["reminder", { hour: 8 }],
			["onboarding", { done: true }],
			["rating", { stars: 5 }],
		];
		for (const [key, value] of entries) {
			storage.setItem(STORAGE_KEYS[key], JSON.stringify(value));
		}
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "dark", geminiApiKey: "secret" }),
		);
		storage.setItem(STORAGE_KEYS.wordCache, "{}");
		storage.setItem(STORAGE_KEYS.sentenceExplainCache, "{}");
		storage.setItem(STORAGE_KEYS.chapterTranslations, "{}");
		storage.setItem(STORAGE_KEYS.updateDismissed, "1.0.0");
		storage.setItem("sb-project-auth-token", "session");

		const file = buildBackup({ storage, appVersion: "9.9.9", now: NOW });
		expect(file.format).toBe(BACKUP_FORMAT);
		expect(file.version).toBe(BACKUP_VERSION);
		expect(file.appVersion).toBe("9.9.9");
		expect(file.exportedAt).toBe(NOW.toISOString());
		for (const [key, value] of entries) {
			expect(file.data[key]).toEqual(value);
		}
		expect(file.data.settings).toEqual({ readerTheme: "dark" });
		for (const key of [
			"wordCache",
			"sentenceExplainCache",
			"chapterTranslations",
			"updateDismissed",
		]) {
			expect(file.data).not.toHaveProperty(key);
		}
		expect(serializeBackup(file)).not.toContain("sb-project-auth-token");
	});

	it("serialize/parse roundtrip giữ nguyên nội dung", () => {
		const storage = new MemoryStorage();
		storage.setItem(STORAGE_KEYS.savedWords, JSON.stringify([{ normalizedWord: "hello" }]));
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "dark", geminiApiKey: "secret" }),
		);
		const file = buildBackup({ storage, appVersion: "2.0.0", now: NOW });
		const parsed = parseBackup(serializeBackup(file));
		expect(parsed).toEqual({ ok: true, backup: file });
	});

	it("bỏ mọi trường nhạy cảm trong settings, kể cả lồng nhau", () => {
		const storage = new MemoryStorage();
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({
				readerTheme: "sepia",
				geminiApiKey: "very-secret",
				supabaseSession: "sb-token",
				authToken: "token",
				password: "pw",
				nested: { secretNote: "x", keep: 1 },
			}),
		);
		const file = buildBackup({ storage, appVersion: "1", now: NOW });
		expect(file.data.settings).toEqual({ readerTheme: "sepia", nested: { keep: 1 } });
		expect(serializeBackup(file)).not.toContain("very-secret");
		expect(serializeBackup(file)).not.toContain("sb-token");
	});

	it("bỏ qua dữ liệu hỏng hoặc sai dạng thay vì tạo bản sao lưu không đọc được", () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const storage = new MemoryStorage();
		storage.setItem(STORAGE_KEYS.savedWords, "{không phải json");
		storage.setItem(STORAGE_KEYS.stats, "[]");
		storage.setItem(STORAGE_KEYS.settings, "[]");
		expect(buildBackup({ storage, appVersion: "1", now: NOW }).data).toEqual({});
	});

	it("mặc định đọc từ localStorage toàn cục", () => {
		const storage = new MemoryStorage();
		vi.stubGlobal("localStorage", storage);
		storage.setItem(STORAGE_KEYS.savedWords, JSON.stringify([{ normalizedWord: "hi" }]));
		const file = buildBackup({ appVersion: "1", now: NOW });
		expect(file.data.savedWords).toEqual([{ normalizedWord: "hi" }]);
	});
});

describe("parseBackup", () => {
	const valid = makeBackup({
		savedWords: [{ normalizedWord: "hello" }],
		chats: 2,
		settings: { readerTheme: "dark" },
	});

	it("từ chối JSON hỏng và các dạng không phải object", () => {
		expect(parseBackup("{bad").ok).toBe(false);
		for (const raw of [null, undefined, 42, "[]", [], "null"]) {
			expect(parseBackup(raw).ok).toBe(false);
		}
	});

	it("từ chối sai format, version, metadata hoặc data", () => {
		expect(parseBackup({ ...valid, format: "other" }).ok).toBe(false);
		expect(parseBackup({ ...valid, version: 2 }).ok).toBe(false);
		expect(parseBackup({ ...valid, appVersion: 1 }).ok).toBe(false);
		expect(parseBackup({ ...valid, exportedAt: null }).ok).toBe(false);
		expect(parseBackup({ ...valid, data: [] }).ok).toBe(false);
		expect(parseBackup({ ...valid, data: null }).ok).toBe(false);
	});

	it("từ chối khóa ngoài allowlist và sai kiểu tối thiểu", () => {
		expect(parseBackup({ ...valid, data: { ...valid.data, wordCache: {} } }).ok).toBe(false);
		expect(
			parseBackup({ ...valid, data: { ...valid.data, "sb-project-auth-token": "x" } }).ok,
		).toBe(false);
		expect(parseBackup({ ...valid, data: { ...valid.data, savedWords: {} } }).ok).toBe(false);
		expect(parseBackup({ ...valid, data: { ...valid.data, wordStates: [] } }).ok).toBe(false);
		expect(parseBackup({ ...valid, data: { ...valid.data, chats: "2" } }).ok).toBe(false);
		expect(parseBackup({ ...valid, data: { ...valid.data, settings: [] } }).ok).toBe(false);
	});

	it("từ chối settings còn khóa API hoặc trường nhạy cảm", () => {
		expect(
			parseBackup({ ...valid, data: { ...valid.data, settings: { geminiApiKey: "secret" } } }).ok,
		).toBe(false);
		expect(
			parseBackup({ ...valid, data: { ...valid.data, settings: { nested: { authToken: "x" } } } })
				.ok,
		).toBe(false);
		expect(
			parseBackup({ ...valid, data: { ...valid.data, settings: { supabaseAnonKey: "x" } } }).ok,
		).toBe(false);
	});

	it("chấp nhận object đã parse và bỏ thuộc tính thừa ở cấp ngoài cùng", () => {
		const parsed = parseBackup(JSON.parse(JSON.stringify({ ...valid, extra: "ignored" })));
		expect(parsed).toEqual({ ok: true, backup: valid });
	});
});

describe("applyBackup", () => {
	function seed(): MemoryStorage {
		const storage = new MemoryStorage();
		storage.setItem(STORAGE_KEYS.savedWords, JSON.stringify([{ normalizedWord: "old" }]));
		storage.setItem(STORAGE_KEYS.favorites, JSON.stringify(["old"]));
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "light", fontSize: 16, geminiApiKey: "keep-me" }),
		);
		storage.setItem(STORAGE_KEYS.wordCache, JSON.stringify({ old: true }));
		storage.setItem("sb-project-auth-token", "session");
		return storage;
	}

	const incoming = makeBackup({
		customBooks: [{ id: "new" }],
		savedWords: [{ normalizedWord: "new" }],
		chats: 2,
		settings: { readerTheme: "dark" },
	});

	it("thay thế dữ liệu allowlist, xóa khóa cũ, giữ API key và không đụng khóa khác", () => {
		const storage = seed();
		expect(applyBackup(incoming, { storage })).toEqual({ ok: true });
		expect(JSON.parse(storage.getItem(STORAGE_KEYS.customBooks) ?? "null")).toEqual([
			{ id: "new" },
		]);
		expect(JSON.parse(storage.getItem(STORAGE_KEYS.savedWords) ?? "null")).toEqual([
			{ normalizedWord: "new" },
		]);
		expect(storage.getItem(STORAGE_KEYS.favorites)).toBeNull();
		expect(storage.getItem(STORAGE_KEYS.wordStates)).toBeNull();
		expect(storage.getItem(STORAGE_KEYS.chats)).toBe("2");
		expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings) ?? "null")).toEqual({
			readerTheme: "dark",
			geminiApiKey: "keep-me",
		});
		expect(storage.getItem(STORAGE_KEYS.wordCache)).toBe(JSON.stringify({ old: true }));
		expect(storage.getItem("sb-project-auth-token")).toBe("session");
	});

	it("không đụng settings hiện tại khi backup không có settings", () => {
		const storage = seed();
		const before = storage.getItem(STORAGE_KEYS.settings);
		const withoutSettings = makeBackup({ savedWords: [{ normalizedWord: "new" }] });
		expect(applyBackup(withoutSettings, { storage })).toEqual({ ok: true });
		expect(storage.getItem(STORAGE_KEYS.settings)).toBe(before);
		expect(storage.getItem(STORAGE_KEYS.customBooks)).toBeNull();
	});

	it("xóa tombstone sync khi khôi phục và reset 3 trường FSRS khi backup không có settings", () => {
		const storage = seed();
		storage.setItem(STORAGE_KEYS.deletedBooks, JSON.stringify(["b-del"]));
		storage.setItem(STORAGE_KEYS.deletedWords, JSON.stringify(["w-del"]));
		storage.setItem(
			STORAGE_KEYS.pendingChapterSync,
			JSON.stringify([{ bookId: "b1", chapterId: "c1", updatedAt: "2026-12-01T00:00:00.000Z" }]),
		);
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({
				readerTheme: "sepia",
				geminiApiKey: "keep-me",
				fsrsWeights: Array.from({ length: 21 }, () => 1),
				fsrsOptimizedAt: "2026-12-20T00:00:00.000Z",
				dailyReviewLimit: 15,
			}),
		);
		const withoutSettings = makeBackup({ savedWords: [{ normalizedWord: "new" }] });
		expect(applyBackup(withoutSettings, { storage })).toEqual({ ok: true });
		expect(storage.getItem(STORAGE_KEYS.deletedBooks)).toBeNull();
		expect(storage.getItem(STORAGE_KEYS.deletedWords)).toBeNull();
		expect(storage.getItem(STORAGE_KEYS.pendingChapterSync)).toBeNull();
		expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings) ?? "null")).toEqual({
			readerTheme: "sepia",
			geminiApiKey: "keep-me",
		});
	});

	it("validate lại trước khi ghi: dữ liệu cấm làm storage không đổi", () => {
		const storage = seed();
		const before = storage.dump();
		const bad = { ...incoming, data: { ...incoming.data, settings: { geminiApiKey: "leak" } } };
		expect(applyBackup(bad, { storage }).ok).toBe(false);
		expect(storage.dump()).toEqual(before);
		const extra = { ...incoming, data: { ...incoming.data, wordCache: {} } };
		expect(applyBackup(extra, { storage }).ok).toBe(false);
		expect(storage.dump()).toEqual(before);
	});

	it("rollback toàn bộ khi setItem ném lỗi quota", () => {
		const storage = new FlakyQuotaStorage();
		storage.setItem(STORAGE_KEYS.savedWords, JSON.stringify([{ normalizedWord: "old" }]));
		storage.setItem(STORAGE_KEYS.favorites, JSON.stringify(["old"]));
		storage.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "light", geminiApiKey: "keep-me" }),
		);
		storage.setItem(STORAGE_KEYS.wordCache, "cache");
		const before = storage.dump();
		storage.writes = 0;
		storage.failOnWrite = 3;

		const result = applyBackup(incoming, { storage });
		expect(result.ok).toBe(false);
		expect(storage.dump()).toEqual(before);
		expect(storage.getItem(STORAGE_KEYS.wordCache)).toBe("cache");
	});

	it("roundtrip: build -> serialize -> parse -> apply sang storage khác", () => {
		const source = new MemoryStorage();
		source.setItem(STORAGE_KEYS.savedWords, JSON.stringify([{ normalizedWord: "hello" }]));
		source.setItem(
			STORAGE_KEYS.wordStates,
			JSON.stringify({ hello: { state: "known", updatedAt: NOW.toISOString() } }),
		);
		source.setItem(STORAGE_KEYS.reviewLogs, JSON.stringify([{ id: "l1" }]));
		source.setItem(STORAGE_KEYS.customBooks, JSON.stringify([{ id: "b1" }]));
		source.setItem(STORAGE_KEYS.progress, JSON.stringify({ b1: { chapterId: "c1" } }));
		source.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "dark", geminiApiKey: "source-secret" }),
		);
		const parsed = parseBackup(
			serializeBackup(buildBackup({ storage: source, appVersion: "1", now: NOW })),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const target = new MemoryStorage();
		target.setItem(
			STORAGE_KEYS.settings,
			JSON.stringify({ readerTheme: "light", geminiApiKey: "target-key" }),
		);
		expect(applyBackup(parsed.backup, { storage: target })).toEqual({ ok: true });
		expect(JSON.parse(target.getItem(STORAGE_KEYS.savedWords) ?? "null")).toEqual([
			{ normalizedWord: "hello" },
		]);
		expect(JSON.parse(target.getItem(STORAGE_KEYS.progress) ?? "null")).toEqual({
			b1: { chapterId: "c1" },
		});
		expect(JSON.parse(target.getItem(STORAGE_KEYS.settings) ?? "null")).toEqual({
			readerTheme: "dark",
			geminiApiKey: "target-key",
		});
		expect(serializeBackup(parsed.backup)).not.toContain("source-secret");
	});
});

describe("summarizeBackup", () => {
	it("đếm số mục theo từng nhãn tiếng Việt", () => {
		const summary = summarizeBackup(
			makeBackup({
				savedWords: [{}, {}],
				wordStates: { a: {}, b: {}, c: {} },
				reviewLogs: [{}],
				customBooks: [{}, {}],
				progress: { b1: {}, b2: {}, b3: {}, b4: {} },
				favorites: ["b1"],
				mistakes: { l1: [0] },
				chats: 4,
			}),
		);
		expect(summary).toEqual(
			expect.arrayContaining([
				{ label: "Từ đã lưu", count: 2 },
				{ label: "Trạng thái từ", count: 3 },
				{ label: "Nhật ký ôn", count: 1 },
				{ label: "Sách cá nhân", count: 2 },
				{ label: "Tiến độ đọc", count: 4 },
				{ label: "Sách yêu thích", count: 1 },
				{ label: "Câu làm sai trong bài học", count: 1 },
				{ label: "Lượt luyện hội thoại", count: 4 },
			]),
		);
	});

	it("không crash khi thiếu khóa hoặc data rỗng", () => {
		expect(summarizeBackup(makeBackup({}))).toEqual([]);
		expect(summarizeBackup(makeBackup({ savedWords: [] }))).toEqual([
			{ label: "Từ đã lưu", count: 0 },
		]);
		const broken = { ...makeBackup({}), data: undefined } as unknown as BackupFile;
		expect(summarizeBackup(broken)).toEqual([]);
	});
});
