/**
 * Hồ sơ học tập kiểu EWA: cấp bậc theo XP, thành tích mở dần, số liệu tổng hợp cho màn Thống kê.
 * Mọi thứ suy ra từ dữ liệu đã lưu trên máy (stats, sổ từ, tiến độ đọc, khóa học, memento).
 */

import type { ReadingProgress, SavedWord, WordReviewLog } from "../types/models";
import type { CourseIndex } from "./courseCatalog";
import { type CourseProgress, flattenLessons, lessonStars } from "./courseProgress";
import { formatDayKey } from "./dayKey";
import { countDueWords, isMasteredWord } from "./fsrs";
import type { UserStats } from "./userStats";

interface RankTier {
	level: number;
	title: string;
	/** XP tối thiểu để đạt cấp này. */
	minXp: number;
}

/** Tên cấp bậc theo từng mốc 5 level (mỗi level 100 XP như userStats). */
const RANK_TITLES = [
	"Tân binh",
	"Học viên",
	"Người ham học",
	"Thợ săn từ vựng",
	"Người kể chuyện",
	"Nhà thám hiểm",
	"Bậc thầy ngôn ngữ",
];

export function rankForLevel(level: number): RankTier {
	const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
	const title = RANK_TITLES[Math.min(RANK_TITLES.length - 1, Math.floor((safeLevel - 1) / 5))];
	return {
		level: safeLevel,
		title: title ?? "Tân binh",
		minXp: (safeLevel - 1) * 100,
	};
}

/** Danh sách cấp bậc để vẽ màn Xếp hạng: giới hạn tối đa 100 bậc quanh cấp hiện tại để không tràn RAM. */
export function rankLadder(currentLevel: number): RankTier[] {
	const safeCurrent = Number.isFinite(currentLevel) ? Math.max(1, Math.floor(currentLevel)) : 1;
	const top = Math.max(3, safeCurrent + 2);
	const start = Math.max(1, top - 99);
	const tiers: RankTier[] = [];
	for (let level = start; level <= top; level += 1) {
		tiers.push(rankForLevel(level));
	}
	return tiers;
}

export interface ProfileSnapshot {
	stats: UserStats;
	wordCount: number;
	masteredCount: number;
	dueWordCount: number;
	booksStarted: number;
	booksFinished: number;
	courseLessons: number;
	courseStars: number;
	courseTotal: number;
	mementoLevels: number;
	chatsCompleted: number;
	/** Số thành tích đã mở, hiển thị ở hồ sơ; tính từ buildAchievements. */
	achievementsUnlocked: number;
}

interface Achievement {
	id: string;
	title: string;
	description: string;
	/** Tiến độ hiện tại và mục tiêu để vẽ thanh phần trăm. */
	progress: number;
	target: number;
	unlocked: boolean;
}

function achievement(
	id: string,
	title: string,
	description: string,
	progress: number,
	target: number,
): Achievement {
	const clamped = Math.min(progress, target);
	return { id, title, description, progress: clamped, target, unlocked: clamped >= target };
}

/** Thành tích suy ra từ số liệu thật, không lưu cờ riêng nên không bao giờ lệch dữ liệu. */
export function buildAchievements(snapshot: ProfileSnapshot): Achievement[] {
	return [
		achievement(
			"first-word",
			"Từ đầu tiên",
			"Lưu từ vựng đầu tiên vào sổ từ",
			snapshot.wordCount,
			1,
		),
		achievement("words-50", "50 từ", "Lưu 50 từ vựng", snapshot.wordCount, 50),
		achievement("words-200", "200 từ", "Lưu 200 từ vựng", snapshot.wordCount, 200),
		achievement(
			"mastered-30",
			"Thuộc 30 từ",
			"Đánh dấu đã thuộc 30 từ",
			snapshot.masteredCount,
			30,
		),
		achievement("first-book", "Cuốn sách đầu tiên", "Đọc xong 1 cuốn", snapshot.booksFinished, 1),
		achievement("books-5", "Mọt sách", "Đọc xong 5 cuốn", snapshot.booksFinished, 5),
		achievement("streak-3", "Chuỗi 3 ngày", "Học 3 ngày liên tiếp", snapshot.stats.streak, 3),
		achievement("streak-7", "Chuỗi 7 ngày", "Học 7 ngày liên tiếp", snapshot.stats.streak, 7),
		achievement("xp-500", "500 XP", "Tích luỹ 500 XP", snapshot.stats.xp, 500),
		achievement("xp-2000", "2000 XP", "Tích luỹ 2000 XP", snapshot.stats.xp, 2000),
		achievement(
			"lessons-10",
			"10 bài học",
			"Hoàn thành 10 bài khóa học",
			snapshot.courseLessons,
			10,
		),
		achievement("stars-30", "30 ngôi sao", "Đạt tổng 30 sao ở khóa học", snapshot.courseStars, 30),
		achievement(
			"memento-1",
			"Memento đầu tiên",
			"Ghép xong 1 màn Memento",
			snapshot.mementoLevels,
			1,
		),
		achievement(
			"chats-1",
			"Nhập vai lần đầu",
			"Hoàn thành 1 hội thoại nhân vật",
			snapshot.chatsCompleted,
			1,
		),
	];
}

/** Số liệu tổng hợp cho màn Thống kê (nhãn + giá trị đã format). */
export function buildStatCards(snapshot: ProfileSnapshot): Array<{ label: string; value: string }> {
	return [
		{ label: "XP tích luỹ", value: snapshot.stats.xp.toLocaleString("vi-VN") },
		{ label: "Coin", value: snapshot.stats.coins.toLocaleString("vi-VN") },
		{ label: "Chuỗi ngày", value: `${snapshot.stats.streak} ngày` },
		{ label: "Tổng phút học", value: `${snapshot.stats.totalMinutes} phút` },
		{ label: "Từ đã lưu", value: snapshot.wordCount.toLocaleString("vi-VN") },
		{ label: "Từ đã thuộc", value: snapshot.masteredCount.toLocaleString("vi-VN") },
		{ label: "Từ đến hạn ôn", value: snapshot.dueWordCount.toLocaleString("vi-VN") },
		{ label: "Sách đang đọc", value: snapshot.booksStarted.toLocaleString("vi-VN") },
		{ label: "Sách đọc xong", value: snapshot.booksFinished.toLocaleString("vi-VN") },
		{
			label: "Bài khóa học",
			value: `${snapshot.courseLessons}/${snapshot.courseTotal}`,
		},
		{ label: "Sao khóa học", value: snapshot.courseStars.toLocaleString("vi-VN") },
		{ label: "Màn Memento", value: snapshot.mementoLevels.toLocaleString("vi-VN") },
	];
}

export type AchievementTier = "none" | "bronze" | "silver" | "gold" | "diamond";

export const ACHIEVEMENT_TIER_LABELS: Record<AchievementTier, string> = {
	none: "Chưa đạt",
	bronze: "Đồng",
	silver: "Bạc",
	gold: "Vàng",
	diamond: "Kim cương",
};

const TIER_ORDER: AchievementTier[] = ["bronze", "silver", "gold", "diamond"];

export interface AchievementChain {
	id: string;
	title: string;
	description: string;
	unit: string;
	progress: number;
	tiers: [number, number, number, number];
	currentTier: AchievementTier;
	tierIndex: number;
	nextTarget: number | null;
	percentToNext: number;
}

function buildChain(
	id: string,
	title: string,
	description: string,
	unit: string,
	progress: number,
	tiers: [number, number, number, number],
): AchievementChain {
	const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.floor(progress)) : 0;
	let tierIndex = 0;
	for (const threshold of tiers) {
		if (safeProgress >= threshold) tierIndex += 1;
	}
	const currentTier: AchievementTier =
		tierIndex > 0 ? (TIER_ORDER[tierIndex - 1] ?? "diamond") : "none";
	const nextTarget = tierIndex < tiers.length ? (tiers[tierIndex] ?? null) : null;
	const percentToNext =
		nextTarget === null
			? 100
			: Math.min(100, Math.round((safeProgress / Math.max(1, nextTarget)) * 100));
	return {
		id,
		title,
		description,
		unit,
		progress: safeProgress,
		tiers,
		currentTier,
		tierIndex,
		nextTarget,
		percentToNext,
	};
}

/** 7 chuỗi thành tích 4 bậc (Đồng / Bạc / Vàng / Kim cương) kiểu EWA. */
export function buildAchievementChains(snapshot: ProfileSnapshot): AchievementChain[] {
	return [
		buildChain(
			"chain-words",
			"Kho từ vựng",
			"Tích luỹ từ mới trong sổ từ",
			"từ",
			snapshot.wordCount,
			[10, 50, 200, 500],
		),
		buildChain(
			"chain-mastered",
			"Làm chủ từ vựng",
			"Thuộc vững từ theo lịch SRS",
			"từ",
			snapshot.masteredCount,
			[10, 30, 100, 300],
		),
		buildChain(
			"chain-books",
			"Đọc sách song ngữ",
			"Hoàn thành các cuốn sách trong thư viện",
			"cuốn",
			snapshot.booksFinished,
			[1, 5, 15, 30],
		),
		buildChain(
			"chain-streak",
			"Chuỗi ngày bền bỉ",
			"Duy trì thói quen học liên tục",
			"ngày",
			snapshot.stats.streak,
			[3, 7, 30, 100],
		),
		buildChain(
			"chain-xp",
			"Hành trình XP",
			"Tích luỹ điểm kinh nghiệm",
			"XP",
			snapshot.stats.xp,
			[300, 1000, 3000, 10000],
		),
		buildChain(
			"chain-course",
			"Lộ trình khóa học",
			"Hoàn thành bài học tương tác EWA",
			"bài",
			snapshot.courseLessons,
			[5, 25, 100, 300],
		),
		buildChain(
			"chain-practice",
			"Thực hành tương tác",
			"Hoàn thành màn Memento & hội thoại",
			"lượt",
			snapshot.mementoLevels + snapshot.chatsCompleted,
			[3, 15, 50, 120],
		),
	];
}

export interface WindowSummary {
	reviews: number;
	/** Phần trăm số lượt chấm từ Khó/Tốt/Dễ (grade >= 2); null khi chưa có lượt nào. */
	retentionPercent: number | null;
	activeDays: number;
}

export interface PeriodicSummary {
	last7: WindowSummary;
	last30: WindowSummary;
	last7Days: Array<{ dayKey: string; count: number }>;
}

/** Tổng kết lượt ôn và tỷ lệ nhớ trong 7 ngày & 30 ngày gần nhất từ nhật ký FSRS. */
export function buildPeriodicSummary(
	logs: readonly WordReviewLog[],
	now: Date = new Date(),
): PeriodicSummary {
	const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
	const start7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
	const start30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime();
	const endMs = endOfToday.getTime();

	const dayBuckets = new Map<string, number>();
	const last7Days: Array<{ dayKey: string; count: number }> = [];
	for (let offset = 6; offset >= 0; offset -= 1) {
		const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
		const key = formatDayKey(date);
		dayBuckets.set(key, 0);
		last7Days.push({ dayKey: key, count: 0 });
	}

	let r7 = 0;
	let remembered7 = 0;
	const days7 = new Set<string>();
	let r30 = 0;
	let remembered30 = 0;
	const days30 = new Set<string>();

	for (const log of logs) {
		if (log.undone) continue;
		const ts = Date.parse(log.reviewedAt);
		if (!Number.isFinite(ts) || ts > endMs) continue;
		const key = formatDayKey(new Date(ts));
		if (ts >= start30) {
			r30 += 1;
			if (log.rating >= 2) remembered30 += 1;
			days30.add(key);
		}
		if (ts >= start7) {
			r7 += 1;
			if (log.rating >= 2) remembered7 += 1;
			days7.add(key);
			if (dayBuckets.has(key)) {
				dayBuckets.set(key, (dayBuckets.get(key) ?? 0) + 1);
			}
		}
	}

	for (const bucket of last7Days) {
		bucket.count = dayBuckets.get(bucket.dayKey) ?? 0;
	}

	return {
		last7: {
			reviews: r7,
			retentionPercent: r7 > 0 ? Math.round((remembered7 / r7) * 100) : null,
			activeDays: days7.size,
		},
		last30: {
			reviews: r30,
			retentionPercent: r30 > 0 ? Math.round((remembered30 / r30) * 100) : null,
			activeDays: days30.size,
		},
		last7Days,
	};
}

export interface ProfileSnapshotInput {
	stats: UserStats;
	savedWords: readonly SavedWord[];
	progressMap: Record<string, ReadingProgress>;
	courseProgress: CourseProgress;
	courseIndex: CourseIndex | null;
	mementoLevels: number;
	chatsCompleted: number;
	now?: Date;
}

/** Tổng hợp toàn bộ số liệu màn Hồ sơ từ dữ liệu miền đã có. */
export function buildProfileSnapshot({
	stats,
	savedWords,
	progressMap,
	courseProgress,
	courseIndex,
	mementoLevels,
	chatsCompleted,
	now = new Date(),
}: ProfileSnapshotInput): ProfileSnapshot {
	const wordList = [...savedWords];
	const masteredCount = wordList.filter(isMasteredWord).length;
	const progressValues = Object.values(progressMap);
	const booksStarted = progressValues.filter((progress) => progress.percent > 0).length;
	const booksFinished = progressValues.filter((progress) => progress.percent >= 100).length;
	const lessonScores = Object.values(courseProgress.lessons);
	const courseTotal = courseIndex ? flattenLessons(courseIndex).length : 0;
	// Chỉ đếm bài tĩnh trong lộ trình để không cộng lẫn 66 bài AI làm tiến độ vượt 100%.
	const courseLessons = courseIndex
		? flattenLessons(courseIndex).filter(
				(lesson) => courseProgress.lessons[lesson.id] !== undefined,
			).length
		: lessonScores.length;
	const courseStars = lessonScores.reduce((sum, score) => sum + lessonStars(score), 0);
	const base: ProfileSnapshot = {
		stats,
		wordCount: wordList.length,
		masteredCount,
		dueWordCount: countDueWords(wordList, now),
		booksStarted,
		booksFinished,
		courseLessons,
		courseStars,
		courseTotal,
		mementoLevels,
		chatsCompleted,
		achievementsUnlocked: 0,
	};
	return {
		...base,
		achievementsUnlocked: buildAchievements(base).filter((item) => item.unlocked).length,
	};
}
