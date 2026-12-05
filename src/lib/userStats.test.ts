import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	addStreakShields,
	dailyGoalPercent,
	defaultStats,
	grantReward,
	levelForXp,
	loadStats,
	recordActivity,
	resetIfNewDay,
	setDailyGoal,
	spendCoins,
} from "./userStats";

const NOW = new Date("2026-12-04T21:00:00+07:00");
const NOW_KEY = `${NOW.getFullYear()}-${NOW.getMonth() + 1}-${NOW.getDate()}`;
const STORAGE_KEY = "linguaflow.stats.v1";

class MemoryStorage implements Storage {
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

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("recordActivity", () => {
	it("cộng XP, coin và phút cho phiên đầu tiên tạo streak 1", () => {
		const { stats } = recordActivity(defaultStats(NOW), 3, NOW);
		expect(stats.xp).toBe(30);
		expect(stats.coins).toBe(3);
		expect(stats.streak).toBe(1);
		expect(stats.todayMinutes).toBe(3);
	});

	it("giữ streak khi hoạt động tiếp trong cùng ngày", () => {
		const first = recordActivity(defaultStats(NOW), 2, NOW).stats;
		const second = recordActivity(first, 2, NOW).stats;
		expect(second.streak).toBe(1);
		expect(second.xp).toBe(40);
	});

	it("tăng streak khi hoạt động vào ngày kế tiếp", () => {
		const day1 = recordActivity(defaultStats(NOW), 5, NOW).stats;
		const tomorrow = new Date("2026-12-05T09:00:00+07:00");
		const day2 = recordActivity(day1, 5, tomorrow).stats;
		expect(day2.streak).toBe(2);
		expect(day2.todayMinutes).toBe(5);
	});
});

describe("resetIfNewDay", () => {
	it("đặt lại phút hôm nay khi sang ngày mới", () => {
		const base = { ...defaultStats(NOW), todayMinutes: 10, yesterday: undefined };
		const next = resetIfNewDay(base, new Date("2026-12-05T08:00:00+07:00"));
		expect(next.todayMinutes).toBe(0);
	});

	it("đứt streak khi bỏ lỡ hơn một ngày", () => {
		const base = {
			...defaultStats(NOW),
			streak: 4,
			lastActiveDay: "2026-12-01",
			todayDay: "2026-12-01",
		};
		const next = resetIfNewDay(base, NOW);
		expect(next.streak).toBe(0);
	});

	it("dùng khiên khi bỏ lỡ đúng một ngày", () => {
		const base = addStreakShields(
			{ ...defaultStats(NOW), streak: 4, lastActiveDay: "2026-12-2", todayDay: "2026-12-2" },
			2,
		);
		const next = resetIfNewDay(base, NOW);
		expect(next.streak).toBe(4);
		expect(next.streakShields).toBe(1);
	});

	it("bỏ lỡ từ 2 ngày thì đứt streak và KHÔNG tiêu khiên", () => {
		const base = addStreakShields(
			{ ...defaultStats(NOW), streak: 5, lastActiveDay: "2026-11-30", todayDay: "2026-11-30" },
			2,
		);
		const next = resetIfNewDay(base, NOW);
		expect(next.streak).toBe(0);
		expect(next.streakShields).toBe(2);
	});

	it("khi streak = 0 thì không tiêu khiên", () => {
		const base = addStreakShields(
			{ ...defaultStats(NOW), streak: 0, lastActiveDay: "2026-12-2", todayDay: "2026-12-2" },
			2,
		);
		const next = resetIfNewDay(base, NOW);
		expect(next.streak).toBe(0);
		expect(next.streakShields).toBe(2);
	});
});

describe("phần thưởng và mua đồ", () => {
	it("cộng XP/coin không đổi phút hay streak", () => {
		const next = grantReward(defaultStats(NOW), { xp: 25, coins: 15 });
		expect(next.xp).toBe(25);
		expect(next.coins).toBe(15);
		expect(next.todayMinutes).toBe(0);
	});

	it("nhân đôi XP khi có boost", () => {
		const { stats } = recordActivity(defaultStats(NOW), 3, NOW, { xpMultiplier: 2 });
		expect(stats.xp).toBe(60);
		expect(stats.coins).toBe(3);
	});

	it("trừ coin khi mua, không cho âm ví hoặc NaN", () => {
		const stats = { ...defaultStats(NOW), coins: 100 };
		expect(spendCoins(stats, 40)?.coins).toBe(60);
		expect(spendCoins(stats, 150)).toBeNull();
		expect(spendCoins(stats, NaN)).toBeNull();
	});

	it("NaN ở phút/hệ số XP không làm hỏng hồ sơ", () => {
		const nan = recordActivity(defaultStats(NOW), NaN, NOW, { xpMultiplier: NaN }).stats;
		expect(nan.xp).toBe(0);
		expect(nan.coins).toBe(0);
		expect(nan.todayMinutes).toBe(0);
		const rec = recordActivity(defaultStats(NOW), 2, NOW, { xpMultiplier: Number.NaN });
		expect(rec.stats.xp).toBe(20);
		expect(grantReward(defaultStats(NOW), { xp: NaN, coins: NaN }).xp).toBe(0);
		expect(addStreakShields(defaultStats(NOW), NaN).streakShields).toBe(0);
		expect(setDailyGoal(defaultStats(NOW), NaN).dailyGoalMinutes).toBe(10);
	});

	it("thiếu streakShields/ngày hoạt động khi đọc dữ liệu cũ", () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({ xp: 50, coins: 10, streak: 3, lastActiveDay: "", todayDay: NOW_KEY }),
		);
		const stats = loadStats(NOW);
		expect(stats.streakShields).toBe(0);
		expect(stats.streak).toBe(0);
	});
});

describe("loadStats", () => {
	it("bỏ dữ liệu sai kiểu/âm và dùng mặc định thay vì NaN", () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({ xp: "abc", coins: -5, streak: null, dailyGoalMinutes: 0 }),
		);
		const stats = loadStats(NOW);
		expect(stats.xp).toBe(0);
		expect(stats.coins).toBe(0);
		expect(stats.streak).toBe(0);
		expect(stats.dailyGoalMinutes).toBe(10);
	});

	it("giữ nguyên dữ liệu hợp lệ đã lưu", () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				xp: 120,
				coins: 7,
				streak: 3,
				lastActiveDay: NOW_KEY,
				dailyGoalMinutes: 15,
				todayMinutes: 4,
				todayDay: NOW_KEY,
				totalMinutes: 40,
			}),
		);
		expect(loadStats(NOW)).toMatchObject({
			xp: 120,
			coins: 7,
			streak: 3,
			dailyGoalMinutes: 15,
			todayMinutes: 4,
			totalMinutes: 40,
		});
	});
});

describe("levelForXp", () => {
	it("mỗi 100 XP lên một cấp", () => {
		expect(levelForXp(0)).toMatchObject({ level: 1, xpInLevel: 0, progressPercent: 0 });
		expect(levelForXp(150)).toMatchObject({ level: 2, xpInLevel: 50, progressPercent: 50 });
		expect(levelForXp(99).level).toBe(1);
	});
});

describe("dailyGoalPercent và setDailyGoal", () => {
	it("tính phần trăm mục tiêu ngày", () => {
		const stats = { ...defaultStats(NOW), todayMinutes: 5, dailyGoalMinutes: 10 };
		expect(dailyGoalPercent(stats)).toBe(50);
		expect(dailyGoalPercent({ ...stats, todayMinutes: 30 })).toBe(100);
	});

	it("đổi mục tiêu trong khoảng hợp lệ", () => {
		expect(setDailyGoal(defaultStats(NOW), 15).dailyGoalMinutes).toBe(15);
		expect(setDailyGoal(defaultStats(NOW), 999).dailyGoalMinutes).toBe(120);
	});
});
