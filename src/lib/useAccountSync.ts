import { App as CapacitorApp } from "@capacitor/app";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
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
	type SyncLocalStoreAdapter,
	syncUserAccountOnLogin,
} from "./syncEngine";

const MIN_RESYNC_INTERVAL_MS = 10_000;

interface UseAccountSyncOptions {
	createLocalAdapter: () => SyncLocalStoreAdapter;
}

/**
 * Quản lý phiên đăng nhập Supabase và điều phối đồng bộ cloud hai chiều + realtime
 * (lúc đăng nhập, khi mở lại app/tab, khi có mạng trở lại sau lỗi sync).
 */
export function useAccountSync({ createLocalAdapter }: UseAccountSyncOptions) {
	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);
	const [syncRetryKey, setSyncRetryKey] = useState(0);

	const userIdRef = useRef<string | null>(null);
	userIdRef.current = userId;
	const syncedUserRef = useRef<string | null>(null);
	const syncInFlightRef = useRef(false);
	const lastSyncAtRef = useRef(0);
	const syncHadErrorRef = useRef(false);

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
		syncHadErrorRef.current = false;
		let cancelled = false;
		const isCurrent = () => !cancelled && userIdRef.current === userId;

		void syncUserAccountOnLogin({
			userId,
			isCurrent,
			local: createLocalAdapter(),
		})
			.then(({ hadError }) => {
				if (isCurrent() && hadError) {
					syncHadErrorRef.current = true;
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
	}, [userId, syncRetryKey, createLocalAdapter]);

	// Khi có mạng trở lại, nếu lần đồng bộ gần nhất có lỗi thì thử đồng bộ lại.
	useEffect(() => {
		const onOnline = () => {
			if (userIdRef.current && syncHadErrorRef.current) {
				syncedUserRef.current = null;
				setSyncRetryKey((value) => value + 1);
			}
		};
		window.addEventListener("online", onOnline);
		return () => window.removeEventListener("online", onOnline);
	}, []);

	// Cơ chế 1: Tự kéo dữ liệu mới khi mở lại app từ nền (Android appStateChange) hoặc
	// chuyển lại tab trình duyệt (visibilitychange / focus), chống spam tối thiểu 10 giây/lần.
	useEffect(() => {
		if (!userId) {
			return;
		}
		const triggerForegroundSync = () => {
			if (!userIdRef.current || syncInFlightRef.current) {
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
	}, [userId]);

	// Cơ chế 2: Lắng nghe Supabase Realtime để khi đang mở song song Web & App,
	// lật trang/lưu từ/nhận XP ở máy này thì máy kia tự nhảy theo trong ~1 giây.
	useEffect(() => {
		if (!userId) {
			return;
		}
		return attachUserRealtimeSync({
			userId,
			isCurrent: () => userIdRef.current === userId,
			local: createLocalAdapter(),
		});
	}, [userId, createLocalAdapter]);

	function resetSyncFlags() {
		syncedUserRef.current = null;
		syncHadErrorRef.current = false;
	}

	return {
		userId,
		userEmail,
		userIdRef,
		syncHadErrorRef,
		resetSyncFlags,
	};
}
