import type { ReadingProgress, SavedWord } from "../types/models";
import type { ShopInventory } from "./shop";
import type { UserStats } from "./userStats";

/** Mốc thời gian ISO (local ghi 'Z', Postgres trả '+00:00') → số ms; giá trị hỏng coi như 0. */
function timeValue(value: string): number {
	const time = new Date(value).getTime();
	return Number.isNaN(time) ? 0 : time;
}

/**
 * Chọn bản "xa hơn" trong lộ trình ôn tập khi cùng một từ có ở local và cloud.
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

/** Gộp hồ sơ thống kê học tập giữa máy và đám mây, giữ thành tích cao hơn để không mất tiến độ. */
export function mergeUserStats(local: UserStats, remote: UserStats): UserStats {
	const sameToday = local.todayDay === remote.todayDay;
	const latestLastActive =
		remote.lastActiveDay && (!local.lastActiveDay || remote.lastActiveDay > local.lastActiveDay)
			? remote.lastActiveDay
			: local.lastActiveDay;
	return {
		xp: Math.max(local.xp, remote.xp),
		coins: Math.max(local.coins, remote.coins),
		streak: Math.max(local.streak, remote.streak),
		lastActiveDay: latestLastActive,
		dailyGoalMinutes: local.dailyGoalMinutes || remote.dailyGoalMinutes,
		todayDay: local.todayDay,
		todayMinutes: sameToday
			? Math.max(local.todayMinutes, remote.todayMinutes)
			: local.todayMinutes,
		totalMinutes: Math.max(local.totalMinutes, remote.totalMinutes),
		streakShields: Math.max(local.streakShields, remote.streakShields),
	};
}

/** Hợp nhất danh sách sách yêu thích giữa máy và đám mây. */
export function mergeFavorites(local: string[], remote: string[]): string[] {
	return [...new Set([...local, ...remote])];
}

/** Gộp kho đồ giữa máy và đám mây: giữ số gợi ý cao hơn và hạn XP ×2 xa hơn. */
export function mergeInventory(local: ShopInventory, remote: ShopInventory): ShopInventory {
	const localUntil = local.xpBoostUntil ? timeValue(local.xpBoostUntil) : 0;
	const remoteUntil = remote.xpBoostUntil ? timeValue(remote.xpBoostUntil) : 0;
	const xpBoostUntil =
		remoteUntil > localUntil
			? remote.xpBoostUntil
			: localUntil > 0
				? local.xpBoostUntil
				: remote.xpBoostUntil;
	return {
		hintTokens: Math.max(local.hintTokens, remote.hintTokens),
		xpBoostUntil: xpBoostUntil ?? null,
	};
}
