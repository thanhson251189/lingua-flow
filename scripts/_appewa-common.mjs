// Tiện ích dùng chung cho bộ script crawl/export/verify dữ liệu EWA (scripts/appewa-*.mjs).
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const APPEWA_API = "https://api.appewa.com";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Đọc session token EWA theo thứ tự ưu tiên: biến môi trường → %TEMP%/appewa/token.txt → data/appewa-full/token.txt. */
export async function readAppewaToken() {
	const fromEnv = (process.env.APPEMA_TOKEN ?? "").trim();
	if (fromEnv) return fromEnv;
	const tempDir = process.env.TEMP || process.env.TMP || "/tmp";
	const candidates = [
		path.join(tempDir, "appewa", "token.txt"),
		path.join(ROOT, "data", "appewa-full", "token.txt"),
	];
	for (const file of candidates) {
		const token = (await fs.readFile(file, "utf8").catch(() => "")).trim();
		if (token) return token;
	}
	return "";
}

/** Tạo bộ header chuẩn gửi lên API EWA. */
export function buildAppewaHeaders(token, { acceptLanguage = "en", extra = {} } = {}) {
	return {
		"X-Session-Id": token,
		"X-Client-Stack": "expo",
		"X-Application-Version": "26.1204.14344",
		"X-Platform-Id": "255c5893-e2a4-4860-83d8-c2e30433e9f6",
		"X-Timezone": "+0700",
		Accept: "application/json",
		"Accept-Language": acceptLanguage,
		...extra,
	};
}

class AuthExpiredError extends Error {
	constructor(message) {
		super(message);
		this.name = "AuthExpiredError";
	}
}

/**
 * Gọi API JSON có retry thông minh cho 429/5xx/lỗi mạng; riêng 401/403 (token hết hạn) dừng ngay
 * thay vì retry vô ích.
 */
export async function requestAppewaJson(url, { method = "GET", body, headers, retries = 5 } = {}) {
	for (let attempt = 1; attempt <= retries; attempt += 1) {
		try {
			const response = await fetch(url, {
				method,
				signal: AbortSignal.timeout(30_000),
				headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
				body: body === undefined ? undefined : JSON.stringify(body),
			});
			if (response.status === 401 || response.status === 403) {
				throw new AuthExpiredError(
					"TOKEN EWA HẾT HẠN hoặc không hợp lệ — đăng nhập lại app.appewa.com rồi cập nhật token.txt",
				);
			}
			if (response.status === 429 || response.status >= 500) {
				await sleep(1200 * attempt);
				continue;
			}
			if (!response.ok) {
				throw new Error(`HTTP ${response.status} ${url.slice(0, 120)}`);
			}
			return await response.json();
		} catch (error) {
			if (error instanceof AuthExpiredError || attempt === retries) {
				throw error;
			}
			await sleep(700 * attempt);
		}
	}
	throw new Error(`Hết lượt thử: ${url.slice(0, 120)}`);
}

export async function fileExists(file) {
	try {
		await fs.access(file);
		return true;
	} catch {
		return false;
	}
}

export async function writeGzipJson(file, data) {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const json = Buffer.from(JSON.stringify(data), "utf8");
	await fs.writeFile(file, zlib.gzipSync(json, { level: 9 }));
	return json.length;
}

export async function readGzipJson(file) {
	const buffer = await fs.readFile(file);
	return JSON.parse(zlib.gunzipSync(buffer).toString("utf8"));
}

/** Tạo tên file an toàn trên Windows/Linux từ URL (bỏ query string, hash và ký tự cấm). */
export function safeFilenameFromUrl(rawUrl, fallback = "file") {
	let candidate = "";
	try {
		const parsed = new URL(rawUrl);
		candidate = path.posix.basename(parsed.pathname);
	} catch {
		candidate = String(rawUrl).split(/[?#]/)[0]?.split("/").pop() ?? "";
	}
	let stripped = "";
	for (const ch of candidate) {
		const code = ch.charCodeAt(0);
		stripped += code < 0x20 || '<>:"/\\|?*'.includes(ch) ? "_" : ch;
	}
	const cleaned = stripped.trim();
	if (!cleaned || cleaned === "." || cleaned === "..") {
		return fallback;
	}
	return cleaned;
}
