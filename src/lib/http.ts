const FETCH_TIMEOUT_MS = 15_000;

/**
 * fetch kèm timeout để request mạng treo không khóa UI cả phiên.
 * WebView/trình duyệt cũ chưa có AbortSignal.timeout thì bỏ signal (như fetch thường);
 * không dùng cho Supabase vì client tự có cơ chế timeout riêng.
 */
export function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
	if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") {
		return fetch(url, init);
	}
	return fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
}
