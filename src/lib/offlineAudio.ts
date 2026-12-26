import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const AUDIO_CACHE_NAME = "linguaflow-book-audio-v1";
const MIN_VALID_AUDIO_BYTES = 1024;

export interface OfflineAudioEntry {
	bookId: string;
	url: string;
	title: string;
	bytes: number;
	savedAt: string;
}

/** Kiểm tra trình duyệt/WebView có hỗ trợ Cache Storage API không. */
export function isOfflineAudioSupported(): boolean {
	return (
		typeof caches !== "undefined" &&
		typeof URL !== "undefined" &&
		typeof URL.createObjectURL === "function"
	);
}

function readMetaMap(): Record<string, OfflineAudioEntry> {
	const raw = readJson<unknown>(STORAGE_KEYS.offlineAudio, null);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const result: Record<string, OfflineAudioEntry> = {};
	for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!value || typeof value !== "object") continue;
		const entry = value as Partial<OfflineAudioEntry>;
		if (
			typeof entry.bookId === "string" &&
			typeof entry.url === "string" &&
			typeof entry.title === "string" &&
			typeof entry.bytes === "number" &&
			Number.isFinite(entry.bytes) &&
			entry.bytes >= 0
		) {
			result[id] = {
				bookId: entry.bookId,
				url: entry.url,
				title: entry.title,
				bytes: entry.bytes,
				savedAt: typeof entry.savedAt === "string" ? entry.savedAt : "",
			};
		}
	}
	return result;
}

function writeMetaMap(map: Record<string, OfflineAudioEntry>): void {
	writeJson(STORAGE_KEYS.offlineAudio, map);
}

/** Định dạng dung lượng byte dễ đọc cho UI (KB / MB / GB). */
export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	if (bytes < 1024 * 1024 * 1024) {
		return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
	}
	return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(".", ",")} GB`;
}

/** Danh sách các sách đã lưu audio offline, sắp xếp mới nhất trước. */
export function listOfflineAudioBooks(): OfflineAudioEntry[] {
	return Object.values(readMetaMap()).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Kiểm tra file audio sách có thực sự còn trong CacheStorage không (tự dọn metadata mồ côi). */
export async function isBookAudioCached(bookId: string, url?: string | null): Promise<boolean> {
	if (!isOfflineAudioSupported()) return false;
	const map = readMetaMap();
	const targetUrl = url ?? map[bookId]?.url ?? null;
	if (!targetUrl) return false;
	try {
		const cache = await caches.open(AUDIO_CACHE_NAME);
		const hit = await cache.match(targetUrl);
		if (!hit) {
			if (map[bookId]) {
				delete map[bookId];
				writeMetaMap(map);
			}
			return false;
		}
		return true;
	} catch (error) {
		console.warn("Không kiểm tra được audio offline:", error);
		return false;
	}
}

/** Tải audio MP3 của một cuốn sách vào CacheStorage kèm callback tiến độ (loaded, total). */
export async function downloadBookAudio(
	book: { id: string; title: string; audioUrl: string },
	onProgress?: (loaded: number, total: number) => void,
	options?: { signal?: AbortSignal },
): Promise<OfflineAudioEntry> {
	if (!isOfflineAudioSupported()) {
		throw new Error("Thiết bị này không hỗ trợ lưu audio offline.");
	}
	const signal = options?.signal;
	if (signal?.aborted) {
		throw new DOMException("Đã hủy tải audio.", "AbortError");
	}
	const response = await fetch(book.audioUrl, { signal });
	if (!response.ok) {
		throw new Error(`Không tải được audio (HTTP ${response.status}).`);
	}
	const total = Number(response.headers.get("content-length") ?? 0) || 0;
	const contentType = response.headers.get("content-type") || "audio/mpeg";
	let blob: Blob;

	if (response.body && typeof response.body.getReader === "function") {
		const reader = response.body.getReader();
		const chunks: Uint8Array[] = [];
		let loaded = 0;
		while (true) {
			if (signal?.aborted) {
				await reader.cancel().catch(() => {});
				throw new DOMException("Đã hủy tải audio.", "AbortError");
			}
			const { done, value } = await reader.read();
			if (done) break;
			if (signal?.aborted) {
				await reader.cancel().catch(() => {});
				throw new DOMException("Đã hủy tải audio.", "AbortError");
			}
			if (value) {
				chunks.push(value);
				loaded += value.byteLength;
				onProgress?.(loaded, total);
			}
		}
		blob = new Blob(chunks as BlobPart[], { type: contentType });
	} else {
		blob = await response.blob();
		if (signal?.aborted) {
			throw new DOMException("Đã hủy tải audio.", "AbortError");
		}
		onProgress?.(blob.size, total || blob.size);
	}

	if (blob.size < MIN_VALID_AUDIO_BYTES) {
		throw new Error("File audio tải về không hợp lệ hoặc bị rỗng.");
	}

	if (signal?.aborted) {
		throw new DOMException("Đã hủy tải audio.", "AbortError");
	}

	const cache = await caches.open(AUDIO_CACHE_NAME);
	try {
		await cache.put(
			book.audioUrl,
			new Response(blob, {
				status: 200,
				headers: {
					"Content-Type": contentType,
					"Content-Length": String(blob.size),
				},
			}),
		);
	} catch (error) {
		if (error instanceof DOMException && error.name === "QuotaExceededError") {
			throw new Error("Bộ nhớ thiết bị đã đầy, không thể lưu file audio offline này.");
		}
		throw error;
	}

	if (signal?.aborted) {
		await cache.delete(book.audioUrl).catch(() => {});
		throw new DOMException("Đã hủy tải audio.", "AbortError");
	}

	const entry: OfflineAudioEntry = {
		bookId: book.id,
		url: book.audioUrl,
		title: book.title,
		bytes: blob.size,
		savedAt: new Date().toISOString(),
	};
	const map = readMetaMap();
	map[book.id] = entry;
	writeMetaMap(map);
	return entry;
}

/** Xóa audio offline của 1 cuốn sách khỏi CacheStorage và metadata. */
export async function removeBookAudio(bookId: string, url?: string | null): Promise<void> {
	const map = readMetaMap();
	const targetUrl = url ?? map[bookId]?.url ?? null;
	delete map[bookId];
	writeMetaMap(map);
	if (!isOfflineAudioSupported() || !targetUrl) return;
	try {
		const cache = await caches.open(AUDIO_CACHE_NAME);
		await cache.delete(targetUrl);
	} catch (error) {
		console.warn("Không xóa được audio offline:", error);
	}
}

/** Xóa toàn bộ kho audio sách offline. */
export async function clearAllOfflineAudio(): Promise<void> {
	writeMetaMap({});
	if (!isOfflineAudioSupported()) return;
	try {
		await caches.delete(AUDIO_CACHE_NAME);
	} catch (error) {
		console.warn("Không xóa được toàn bộ audio offline:", error);
	}
}

/**
 * Nếu `url` đã có trong CacheStorage thì trả Blob URL để `<audio>` phát hoàn toàn offline;
 * người gọi chịu trách nhiệm gọi `URL.revokeObjectURL()` khi giải phóng thẻ audio.
 */
export async function resolveCachedAudioObjectUrl(url: string): Promise<string | null> {
	if (!url || !isOfflineAudioSupported()) return null;
	try {
		const cache = await caches.open(AUDIO_CACHE_NAME);
		const hit = await cache.match(url);
		if (!hit) return null;
		const blob = await hit.blob();
		if (blob.size < MIN_VALID_AUDIO_BYTES) return null;
		return URL.createObjectURL(blob);
	} catch (error) {
		console.warn("Không đọc được audio từ cache offline:", error);
		return null;
	}
}
