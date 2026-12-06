import { Capacitor } from "@capacitor/core";
import { fetchWithTimeout } from "./http";

/**
 * Catalog mới nhất nằm trên GitHub Pages. Bản APK vẫn đóng gói catalog cũ để đọc offline,
 * nhưng khi có mạng sẽ ưu tiên bản web — nhờ vậy EWA có sách mới là app Android thấy ngay
 * mà không phải phát hành/cài lại APK.
 */
export const REMOTE_CATALOG_BASE = "https://thanhson251189.github.io/lingua-flow/catalog/appewa/";

export interface CatalogSourceContext {
	native: boolean;
	baseUrl: string;
	remoteBase?: string | null;
}

/**
 * Thứ tự URL cho một file catalog. Web giữ nguyên đường dẫn cùng origin; APK thử bản
 * GitHub Pages trước rồi mới rơi về file đóng gói trong APK (offline hoặc file chỉ có sẵn local).
 */
export function catalogCandidateUrls(path: string, context: CatalogSourceContext): string[] {
	const local = `${context.baseUrl}catalog/appewa/${path}`;
	const remote = context.remoteBase ? `${context.remoteBase}${path}` : null;
	if (!context.native || !remote || remote === local) {
		return [local];
	}
	return [remote, local];
}

/** Một lần tải web hỏng (mất mạng) thì dùng local cho hết phiên để không chờ timeout mỗi lần chạm từ. */
let preferRemote = true;

function candidateUrls(path: string): string[] {
	const candidates = catalogCandidateUrls(path, {
		native: Capacitor.isNativePlatform(),
		baseUrl: import.meta.env.BASE_URL,
		remoteBase: REMOTE_CATALOG_BASE,
	});
	return preferRemote ? candidates : [...candidates].reverse();
}

export interface CatalogFile {
	response: Response;
	url: string;
}

/**
 * Tải một file catalog, tự thử nguồn web rồi nguồn đóng gói trong APK.
 * Trả null khi mọi nguồn đều hỏng để tầng gọi quyết định fallback.
 */
export async function fetchCatalogFile(
	path: string,
	init?: RequestInit,
): Promise<CatalogFile | null> {
	let networkError = false;
	for (const url of candidateUrls(path)) {
		try {
			const response = await fetchWithTimeout(url, init);
			if (response.ok) {
				preferRemote = url.startsWith(REMOTE_CATALOG_BASE);
				return { response, url };
			}
		} catch (error) {
			networkError = true;
			console.warn(`Không tải được catalog ${url}:`, error);
		}
	}
	if (networkError) {
		preferRemote = false;
	}
	return null;
}
