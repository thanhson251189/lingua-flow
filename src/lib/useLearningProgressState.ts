import { useEffect, useRef, useSyncExternalStore } from "react";
import { type CourseIndex, fetchCourseIndex } from "./courseCatalog";
import {
	type CourseProgress,
	completeCourseLesson,
	emptyCourseProgress,
	loadCourseProgress,
	saveCourseProgress,
} from "./courseProgress";
import {
	consumeHintToken,
	defaultInventory,
	isXpBoostActive,
	loadInventory,
	buyItem as purchaseShopItem,
	type ShopInventory,
	type ShopItem,
	saveInventory,
} from "./shop";
import {
	defaultSyncCloudAdapter,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncStatePatch,
} from "./syncEngine";
import type { AuthSession } from "./useAccountSync";
import {
	addStreakShields,
	defaultStats,
	grantReward,
	loadStats,
	recordActivity,
	saveStats,
	setDailyGoal,
	spendCoins,
	type UserStats,
} from "./userStats";

export interface LearningProgressSnapshot {
	stats: UserStats;
	courseProgress: CourseProgress;
	inventory: ShopInventory;
	courseIndex: CourseIndex | null;
}

interface LearningProgressStoreDeps {
	getSession: () => AuthSession;
	getCloud: () => SyncCloudAdapter;
	initialDailyGoalMinutes?: number;
}

/**
 * Bộ điều khiển thuần (không phụ thuộc React) cho thống kê XP/chuỗi/coin, tiến độ khóa học EWA
 * và kho đồ cửa hàng — kiểm thử trực tiếp qua `SyncCloudAdapter` giả trong Node.
 */
export function createLearningProgressStore(deps: LearningProgressStoreDeps) {
	const baseStats = loadStats();
	let stats: UserStats =
		deps.initialDailyGoalMinutes !== undefined
			? setDailyGoal(baseStats, deps.initialDailyGoalMinutes)
			: baseStats;
	let courseProgress: CourseProgress = loadCourseProgress();
	let inventory: ShopInventory = loadInventory();
	let courseIndex: CourseIndex | null = null;
	let snapshot: LearningProgressSnapshot = { stats, courseProgress, inventory, courseIndex };
	const listeners = new Set<() => void>();

	const emit = () => {
		snapshot = { stats, courseProgress, inventory, courseIndex };
		for (const listener of listeners) {
			listener();
		}
	};

	const persistInitialState = () => {
		saveStats(stats);
		saveCourseProgress(courseProgress);
		saveInventory(inventory);
	};

	const syncUserStateKey = (
		key: "userStats" | "shopInventory" | "courseProgress",
		value: unknown,
		label: string,
	) => {
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertUserState(userId, key, value, { throwOnError: true }),
				label,
			);
		}
	};

	const updateStats = (next: UserStats) => {
		stats = next;
		saveStats(next);
		emit();
		syncUserStateKey("userStats", next, "Không đồng bộ được thống kê học tập");
	};

	const updateInventory = (next: ShopInventory) => {
		inventory = next;
		saveInventory(next);
		emit();
		syncUserStateKey("shopInventory", next, "Không đồng bộ được kho đồ");
	};

	const updateCourseProgress = (next: CourseProgress) => {
		courseProgress = next;
		saveCourseProgress(next);
		emit();
		syncUserStateKey("courseProgress", next, "Không đồng bộ được tiến độ khóa học");
	};

	const getSyncSlice = (): Pick<SyncableUserState, "stats" | "courseProgress" | "inventory"> => ({
		stats,
		courseProgress,
		inventory,
	});

	const applySyncPatch = (patch: SyncStatePatch) => {
		let changed = false;
		if (patch.courseProgress) {
			courseProgress = patch.courseProgress;
			saveCourseProgress(patch.courseProgress);
			changed = true;
		}
		if (patch.stats) {
			stats = patch.stats;
			saveStats(patch.stats);
			changed = true;
		}
		if (patch.inventory) {
			inventory = patch.inventory;
			saveInventory(patch.inventory);
			changed = true;
		}
		if (changed) {
			emit();
		}
	};

	const reloadFromStorage = () => {
		stats = loadStats();
		courseProgress = loadCourseProgress();
		inventory = loadInventory();
		emit();
	};

	const resetState = () => {
		courseProgress = emptyCourseProgress();
		stats = defaultStats();
		inventory = defaultInventory();
		emit();
	};

	const handleIndexLoaded = (data: CourseIndex) => {
		courseIndex = data;
		emit();
	};

	/** Cộng XP/coin và streak cho một phiên hoạt động; nhân đôi XP nếu đang mua boost. */
	const applyActivity = (minutes: number) => {
		const boosted = isXpBoostActive(inventory);
		const result = recordActivity(stats, minutes, new Date(), {
			xpMultiplier: boosted ? 2 : 1,
		});
		updateStats(result.stats);
	};

	/** Cộng XP/coin trực tiếp cho phần thưởng cố định (thách đấu hằng ngày). */
	const handleGrant = (xp: number, coins: number) => {
		updateStats(grantReward(stats, { xp, coins }));
	};

	/** Cập nhật mục tiêu ngày từ onboarding mà không làm mất đồng bộ ref/storage. */
	const applyDailyGoal = (dailyGoalMinutes: number): UserStats => {
		const next = setDailyGoal(stats, dailyGoalMinutes);
		stats = next;
		saveStats(next);
		emit();
		return next;
	};

	/** Hoàn thành một bài lộ trình EWA; thưởng theo điểm và thưởng thêm khi xong cả section. */
	const handleCompleteCourseLesson = (lessonId: string, score: number): string => {
		const index = courseIndex;
		if (!index) {
			const clamped = Math.max(0, Math.min(100, Math.round(score)));
			if (clamped >= 60) {
				const prev = courseProgress.lessons[lessonId] ?? 0;
				const nextProgress: CourseProgress = {
					...courseProgress,
					lessons: { ...courseProgress.lessons, [lessonId]: Math.max(prev, clamped) },
				};
				updateCourseProgress(nextProgress);
				return "Đã lưu tiến độ bài học.";
			}
			return "Chưa đạt 60% — hãy thử lại nhé.";
		}
		const outcome = completeCourseLesson(index, courseProgress, lessonId, score);
		updateCourseProgress(outcome.progress);
		const boosted = isXpBoostActive(inventory);
		const multiplier = boosted ? 2 : 1;
		const lessonXp = outcome.reward.xp * multiplier;
		const bonusXp = (outcome.sectionReward?.xp ?? 0) * multiplier;
		const totalXp = lessonXp + bonusXp;
		const totalCoins = outcome.reward.coins + (outcome.sectionReward?.coins ?? 0);
		if (totalXp > 0 || totalCoins > 0) {
			updateStats(grantReward(stats, { xp: totalXp, coins: totalCoins }));
		}
		const boostSuffix = boosted ? " (XP ×2)" : "";
		if (outcome.sectionReward) {
			return `Hoàn thành section “${outcome.sectionReward.title}” · +${totalXp} XP, +${totalCoins} coin${boostSuffix}.`;
		}
		if (Math.round(score) < 60) {
			return "Chưa đạt 60% nên chưa được cộng XP — làm lại bài để qua nhé.";
		}
		if (totalXp === 0 && totalCoins === 0) {
			return "Đã ôn lại bài học (đã nhận thưởng ở lần học trước).";
		}
		return `Đã học xong bài · +${totalXp} XP, +${totalCoins} coin${boostSuffix}.`;
	};

	/** Mua đồ trong cửa hàng coin; trả thông báo hiển thị ngay cho người dùng. */
	const handleBuyItem = (item: ShopItem): string => {
		if (item.id === "streakShield") {
			const paid = spendCoins(stats, item.price);
			if (!paid) {
				return "Chưa đủ coin để mua món này.";
			}
			updateStats(addStreakShields(paid, 1));
			return "Đã mua 1 khiên bảo vệ chuỗi.";
		}
		const paid = spendCoins(stats, item.price);
		if (!paid) {
			return "Chưa đủ coin để mua món này.";
		}
		const result = purchaseShopItem(inventory, item, stats.coins);
		if (!result) {
			return "Chưa đủ coin để mua món này.";
		}
		updateStats({ ...paid, coins: result.coins });
		updateInventory(result.inventory);
		return item.id === "hint" ? "Đã mua 1 lượt gợi ý trắc nghiệm." : "Đã bật nhân đôi XP 30 phút.";
	};

	const handleConsumeHint = () => {
		if (inventory.hintTokens <= 0) {
			return;
		}
		updateInventory(consumeHintToken(inventory));
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => snapshot,
		persistInitialState,
		getSyncSlice,
		applySyncPatch,
		reloadFromStorage,
		resetState,
		handleIndexLoaded,
		applyActivity,
		handleCompleteCourseLesson,
		handleBuyItem,
		handleConsumeHint,
		handleGrant,
		applyDailyGoal,
	};
}

interface UseLearningProgressStateOptions {
	session: AuthSession;
	initialDailyGoalMinutes?: number;
	cloud?: SyncCloudAdapter;
}

/**
 * Gom state tiến độ học tập (XP/chuỗi/coin, tiến độ khóa học EWA, kho đồ cửa hàng)
 * cùng danh mục lộ trình nền để tách khỏi `App.tsx` và đưa toàn bộ ghi cloud qua
 * seam `SyncCloudAdapter`.
 */
export function useLearningProgressState({
	session,
	initialDailyGoalMinutes,
	cloud = defaultSyncCloudAdapter,
}: UseLearningProgressStateOptions) {
	const depsRef = useRef({ session, cloud });
	depsRef.current = { session, cloud };

	const storeRef = useRef<ReturnType<typeof createLearningProgressStore> | null>(null);
	if (!storeRef.current) {
		storeRef.current = createLearningProgressStore({
			getSession: () => depsRef.current.session,
			getCloud: () => depsRef.current.cloud,
			initialDailyGoalMinutes,
		});
	}
	const store = storeRef.current;

	const { stats, courseProgress, inventory, courseIndex } = useSyncExternalStore(
		store.subscribe,
		store.getSnapshot,
		store.getSnapshot,
	);

	// Ghi lại trạng thái đã chuẩn hoá (reset ngày/khiên) ngay sau mount để tránh tab cũ ghi đè.
	useEffect(() => {
		store.persistInitialState();
	}, [store]);

	// Danh mục lộ trình chỉ cần cho việc tính thưởng khi học xong bài; nạp nền và tự tải lại khi có mạng.
	useEffect(() => {
		let cancelled = false;
		const loadIndex = () => {
			if (store.getSnapshot().courseIndex) return;
			void fetchCourseIndex().then((data) => {
				if (!cancelled && data) {
					store.handleIndexLoaded(data);
				}
			});
		};
		loadIndex();
		window.addEventListener("online", loadIndex);
		return () => {
			cancelled = true;
			window.removeEventListener("online", loadIndex);
		};
	}, [store]);

	return {
		stats,
		courseProgress,
		inventory,
		courseIndex,
		getSyncSlice: store.getSyncSlice,
		applySyncPatch: store.applySyncPatch,
		reloadFromStorage: store.reloadFromStorage,
		resetState: store.resetState,
		handleIndexLoaded: store.handleIndexLoaded,
		applyActivity: store.applyActivity,
		handleCompleteCourseLesson: store.handleCompleteCourseLesson,
		handleBuyItem: store.handleBuyItem,
		handleConsumeHint: store.handleConsumeHint,
		handleGrant: store.handleGrant,
		applyDailyGoal: store.applyDailyGoal,
	};
}
