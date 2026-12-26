import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CourseIndex } from "./courseCatalog";
import { emptyCourseProgress } from "./courseProgress";
import { SHOP_ITEMS } from "./shop";
import { createFakeSyncCloud, createFakeSyncSession, MemoryStorage } from "./testHelpers";
import { createLearningProgressStore } from "./useLearningProgressState";

const SAMPLE_INDEX: CourseIndex = {
	version: 1,
	roadmapId: "r1",
	exportedAt: "2026-01-01T00:00:00.000Z",
	sections: [
		{
			id: "sec-1",
			number: 1,
			title: "Khởi đầu",
			description: "",
			goal: "",
			level: "beginner",
			levelLabel: "A1",
			cefr: "A1",
			image: null,
			units: [
				{
					id: "unit-1",
					number: 1,
					title: "Chào hỏi",
					image: null,
					backgroundImage: null,
					lessons: [
						{
							id: "l-1",
							title: "Xin chào",
							kind: "common",
							number: 1,
							passScore: 60,
							exerciseCount: 4,
							image: null,
						},
						{
							id: "l-2",
							title: "Tạm biệt",
							kind: "common",
							number: 2,
							passScore: 60,
							exerciseCount: 4,
							image: null,
						},
					],
				},
			],
		},
	],
};

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createLearningProgressStore", () => {
	it("áp dụng mục tiêu ngày, cộng hoạt động thường và nhân đôi XP khi có boost", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createLearningProgressStore({
			getSession: () => session,
			getCloud: () => cloud,
			initialDailyGoalMinutes: 20,
		});
		expect(store.getSnapshot().stats.dailyGoalMinutes).toBe(20);

		store.applyActivity(5);
		const normalXp = store.getSnapshot().stats.xp;
		expect(normalXp).toBeGreaterThan(0);

		store.applySyncPatch({
			inventory: { hintTokens: 0, xpBoostUntil: new Date(Date.now() + 60_000).toISOString() },
		});
		store.applyActivity(5);
		const boostedGain = store.getSnapshot().stats.xp - normalXp;
		expect(boostedGain).toBe(normalXp * 2);
		expect(cloud.upsertUserState).toHaveBeenCalled();

		store.applyDailyGoal(30);
		expect(store.getSnapshot().stats.dailyGoalMinutes).toBe(30);
	});

	it("xử lý hoàn thành bài học: fallback chưa có index, dưới 60%, lần đầu, ôn lại và thưởng section", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createLearningProgressStore({
			getSession: () => session,
			getCloud: () => cloud,
		});

		expect(store.handleCompleteCourseLesson("l-1", 40)).toContain("Chưa đạt 60%");
		expect(store.handleCompleteCourseLesson("l-1", 80)).toBe("Đã lưu tiến độ bài học.");

		store.resetState();
		store.handleIndexLoaded(SAMPLE_INDEX);
		expect(store.handleCompleteCourseLesson("l-1", 50)).toContain("Chưa đạt 60%");

		const firstMsg = store.handleCompleteCourseLesson("l-1", 80);
		expect(firstMsg).toContain("Đã học xong bài");
		const xpAfterFirst = store.getSnapshot().stats.xp;
		expect(xpAfterFirst).toBeGreaterThan(0);

		const replaySameMsg = store.handleCompleteCourseLesson("l-1", 80);
		expect(replaySameMsg).toContain("Đã ôn lại bài học");
		expect(store.getSnapshot().stats.xp).toBe(xpAfterFirst);

		const replayHigherMsg = store.handleCompleteCourseLesson("l-1", 90);
		expect(replayHigherMsg).toContain("+5 XP");
		const xpAfterHigher = store.getSnapshot().stats.xp;
		expect(xpAfterHigher).toBe(xpAfterFirst + 5);

		const sectionMsg = store.handleCompleteCourseLesson("l-2", 100);
		expect(sectionMsg).toContain("Hoàn thành section");
		expect(store.getSnapshot().stats.xp).toBeGreaterThan(xpAfterHigher);
	});

	it("mua vật phẩm cửa hàng (thiếu coin, khiên chuỗi, gợi ý, boost) và tiêu gợi ý", () => {
		const { session } = createFakeSyncSession("user-1");
		const cloud = createFakeSyncCloud();
		const store = createLearningProgressStore({
			getSession: () => session,
			getCloud: () => cloud,
		});
		const hint = SHOP_ITEMS.find((i) => i.id === "hint");
		const xpBoost = SHOP_ITEMS.find((i) => i.id === "xpBoost");
		const shield = SHOP_ITEMS.find((i) => i.id === "streakShield");
		if (!hint || !xpBoost || !shield) {
			throw new Error("Thiếu vật phẩm mặc định trong SHOP_ITEMS");
		}

		expect(store.handleBuyItem(hint)).toContain("Chưa đủ coin");

		store.handleGrant(0, 300);
		expect(store.handleBuyItem(shield)).toContain("khiên bảo vệ chuỗi");
		expect(store.getSnapshot().stats.streakShields).toBeGreaterThanOrEqual(1);

		expect(store.handleBuyItem(hint)).toContain("gợi ý trắc nghiệm");
		expect(store.getSnapshot().inventory.hintTokens).toBe(1);
		const updatedAfterHint = store.getSnapshot().stats.updatedAt;
		expect(updatedAfterHint).toBeTruthy();
		store.handleConsumeHint();
		expect(store.getSnapshot().inventory.hintTokens).toBe(0);

		const beforeBoostStats = {
			...store.getSnapshot().stats,
			updatedAt: "2020-01-01T00:00:00.000Z",
		};
		store.applySyncPatch({ stats: beforeBoostStats });
		expect(store.handleBuyItem(xpBoost)).toContain("nhân đôi XP");
		expect(store.getSnapshot().inventory.xpBoostUntil).not.toBeNull();
		expect(Date.parse(store.getSnapshot().stats.updatedAt ?? "")).toBeGreaterThan(
			Date.parse(beforeBoostStats.updatedAt),
		);
	});

	it("getSyncSlice, applySyncPatch và resetState hoạt động nhất quán", () => {
		const { session } = createFakeSyncSession(null);
		const cloud = createFakeSyncCloud();
		const store = createLearningProgressStore({
			getSession: () => session,
			getCloud: () => cloud,
		});

		store.applySyncPatch({
			courseProgress: { ...emptyCourseProgress(), lessons: { "l-1": 95 } },
		});
		expect(store.getSyncSlice().courseProgress.lessons["l-1"]).toBe(95);

		store.resetState();
		expect(store.getSnapshot().courseProgress.lessons).toEqual({});
		expect(store.getSnapshot().stats.xp).toBe(0);
		expect(store.getSnapshot().inventory.hintTokens).toBe(0);
	});
});
