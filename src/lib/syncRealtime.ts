import {
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
} from "./cloudSync";
import { mergeCourseProgress, parseCourseProgress } from "./courseProgress";
import { preservePendingChapters } from "./syncBooks";
import { mergeInventory, mergeProgress, mergeUserStats, mergeWordLists } from "./syncMerge";
import {
	defaultSyncCloudAdapter,
	isCloudId,
	isProgressMapEqual,
	type SyncCloudAdapter,
	type SyncLocalStoreAdapter,
	type SyncStatePatch,
} from "./syncTypes";
import { mergeWordStates, normalizeWordStates } from "./wordStates";

type UserStateHandler = (local: SyncLocalStoreAdapter, rawData: unknown) => void;

function applyMergedJsonState<T>(
	local: SyncLocalStoreAdapter,
	current: T,
	parsed: T | null,
	merge: (localVal: T, remoteVal: T) => T,
	toPatch: (next: T) => SyncStatePatch,
): void {
	if (parsed === null) return;
	const merged = merge(current, parsed);
	if (JSON.stringify(merged) === JSON.stringify(current)) return;
	local.applyPatch(toPatch(merged));
}

const USER_STATE_HANDLERS: Record<string, UserStateHandler> = {
	readingProgress: (local, rawData) => {
		const remoteProgress = parseCloudReadingProgress(rawData);
		if (!remoteProgress) return;
		const current = local.getState().progressMap;
		const merged = mergeProgress(current, remoteProgress);
		if (isProgressMapEqual(merged, current)) return;
		local.applyPatch({ progressMap: merged });
	},
	courseProgress: (local, rawData) =>
		applyMergedJsonState(
			local,
			local.getState().courseProgress,
			parseCourseProgress(rawData),
			mergeCourseProgress,
			(courseProgress) => ({ courseProgress }),
		),
	userStats: (local, rawData) =>
		applyMergedJsonState(
			local,
			local.getState().stats,
			parseCloudStats(rawData),
			mergeUserStats,
			(stats) => ({ stats }),
		),
	favorites: (local, rawData) => {
		const remoteFavs = parseCloudFavorites(rawData);
		if (!remoteFavs) return;
		if (JSON.stringify(remoteFavs) === JSON.stringify(local.getState().favorites)) return;
		local.applyPatch({ favorites: remoteFavs });
	},
	wordStates: (local, rawData) =>
		applyMergedJsonState(
			local,
			local.getState().wordStates,
			normalizeWordStates(rawData),
			mergeWordStates,
			(wordStates) => ({ wordStates }),
		),
	shopInventory: (local, rawData) =>
		applyMergedJsonState(
			local,
			local.getState().inventory,
			parseCloudInventory(rawData),
			mergeInventory,
			(inventory) => ({ inventory }),
		),
};

/**
 * Gắn kênh realtime Supabase để thay đổi ở thiết bị khác tự gộp vào trạng thái máy này.
 * Trả hàm hủy đăng ký và dọn các timer chờ.
 */
export function attachUserRealtimeSync({
	userId,
	isCurrent,
	local,
	cloud = defaultSyncCloudAdapter,
	booksDebounceMs = 350,
	emptyChapterRetryMs = 1200,
	recentLocalWordWindowMs = 30_000,
	nowMs = () => Date.now(),
}: {
	userId: string;
	isCurrent: () => boolean;
	local: SyncLocalStoreAdapter;
	cloud?: SyncCloudAdapter;
	booksDebounceMs?: number;
	emptyChapterRetryMs?: number;
	recentLocalWordWindowMs?: number;
	nowMs?: () => number;
}): () => void {
	let disposed = false;
	let booksRefreshTimer: ReturnType<typeof setTimeout> | null = null;
	let emptyChapterRetryTimer: ReturnType<typeof setTimeout> | null = null;

	const refreshCloudBooks = (allowEmptyRetry: boolean) => {
		void cloud
			.fetchCloudBooks(userId)
			.then((cloudBooks) => {
				if (disposed || !isCurrent()) return;
				const latest = local.getState();
				const visibleCloudBooks = cloudBooks.filter(
					(book) => book.chapters.length > 0 && !latest.deletedBookIds.has(book.id),
				);
				const readyBooks = preservePendingChapters(
					visibleCloudBooks,
					latest.customBooks,
					local.loadPendingChapterSyncs(),
				);
				const hasPendingChapters = cloudBooks.some(
					(book) => book.chapters.length === 0 && !latest.deletedBookIds.has(book.id),
				);
				const localOnly = latest.customBooks.filter(
					(book) => !isCloudId(book.id) && !latest.deletedBookIds.has(book.id),
				);
				local.applyPatch({ customBooks: [...localOnly, ...readyBooks] });
				if (hasPendingChapters && allowEmptyRetry && emptyChapterRetryTimer === null) {
					emptyChapterRetryTimer = setTimeout(() => {
						emptyChapterRetryTimer = null;
						if (!disposed) {
							refreshCloudBooks(false);
						}
					}, emptyChapterRetryMs);
				}
			})
			.catch((error: unknown) => console.warn("Không tải lại được sách cá nhân:", error));
	};

	const unsubscribe = cloud.subscribeUserRealtime(userId, {
		onUserStateChange: (key, rawData) => {
			if (!isCurrent()) return;
			USER_STATE_HANDLERS[key]?.(local, rawData);
		},
		onWordUpsert: (word) => {
			if (!isCurrent()) return;
			const deletedKeys = local.getState().deletedWordKeys ?? new Set<string>();
			if (deletedKeys.has(word.normalizedWord)) return;
			const current = local.getState().savedWords;
			const merged = mergeWordLists(current, [word]);
			if (JSON.stringify(merged) === JSON.stringify(current)) return;
			local.applyPatch({ savedWords: merged });
		},
		onWordDelete: (normalizedWord) => {
			if (!isCurrent()) return;
			if (normalizedWord) {
				const current = local.getState().savedWords;
				const next = current.filter((item) => item.normalizedWord !== normalizedWord);
				if (next.length === current.length) return;
				local.applyPatch({ savedWords: next });
				return;
			}
			void cloud
				.fetchCloudWords(userId)
				.then((cloudWordsRaw) => {
					if (disposed || !isCurrent()) return;
					const latestState = local.getState();
					const deletedKeys = latestState.deletedWordKeys ?? new Set<string>();
					const cloudWords =
						deletedKeys.size > 0
							? cloudWordsRaw.filter((item) => !deletedKeys.has(item.normalizedWord))
							: cloudWordsRaw;
					const cloudKeys = new Set(cloudWords.map((item) => item.normalizedWord));
					const recentThreshold = nowMs() - recentLocalWordWindowMs;
					const localMatchingCloud = latestState.savedWords.filter(
						(item) => cloudKeys.has(item.normalizedWord) && !deletedKeys.has(item.normalizedWord),
					);
					const recentLocalOnly = latestState.savedWords.filter((item) => {
						if (cloudKeys.has(item.normalizedWord) || deletedKeys.has(item.normalizedWord)) {
							return false;
						}
						const createdMs = new Date(item.createdAt).getTime();
						return !Number.isNaN(createdMs) && createdMs >= recentThreshold;
					});
					const mergedExisting = mergeWordLists(localMatchingCloud, cloudWords);
					local.applyPatch({ savedWords: [...recentLocalOnly, ...mergedExisting] });
				})
				.catch((error: unknown) => console.warn("Không tải lại được sổ từ sau khi xóa:", error));
		},
		onBooksChange: () => {
			if (booksRefreshTimer !== null) {
				clearTimeout(booksRefreshTimer);
			}
			booksRefreshTimer = setTimeout(() => {
				booksRefreshTimer = null;
				refreshCloudBooks(true);
			}, booksDebounceMs);
		},
	});

	return () => {
		disposed = true;
		if (booksRefreshTimer !== null) {
			clearTimeout(booksRefreshTimer);
		}
		if (emptyChapterRetryTimer !== null) {
			clearTimeout(emptyChapterRetryTimer);
		}
		unsubscribe();
	};
}
