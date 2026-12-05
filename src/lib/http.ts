const FETCH_TIMEOUT_MS = 15_000;

/**
 * fetch kèm timeout để request mạng treo không khóa UI cả phiên.
 * WebView/trình duyệt cũ chưa có AbortSignal.timeout thì bỏ signal (như fetch thường);
 * không dùng cho Supabase vì client tự có cơ chế timeout riêng.
 */
export function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
	if (init?.signal) {
		return fetch(url, init);
	}
	if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") {
		return fetch(url, init);
	}
	return fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
}

/**
 * Đọc body có thể là JSON thô hoặc gzip: Vite/nginx tự giải nén và gửi
 * Content-Encoding, còn GitHub Pages/Capacitor trả nguyên byte nén.
 * Nhận biết bằng magic bytes để dùng chung cho sách, từ điển, catalog.
 */
export async function readMaybeGzipText(response: Response): Promise<string> {
	const buffer = await response.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
	if (!isGzip) {
		return new TextDecoder().decode(bytes);
	}
	if (typeof DecompressionStream === "undefined") {
		throw new Error("Trình duyệt/WebView chưa hỗ trợ giải nén gzip.");
	}
	const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
	return new Response(stream).text();
}
