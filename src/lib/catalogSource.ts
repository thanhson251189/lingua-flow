import { fetchWithTimeout } from "./http";
import { isNativePlatform } from "./platform";

/**
 * Catalog mới nhất nằm trên GitHub Pages. Bản APK vẫn đóng gói catalog cũ để đọc offline,
 * nhưng khi có mạng sẽ ưu tiên bản web — nhờ vậy EWA có sách mới là app Android thấy ngay
 * mà không phải phát hành/cài lại APK.
 */
export const REMOTE_CATALOG_BASE = "https://thanhson251189.github.io/lingua-flow/catalog/appewa/";

interface CatalogSourceContext {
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
	// AAPT của Android tự bỏ đuôi .gz khi đóng gói asset vào APK; thêm đường dẫn .json làm dự phòng
	// để mọi loader (khóa học, từ điển, thống kê sách, extras...) đều chạy được offline trên APK.
	const localCandidates =
		context.native && path.endsWith(".gz") ? [local, local.slice(0, -3)] : [local];
	const remote = context.remoteBase ? `${context.remoteBase}${path}` : null;
	if (!context.native || !remote || remote === local) {
		return localCandidates;
	}
	return [remote, ...localCandidates];
}

/** Một lần tải web hỏng (mất mạng) thì dùng local tạm thời; bật mạng lại sẽ thử web lại. */
let preferRemote = true;

if (typeof window !== "undefined") {
	window.addEventListener("online", () => {
		preferRemote = true;
	});
}

function candidateUrls(path: string): string[] {
	const candidates = catalogCandidateUrls(path, {
		native: isNativePlatform(),
		baseUrl: import.meta.env.BASE_URL,
		remoteBase: REMOTE_CATALOG_BASE,
	});
	return preferRemote ? candidates : [...candidates].reverse();
}

interface CatalogFile {
	response: Response;
	url: string;
}

interface CatalogFetchOptions {
	init?: RequestInit;
	/** Timeout riêng cho TỪNG nguồn (web/local), tránh web treo làm hủy luôn nguồn offline trên APK. */
	timeoutMs?: number;
}

/**
 * Tải một file catalog, tự thử nguồn web rồi nguồn đóng gói trong APK.
 * Trả null khi mọi nguồn đều hỏng để tầng gọi quyết định fallback.
 */
export async function fetchCatalogFile(
	path: string,
	options?: RequestInit | CatalogFetchOptions,
): Promise<CatalogFile | null> {
	const isStructured =
		options !== undefined &&
		typeof options === "object" &&
		("timeoutMs" in options || "init" in options);
	const init = isStructured
		? (options as CatalogFetchOptions).init
		: (options as RequestInit | undefined);
	const timeoutMs = isStructured ? (options as CatalogFetchOptions).timeoutMs : undefined;

	let remoteNetworkError = false;
	for (const url of candidateUrls(path)) {
		const isRemote = url.startsWith(REMOTE_CATALOG_BASE);
		try {
			const response =
				timeoutMs !== undefined
					? await fetchWithTimeout(url, init, timeoutMs)
					: await fetchWithTimeout(url, init);
			if (response.ok) {
				if (isRemote) {
					preferRemote = true;
				} else if (remoteNetworkError) {
					preferRemote = false;
				}
				return { response, url };
			}
		} catch (error) {
			if (isRemote) {
				remoteNetworkError = true;
			}
			console.warn(`Không tải được catalog ${url}:`, error);
		}
	}
	if (remoteNetworkError) {
		preferRemote = false;
	}
	return null;
}

/**
 * Tạo bộ tải có bộ nhớ đệm RAM và gộp request trùng đang chạy.
 * Chỉ lưu cache khi `shouldCache(value)` đúng; luôn xóa in-flight promise để lần sau thử lại được khi lỗi.
 */
export function createCachedLoader<T>(
	load: () => Promise<T>,
	shouldCache: (value: T) => boolean = (value) => value !== null,
): () => Promise<T> {
	let cached: { value: T } | null = null;
	let inFlight: Promise<T> | null = null;
	return () => {
		if (cached) {
			return Promise.resolve(cached.value);
		}
		if (inFlight) {
			return inFlight;
		}
		inFlight = load()
			.then((value) => {
				if (shouldCache(value)) {
					cached = { value };
				}
				return value;
			})
			.finally(() => {
				inFlight = null;
			});
		return inFlight;
	};
}
