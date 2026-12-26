import { App as CapacitorApp } from "@capacitor/app";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isNativePlatform } from "./platform";
import {
	getCachedSupabaseClient,
	getSupabaseClient,
	hasStoredSupabaseSession,
	isSupabaseConfigured,
	subscribeSupabaseClientReady,
} from "./supabase";
import {
	attachUserRealtimeSync,
	defaultSyncCloudAdapter,
	type SyncCloudAdapter,
	type SyncLocalStoreAdapter,
	syncUserAccountOnLogin,
} from "./syncEngine";

const MIN_RESYNC_INTERVAL_MS = 10_000;

export interface AuthSession {
	userId: string | null;
	userEmail: string | null;
	getUserId: () => string | null;
	hasSyncError: () => boolean;
	markSyncError: () => void;
	clearSyncError: () => void;
	syncCloudWrite: (task: Promise<unknown>, label: string) => void;
}

/**
 * Theo dõi phiên đăng nhập Supabase (nạp lười client khi đã có phiên hoặc khi người dùng
 * đăng nhập) và cung cấp cổng ghi cloud/báo lỗi ổn định cho các hook miền — phá vòng phụ
 * thuộc giữa state học tập và vòng đời đồng bộ cloud.
 */
export function useAuthSession(): AuthSession {
	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);

	const userIdRef = useRef<string | null>(null);
	userIdRef.current = userId;
	const syncHadErrorRef = useRef(false);

	const getUserId = useCallback(() => userIdRef.current, []);

	const hasSyncError = useCallback(() => syncHadErrorRef.current, []);

	const markSyncError = useCallback(() => {
		syncHadErrorRef.current = true;
	}, []);

	const clearSyncError = useCallback(() => {
		syncHadErrorRef.current = false;
	}, []);

	const syncCloudWrite = useCallback((task: Promise<unknown>, label: string) => {
		void task.catch((error: unknown) => {
			syncHadErrorRef.current = true;
			console.warn(`${label}:`, error);
		});
	}, []);

	useEffect(() => {
		if (!isSupabaseConfigured) {
			return;
		}

		let disposed = false;
		let unsubscribeAuth: (() => void) | null = null;
		const bindClient = (client: SupabaseClient) => {
			if (disposed || unsubscribeAuth) {
				return;
			}
			void client.auth.getSession().then(({ data }) => {
				if (disposed) return;
				setUserId(data.session?.user.id ?? null);
				setUserEmail(data.session?.user.email ?? null);
			});
			const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
				// Chỉ cập nhật phiên; không tự xóa dữ liệu cục bộ khi phiên hết hạn/mất mạng
				// (chỉ xóa khi người dùng chủ động bấm Đăng xuất và xác nhận trong Cài đặt).
				setUserId(session?.user.id ?? null);
				setUserEmail(session?.user.email ?? null);
			});
			unsubscribeAuth = () => listener.subscription.unsubscribe();
		};

		const existing = getCachedSupabaseClient();
		if (existing) {
			bindClient(existing);
		} else if (hasStoredSupabaseSession()) {
			void getSupabaseClient().then((client) => {
				if (client) {
					bindClient(client);
				}
			});
		}

		const unsubscribeReady = subscribeSupabaseClientReady(bindClient);
		return () => {
			disposed = true;
			unsubscribeReady();
			unsubscribeAuth?.();
		};
	}, []);

	return useMemo(
		() => ({
			userId,
			userEmail,
			getUserId,
			hasSyncError,
			markSyncError,
			clearSyncError,
			syncCloudWrite,
		}),
		[userId, userEmail, getUserId, hasSyncError, markSyncError, clearSyncError, syncCloudWrite],
	);
}

/** Cho UI biết ứng dụng đã cấu hình đồng bộ tài khoản đám mây hay chưa. */
export function isAccountSyncAvailable(): boolean {
	return isSupabaseConfigured;
}

async function runAuthAction(
	actionLabel: string,
	fallbackError: string,
	run: (supabase: SupabaseClient) => Promise<{ error: { message: string } | null }>,
): Promise<{ error: string | null }> {
	try {
		const supabase = await getSupabaseClient();
		if (!supabase) {
			return { error: "Chưa cấu hình máy chủ tài khoản." };
		}
		const { error } = await run(supabase);
		return { error: error ? error.message : null };
	} catch (error) {
		console.warn(`Lỗi ${actionLabel}:`, error);
		return { error: fallbackError };
	}
}

/** Đăng nhập bằng email/mật khẩu qua Supabase; trả chuỗi lỗi tiếng Việt nếu thất bại. */
export async function signInWithEmail(
	email: string,
	password: string,
): Promise<{ error: string | null }> {
	return runAuthAction(
		"đăng nhập",
		"Không kết nối được máy chủ tài khoản. Kiểm tra mạng rồi thử lại.",
		(supabase) => supabase.auth.signInWithPassword({ email: email.trim(), password }),
	);
}

/** Đăng ký tài khoản mới qua Supabase kèm link xác nhận email. */
export async function signUpWithEmail(
	email: string,
	password: string,
	redirectUrl: string,
): Promise<{ error: string | null }> {
	return runAuthAction(
		"đăng ký",
		"Không kết nối được máy chủ tài khoản. Kiểm tra mạng rồi thử lại.",
		(supabase) =>
			supabase.auth.signUp({
				email: email.trim(),
				password,
				options: { emailRedirectTo: redirectUrl },
			}),
	);
}

/** Đăng xuất tài khoản; `scope: "local"` chỉ xoá phiên trên máy (dùng khi khôi phục backup). */
export async function signOutAccount(
	scope: "global" | "local" = "global",
): Promise<{ error: string | null }> {
	return runAuthAction("đăng xuất", "Không thể đăng xuất lúc này. Vui lòng thử lại.", (supabase) =>
		supabase.auth.signOut({ scope }),
	);
}

interface UseAccountSyncOptions {
	session: AuthSession;
	createLocalAdapter: () => SyncLocalStoreAdapter;
	cloud?: SyncCloudAdapter;
}

/**
 * Điều phối đồng bộ cloud hai chiều + realtime dựa trên `AuthSession` đã tách riêng
 * (lúc đăng nhập, khi mở lại app/tab, khi có mạng trở lại sau lỗi sync).
 */
export function useAccountSync({
	session,
	createLocalAdapter,
	cloud = defaultSyncCloudAdapter,
}: UseAccountSyncOptions) {
	const { userId, getUserId, hasSyncError, markSyncError, clearSyncError } = session;
	const [syncRetryKey, setSyncRetryKey] = useState(0);

	const syncedUserRef = useRef<string | null>(null);
	const syncInFlightRef = useRef(false);
	const lastSyncAtRef = useRef(0);

	useEffect(() => {
		void syncRetryKey;
		if (!userId) {
			syncedUserRef.current = null;
			return;
		}
		if (syncedUserRef.current === userId) {
			return;
		}
		syncedUserRef.current = userId;
		syncInFlightRef.current = true;
		lastSyncAtRef.current = Date.now();
		clearSyncError();
		let cancelled = false;
		const isCurrent = () => !cancelled && getUserId() === userId;

		void syncUserAccountOnLogin({
			userId,
			isCurrent,
			local: createLocalAdapter(),
			cloud,
		})
			.then(({ hadError }) => {
				if (isCurrent() && hadError) {
					markSyncError();
				}
			})
			.finally(() => {
				if (isCurrent()) {
					syncInFlightRef.current = false;
				}
			});

		return () => {
			cancelled = true;
			syncInFlightRef.current = false;
		};
	}, [userId, syncRetryKey, createLocalAdapter, cloud, clearSyncError, markSyncError, getUserId]);

	// Khi có mạng trở lại, nếu lần đồng bộ gần nhất có lỗi thì thử đồng bộ lại.
	useEffect(() => {
		const onOnline = () => {
			if (getUserId() && hasSyncError()) {
				syncedUserRef.current = null;
				setSyncRetryKey((value) => value + 1);
			}
		};
		window.addEventListener("online", onOnline);
		return () => window.removeEventListener("online", onOnline);
	}, [getUserId, hasSyncError]);

	// Cơ chế 1: Tự kéo dữ liệu mới khi mở lại app từ nền (Android appStateChange) hoặc
	// chuyển lại tab trình duyệt (visibilitychange / focus), chống spam tối thiểu 10 giây/lần.
	useEffect(() => {
		if (!userId) {
			return;
		}
		const triggerForegroundSync = () => {
			if (!getUserId() || syncInFlightRef.current) {
				return;
			}
			if (Date.now() - lastSyncAtRef.current < MIN_RESYNC_INTERVAL_MS) {
				return;
			}
			// Đánh dấu đồng bộ ngay lập tức để hai sự kiện visibilitychange + focus bắn sát nhau
			// không khởi chạy 2 lần sync chồng chéo.
			syncInFlightRef.current = true;
			lastSyncAtRef.current = Date.now();
			syncedUserRef.current = null;
			setSyncRetryKey((value) => value + 1);
		};

		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				triggerForegroundSync();
			}
		};
		const onWindowFocus = () => {
			triggerForegroundSync();
		};
		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("focus", onWindowFocus);

		let disposed = false;
		let removeNativeListener: (() => void) | undefined;
		if (isNativePlatform()) {
			void CapacitorApp.addListener("appStateChange", ({ isActive }) => {
				if (isActive) {
					triggerForegroundSync();
				}
			}).then((listener) => {
				if (disposed) {
					void listener.remove();
					return;
				}
				removeNativeListener = () => {
					void listener.remove();
				};
			});
		}

		return () => {
			disposed = true;
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("focus", onWindowFocus);
			removeNativeListener?.();
		};
	}, [userId, getUserId]);

	// Cơ chế 2: Lắng nghe Supabase Realtime để khi đang mở song song Web & App,
	// lật trang/lưu từ/nhận XP ở máy này thì máy kia tự nhảy theo trong ~1 giây.
	useEffect(() => {
		if (!userId) {
			return;
		}
		return attachUserRealtimeSync({
			userId,
			isCurrent: () => getUserId() === userId,
			local: createLocalAdapter(),
			cloud,
		});
	}, [userId, createLocalAdapter, cloud, getUserId]);

	const resetSyncFlags = useCallback(() => {
		syncedUserRef.current = null;
		clearSyncError();
	}, [clearSyncError]);

	return {
		resetSyncFlags,
	};
}
