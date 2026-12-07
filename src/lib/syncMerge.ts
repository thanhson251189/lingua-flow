import type { ReadingProgress, SavedWord } from "../types/models";
import type { ShopInventory } from "./shop";
import { normalizeDayKey, parseDayKeyMs } from "./storage";
import type { UserStats } from "./userStats";

/** Mốc thời gian ISO (local ghi 'Z', Postgres trả '+00:00') → số ms; giá trị hỏng coi như 0. */
function timeValue(value: string): number {
	const time = new Date(value).getTime();
	return Number.isNaN(time) ? 0 : time;
}

/**
 * Chọn bản mới/xa hơn trong lộ trình ôn tập khi cùng một từ có ở local và cloud.
 * So nextReviewAt trước (ôn càng xa = tiến độ SRS càng cao), rồi masteryLevel,
 * intervalDays, cuối cùng là createdAt; hòa hoàn toàn thì giữ bản cloud.
 */
function pickFartherWord(local: SavedWord, cloud: SavedWord): SavedWord {
	const reviewDiff = timeValue(cloud.nextReviewAt) - timeValue(local.nextReviewAt);
	if (reviewDiff !== 0) {
		return reviewDiff > 0 ? cloud : local;
	}
	if (cloud.masteryLevel !== local.masteryLevel) {
		return cloud.masteryLevel > local.masteryLevel ? cloud : local;
	}
	if (cloud.intervalDays !== local.intervalDays) {
		return cloud.intervalDays > local.intervalDays ? cloud : local;
	}
	return timeValue(cloud.createdAt) >= timeValue(local.createdAt) ? cloud : local;
}

/**
 * Gộp sổ từ cục bộ và cloud theo normalizedWord, giữ bản có tiến độ học xa hơn
 * để không mất lịch ôn SRS vừa học offline.
 */
export function mergeWordLists(local: SavedWord[], cloud: SavedWord[]): SavedWord[] {
	const byWord = new Map<string, SavedWord>();
	for (const word of local) {
		byWord.set(word.normalizedWord, word);
	}
	for (const word of cloud) {
		const existing = byWord.get(word.normalizedWord);
		byWord.set(word.normalizedWord, existing ? pickFartherWord(existing, word) : word);
	}
	return [...byWord.values()].sort((a, b) => timeValue(b.createdAt) - timeValue(a.createdAt));
}

/**
 * Gộp tiến độ đọc, giữ bản có updatedAt mới hơn cho từng sách.
 * So sánh bằng getTime thay vì so chuỗi vì cùng thời điểm có thể ghi 'Z' hoặc '+00:00'.
 */
export function mergeProgress(
	local: Record<string, ReadingProgress>,
	cloud: Record<string, ReadingProgress>,
): Record<string, ReadingProgress> {
	const merged: Record<string, ReadingProgress> = { ...local };
	for (const [bookId, cloudProgress] of Object.entries(cloud)) {
		const localProgress = merged[bookId];
		if (
			!localProgress ||
			timeValue(cloudProgress.updatedAt) >= timeValue(localProgress.updatedAt)
		) {
			merged[bookId] = cloudProgress;
		}
	}
	return merged;
}

/**
 * Gộp hồ sơ thống kê học tập giữa máy và đám mây.
 * - So sánh ngày bằng timestamp chuẩn (hỗ trợ cả dạng cũ YYYY-M-D và mới YYYY-MM-DD).
 * - Các chỉ số tích lũy tăng dần (xp, totalMinutes, streak) lấy max.
 * - Các chỉ số tiêu dùng được (coins, streakShields) ưu tiên bản có tổng hoạt động mới/cao hơn
 *   (hoặc bản đám mây nếu máy cục bộ chưa có hoạt động nào) để hạn chế hồi sinh vật phẩm đã tiêu.
 */
export function mergeUserStats(local: UserStats, remote: UserStats): UserStats {
	const localLast = normalizeDayKey(local.lastActiveDay);
	const remoteLast = normalizeDayKey(remote.lastActiveDay);
	const localLastMs = parseDayKeyMs(localLast) ?? -1;
	const remoteLastMs = parseDayKeyMs(remoteLast) ?? -1;
	const latestLastActive = remoteLastMs >= localLastMs ? remoteLast : localLast;

	const localToday = normalizeDayKey(local.todayDay);
	const remoteToday = normalizeDayKey(remote.todayDay);
	const localTodayMs = parseDayKeyMs(localToday) ?? -1;
	const remoteTodayMs = parseDayKeyMs(remoteToday) ?? -1;
	const sameToday = localToday !== "" && localToday === remoteToday;
	const todayDay = remoteTodayMs > localTodayMs ? remoteToday : localToday || remoteToday;
	const todayMinutes = sameToday
		? Math.max(local.todayMinutes, remote.todayMinutes)
		: remoteTodayMs > localTodayMs
			? remote.todayMinutes
			: local.todayMinutes;

	const localHasActivity =
		local.xp > 0 || local.totalMinutes > 0 || local.coins > 0 || local.streakShields > 0;
	const localUpdatedMs = local.updatedAt ? timeValue(local.updatedAt) : 0;
	const remoteUpdatedMs = remote.updatedAt ? timeValue(remote.updatedAt) : 0;
	const preferLocalConsumables =
		localUpdatedMs > 0 || remoteUpdatedMs > 0
			? localUpdatedMs !== remoteUpdatedMs
				? localUpdatedMs > remoteUpdatedMs
				: localHasActivity &&
					(local.xp > remote.xp ||
						(local.xp === remote.xp && local.totalMinutes > remote.totalMinutes) ||
						(local.xp === remote.xp &&
							local.totalMinutes === remote.totalMinutes &&
							localLastMs > remoteLastMs))
			: localHasActivity &&
				(local.xp > remote.xp ||
					(local.xp === remote.xp && local.totalMinutes > remote.totalMinutes) ||
					(local.xp === remote.xp &&
						local.totalMinutes === remote.totalMinutes &&
						localLastMs > remoteLastMs));

	const dailyGoalMinutes =
		localUpdatedMs !== remoteUpdatedMs && (localUpdatedMs > 0 || remoteUpdatedMs > 0)
			? (localUpdatedMs > remoteUpdatedMs ? local.dailyGoalMinutes : remote.dailyGoalMinutes) ||
				local.dailyGoalMinutes ||
				remote.dailyGoalMinutes
			: !localHasActivity && remote.dailyGoalMinutes > 0
				? remote.dailyGoalMinutes
				: local.dailyGoalMinutes || remote.dailyGoalMinutes;

	const latestUpdatedAt =
		localUpdatedMs > remoteUpdatedMs
			? local.updatedAt
			: remoteUpdatedMs > 0
				? remote.updatedAt
				: local.updatedAt;

	return {
		xp: Math.max(local.xp, remote.xp),
		coins: preferLocalConsumables ? local.coins : remote.coins,
		streak: Math.max(local.streak, remote.streak),
		lastActiveDay: latestLastActive,
		dailyGoalMinutes,
		todayDay,
		todayMinutes,
		totalMinutes: Math.max(local.totalMinutes, remote.totalMinutes),
		streakShields: preferLocalConsumables ? local.streakShields : remote.streakShields,
		...(latestUpdatedAt ? { updatedAt: latestUpdatedAt } : {}),
	};
}

/** Hợp nhất danh sách sách yêu thích giữa máy và đám mây. */
export function mergeFavorites(local: string[], remote: string[]): string[] {
	return [...new Set([...local, ...remote])];
}

/** Gộp kho đồ giữa máy và đám mây: giữ hạn XP ×2 xa hơn; số gợi ý ưu tiên bản cập nhật mới hơn. */
export function mergeInventory(local: ShopInventory, remote: ShopInventory): ShopInventory {
	const localUntil = local.xpBoostUntil ? timeValue(local.xpBoostUntil) : 0;
	const remoteUntil = remote.xpBoostUntil ? timeValue(remote.xpBoostUntil) : 0;
	const xpBoostUntil =
		remoteUntil > localUntil
			? remote.xpBoostUntil
			: localUntil > 0
				? local.xpBoostUntil
				: remote.xpBoostUntil;

	const localUpdatedMs = local.updatedAt ? timeValue(local.updatedAt) : 0;
	const remoteUpdatedMs = remote.updatedAt ? timeValue(remote.updatedAt) : 0;
	let hintTokens: number;
	if (localUpdatedMs > 0 && remoteUpdatedMs > 0) {
		hintTokens = localUpdatedMs > remoteUpdatedMs ? local.hintTokens : remote.hintTokens;
	} else if (localUpdatedMs > 0) {
		hintTokens = local.hintTokens;
	} else if (remoteUpdatedMs > 0) {
		hintTokens = remote.hintTokens;
	} else {
		hintTokens = Math.max(local.hintTokens, remote.hintTokens);
	}

	const latestUpdatedAt =
		localUpdatedMs > remoteUpdatedMs
			? local.updatedAt
			: remoteUpdatedMs > 0
				? remote.updatedAt
				: local.updatedAt;

	return {
		hintTokens,
		xpBoostUntil: xpBoostUntil ?? null,
		...(latestUpdatedAt ? { updatedAt: latestUpdatedAt } : {}),
	};
}
