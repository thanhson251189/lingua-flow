import { vi } from "vitest";
import type { SyncCloudAdapter } from "./syncEngine";
import type { AuthSession } from "./useAccountSync";

/** Cài đặt `Storage` trong RAM dùng chung cho unit test trong môi trường Node. */
export class MemoryStorage implements Storage {
	private store = new Map<string, string>();

	get length(): number {
		return this.store.size;
	}

	clear(): void {
		this.store.clear();
	}

	getItem(key: string): string | null {
		return this.store.get(key) ?? null;
	}

	key(index: number): string | null {
		return [...this.store.keys()][index] ?? null;
	}

	removeItem(key: string): void {
		this.store.delete(key);
	}

	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

/** Tạo `AuthSession` giả có thể đổi `userId`, theo dõi cờ lỗi đồng bộ và danh sách thao tác sync. */
export function createFakeSyncSession(initialUserId: string | null = "user-1"): {
	session: AuthSession;
	setUserId: (id: string | null) => void;
	hasError: () => boolean;
	syncWrites: string[];
} {
	let userId = initialUserId;
	let hadError = false;
	const syncWrites: string[] = [];
	const session: AuthSession = {
		get userId() {
			return userId;
		},
		userEmail: userId ? "test@example.com" : null,
		getUserId: () => userId,
		hasSyncError: () => hadError,
		markSyncError: () => {
			hadError = true;
		},
		clearSyncError: () => {
			hadError = false;
		},
		syncCloudWrite: (task, label) => {
			syncWrites.push(label);
			void task.catch(() => {
				hadError = true;
			});
		},
	};
	return {
		session,
		setUserId: (id) => {
			userId = id;
		},
		hasError: () => hadError,
		syncWrites,
	};
}

/** Tạo `SyncCloudAdapter` giả với mọi hàm mặc định no-op, hỗ trợ ghi đè từng hàm cần kiểm thử. */
export function createFakeSyncCloud(overrides: Partial<SyncCloudAdapter> = {}): SyncCloudAdapter {
	return {
		fetchCloudWords: vi.fn(async () => []),
		upsertCloudWord: vi.fn(async () => {}),
		deleteCloudWord: vi.fn(async () => {}),
		upsertCloudWordsBatch: vi.fn(async () => {}),
		fetchCloudReviewLogs: vi.fn(async () => []),
		pushReviewLogs: vi.fn(async () => {}),
		fetchUserState: vi.fn(async () => null),
		upsertUserState: vi.fn(async () => {}),
		updateCloudChapter: vi.fn(async () => {}),
		deleteCloudBook: vi.fn(async () => {}),
		fetchCloudBooks: vi.fn(async () => []),
		saveCloudBook: vi.fn(async (_u, b) => b),
		fetchCloudProgress: vi.fn(async () => ({})),
		subscribeUserRealtime: vi.fn(() => () => {}),
		...overrides,
	};
}
