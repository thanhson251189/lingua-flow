import type { SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
	supabaseUrl &&
		supabaseAnonKey &&
		!supabaseUrl.includes("your-project-ref") &&
		!supabaseAnonKey.includes("your-supabase-anon-key"),
);

const AUTH_CALLBACK_PATTERN =
	/(?:[?#&])(?:access_token|refresh_token|code)=|(?:[?#&])type=(?:recovery|signup)\b/i;
const SUPABASE_TOKEN_KEY_PATTERN = /^sb-.*-auth-token$/;

let cachedClient: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;
const readyListeners = new Set<(client: SupabaseClient) => void>();

/**
 * Kiểm tra nhanh xem trên máy có phiên Supabase (hoặc URL callback đăng nhập/đặt lại mật khẩu)
 * hay chưa, giúp Guest Mode không phải tải bundle `@supabase/supabase-js` (~228 KB).
 */
export function hasStoredSupabaseSession(): boolean {
	if (!isSupabaseConfigured || typeof window === "undefined") {
		return false;
	}
	const urlParts = `${window.location.search}${window.location.hash}`;
	if (AUTH_CALLBACK_PATTERN.test(urlParts)) {
		return true;
	}
	try {
		for (let i = 0; i < window.localStorage.length; i += 1) {
			const key = window.localStorage.key(i);
			if (key && SUPABASE_TOKEN_KEY_PATTERN.test(key)) {
				const raw = window.localStorage.getItem(key);
				if (raw && raw.trim().length > 0 && raw !== "null") {
					return true;
				}
			}
		}
	} catch {
		return false;
	}
	return false;
}

/** Trả client Supabase đã khởi tạo nếu có, không kích hoạt tải bundle. */
export function getCachedSupabaseClient(): SupabaseClient | null {
	return cachedClient;
}

/** Đăng ký nghe khi client Supabase vừa sẵn sàng (vd người dùng Guest bấm Đăng nhập ở Cài đặt). */
export function subscribeSupabaseClientReady(
	listener: (client: SupabaseClient) => void,
): () => void {
	readyListeners.add(listener);
	return () => {
		readyListeners.delete(listener);
	};
}

/**
 * Nạp lười `@supabase/supabase-js` và tạo singleton client.
 * Trả `null` ngay nếu chưa cấu hình biến môi trường Supabase.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
	if (!isSupabaseConfigured) {
		return null;
	}
	if (cachedClient) {
		return cachedClient;
	}
	if (!clientPromise) {
		clientPromise = import("@supabase/supabase-js")
			.then(({ createClient }) => {
				const client = createClient(supabaseUrl as string, supabaseAnonKey as string);
				cachedClient = client;
				for (const listener of readyListeners) {
					listener(client);
				}
				return client;
			})
			.catch((error: unknown) => {
				clientPromise = null;
				throw error;
			});
	}
	return clientPromise;
}
