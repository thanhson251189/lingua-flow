/**
 * Hồ sơ học tập cục bộ (XP, coin, streak, mục tiêu ngày) — mô phỏng gamification của EWA
 * nhưng không cần server: mọi thứ lưu trong localStorage.
 */

const STORAGE_KEY = "linguaflow.stats.v1";
const DEFAULT_DAILY_GOAL_MINUTES = 10;
const XP_PER_MINUTE = 10;
const COINS_PER_MINUTE = 1;
const XP_PER_LEVEL = 100;

export interface UserStats {
	xp: number;
	coins: number;
	streak: number;
	/** Ngày hoạt động gần nhất, dạng YYYY-MM-DD. */
	lastActiveDay: string;
	dailyGoalMinutes: number;
	todayMinutes: number;
	todayDay: string;
	totalMinutes: number;
}

export interface LevelInfo {
	level: number;
	xpInLevel: number;
	xpForNextLevel: number;
	progressPercent: number;
}

function dayKey(date: Date): string {
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Chỉ nhận số hữu hạn không âm; dữ liệu hỏng trong localStorage không được để NaN lan vào UI. */
function nonNegativeNumber(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
	return typeof value === "string" ? value : fallback;
}

export function defaultStats(now: Date = new Date()): UserStats {
	return {
		xp: 0,
		coins: 0,
		streak: 0,
		lastActiveDay: "",
		dailyGoalMinutes: DEFAULT_DAILY_GOAL_MINUTES,
		todayMinutes: 0,
		todayDay: dayKey(now),
		totalMinutes: 0,
	};
}

/** Đọc hồ sơ học tập đã lưu, validate từng trường để dữ liệu cũ/hỏng không làm hỏng UI. */
export function loadStats(now: Date = new Date()): UserStats {
	const defaults = defaultStats(now);
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) {
			return defaults;
		}
		const parsed = JSON.parse(raw) as unknown;
		const stored = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
		const dailyGoalMinutes = nonNegativeNumber(stored.dailyGoalMinutes, defaults.dailyGoalMinutes);
		const stats: UserStats = {
			xp: nonNegativeNumber(stored.xp, defaults.xp),
			coins: nonNegativeNumber(stored.coins, defaults.coins),
			streak: nonNegativeNumber(stored.streak, defaults.streak),
			lastActiveDay: asString(stored.lastActiveDay, defaults.lastActiveDay),
			dailyGoalMinutes: dailyGoalMinutes > 0 ? dailyGoalMinutes : defaults.dailyGoalMinutes,
			todayMinutes: nonNegativeNumber(stored.todayMinutes, defaults.todayMinutes),
			todayDay: asString(stored.todayDay, defaults.todayDay),
			totalMinutes: nonNegativeNumber(stored.totalMinutes, defaults.totalMinutes),
		};
		return resetIfNewDay(stats, now);
	} catch (error) {
		console.warn("Không đọc được hồ sơ học tập, dùng mặc định:", error);
		return defaults;
	}
}

export function saveStats(stats: UserStats): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
	} catch (error) {
		console.warn("Không lưu được hồ sơ học tập:", error);
	}
}

/** Sang ngày mới: đặt lại phút hôm nay; đứt streak nếu bỏ lỡ hơn 1 ngày. */
export function resetIfNewDay(stats: UserStats, now: Date = new Date()): UserStats {
	const today = dayKey(now);
	if (stats.todayDay === today) {
		return stats;
	}
	const yesterday = new Date(now);
	yesterday.setDate(yesterday.getDate() - 1);
	const streakBroken = stats.lastActiveDay !== "" && stats.lastActiveDay !== dayKey(yesterday);
	return {
		...stats,
		todayDay: today,
		todayMinutes: 0,
		streak: streakBroken ? 0 : stats.streak,
	};
}

/**
 * Ghi nhận một phiên hoạt động (đọc sách, ôn từ, chơi game).
 * Trả về stats mới để UI hiển thị.
 */
export function recordActivity(
	stats: UserStats,
	minutes: number,
	now: Date = new Date(),
): { stats: UserStats } {
	const safeMinutes = Math.max(0, Math.min(120, Math.round(minutes)));
	const today = dayKey(now);
	const base = resetIfNewDay(stats, now);

	let streak = base.streak;
	if (safeMinutes > 0) {
		if (base.lastActiveDay === today) {
			streak = Math.max(1, streak);
		} else {
			const yesterday = new Date(now);
			yesterday.setDate(yesterday.getDate() - 1);
			streak = base.lastActiveDay === dayKey(yesterday) ? streak + 1 : 1;
		}
	}

	return {
		stats: {
			...base,
			xp: base.xp + safeMinutes * XP_PER_MINUTE,
			coins: base.coins + safeMinutes * COINS_PER_MINUTE,
			streak: safeMinutes > 0 ? streak : base.streak,
			lastActiveDay: safeMinutes > 0 ? today : base.lastActiveDay,
			todayMinutes: base.todayMinutes + safeMinutes,
			totalMinutes: base.totalMinutes + safeMinutes,
		},
	};
}

export function levelForXp(xp: number): LevelInfo {
	const safeXp = Math.max(0, xp);
	const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
	const xpInLevel = safeXp % XP_PER_LEVEL;
	return {
		level,
		xpInLevel,
		xpForNextLevel: XP_PER_LEVEL,
		progressPercent: Math.round((xpInLevel / XP_PER_LEVEL) * 100),
	};
}

/** Phần trăm hoàn thành mục tiêu phút/ngày, tối đa 100. */
export function dailyGoalPercent(stats: UserStats): number {
	if (stats.dailyGoalMinutes <= 0) {
		return 0;
	}
	return Math.min(100, Math.round((stats.todayMinutes / stats.dailyGoalMinutes) * 100));
}

export function setDailyGoal(stats: UserStats, minutes: number): UserStats {
	return { ...stats, dailyGoalMinutes: Math.max(1, Math.min(120, Math.round(minutes))) };
}
