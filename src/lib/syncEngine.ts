import type { ReadingProgress } from "../types/models";
import {
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
} from "./cloudSync";
import { mergeCourseProgress, parseCourseProgress } from "./courseProgress";
import { migrateLegacyWord } from "./fsrs";
import { mergeReviewLogs } from "./reviewLogs";
import {
	enqueueAndSyncChapterUpdate,
	migrateProgressForBook,
	syncCustomBooksStep,
} from "./syncBooks";
import {
	mergeFavorites,
	mergeInventory,
	mergeProgress,
	mergeUserStats,
	mergeWordLists,
} from "./syncMerge";
import { attachUserRealtimeSync } from "./syncRealtime";
import {
	defaultSyncCloudAdapter,
	isCloudId,
	isProgressMapEqual,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncContext,
	type SyncLocalStoreAdapter,
	type SyncStatePatch,
} from "./syncTypes";
import { mergeWordStates, normalizeWordStates } from "./wordStates";

export {
	attachUserRealtimeSync,
	defaultSyncCloudAdapter,
	enqueueAndSyncChapterUpdate,
	isCloudId,
	migrateProgressForBook,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncLocalStoreAdapter,
	type SyncStatePatch,
};

async function cleanupDeletedWords(
	ctx: SyncContext,
): Promise<{ hadError: boolean; deletedThisSync: Set<string> }> {
	let hadError = false;
	const deletedThisSync = new Set<string>();
	const deletedKeys = [...(ctx.local.getState().deletedWordKeys ?? [])];
	for (const key of deletedKeys) {
		try {
			await ctx.cloud.deleteCloudWord(ctx.userId, key, { throwOnError: true });
			deletedThisSync.add(key);
			const nextDeleted = new Set(ctx.local.getState().deletedWordKeys ?? []);
			if (nextDeleted.delete(key)) {
				ctx.local.applyPatch({ deletedWordKeys: nextDeleted });
			}
		} catch (error) {
			hadError = true;
			console.warn("Không xóa được từ đã xóa trên cloud:", error);
		}
	}
	return { hadError, deletedThisSync };
}

async function syncWordsStep(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	try {
		const cleanup = await cleanupDeletedWords(ctx);
		if (cleanup.hadError) hadError = true;
		if (!ctx.isCurrent()) return hadError;
		const cloudWordsRaw = await ctx.cloud.fetchCloudWords(ctx.userId);
		if (!ctx.isCurrent()) return hadError;
		const deletedKeys = new Set([
			...(ctx.local.getState().deletedWordKeys ?? []),
			...cleanup.deletedThisSync,
		]);
		const cloudWords =
			deletedKeys.size > 0
				? cloudWordsRaw.filter((word) => !deletedKeys.has(word.normalizedWord))
				: cloudWordsRaw;
		const localWords = ctx.local
			.getState()
			.savedWords.filter((word) => !deletedKeys.has(word.normalizedWord));
		const merged = mergeWordLists(localWords, cloudWords).map((word) =>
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
		return hadError;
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
