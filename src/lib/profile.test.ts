import { describe, expect, it } from "vitest";
import type { WordReviewLog } from "../types/models";
import { buildAchievementChains, buildPeriodicSummary, type ProfileSnapshot } from "./profile";
import { defaultStats } from "./userStats";

const SNAPSHOT: ProfileSnapshot = {
	stats: { ...defaultStats(new Date("2026-12-26T10:00:00Z")), xp: 1200, streak: 7 },
	wordCount: 55,
	masteredCount: 12,
	dueWordCount: 4,
	booksStarted: 3,
	booksFinished: 35,
	courseLessons: 20,
	courseStars: 40,
	courseTotal: 1608,
	mementoLevels: 2,
	chatsCompleted: 2,
	achievementsUnlocked: 5,
};

function makeLog(id: string, iso: string, rating: 1 | 2 | 3 | 4, undone = false): WordReviewLog {
	return {
		id,
		wordKey: "apple",
		reviewedAt: iso,
		rating,
		stateBefore: 1,
		dueBefore: iso,
		scheduledDaysBefore: 1,
		elapsedDays: 1,
		stabilityBefore: 1,
		difficultyBefore: 5,
		stabilityAfter: 3,
		difficultyAfter: 4,
		dueAfter: iso,
		scheduledDaysAfter: 3,
		source: "manual",
		early: false,
		...(undone ? { undone: true } : {}),
	};
}

describe("buildAchievementChains", () => {
	it("xếp đúng bậc đồng, bạc, vàng, kim cương", () => {
		const chains = buildAchievementChains(SNAPSHOT);
		const byId = new Map(chains.map((chain) => [chain.id, chain]));
		expect(byId.get("chain-words")?.currentTier).toBe("silver");
		expect(byId.get("chain-books")?.currentTier).toBe("diamond");
		expect(byId.get("chain-books")?.nextTarget).toBeNull();
		expect(byId.get("chain-books")?.percentToNext).toBe(100);
		expect(byId.get("chain-practice")?.currentTier).toBe("bronze");
		expect(byId.get("chain-xp")?.currentTier).toBe("silver");
	});
});

describe("buildPeriodicSummary", () => {
	it("tính đúng cửa sổ 7/30 ngày và bỏ qua log đã hoàn tác", () => {
		const now = new Date("2026-12-26T12:00:00");
		const logs: WordReviewLog[] = [
			makeLog("1", "2026-12-26T09:00:00", 3),
			makeLog("2", "2026-12-25T09:00:00", 1),
			makeLog("3", "2026-12-25T10:00:00", 4, true),
			makeLog("4", "2026-12-10T09:00:00", 2),
			makeLog("5", "2026-10-01T09:00:00", 3),
		];
		const summary = buildPeriodicSummary(logs, now);
		expect(summary.last7.reviews).toBe(2);
		expect(summary.last7.retentionPercent).toBe(50);
		expect(summary.last7.activeDays).toBe(2);
		expect(summary.last30.reviews).toBe(3);
		expect(summary.last30.retentionPercent).toBe(67);
		expect(summary.last30.activeDays).toBe(3);
		expect(summary.last7Days.length).toBe(7);
		expect(summary.last7Days[6]?.count).toBe(1);
	});
});
