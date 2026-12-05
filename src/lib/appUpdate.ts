import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { fetchWithTimeout } from "./http";
import { isNativePlatform } from "./tts";

const APP_REPO = "thanhson251189/lingua-flow";
const RELEASE_API = `https://api.github.com/repos/${APP_REPO}/releases/latest`;
const DISMISS_KEY = "linguaflow.update_dismissed.v1";

export interface AppUpdate {
	currentVersion: string;
	latestVersion: string;
	apkUrl: string | null;
	apkSizeBytes: number | null;
	releaseUrl: string;
}

interface GithubAsset {
	name: string;
	browser_download_url: string;
	size?: number;
}

interface GithubRelease {
	tag_name?: string;
	body?: string;
	published_at?: string;
	html_url?: string;
	assets?: GithubAsset[];
}

/** Tách "0.4.0" hoặc "v0.4.0" thành mảng số để so sánh. */
export function parseVersion(version: string): number[] {
	return version
		.replace(/^v/i, "")
		.split(".")
		.map((part) => Number.parseInt(part.replace(/\D.*$/, ""), 10) || 0);
}

/** True khi `latest` mới hơn `current` (so sánh từng phần major.minor.patch). */
export function isNewerVersion(latest: string, current: string): boolean {
	const next = parseVersion(latest);
	const now = parseVersion(current);
	const length = Math.max(next.length, now.length);
	for (let index = 0; index < length; index += 1) {
		const diff = (next[index] ?? 0) - (now[index] ?? 0);
		if (diff !== 0) {
			return diff > 0;
		}
	}
	return false;
}

let cachedVersion: string | null = null;

/** Version đang chạy: Android lấy từ build.gradle qua plugin App, web lấy từ lúc build. */
export async function getAppVersion(): Promise<string> {
	if (cachedVersion) {
		return cachedVersion;
	}
	if (isNativePlatform()) {
		try {
			const info = await CapacitorApp.getInfo();
			if (info.version) {
				cachedVersion = info.version;
				return cachedVersion;
			}
		} catch (error) {
			console.warn("Không đọc được version native, dùng version build:", error);
		}
	}
	cachedVersion = __APP_VERSION__;
	return cachedVersion;
}

const RELEASE_CACHE_TTL_MS = 60 * 60 * 1000;
let releaseCache: { fetchedAt: number; value: Omit<AppUpdate, "currentVersion"> | null } | null =
	null;

async function fetchLatestRelease(): Promise<Omit<AppUpdate, "currentVersion"> | null> {
	if (releaseCache && Date.now() - releaseCache.fetchedAt < RELEASE_CACHE_TTL_MS) {
		return releaseCache.value;
	}
	const response = await fetchWithTimeout(RELEASE_API, {
		headers: { Accept: "application/vnd.github+json" },
	});
	// 404 nghĩa là repo chưa có release nào, không phải lỗi.
	if (response.status === 404) {
		return null;
	}
	if (!response.ok) {
		throw new Error(`GitHub Releases trả HTTP ${response.status}`);
	}

	const release = (await response.json()) as GithubRelease;
	const latestVersion = release.tag_name?.replace(/^v/i, "") ?? "";
	if (!latestVersion) {
		return null;
	}
	const apk = release.assets?.find((asset) => asset.name.toLowerCase().endsWith(".apk"));

	const value = {
		latestVersion,
		apkUrl: apk?.browser_download_url ?? null,
		apkSizeBytes: apk?.size ?? null,
		releaseUrl: release.html_url ?? `https://github.com/${APP_REPO}/releases/latest`,
	};
	releaseCache = { fetchedAt: Date.now(), value };
	return value;
}

/** Bản cập nhật khả dụng, không xét việc người dùng đã bấm "Để sau". */
export async function getAvailableUpdate(): Promise<AppUpdate | null> {
	const currentVersion = await getAppVersion();
	const release = await fetchLatestRelease();
	if (!release || !isNewerVersion(release.latestVersion, currentVersion)) {
		return null;
	}
	return { currentVersion, ...release };
}

/** Bản cập nhật cần hiện banner (bỏ qua bản người dùng đã đóng). */
export async function checkForUpdate(): Promise<AppUpdate | null> {
	const update = await getAvailableUpdate();
	if (!update || isUpdateDismissed(update.latestVersion)) {
		return null;
	}
	return update;
}

function isUpdateDismissed(version: string): boolean {
	try {
		return localStorage.getItem(DISMISS_KEY) === version;
	} catch (error) {
		console.warn("Không đọc được trạng thái bỏ qua cập nhật:", error);
		return false;
	}
}

export function dismissUpdate(version: string): void {
	try {
		localStorage.setItem(DISMISS_KEY, version);
	} catch (error) {
		console.warn("Không lưu được trạng thái bỏ qua cập nhật:", error);
	}
}

/** Mở link tải APK: Android dùng trình duyệt hệ thống, web mở tab mới. */
export async function openUpdateDownload(update: AppUpdate): Promise<void> {
	const target = update.apkUrl ?? update.releaseUrl;
	if (isNativePlatform()) {
		try {
			await Browser.open({ url: target });
			return;
		} catch (error) {
			console.warn("Không mở được trình duyệt hệ thống, chuyển sang tab mới:", error);
		}
	}
	window.open(target, "_blank", "noopener,noreferrer");
}
