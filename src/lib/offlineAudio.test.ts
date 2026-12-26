import { afterEach, describe, expect, it, vi } from "vitest";
import {
	downloadBookAudio,
	formatBytes,
	isBookAudioCached,
	isOfflineAudioSupported,
} from "./offlineAudio";

describe("offlineAudio", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("định dạng dung lượng đúng đơn vị KB / MB / GB", () => {
		expect(formatBytes(0)).toBe("0 KB");
		expect(formatBytes(512 * 1024)).toBe("512 KB");
		expect(formatBytes(12.4 * 1024 * 1024)).toBe("12,4 MB");
		expect(formatBytes(1.5 * 1024 * 1024 * 1024)).toBe("1,50 GB");
	});

	it("trả false an toàn khi môi trường không có CacheStorage", async () => {
		expect(typeof isOfflineAudioSupported()).toBe("boolean");
		const cached = await isBookAudioCached("missing-book", null);
		expect(cached).toBe(false);
	});

	it("hủy qua AbortSignal không gọi fetch và không ghi metadata", async () => {
		const fetchMock = vi.fn();
		const putMock = vi.fn();
		const store = new Map<string, string>();
		vi.stubGlobal("fetch", fetchMock);
		vi.stubGlobal("localStorage", {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, val: string) => store.set(key, val),
			removeItem: (key: string) => store.delete(key),
		});
		vi.stubGlobal("caches", {
			open: async () => ({ put: putMock, match: async () => undefined, delete: async () => true }),
		});
		vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: () => {} });

		const controller = new AbortController();
		controller.abort();
		await expect(
			downloadBookAudio(
				{ id: "b1", title: "Book 1", audioUrl: "https://example.com/a.mp3" },
				undefined,
				{ signal: controller.signal },
			),
		).rejects.toThrow();
		expect(fetchMock).not.toHaveBeenCalled();
		expect(putMock).not.toHaveBeenCalled();
		expect(store.size).toBe(0);
	});

	it("báo lỗi tiếng Việt rõ ràng khi CacheStorage bị QuotaExceededError", async () => {
		const payload = new Uint8Array(2048);
		vi.stubGlobal("fetch", async () => new Response(payload, { status: 200 }));
		vi.stubGlobal("localStorage", {
			getItem: () => null,
			setItem: () => {},
			removeItem: () => {},
		});
		vi.stubGlobal("caches", {
			open: async () => ({
				put: async () => {
					throw new DOMException("Storage quota exceeded", "QuotaExceededError");
				},
				match: async () => undefined,
				delete: async () => true,
			}),
		});
		vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: () => {} });

		await expect(
			downloadBookAudio({ id: "b2", title: "Book 2", audioUrl: "https://example.com/b.mp3" }),
		).rejects.toThrow(/đầy/i);
	});
});
