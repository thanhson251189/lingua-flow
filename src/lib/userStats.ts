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
	/** Số khiên bảo vệ chuỗi đang có (mua ở cửa hàng coin). */
	streakShields: number;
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
		streakShields: 0,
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
		const lastActiveDay = asString(stored.lastActiveDay, "");
		const stats: UserStats = {
			xp: nonNegativeNumber(stored.xp, defaults.xp),
			coins: nonNegativeNumber(stored.coins, defaults.coins),
			// Không biết ngày hoạt động gần nhất thì không giữ streak "ma".
			streak: lastActiveDay === "" ? 0 : nonNegativeNumber(stored.streak, defaults.streak),
			lastActiveDay,
			dailyGoalMinutes: dailyGoalMinutes > 0 ? dailyGoalMinutes : defaults.dailyGoalMinutes,
			todayMinutes: nonNegativeNumber(stored.todayMinutes, defaults.todayMinutes),
			// todayDay hỏng -> rỗng để resetIfNewDay xoá phút của ngày cũ.
			todayDay: typeof stored.todayDay === "string" ? stored.todayDay : "",
			totalMinutes: nonNegativeNumber(stored.totalMinutes, defaults.totalMinutes),
			streakShields: nonNegativeNumber(stored.streakShields, defaults.streakShields),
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

/** Chuyển dayKey dạng YYYY-M-D về mốc ngày cục bộ 00:00 để so sánh thứ tự an toàn. */
function parseDayKeyMs(key: string): number | null {
	const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key.trim());
	if (!match) {
		return null;
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const date = new Date(year, month - 1, day);
	if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
		return null;
	}
	return date.getTime();
}

/** Sang ngày mới: đặt lại phút hôm nay; đứt streak nếu bỏ lỡ hơn 1 ngày. */
export function resetIfNewDay(stats: UserStats, now: Date = new Date()): UserStats {
	const today = dayKey(now);
	if (stats.todayDay === today) {
		return stats;
	}
	const yesterday = new Date(now);
	yesterday.setDate(yesterday.getDate() - 1);
	const yesterdayKey = dayKey(yesterday);
	const twoDaysAgo = new Date(now);
	twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
	const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	const lastMs = parseDayKeyMs(stats.lastActiveDay);
	// Nếu đã học hôm nay (VD todayDay bị thiếu) hoặc đồng hồ lùi về quá khứ (đổi múi giờ phía Tây)
	// thì không được xóa chuỗi ngày oan.
	const isSameOrFutureDay =
		stats.lastActiveDay === today || (lastMs !== null && lastMs >= todayMs);
	const streakBroken =
		stats.lastActiveDay !== "" && !isSameOrFutureDay && stats.lastActiveDay !== yesterdayKey;
	// Khiên chỉ cứu đúng MỘT ngày bỏ lỡ; nghỉ từ 2 ngày trở lên thì chuỗi đứt và không tiêu khiên.
	const missedExactlyOneDay = stats.lastActiveDay === dayKey(twoDaysAgo);
	const useShield =
		streakBroken && missedExactlyOneDay && stats.streak > 0 && stats.streakShields > 0;
	return {
		...stats,
		todayDay: today,
		todayMinutes: 0,
		streak: streakBroken ? (useShield ? stats.streak : 0) : stats.streak,
		streakShields: useShield ? stats.streakShields - 1 : stats.streakShields,
		// Dùng khiên thì coi hôm qua có học để hôm nay học tiếp tăng chuỗi, không tiêu khiên lặp.
		lastActiveDay: useShield ? yesterdayKey : stats.lastActiveDay,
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
	options: { xpMultiplier?: number } = {},
): { stats: UserStats } {
	const safeMinutes = Number.isFinite(minutes)
		? Math.max(0, Math.min(120, Math.round(minutes)))
		: 0;
	const xpMultiplier =
		Number.isFinite(options.xpMultiplier) && (options.xpMultiplier ?? 0) > 0
			? (options.xpMultiplier ?? 1)
			: 1;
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
			xp: base.xp + Math.round(safeMinutes * XP_PER_MINUTE * xpMultiplier),
			coins: base.coins + safeMinutes * COINS_PER_MINUTE,
			streak: safeMinutes > 0 ? streak : base.streak,
			lastActiveDay: safeMinutes > 0 ? today : base.lastActiveDay,
			todayMinutes: base.todayMinutes + safeMinutes,
			totalMinutes: base.totalMinutes + safeMinutes,
		},
	};
}

/** Cộng phần thưởng XP/coin của lộ trình (không cộng phút học/streak). */
export function grantReward(stats: UserStats, reward: { xp: number; coins: number }): UserStats {
	const xp = nonNegativeNumber(reward.xp, 0);
	const coins = nonNegativeNumber(reward.coins, 0);
	return { ...stats, xp: stats.xp + Math.round(xp), coins: stats.coins + Math.round(coins) };
}

/** Trừ coin khi mua đồ; trả null nếu không đủ để không làm âm ví. */
export function spendCoins(stats: UserStats, amount: number): UserStats | null {
	if (!Number.isFinite(amount) || !Number.isFinite(stats.coins)) {
		return null;
	}
	const price = Math.max(0, Math.round(amount));
	if (price === 0 || stats.coins < price) {
		return null;
	}
	return { ...stats, coins: stats.coins - price };
}

export function addStreakShields(stats: UserStats, count = 1): UserStats {
	return { ...stats, streakShields: stats.streakShields + Math.floor(nonNegativeNumber(count, 0)) };
}

export function levelForXp(xp: number): LevelInfo {
	const safeXp = nonNegativeNumber(xp, 0);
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
	if (!Number.isFinite(minutes)) {
		return stats;
	}
	return { ...stats, dailyGoalMinutes: Math.max(1, Math.min(120, Math.round(minutes))) };
}
