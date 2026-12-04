import { describe, expect, it } from "vitest";
import {
	dailyGoalPercent,
	defaultStats,
	levelForXp,
	recordActivity,
	resetIfNewDay,
	setDailyGoal,
} from "./userStats";

const NOW = new Date("2026-12-04T21:00:00+07:00");

describe("recordActivity", () => {
	it("cộng XP, coin và phút cho phiên đầu tiên tạo streak 1", () => {
		const { stats, gainedXp, gainedCoins } = recordActivity(defaultStats(NOW), 3, NOW);
		expect(gainedXp).toBe(30);
		expect(gainedCoins).toBe(3);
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
