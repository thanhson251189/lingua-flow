import { afterEach, describe, expect, it, vi } from "vitest";
import {
	ensureBackgroundAudioPermission,
	stopBackgroundAudio,
	subscribeBackgroundAudioActions,
	syncBackgroundAudio,
} from "./backgroundAudio";

describe("backgroundAudio (Web MediaSession)", () => {
	const originalNavigator = globalThis.navigator;
	const originalMediaMetadata = globalThis.MediaMetadata;

	afterEach(() => {
		Object.defineProperty(globalThis, "navigator", {
			value: originalNavigator,
			configurable: true,
		});
		Object.defineProperty(globalThis, "MediaMetadata", {
			value: originalMediaMetadata,
			configurable: true,
		});
	});

	it("cập nhật metadata (kèm nhãn động), playbackState và dọn sạch khi stop", () => {
		const fakeSession = {
			metadata: null as unknown,
			playbackState: "none",
			setActionHandler: vi.fn(),
		};
		class FakeMetadata {
			title: string;
			artist: string;
			album: string;
			constructor(init: { title: string; artist: string; album: string }) {
				this.title = init.title;
				this.artist = init.artist;
				this.album = init.album;
			}
		}
		Object.defineProperty(globalThis, "navigator", {
			value: { mediaSession: fakeSession },
			configurable: true,
		});
		Object.defineProperty(globalThis, "MediaMetadata", {
			value: FakeMetadata,
			configurable: true,
		});

		ensureBackgroundAudioPermission();
		syncBackgroundAudio({
			title: "Anne of Green Gables",
			subtitle: "Lặp câu · Câu 2/10",
			playing: true,
			rewindLabel: "Nghe lại",
			forwardLabel: "Câu tiếp",
		});
		expect(fakeSession.playbackState).toBe("playing");
		expect(fakeSession.metadata).toMatchObject({
			title: "Anne of Green Gables",
			artist: "Lặp câu · Câu 2/10",
			album: "LinguaFlow",
		});

		syncBackgroundAudio({
			title: "Anne of Green Gables",
			subtitle: "Lặp câu · Câu 2/10",
			playing: false,
		});
		expect(fakeSession.playbackState).toBe("paused");

		stopBackgroundAudio();
		expect(fakeSession.playbackState).toBe("none");
		expect(fakeSession.metadata).toBeNull();
	});

	it("ánh xạ đầy đủ action MediaSession và gỡ handler khi hủy đăng ký", () => {
		const handlers = new Map<string, (() => void) | null>();
		const fakeSession = {
			metadata: null,
			playbackState: "none",
			setActionHandler: vi.fn((action: string, cb: (() => void) | null) => {
				handlers.set(action, cb);
			}),
		};
		Object.defineProperty(globalThis, "navigator", {
			value: { mediaSession: fakeSession },
			configurable: true,
		});

		const received: string[] = [];
		const unsubscribe = subscribeBackgroundAudioActions((action) => received.push(action));
		handlers.get("play")?.();
		handlers.get("pause")?.();
		handlers.get("seekbackward")?.();
		handlers.get("seekforward")?.();
		handlers.get("stop")?.();

		expect(received).toEqual(["play", "pause", "seekBackward", "seekForward", "stop"]);

		unsubscribe();
		expect(handlers.get("play")).toBeNull();
		expect(handlers.get("stop")).toBeNull();
	});
});

describe("backgroundAudio (Native Capacitor)", () => {
	afterEach(() => {
		vi.resetModules();
		vi.doUnmock("@capacitor/core");
		vi.doUnmock("./platform");
		vi.restoreAllMocks();
	});

	async function loadNativeBridge(plugin: {
		ensureNotificationPermission: ReturnType<typeof vi.fn>;
		updateState: ReturnType<typeof vi.fn>;
		stop: ReturnType<typeof vi.fn>;
		addListener: ReturnType<typeof vi.fn>;
	}) {
		vi.resetModules();
		vi.doMock("./platform", () => ({ isNativePlatform: () => true }));
		vi.doMock("@capacitor/core", () => ({
			Capacitor: { isPluginAvailable: () => true },
			registerPlugin: () => plugin,
		}));
		return await import("./backgroundAudio");
	}

	it("chỉ xin quyền thông báo một lần mỗi phiên và chuyển tiếp updateState/stop sang plugin", async () => {
		const plugin = {
			ensureNotificationPermission: vi.fn(async () => ({ granted: true })),
			updateState: vi.fn(async () => {}),
			stop: vi.fn(async () => {}),
			addListener: vi.fn(async () => ({ remove: vi.fn(async () => {}) })),
		};
		const mod = await loadNativeBridge(plugin);

		mod.ensureBackgroundAudioPermission();
		mod.ensureBackgroundAudioPermission();
		expect(plugin.ensureNotificationPermission).toHaveBeenCalledTimes(1);

		const state = {
			title: "Chapter 1",
			subtitle: "Đang nghe",
			playing: true,
			rewindLabel: "-15s",
			forwardLabel: "+15s",
		};
		mod.syncBackgroundAudio(state);
		expect(plugin.updateState).toHaveBeenCalledWith(state);

		mod.stopBackgroundAudio();
		expect(plugin.stop).toHaveBeenCalledTimes(1);
	});

	it("lọc bỏ action không hợp lệ và gỡ listener ngay khi đã unsubscribe trước lúc addListener resolve", async () => {
		let capturedListener: ((event: { action: string }) => void) | null = null;
		let resolveAdd: ((handle: { remove: () => Promise<void> }) => void) | null = null;
		const removeFn = vi.fn(async () => {
			throw new Error("remove failed");
		});
		const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

		const plugin = {
			ensureNotificationPermission: vi.fn(async () => ({ granted: true })),
			updateState: vi.fn(async () => {}),
			stop: vi.fn(async () => {}),
			addListener: vi.fn(
				(_event: string, cb: (event: { action: string }) => void) =>
					new Promise<{ remove: () => Promise<void> }>((resolve) => {
						capturedListener = cb;
						resolveAdd = resolve;
					}),
			),
		};
		const mod = await loadNativeBridge(plugin);

		const received: string[] = [];
		const unsubscribe = mod.subscribeBackgroundAudioActions((action) => received.push(action));
		expect(capturedListener).not.toBeNull();
		const emit = capturedListener as unknown as (event: { action: string }) => void;
		emit({ action: "play" });
		emit({ action: "invalid_action" });
		emit({ action: "seekForward" });
		expect(received).toEqual(["play", "seekForward"]);

		unsubscribe();
		expect(resolveAdd).not.toBeNull();
		const finishAdd = resolveAdd as unknown as (handle: { remove: () => Promise<void> }) => void;
		finishAdd({ remove: removeFn });
		await Promise.resolve();
		await Promise.resolve();
		expect(removeFn).toHaveBeenCalledTimes(1);
		expect(warnSpy).toHaveBeenCalledWith(
			"Không gỡ được listener phát nền Android:",
			expect.any(Error),
		);
	});
});
