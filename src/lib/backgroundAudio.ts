import { Capacitor, registerPlugin } from "@capacitor/core";
import { isNativePlatform } from "./platform";

export type BackgroundAudioAction = "play" | "pause" | "seekBackward" | "seekForward" | "stop";

export interface BackgroundAudioState {
	title: string;
	subtitle: string;
	playing: boolean;
	rewindLabel?: string;
	forwardLabel?: string;
}

interface NativeAudioPlaybackPlugin {
	ensureNotificationPermission(): Promise<{ granted: boolean }>;
	updateState(options: {
		title: string;
		subtitle: string;
		playing: boolean;
		rewindLabel?: string;
		forwardLabel?: string;
	}): Promise<void>;
	stop(): Promise<void>;
	addListener(
		eventName: "mediaAction",
		listenerFunc: (event: { action: string }) => void,
	): Promise<{ remove: () => Promise<void> }>;
}

const NativeAudioPlayback = registerPlugin<NativeAudioPlaybackPlugin>("AudioPlayback");

const VALID_ACTIONS = new Set<BackgroundAudioAction>([
	"play",
	"pause",
	"seekBackward",
	"seekForward",
	"stop",
]);

let permissionRequestedInSession = false;

function normalizeAction(raw: unknown): BackgroundAudioAction | null {
	if (typeof raw !== "string") return null;
	return VALID_ACTIONS.has(raw as BackgroundAudioAction) ? (raw as BackgroundAudioAction) : null;
}

export function isNativeBackgroundAudioAvailable(): boolean {
	return isNativePlatform() && Capacitor.isPluginAvailable("AudioPlayback");
}

/** Xin quyền thông báo trên Android 13+ tối đa một lần mỗi phiên khi bắt đầu phát audio nền. */
export function ensureBackgroundAudioPermission(): void {
	if (!isNativeBackgroundAudioAvailable() || permissionRequestedInSession) {
		return;
	}
	permissionRequestedInSession = true;
	void NativeAudioPlayback.ensureNotificationPermission().catch((error: unknown) => {
		console.warn("Không kiểm tra được quyền thông báo phát nền Android:", error);
	});
}

function getWebMediaSession(): MediaSession | null {
	if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
		return null;
	}
	return navigator.mediaSession;
}

/** Đồng bộ tiêu đề/trạng thái phát lên màn hình khóa (Android Service hoặc Web MediaSession). */
export function syncBackgroundAudio(state: BackgroundAudioState): void {
	if (isNativeBackgroundAudioAvailable()) {
		void NativeAudioPlayback.updateState({
			title: state.title,
			subtitle: state.subtitle,
			playing: state.playing,
			rewindLabel: state.rewindLabel,
			forwardLabel: state.forwardLabel,
		}).catch((error: unknown) => {
			console.warn("Không cập nhật được phát nền Android:", error);
		});
		return;
	}

	const session = getWebMediaSession();
	if (!session) return;
	try {
		if (typeof MediaMetadata !== "undefined") {
			session.metadata = new MediaMetadata({
				title: state.title,
				artist: state.subtitle,
				album: "LinguaFlow",
			});
		}
		session.playbackState = state.playing ? "playing" : "paused";
	} catch (error) {
		// Trình duyệt cũ không hỗ trợ MediaMetadata/playbackState.
		console.debug("Không cập nhật được MediaSession Web:", error);
	}
}

/** Tắt notification phát nền và xóa trạng thái MediaSession. */
export function stopBackgroundAudio(): void {
	if (isNativeBackgroundAudioAvailable()) {
		void NativeAudioPlayback.stop().catch((error: unknown) => {
			console.warn("Không dừng được phát nền Android:", error);
		});
		return;
	}

	const session = getWebMediaSession();
	if (!session) return;
	try {
		session.playbackState = "none";
		session.metadata = null;
	} catch (error) {
		// Bỏ qua lỗi trên trình duyệt hạn chế MediaSession.
		console.debug("Không dọn được MediaSession Web:", error);
	}
}

function removeNativeListener(handle: { remove: () => Promise<void> }): void {
	void handle.remove().catch((error: unknown) => {
		console.warn("Không gỡ được listener phát nền Android:", error);
	});
}

/** Đăng ký lắng nghe nút điều khiển từ màn hình khóa, tai nghe Bluetooth hoặc thanh thông báo. */
export function subscribeBackgroundAudioActions(
	handler: (action: BackgroundAudioAction) => void,
): () => void {
	if (isNativeBackgroundAudioAvailable()) {
		let disposed = false;
		let removeListener: (() => void) | null = null;
		void NativeAudioPlayback.addListener("mediaAction", (event) => {
			const action = normalizeAction(event?.action);
			if (action) handler(action);
		})
			.then((handle) => {
				if (disposed) {
					removeNativeListener(handle);
					return;
				}
				removeListener = () => removeNativeListener(handle);
			})
			.catch((error: unknown) => {
				console.warn("Không đăng ký được listener phát nền Android:", error);
			});
		return () => {
			disposed = true;
			removeListener?.();
		};
	}

	const session = getWebMediaSession();
	if (!session || typeof session.setActionHandler !== "function") {
		return () => {};
	}

	const bindings: Array<[MediaSessionAction, BackgroundAudioAction]> = [
		["play", "play"],
		["pause", "pause"],
		["seekbackward", "seekBackward"],
		["seekforward", "seekForward"],
		["previoustrack", "seekBackward"],
		["nexttrack", "seekForward"],
		["stop", "stop"],
	];

	for (const [mediaAction, mappedAction] of bindings) {
		try {
			session.setActionHandler(mediaAction, () => handler(mappedAction));
		} catch (error) {
			// Một số trình duyệt không hỗ trợ đủ mọi action (vd stop).
			console.debug(`MediaSession không hỗ trợ action "${mediaAction}":`, error);
		}
	}

	return () => {
		for (const [mediaAction] of bindings) {
			try {
				session.setActionHandler(mediaAction, null);
			} catch (error) {
				console.debug(`Không gỡ được handler MediaSession "${mediaAction}":`, error);
			}
		}
	};
}
