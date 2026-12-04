import { Capacitor, type PluginListenerHandle, registerPlugin } from "@capacitor/core";

export interface ApkDownloadProgress {
	percent: number;
	bytes: number;
	total: number;
}

interface ApkUpdaterPlugin {
	download(options: { url: string; version: string }): Promise<{ downloadId: number }>;
	install(): Promise<void>;
	clearCache(): Promise<void>;
	addListener(
		event: "progress",
		listener: (data: ApkDownloadProgress) => void,
	): Promise<PluginListenerHandle>;
	addListener(
		event: "downloaded" | "failed" | "permission_required" | "install_started" | "install_failed",
		listener: () => void,
	): Promise<PluginListenerHandle>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>("ApkUpdater");

/** Plugin native chỉ tồn tại trong bản APK Android. */
export function isApkUpdaterAvailable(): boolean {
	return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("ApkUpdater");
}

export function downloadApkInApp(url: string, version: string): Promise<{ downloadId: number }> {
	return ApkUpdater.download({ url, version });
}

export function installDownloadedApk(): Promise<void> {
	return ApkUpdater.install();
}

/** Xóa file APK đã tải (sau khi cài xong hoặc khi người dùng không cần nữa). */
export async function clearDownloadedApk(): Promise<void> {
	if (!isApkUpdaterAvailable()) {
		return;
	}
	try {
		await ApkUpdater.clearCache();
	} catch (error) {
		console.warn("Không xóa được file APK cũ:", error);
	}
}

/** Đăng ký lắng nghe tiến trình tải; trả về hàm hủy đăng ký. */
export async function listenApkDownload(handlers: {
	onProgress?: (data: ApkDownloadProgress) => void;
	onDownloaded?: () => void;
	onFailed?: () => void;
	onPermissionRequired?: () => void;
	onInstallStarted?: () => void;
	onInstallFailed?: () => void;
}): Promise<() => void> {
	if (!isApkUpdaterAvailable()) {
		return () => {};
	}
	const handles: PluginListenerHandle[] = [];
	if (handlers.onProgress) {
		handles.push(await ApkUpdater.addListener("progress", handlers.onProgress));
	}
	handles.push(await ApkUpdater.addListener("downloaded", () => handlers.onDownloaded?.()));
	handles.push(await ApkUpdater.addListener("failed", () => handlers.onFailed?.()));
	handles.push(
		await ApkUpdater.addListener("permission_required", () => handlers.onPermissionRequired?.()),
	);
	handles.push(
		await ApkUpdater.addListener("install_started", () => handlers.onInstallStarted?.()),
	);
	handles.push(await ApkUpdater.addListener("install_failed", () => handlers.onInstallFailed?.()));
	return () => {
		for (const handle of handles) {
			void handle.remove();
		}
	};
}
