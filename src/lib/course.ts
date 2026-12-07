/**
 * Lộ trình khóa học lấy từ EWA (catalog tĩnh `catalog/appewa/learning/`):
 * 19 section → unit → bài; mỗi bài tải riêng khi mở. Tiến độ, phần thưởng lưu trên máy.
 *
 * Dữ liệu bài học đã chuẩn hoá ở `scripts/appewa-crawl-learning.mjs` nên tầng UI chỉ cần
 * đọc đúng kiểu, không phải xử lý lại cấu trúc gốc của EWA.
 */

import type { CefrLevel } from "../types/models";
import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const STORAGE_KEY = STORAGE_KEYS.course;
const MAX_LESSON_CACHE = 4;

/** Một đoạn rich text: EWA đánh dấu phần nhấn bằng `*...*`. */
export type RichText = string;

export interface CourseLesson {
	id: string;
	title: string;
	kind: string;
	number: number;
	passScore: number;
	exerciseCount: number;
	/** Ảnh nhân vật EWA dùng làm bong bóng trên lộ trình. */
	image: string | null;
}

interface CourseUnit {
	id: string;
	number: number;
	title: string;
	image: string | null;
	backgroundImage: string | null;
	lessons: CourseLesson[];
}

export interface CourseSection {
	id: string;
	number: number;
	title: string;
	description: string;
	goal: string;
	level: string;
	levelLabel: string;
	cefr: CefrLevel;
	image: string | null;
	units: CourseUnit[];
}

export interface CourseIndex {
	version: number;
	roadmapId: string | null;
	exportedAt: string;
	sections: CourseSection[];
}

type ExerciseSegment = { blank: boolean; text: string; parts?: string[] };

interface ExerciseBase {
	audio?: string | null;
	video?: string | null;
	thumb?: string | null;
}

export interface ExplainExercise extends ExerciseBase {
	kind: "explain";
	text: RichText;
	translation: RichText;
	description: string;
	descriptionTranslation: string;
}

export interface WordCardExercise extends ExerciseBase {
	kind: "word";
	words: Array<{
		word: string;
		ipa: string | null;
		meanings: string[];
		audio: string | null;
		examples: Array<{ text: string; translation: string | null }>;
	}>;
}

export interface PassageExercise extends ExerciseBase {
	kind: "passage";
	content: string;
	images: string[];
}

export interface PickExercise extends ExerciseBase {
	kind: "pick";
	prompt: RichText;
	answer: RichText;
	options: string[];
	answerLanguage: "studied" | "native";
	image?: string | null;
}

export interface BuildExercise extends ExerciseBase {
	kind: "build";
	segments: ExerciseSegment[];
	tray: string[];
	translation: RichText;
}

export interface SpellExercise extends ExerciseBase {
	kind: "spell";
	segments: ExerciseSegment[];
	letters: string[];
	translation: RichText;
}

export interface SpeakExercise extends ExerciseBase {
	kind: "speak";
	text: RichText;
	translation: RichText;
	ipa: string;
}

export interface DialogExercise extends ExerciseBase {
	kind: "dialog";
	lines: Array<{
		prompt: RichText;
		hint: RichText;
		answer: RichText;
		options: string[];
		/** testChat của EWA gắn video riêng cho từng lượt thoại. */
		video?: string | null;
		thumb?: string | null;
	}>;
	partnerAvatar: string | null;
}

export type CourseExercise =
	| ExplainExercise
	| WordCardExercise
	| PassageExercise
	| PickExercise
	| BuildExercise
	| SpellExercise
	| SpeakExercise
	| DialogExercise;

export interface CourseLessonContent {
	id: string;
	title: string;
	kind: string;
	number: number;
	unitId: string | null;
	image: string | null;
	passScore: number;
	phrases: Array<{ text: string; translation: string; audio: string | null }>;
	exercises: CourseExercise[];
}

let indexCache: CourseIndex | null = null;
let indexPromise: Promise<CourseIndex | null> | null = null;
const lessonCache = new Map<string, CourseLessonContent>();

function isCourseIndex(value: unknown): value is CourseIndex {
	if (!value || typeof value !== "object") return false;
	const candidate = value as { sections?: unknown };
	return Array.isArray(candidate.sections);
}

function isLessonContent(value: unknown): value is CourseLessonContent {
	if (!value || typeof value !== "object") return false;
	const candidate = value as { id?: unknown; exercises?: unknown };
	return typeof candidate.id === "string" && Array.isArray(candidate.exercises);
}

/** Tải danh mục khóa học (1 file ~ vài chục KB nén), cache trong RAM cả phiên và gộp request trùng. */
export async function fetchCourseIndex(): Promise<CourseIndex | null> {
	if (indexCache) {
		return indexCache;
	}
	if (indexPromise) {
		return indexPromise;
	}
	indexPromise = (async () => {
		const file = await fetchCatalogFile("learning/index.json.gz");
		if (!file) {
			return null;
		}
		try {
			const data: unknown = JSON.parse(await readMaybeGzipText(file.response));
			if (!isCourseIndex(data)) {
				throw new Error("danh mục khóa học sai định dạng");
			}
			indexCache = data;
			return data;
		} catch (error) {
			console.warn("Không đọc được danh mục khóa học:", error);
			return null;
		}
	})().finally(() => {
		indexPromise = null;
	});
	return indexPromise;
}

/** Tải nội dung 1 bài học; giữ vài bài gần nhất trong RAM để quay lại không phải tải lại. */
export async function loadCourseLesson(lessonId: string): Promise<CourseLessonContent | null> {
	const cached = lessonCache.get(lessonId);
	if (cached) {
		return cached;
	}
	const file = await fetchCatalogFile(`learning/lessons/${lessonId}.json.gz`);
	if (!file) {
		return null;
	}
	try {
		const data: unknown = JSON.parse(await readMaybeGzipText(file.response));
		if (!isLessonContent(data)) {
			throw new Error("bài học sai định dạng");
		}
		lessonCache.set(lessonId, data);
		if (lessonCache.size > MAX_LESSON_CACHE) {
			const oldest = lessonCache.keys().next().value;
			if (oldest !== undefined) {
				lessonCache.delete(oldest);
			}
		}
		return data;
	} catch (error) {
		console.warn(`Không đọc được bài học ${lessonId}:`, error);
		return null;
	}
}

export interface CourseProgress {
	/** Điểm cao nhất đạt được của từng bài (0–100). */
	lessons: Record<string, number>;
	/** Các section đã nhận thưởng hoàn thành. */
	claimedSections: string[];
}

export function emptyCourseProgress(): CourseProgress {
	return { lessons: {}, claimedSections: [] };
}

function isFiniteScore(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

/** Kiểm tra dữ liệu tiến độ (từ máy hoặc cloud) và bỏ các trường không hợp lệ. */
export function parseCourseProgress(value: unknown): CourseProgress | null {
	if (!value || typeof value !== "object") {
		return null;
	}
	const record = value as { lessons?: unknown; claimedSections?: unknown };
	const lessons: Record<string, number> = {};
	if (record.lessons && typeof record.lessons === "object") {
		for (const [id, score] of Object.entries(record.lessons)) {
			if (isFiniteScore(score)) {
				lessons[id] = score;
			}
		}
	}
	const claimedSections = Array.isArray(record.claimedSections)
		? record.claimedSections.filter((id): id is string => typeof id === "string")
		: [];
	return { lessons, claimedSections: [...new Set(claimedSections)] };
}

/** Đọc tiến độ đã lưu; dữ liệu hỏng thì bắt đầu lại thay vì làm crash app. */
export function loadCourseProgress(): CourseProgress {
	const parsed = readJson<unknown>(STORAGE_KEY, null);
	return parseCourseProgress(parsed) ?? emptyCourseProgress();
}

export function saveCourseProgress(progress: CourseProgress): void {
	writeJson(STORAGE_KEY, progress);
}

/**
 * Gộp tiến độ khi đăng nhập: mỗi bài lấy điểm cao hơn giữa máy và cloud,
 * section đã nhận thưởng thì hợp nhất để không mất phần đã claim ở thiết bị khác.
 */
export function mergeCourseProgress(local: CourseProgress, remote: CourseProgress): CourseProgress {
	const lessons: Record<string, number> = { ...local.lessons };
	for (const [lessonId, score] of Object.entries(remote.lessons)) {
		const current = lessons[lessonId];
		if (current === undefined || score > current) {
			lessons[lessonId] = score;
		}
	}
	return {
		lessons,
		claimedSections: [...new Set([...local.claimedSections, ...remote.claimedSections])],
	};
}

/** Danh sách bài theo đúng thứ tự học (section → unit → bài). */
export function flattenLessons(index: CourseIndex): CourseLesson[] {
	const lessons: CourseLesson[] = [];
	for (const section of index.sections) {
		for (const unit of section.units) {
			lessons.push(...unit.lessons);
		}
	}
	return lessons;
}

export function isLessonCompleted(progress: CourseProgress, lessonId: string): boolean {
	const score = progress.lessons[lessonId];
	return typeof score === "number" && Number.isFinite(score) && score >= 60;
}

/**
 * Mở theo từng chặng (unit) như EWA: chặng đầu của mỗi section luôn mở, chặng sau mở khi
 * chặng trước đã học xong toàn bộ. Các bài trong một chặng đã mở thì học tự do.
 */
export function isUnitUnlocked(
	index: CourseIndex,
	progress: CourseProgress,
	unitId: string,
): boolean {
	for (const section of index.sections) {
		const position = section.units.findIndex((unit) => unit.id === unitId);
		if (position === -1) continue;
		if (position === 0) return true;
		const previous = section.units[position - 1];
		if (!previous) return true;
		return previous.lessons.every((lesson) => isLessonCompleted(progress, lesson.id));
	}
	return true;
}

export function isLessonUnlocked(
	index: CourseIndex,
	progress: CourseProgress,
	lessonId: string,
): boolean {
	for (const section of index.sections) {
		for (const unit of section.units) {
			if (!unit.lessons.some((lesson) => lesson.id === lessonId)) continue;
			return isUnitUnlocked(index, progress, unit.id);
		}
	}
	return true;
}

/**
 * Bài kế tiếp nên học: ưu tiên bài chưa xong đầu tiên ở cấp độ đang chọn (`preferredCefr`),
 * hết cấp đó mới rơi về tìm từ đầu lộ trình.
 */
export function nextLesson(
	index: CourseIndex,
	progress: CourseProgress,
	preferredCefr?: CefrLevel,
): { section: CourseSection; unit: CourseUnit; lesson: CourseLesson } | null {
	if (preferredCefr) {
		for (const section of index.sections) {
			if (section.cefr !== preferredCefr) continue;
			for (const unit of section.units) {
				for (const lesson of unit.lessons) {
					if (!isLessonCompleted(progress, lesson.id)) {
						return { section, unit, lesson };
					}
				}
			}
		}
	}
	for (const section of index.sections) {
		for (const unit of section.units) {
			for (const lesson of unit.lessons) {
				if (!isLessonCompleted(progress, lesson.id)) {
					return { section, unit, lesson };
				}
			}
		}
	}
	return null;
}

interface SectionStats {
	total: number;
	completed: number;
	percent: number;
}

/** Số sao như EWA: chỉ tính khi đã qua bài, điểm càng cao càng nhiều sao. */
export function lessonStars(score: number | undefined): number {
	if (score === undefined) return 0;
	if (score >= 95) return 3;
	if (score >= 80) return 2;
	if (score >= 60) return 1;
	return 0;
}

export function unitStats(unit: CourseUnit, progress: CourseProgress): SectionStats {
	const completed = unit.lessons.filter((lesson) => isLessonCompleted(progress, lesson.id)).length;
	return {
		total: unit.lessons.length,
		completed,
		percent: percentOf(completed, unit.lessons.length),
	};
}

/** Phần trăm một chữ số thập phân: 1/1608 bài vẫn hiện 0,1% thay vì 0%. */
function percentOf(completed: number, total: number): number {
	if (total === 0) return 0;
	return Math.round((completed / total) * 1000) / 10;
}

export function sectionStats(section: CourseSection, progress: CourseProgress): SectionStats {
	const lessons = section.units.flatMap((unit) => unit.lessons);
	const completed = lessons.filter((lesson) => isLessonCompleted(progress, lesson.id)).length;
	const total = lessons.length;
	return { total, completed, percent: percentOf(completed, total) };
}

export function courseStats(index: CourseIndex, progress: CourseProgress): SectionStats {
	const lessons = flattenLessons(index);
	const completed = lessons.filter((lesson) => isLessonCompleted(progress, lesson.id)).length;
	const total = lessons.length;
	return { total, completed, percent: percentOf(completed, total) };
}

interface LessonReward {
	xp: number;
	coins: number;
}

/** Thưởng theo điểm: đạt 60% mới tính hoàn thành; trên 90% thêm XP. */
export function lessonReward(score: number): LessonReward {
	if (score < 60) {
		return { xp: 0, coins: 0 };
	}
	const perfect = score >= 90;
	return { xp: perfect ? 15 : 10, coins: perfect ? 3 : 2 };
}

interface LessonCompletionOutcome {
	progress: CourseProgress;
	reward: LessonReward;
	sectionReward: { xp: number; coins: number; title: string } | null;
}

/**
 * Ghi nhận kết quả một bài: chỉ nâng điểm (không hạ), và thưởng section một lần
 * khi toàn bộ bài trong section đã hoàn thành.
 */
export function completeCourseLesson(
	index: CourseIndex,
	progress: CourseProgress,
	lessonId: string,
	score: number,
): LessonCompletionOutcome {
	const clamped = Math.max(0, Math.min(100, Math.round(score)));
	const passed = clamped >= 60;
	if (!passed) {
		return { progress, reward: { xp: 0, coins: 0 }, sectionReward: null };
	}

	const previousBest = progress.lessons[lessonId];
	const lessons = {
		...progress.lessons,
		[lessonId]: Math.max(previousBest ?? 0, clamped),
	};
	const nextProgress: CourseProgress = { ...progress, lessons };
	// Tránh farm XP/coin vô hạn khi làm lại bài đã qua: lần đầu nhận đủ, làm lại chỉ cộng phần chênh
	// khi nâng điểm từ mức <90% lên >=90%.
	const baseReward = lessonReward(clamped);
	const prevReward = previousBest !== undefined ? lessonReward(previousBest) : { xp: 0, coins: 0 };
	const reward: LessonReward = {
		xp: Math.max(0, baseReward.xp - prevReward.xp),
		coins: Math.max(0, baseReward.coins - prevReward.coins),
	};

	const section = index.sections.find((item) =>
		item.units.some((unit) => unit.lessons.some((lesson) => lesson.id === lessonId)),
	);
	if (!section) {
		return { progress: nextProgress, reward, sectionReward: null };
	}
	const stats = sectionStats(section, nextProgress);
	const alreadyClaimed = nextProgress.claimedSections.includes(section.id);
	if (stats.completed < stats.total || alreadyClaimed) {
		return { progress: nextProgress, reward, sectionReward: null };
	}

	return {
		progress: {
			...nextProgress,
			claimedSections: [...nextProgress.claimedSections, section.id],
		},
		reward,
		sectionReward: { xp: 50, coins: 20, title: section.title },
	};
}

/** Tab cấp độ mặc định theo trình độ người dùng chọn lúc onboarding. */
export function courseCefrForUser(level: CefrLevel): CefrLevel {
	return level === "C1" ? "B2" : level;
}
