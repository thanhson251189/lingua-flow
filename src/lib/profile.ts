/**
 * Hồ sơ học tập kiểu EWA: cấp bậc theo XP, thành tích mở dần, số liệu tổng hợp cho màn Thống kê.
 * Mọi thứ suy ra từ dữ liệu đã lưu trên máy (stats, sổ từ, tiến độ đọc, khóa học, memento).
 */

import type { UserStats } from "./userStats";

export interface RankTier {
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
	"Bậc thầy ngôn ngữ",
	"Bậc thầy ngôn ngữ",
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
	minuteRead: number;
	courseLessons: number;
	courseStars: number;
	courseTotal: number;
	mementoLevels: number;
	chatsCompleted: number;
	/** Số thành tích đã mở, hiển thị ở hồ sơ; tính từ buildAchievements. */
	achievementsUnlocked: number;
}

export interface Achievement {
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
