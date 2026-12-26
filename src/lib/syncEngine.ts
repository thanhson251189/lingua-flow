import type { Book, Chapter, ReadingProgress, SavedWord, WordReviewLog } from "../types/models";
import {
	deleteCloudBook,
	deleteCloudWord,
	fetchCloudBooks,
	fetchCloudProgress,
	fetchCloudReviewLogs,
	fetchCloudWords,
	fetchUserState,
	isCloudId,
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
	pushReviewLogs,
	type RealtimeSyncCallbacks,
	saveCloudBook,
	subscribeUserRealtime,
	updateCloudChapter,
	upsertCloudWord,
	upsertCloudWordsBatch,
	upsertUserState,
} from "./cloudSync";
import { type CourseProgress, mergeCourseProgress, parseCourseProgress } from "./courseProgress";

export { isCloudId };

import { migrateLegacyWord } from "./fsrs";
import { mergeReviewLogs } from "./reviewLogs";
import type { ShopInventory } from "./shop";
import {
	loadPendingChapterSyncs,
	type PendingChapterSync,
	savePendingChapterSyncs,
} from "./storage";
import {
	mergeFavorites,
	mergeInventory,
	mergeProgress,
	mergeUserStats,
	mergeWordLists,
} from "./syncMerge";
import type { UserStats } from "./userStats";
import { mergeWordStates, normalizeWordStates, type WordStatesMap } from "./wordStates";

function isProgressMapEqual(
	a: Record<string, ReadingProgress>,
	b: Record<string, ReadingProgress>,
): boolean {
	const keysA = Object.keys(a);
	const keysB = Object.keys(b);
	if (keysA.length !== keysB.length) return false;
	for (const key of keysA) {
		const itemA = a[key];
		const itemB = b[key];
		if (!itemA || !itemB) return false;
		if (
			itemA.chapterId !== itemB.chapterId ||
			itemA.sentenceIndex !== itemB.sentenceIndex ||
			itemA.percent !== itemB.percent ||
			itemA.updatedAt !== itemB.updatedAt
		) {
			return false;
		}
	}
	return true;
}

export interface SyncableUserState {
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	customBooks: Book[];
	progressMap: Record<string, ReadingProgress>;
	courseProgress: CourseProgress;
	stats: UserStats;
	favorites: string[];
	inventory: ShopInventory;
	deletedBookIds: ReadonlySet<string>;
}

export interface SyncStatePatch {
	savedWords?: SavedWord[];
	wordStates?: WordStatesMap;
	customBooks?: Book[];
	progressMap?: Record<string, ReadingProgress>;
	courseProgress?: CourseProgress;
	stats?: UserStats;
	favorites?: string[];
	inventory?: ShopInventory;
	deletedBookIds?: Set<string>;
	/** Bản đồ oldLocalBookId → Book đã có UUID cloud để cập nhật màn đọc/chi tiết đang mở. */
	migratedBooks?: ReadonlyMap<string, Book>;
}

/** Seam tới tầng cloud (Supabase thật ở production, adapter trong bộ nhớ khi test). */
export interface SyncCloudAdapter {
	fetchCloudWords(userId: string): Promise<SavedWord[]>;
	upsertCloudWord(
		userId: string,
		word: SavedWord,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	deleteCloudWord(
		userId: string,
		normalizedWord: string,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	upsertCloudWordsBatch(userId: string, words: SavedWord[]): Promise<void>;
	fetchCloudReviewLogs(userId: string): Promise<WordReviewLog[]>;
	pushReviewLogs(userId: string, logs: WordReviewLog[]): Promise<void>;
	fetchUserState(userId: string, key: string): Promise<unknown | null>;
	upsertUserState(
		userId: string,
		key: string,
		data: unknown,
		options?: { throwOnError?: boolean },
	): Promise<unknown>;
	updateCloudChapter(
		chapterId: string,
		chapter: Chapter,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	deleteCloudBook(
		userId: string,
		bookId: string,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	fetchCloudBooks(userId: string): Promise<Book[]>;
	saveCloudBook(userId: string, book: Book): Promise<Book>;
	fetchCloudProgress(userId: string): Promise<Record<string, ReadingProgress>>;
	subscribeUserRealtime(userId: string, callbacks: RealtimeSyncCallbacks): () => void;
}

/** Seam tới tầng lưu trữ cục bộ + React state của App. */
export interface SyncLocalStoreAdapter {
	getState(): SyncableUserState;
	applyPatch(patch: SyncStatePatch): void;
	loadReviewLogs(): WordReviewLog[];
	saveReviewLogs(logs: WordReviewLog[]): void;
	loadPendingChapterSyncs(): PendingChapterSync[];
	savePendingChapterSyncs(entries: PendingChapterSync[]): void;
}

function createDefaultSyncCloudAdapter(): SyncCloudAdapter {
	return {
		fetchCloudWords,
		upsertCloudWord,
		deleteCloudWord,
		upsertCloudWordsBatch,
		fetchCloudReviewLogs,
		pushReviewLogs,
		fetchUserState,
		upsertUserState,
		updateCloudChapter,
		deleteCloudBook,
		fetchCloudBooks,
		saveCloudBook,
		fetchCloudProgress,
		subscribeUserRealtime,
	};
}

export const defaultSyncCloudAdapter: SyncCloudAdapter = createDefaultSyncCloudAdapter();

interface SyncContext {
	userId: string;
	isCurrent: () => boolean;
	local: SyncLocalStoreAdapter;
	cloud: SyncCloudAdapter;
	now: () => Date;
}

function filterOutPendingEntry(
	entries: PendingChapterSync[],
	target: PendingChapterSync,
): PendingChapterSync[] {
	return entries.filter(
		(item) =>
			!(
				item.bookId === target.bookId &&
				item.chapterId === target.chapterId &&
				item.updatedAt === target.updatedAt
			),
	);
}

async function syncWordsStep(ctx: SyncContext): Promise<boolean> {
	try {
		const cloudWords = await ctx.cloud.fetchCloudWords(ctx.userId);
		if (!ctx.isCurrent()) return false;
		const merged = mergeWordLists(ctx.local.getState().savedWords, cloudWords).map((word) =>
			migrateLegacyWord(word, ctx.now()),
		);
		ctx.local.applyPatch({ savedWords: merged });
		const cloudByKey = new Map(cloudWords.map((word) => [word.normalizedWord, word]));
		const toPush = merged.filter((word) => {
			const remote = cloudByKey.get(word.normalizedWord);
			return !(
				remote !== undefined &&
				remote.translation === word.translation &&
				remote.masteryLevel === word.masteryLevel &&
				remote.nextReviewAt === word.nextReviewAt &&
				remote.intervalDays === word.intervalDays &&
				remote.easeFactor === word.easeFactor &&
				remote.srsUpdatedAt === word.srsUpdatedAt &&
				JSON.stringify(remote.srs) === JSON.stringify(word.srs)
			);
		});
		if (toPush.length > 0) {
			await ctx.cloud.upsertCloudWordsBatch(ctx.userId, toPush);
		}
		return false;
	} catch (error) {
		console.error("Không đồng bộ được sổ từ khi đăng nhập:", error);
		return true;
	}
}

async function syncReviewLogsStep(ctx: SyncContext): Promise<void> {
	// Union theo id; bảng word_review_logs có thể chưa migrate nên chỉ cảnh báo, không đánh dấu lỗi.
	try {
		const cloudLogs = await ctx.cloud.fetchCloudReviewLogs(ctx.userId);
		if (!ctx.isCurrent()) return;
		const mergedLogs = mergeReviewLogs(ctx.local.loadReviewLogs(), cloudLogs);
		ctx.local.saveReviewLogs(mergedLogs);
		const cloudLogById = new Map(cloudLogs.map((log) => [log.id, log]));
		const logsToPush = mergedLogs.filter((log) => {
			const cloudLog = cloudLogById.get(log.id);
			return !cloudLog || Boolean(cloudLog.undone) !== Boolean(log.undone);
		});
		if (logsToPush.length > 0) {
			await ctx.cloud.pushReviewLogs(ctx.userId, logsToPush);
		}
	} catch (error) {
		console.warn(
			"Bỏ qua đồng bộ nhật ký ôn tập (có thể chưa chạy migration word_review_logs):",
			error,
		);
	}
}

async function syncWordStatesStep(ctx: SyncContext): Promise<boolean> {
	try {
		const remoteStates = normalizeWordStates(
			await ctx.cloud.fetchUserState(ctx.userId, "wordStates"),
		);
		if (!ctx.isCurrent()) return false;
		const mergedStates = mergeWordStates(ctx.local.getState().wordStates, remoteStates);
		ctx.local.applyPatch({ wordStates: mergedStates });
		if (JSON.stringify(mergedStates) !== JSON.stringify(remoteStates)) {
			await ctx.cloud.upsertUserState(ctx.userId, "wordStates", mergedStates, {
				throwOnError: true,
			});
		}
		return false;
	} catch (error) {
		console.error("Không đồng bộ được trạng thái từ vựng:", error);
		return true;
	}
}

async function flushPendingChapters(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	for (const pending of ctx.local.loadPendingChapterSyncs()) {
		const localChapter = ctx.local
			.getState()
			.customBooks.find((book) => book.id === pending.bookId)
			?.chapters.find((chapter) => chapter.id === pending.chapterId);
		if (!localChapter) {
			ctx.local.savePendingChapterSyncs(
				filterOutPendingEntry(ctx.local.loadPendingChapterSyncs(), pending),
			);
			continue;
		}
		try {
			await ctx.cloud.updateCloudChapter(pending.chapterId, localChapter, { throwOnError: true });
			ctx.local.savePendingChapterSyncs(
				filterOutPendingEntry(ctx.local.loadPendingChapterSyncs(), pending),
			);
		} catch (error) {
			hadError = true;
			console.warn("Không đẩy được bản dịch chương lên cloud:", error);
		}
	}
	return hadError;
}

async function cleanupDeletedBooks(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	for (const deletedId of [...ctx.local.getState().deletedBookIds]) {
		if (!isCloudId(deletedId)) continue;
		try {
			await ctx.cloud.deleteCloudBook(ctx.userId, deletedId, { throwOnError: true });
			const nextDeleted = new Set(ctx.local.getState().deletedBookIds);
			if (nextDeleted.delete(deletedId)) {
				ctx.local.applyPatch({ deletedBookIds: nextDeleted });
			}
		} catch (error) {
			hadError = true;
			console.warn("Không xóa được sách đã xóa trên cloud:", error);
		}
	}
	return hadError;
}

async function syncCustomBooksStep(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	try {
		// Đẩy bù bản dịch chương chờ & dọn tombstone TRƯỚC khi kéo sách từ cloud.
		if (await flushPendingChapters(ctx)) hadError = true;
		if (await cleanupDeletedBooks(ctx)) hadError = true;
		if (!ctx.isCurrent()) return hadError;

		const [cloudBooksRaw, unsyncedLocal] = [
			await ctx.cloud.fetchCloudBooks(ctx.userId),
			ctx.local.getState().customBooks.filter((book) => !isCloudId(book.id)),
		];
		if (!ctx.isCurrent()) return hadError;

		const cloudBooks = cloudBooksRaw.filter(
			(book) => !ctx.local.getState().deletedBookIds.has(book.id),
		);
		const uploadedBooks: Book[] = [];
		const syncedLocalIds = new Set(unsyncedLocal.map((book) => book.id));
		const migratedBooks = new Map<string, Book>();

		for (const book of unsyncedLocal) {
			const synced = await ctx.cloud.saveCloudBook(ctx.userId, book);
			if (!ctx.isCurrent()) return hadError;
			if (ctx.local.getState().deletedBookIds.has(book.id)) {
				const nextDeleted = new Set(ctx.local.getState().deletedBookIds);
				nextDeleted.delete(book.id);
				if (isCloudId(synced.id)) {
					nextDeleted.add(synced.id);
					ctx.local.applyPatch({ deletedBookIds: nextDeleted });
					try {
						await ctx.cloud.deleteCloudBook(ctx.userId, synced.id, { throwOnError: true });
						const afterDelete = new Set(ctx.local.getState().deletedBookIds);
						afterDelete.delete(synced.id);
						ctx.local.applyPatch({ deletedBookIds: afterDelete });
					} catch (error) {
						hadError = true;
						console.warn("Không xóa được sách đã xóa trên cloud:", error);
					}
				} else {
					ctx.local.applyPatch({ deletedBookIds: nextDeleted });
				}
				continue;
			}
			uploadedBooks.push(synced);
			if (synced.id !== book.id) {
				migratedBooks.set(book.id, synced);
			}
		}

		const latestState = ctx.local.getState();
		const cloudBookIds = new Set(cloudBooks.map((book) => book.id));
		const uploadedIds = new Set(uploadedBooks.map((book) => book.id));
		const extraInState = latestState.customBooks.filter(
			(book) =>
				!syncedLocalIds.has(book.id) &&
				!cloudBookIds.has(book.id) &&
				!uploadedIds.has(book.id) &&
				!latestState.deletedBookIds.has(book.id),
		);

		const patch: SyncStatePatch = {
			customBooks: [...uploadedBooks, ...cloudBooks, ...extraInState],
		};
		if (migratedBooks.size > 0) {
			const migratedProgress = { ...latestState.progressMap };
			for (const [oldId, synced] of migratedBooks) {
				const oldProg = migratedProgress[oldId];
				if (oldProg) {
					migratedProgress[synced.id] = { ...oldProg, bookId: synced.id };
					delete migratedProgress[oldId];
				}
			}
			patch.progressMap = migratedProgress;
			patch.favorites = [
				...new Set(latestState.favorites.map((id) => migratedBooks.get(id)?.id ?? id)),
			];
			patch.migratedBooks = migratedBooks;
		}
		ctx.local.applyPatch(patch);
		return hadError;
	} catch (error) {
		console.error("Không đồng bộ được sách cá nhân:", error);
		return true;
	}
}

async function syncReadingProgressStep(ctx: SyncContext): Promise<boolean> {
	// user_state["readingProgress"] là nơi ghi chính; vẫn đọc bảng reading_progress cũ 1 chiều.
	try {
		const [tableProgress, stateProgressRaw] = await Promise.all([
			ctx.cloud.fetchCloudProgress(ctx.userId).catch((error) => {
				console.warn("Bỏ qua bảng reading_progress cũ khi đồng bộ:", error);
				return {} as Record<string, ReadingProgress>;
			}),
			ctx.cloud.fetchUserState(ctx.userId, "readingProgress"),
		]);
		if (!ctx.isCurrent()) return false;
		const stateProgress = parseCloudReadingProgress(stateProgressRaw) ?? {};
		const combinedCloud = mergeProgress(tableProgress, stateProgress);
		const merged = mergeProgress(ctx.local.getState().progressMap, combinedCloud);
		ctx.local.applyPatch({ progressMap: merged });
		if (Object.keys(merged).length > 0 && !isProgressMapEqual(merged, stateProgress)) {
			await ctx.cloud.upsertUserState(ctx.userId, "readingProgress", merged, {
				throwOnError: true,
			});
		}
		return false;
	} catch (error) {
		console.error("Không đồng bộ được tiến độ đọc:", error);
		return true;
	}
}

async function syncCourseProgressStep(ctx: SyncContext): Promise<boolean> {
	try {
		const remote = parseCourseProgress(
			await ctx.cloud.fetchUserState(ctx.userId, "courseProgress"),
		);
		if (!ctx.isCurrent()) return false;
		const localCourse = ctx.local.getState().courseProgress;
		const hasLocalCourse =
			Object.keys(localCourse.lessons).length > 0 || localCourse.claimedSections.length > 0;
		if (remote) {
			const mergedCourse = mergeCourseProgress(localCourse, remote);
			const remoteBehind = JSON.stringify(mergedCourse) !== JSON.stringify(remote);
			ctx.local.applyPatch({ courseProgress: mergedCourse });
			if (remoteBehind) {
				await ctx.cloud.upsertUserState(ctx.userId, "courseProgress", mergedCourse, {
					throwOnError: true,
				});
			}
		} else if (hasLocalCourse) {
			await ctx.cloud.upsertUserState(ctx.userId, "courseProgress", localCourse, {
				throwOnError: true,
			});
		}
		return false;
	} catch (error) {
		console.error("Không đồng bộ được tiến độ khóa học:", error);
		return true;
	}
}

async function syncUserExtrasStep(ctx: SyncContext): Promise<boolean> {
	try {
		const [remoteStatsRaw, remoteFavRaw, remoteInvRaw] = await Promise.all([
			ctx.cloud.fetchUserState(ctx.userId, "userStats"),
			ctx.cloud.fetchUserState(ctx.userId, "favorites"),
			ctx.cloud.fetchUserState(ctx.userId, "shopInventory"),
		]);
		if (!ctx.isCurrent()) return false;
		const latest = ctx.local.getState();

		const remoteStats = parseCloudStats(remoteStatsRaw);
		const localStats = latest.stats;
		const hasLocalStats =
			localStats.xp > 0 ||
			localStats.coins > 0 ||
			localStats.totalMinutes > 0 ||
			localStats.streak > 0 ||
			localStats.streakShields > 0;
		const nextStats = remoteStats ? mergeUserStats(localStats, remoteStats) : localStats;
		const statsBehind = !remoteStats || JSON.stringify(nextStats) !== JSON.stringify(remoteStats);

		const remoteFavs = parseCloudFavorites(remoteFavRaw);
		const nextFavs = remoteFavs ? mergeFavorites(latest.favorites, remoteFavs) : latest.favorites;
		const favsBehind = !remoteFavs || JSON.stringify(nextFavs) !== JSON.stringify(remoteFavs);

		const remoteInv = parseCloudInventory(remoteInvRaw);
		const localInv = latest.inventory;
		const hasLocalInv = localInv.hintTokens > 0 || localInv.xpBoostUntil !== null;
		const nextInv = remoteInv ? mergeInventory(localInv, remoteInv) : localInv;
		const invBehind = !remoteInv || JSON.stringify(nextInv) !== JSON.stringify(remoteInv);

		ctx.local.applyPatch({ stats: nextStats, favorites: nextFavs, inventory: nextInv });

		if ((remoteStats !== null || hasLocalStats) && statsBehind) {
			await ctx.cloud.upsertUserState(ctx.userId, "userStats", nextStats, { throwOnError: true });
		}
		if ((nextFavs.length > 0 || remoteFavs !== null) && favsBehind) {
			await ctx.cloud.upsertUserState(ctx.userId, "favorites", nextFavs, { throwOnError: true });
		}
		if ((remoteInv !== null || hasLocalInv) && invBehind) {
			await ctx.cloud.upsertUserState(ctx.userId, "shopInventory", nextInv, { throwOnError: true });
		}
		return false;
	} catch (error) {
		console.error("Không đồng bộ được thống kê/yêu thích/kho đồ:", error);
		return true;
	}
}

/**
 * Đồng bộ hai chiều toàn diện khi đăng nhập / quay lại ứng dụng:
 * sổ từ → nhật ký ôn → trạng thái từ → sách cá nhân (đẩy bù bản dịch chương chờ trước)
 * → tiến độ đọc → khóa học → thống kê/yêu thích/kho đồ.
 */
export async function syncUserAccountOnLogin({
	userId,
	isCurrent,
	local,
	cloud = defaultSyncCloudAdapter,
	now = () => new Date(),
}: {
	userId: string;
	isCurrent: () => boolean;
	local: SyncLocalStoreAdapter;
	cloud?: SyncCloudAdapter;
	now?: () => Date;
}): Promise<{ hadError: boolean }> {
	const ctx: SyncContext = { userId, isCurrent, local, cloud, now };
	let hadError = false;

	if (await syncWordsStep(ctx)) hadError = true;
	if (!isCurrent()) return { hadError };
	await syncReviewLogsStep(ctx);
	if (!isCurrent()) return { hadError };
	if (await syncWordStatesStep(ctx)) hadError = true;
	if (!isCurrent()) return { hadError };
	if (await syncCustomBooksStep(ctx)) hadError = true;
	if (!isCurrent()) return { hadError };
	if (await syncReadingProgressStep(ctx)) hadError = true;
	if (!isCurrent()) return { hadError };
	if (await syncCourseProgressStep(ctx)) hadError = true;
	if (!isCurrent()) return { hadError };
	if (await syncUserExtrasStep(ctx)) hadError = true;

	return { hadError };
}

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
				const readyBooks = cloudBooks.filter((book) => book.chapters.length > 0);
				const hasPendingChapters = cloudBooks.some((book) => book.chapters.length === 0);
				const latest = local.getState();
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
				.then((cloudWords) => {
					if (disposed || !isCurrent()) return;
					const cloudKeys = new Set(cloudWords.map((item) => item.normalizedWord));
					const recentThreshold = nowMs() - recentLocalWordWindowMs;
					const recentLocalOnly = local.getState().savedWords.filter((item) => {
						if (cloudKeys.has(item.normalizedWord)) return false;
						const createdMs = new Date(item.createdAt).getTime();
						return !Number.isNaN(createdMs) && createdMs >= recentThreshold;
					});
					local.applyPatch({ savedWords: [...recentLocalOnly, ...cloudWords] });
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

/**
 * Ghi dấu chờ đẩy bản dịch chương TRƯỚC khi gọi cloud; chỉ gỡ đúng bản khớp
 * (bookId, chapterId, updatedAt) khi đẩy thành công để không xoá nhầm bản mới hơn.
 */
export async function enqueueAndSyncChapterUpdate({
	bookId,
	chapter,
	isCurrent,
	cloud = defaultSyncCloudAdapter,
	loadPending = loadPendingChapterSyncs,
	savePending = savePendingChapterSyncs,
	now = () => new Date(),
}: {
	bookId: string;
	chapter: Chapter;
	isCurrent: () => boolean;
	cloud?: SyncCloudAdapter;
	loadPending?: () => PendingChapterSync[];
	savePending?: (entries: PendingChapterSync[]) => void;
	now?: () => Date;
}): Promise<{ ok: boolean }> {
	const entry: PendingChapterSync = {
		bookId,
		chapterId: chapter.id,
		updatedAt: now().toISOString(),
	};
	savePending([
		...loadPending().filter(
			(item) => !(item.bookId === entry.bookId && item.chapterId === entry.chapterId),
		),
		entry,
	]);
	try {
		await cloud.updateCloudChapter(chapter.id, chapter, { throwOnError: true });
		if (isCurrent()) {
			savePending(filterOutPendingEntry(loadPending(), entry));
		}
		return { ok: true };
	} catch (error) {
		console.warn("Không đẩy được bản dịch chương lên cloud:", error);
		return { ok: false };
	}
}
