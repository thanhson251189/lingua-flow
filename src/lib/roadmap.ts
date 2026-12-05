/**
 * Lộ trình học theo CEFR (nội dung tự biên soạn, không chép nội dung EWA):
 * mỗi cấp có 4 chủ đề, mỗi chủ đề 3 buổi (từ vựng – trắc nghiệm – đọc sách).
 * Hoàn thành đủ 3 buổi được thưởng coin/XP một lần; buổi kế tiếp mở dần theo tiến độ.
 */

import type { CefrLevel } from "../types/models";

export const ROADMAP_LEVELS = ["A1", "A2", "B1", "B2"] as const;
export type RoadmapLevel = (typeof ROADMAP_LEVELS)[number];

export type LessonKind = "vocab" | "quiz" | "read";

export interface RoadmapLesson {
	id: string;
	kind: LessonKind;
	title: string;
	description: string;
}

export interface RoadmapUnit {
	id: string;
	level: RoadmapLevel;
	index: number;
	title: string;
	lessons: RoadmapLesson[];
	rewardCoins: number;
	rewardXp: number;
}

export interface RoadmapProgress {
	completedLessons: string[];
	claimedUnits: string[];
}

const STORAGE_KEY = "linguaflow.roadmap.v1";
const LESSONS_PER_UNIT = 3;

const THEMES: Record<RoadmapLevel, string[]> = {
	A1: ["Chào hỏi & giới thiệu", "Gia đình & bạn bè", "Ăn uống hằng ngày", "Đi lại & chỉ đường"],
	A2: [
		"Mua sắm & giá cả",
		"Sức khoẻ & thói quen",
		"Du lịch & đặt phòng",
		"Công việc bán thời gian",
	],
	B1: [
		"Học tập & kế hoạch",
		"Môi trường & cộng đồng",
		"Công nghệ trong đời sống",
		"Kể chuyện cá nhân",
	],
	B2: [
		"Nêu ý kiến & tranh luận",
		"Kinh doanh & tiền bạc",
		"Văn hoá & xã hội",
		"Tương lai & ước mơ",
	],
};

function buildLesson(
	unitId: string,
	kind: LessonKind,
	theme: string,
	level: RoadmapLevel,
): RoadmapLesson {
	const id = `${unitId}-${kind}`;
	if (kind === "vocab") {
		return {
			id,
			kind,
			title: `Học 10 từ: ${theme}`,
			description: "Xem nghĩa, phiên âm và đánh dấu đã hiểu trước khi kiểm tra.",
		};
	}
	if (kind === "quiz") {
		return {
			id,
			kind,
			title: `Kiểm tra 8 câu: ${theme}`,
			description: "Chọn nghĩa đúng để mở buổi đọc sách của chủ đề.",
		};
	}
	return {
		id,
		kind,
		title: `Đọc sách cấp ${level}`,
		description: "Mở thư viện đúng trình độ và đọc ít nhất một truyện/bài.",
	};
}

/** Sinh lộ trình cố định (cùng kết quả mỗi lần gọi) để tiến độ lưu trên máy luôn khớp. */
export function buildRoadmap(): RoadmapUnit[] {
	const units: RoadmapUnit[] = [];
	for (const level of ROADMAP_LEVELS) {
		THEMES[level].forEach((theme, index) => {
			const id = `${level}-${index + 1}`;
			units.push({
				id,
				level,
				index,
				title: theme,
				lessons: [
					buildLesson(id, "vocab", theme, level),
					buildLesson(id, "quiz", theme, level),
					buildLesson(id, "read", theme, level),
				],
				rewardCoins: 15 + index * 5,
				rewardXp: 20 + index * 10,
			});
		});
	}
	return units;
}

export const ROADMAP_UNITS = buildRoadmap();

export function emptyProgress(): RoadmapProgress {
	return { completedLessons: [], claimedUnits: [] };
}

function isLessonId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

/** Đọc tiến độ đã lưu; dữ liệu hỏng/không hợp lệ thì bắt đầu lại (không làm crash app). */
export function loadRoadmapProgress(): RoadmapProgress {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) {
			return emptyProgress();
		}
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") {
			return emptyProgress();
		}
		const record = parsed as Record<string, unknown>;
		const completed = Array.isArray(record.completedLessons)
			? record.completedLessons.filter(isLessonId)
			: [];
		const claimed = Array.isArray(record.claimedUnits)
			? record.claimedUnits.filter(isLessonId)
			: [];
		return { completedLessons: [...new Set(completed)], claimedUnits: [...new Set(claimed)] };
	} catch (error) {
		console.warn("Không đọc được tiến độ lộ trình, bắt đầu lại:", error);
		return emptyProgress();
	}
}

export function saveRoadmapProgress(progress: RoadmapProgress): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
	} catch (error) {
		console.warn("Không lưu được tiến độ lộ trình:", error);
	}
}

export function isLessonCompleted(progress: RoadmapProgress, lessonId: string): boolean {
	return progress.completedLessons.includes(lessonId);
}

export function completedLessonsInUnit(unit: RoadmapUnit, progress: RoadmapProgress): number {
	return unit.lessons.filter((lesson) => isLessonCompleted(progress, lesson.id)).length;
}

export function isUnitComplete(unit: RoadmapUnit, progress: RoadmapProgress): boolean {
	return completedLessonsInUnit(unit, progress) === LESSONS_PER_UNIT;
}

/** Đơn vị đầu tiên luôn mở; các đơn vị sau mở khi đơn vị trước hoàn thành. */
export function isUnitUnlocked(unit: RoadmapUnit, progress: RoadmapProgress): boolean {
	if (unit.index === 0) {
		return true;
	}
	const previous = ROADMAP_UNITS.find(
		(item) => item.level === unit.level && item.index === unit.index - 1,
	);
	return previous ? isUnitComplete(previous, progress) : false;
}

export interface LessonCompletionResult {
	progress: RoadmapProgress;
	/** Phần thưởng của đơn vị nếu buổi này vừa hoàn thành cả 3 buổi (chỉ một lần). */
	unitReward: { coins: number; xp: number; title: string } | null;
}

/** Ghi nhận hoàn thành một buổi; trả thêm phần thưởng đơn vị khi đủ 3 buổi và chưa nhận. */
export function completeLesson(
	progress: RoadmapProgress,
	unit: RoadmapUnit,
	lessonId: string,
): LessonCompletionResult {
	if (!unit.lessons.some((lesson) => lesson.id === lessonId)) {
		return { progress, unitReward: null };
	}
	const completedLessons = progress.completedLessons.includes(lessonId)
		? progress.completedLessons
		: [...progress.completedLessons, lessonId];
	const nextProgress: RoadmapProgress = { ...progress, completedLessons };
	if (!isUnitComplete(unit, nextProgress) || nextProgress.claimedUnits.includes(unit.id)) {
		return { progress: nextProgress, unitReward: null };
	}
	return {
		progress: {
			...nextProgress,
			claimedUnits: [...nextProgress.claimedUnits, unit.id],
		},
		unitReward: { coins: unit.rewardCoins, xp: unit.rewardXp, title: unit.title },
	};
}

/** Tổng quan một cấp: đã xong bao nhiêu đơn vị / tổng, và đơn vị đang học. */
export function levelSummary(
	progress: RoadmapProgress,
	level: RoadmapLevel,
): { completedUnits: number; totalUnits: number; currentUnit: RoadmapUnit | null } {
	const units = ROADMAP_UNITS.filter((unit) => unit.level === level);
	const completedUnits = units.filter((unit) => isUnitComplete(unit, progress)).length;
	const currentUnit = units.find(
		(unit) => isUnitUnlocked(unit, progress) && !isUnitComplete(unit, progress),
	);
	return { completedUnits, totalUnits: units.length, currentUnit: currentUnit ?? null };
}

/** Cấp lộ trình gợi ý theo trình độ người dùng (C1/C2 dùng B2). */
export function roadmapLevelForUser(level: CefrLevel): RoadmapLevel {
	if (level === "A1" || level === "A2" || level === "B1" || level === "B2") {
		return level;
	}
	return "B2";
}
