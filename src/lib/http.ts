const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

/**
 * fetch kèm timeout để request mạng treo không khóa UI cả phiên.
 * Hỗ trợ fallback bằng AbortController trên WebView/trình duyệt cũ chưa có AbortSignal.timeout.
 */
export async function fetchWithTimeout(
	url: string,
	init?: RequestInit,
	timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Response> {
	if (init?.signal) {
		return fetch(url, init);
	}
	if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
		return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
	}
	if (typeof AbortController === "undefined") {
		return fetch(url, init);
	}
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...init, signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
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
