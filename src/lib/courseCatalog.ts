/**
 * Tải và chuẩn hóa dữ liệu lộ trình khóa học EWA (`catalog/appewa/learning/`):
 * danh mục section/unit/bài, 10 dạng bài tập (`judge`/`write` tải gộp từ file bổ sung),
 * và 66 bài luyện AI cuối chặng. Phần tiến độ/thưởng nằm ở `courseProgress.ts`.
 */

import type { CefrLevel } from "../types/models";
import { createCachedLoader, fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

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

export interface CourseUnit {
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

export interface JudgeExercise extends ExerciseBase {
	kind: "judge";
	statement: RichText;
	translation: RichText;
	isCorrect: boolean;
	passageTitle: string;
	passageContent: string;
	bookId?: string | null;
	image?: string | null;
}

export interface WriteExercise extends ExerciseBase {
	kind: "write";
	prompt: RichText;
	answer: string;
	translation: RichText;
	accepted: string[];
	image?: string | null;
}

export type CourseExercise =
	| ExplainExercise
	| WordCardExercise
	| PassageExercise
	| PickExercise
	| BuildExercise
	| SpellExercise
	| SpeakExercise
	| DialogExercise
	| JudgeExercise
	| WriteExercise;

export interface CourseAiLesson {
	id: string;
	sectionId: string;
	sectionTitle: string;
	cefr: CefrLevel;
	levelLabel: string;
	unitId: string;
	unitTitle: string;
	title: string;
	description: string;
	dialogueTasks: Array<{ id: string | null; task: string }>;
	estimatedChatDuration: number;
	image: string | null;
	avatar: string | null;
}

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

const MAX_LESSON_CACHE = 4;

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
export const fetchCourseIndex: () => Promise<CourseIndex | null> = createCachedLoader(async () => {
	const file = await fetchCatalogFile("learning/index.json.gz");
	if (!file) {
		return null;
	}
	try {
		const data: unknown = JSON.parse(await readMaybeGzipText(file.response));
		if (!isCourseIndex(data)) {
			throw new Error("danh mục khóa học sai định dạng");
		}
		return data;
	} catch (error) {
		console.warn("Không đọc được danh mục khóa học:", error);
		return null;
	}
});

/** Chuẩn hóa câu tiếng Anh để so khớp bài viết (`write`): bỏ hoa/thường, dấu câu thừa và nháy cong. */
export function normalizeWriteAnswer(value: string): string {
	return value
		.replaceAll("’", "'")
		.replaceAll("“", '"')
		.replaceAll("”", '"')
		.toLowerCase()
		.replace(/^[\s.,!?;:"'()]+|[\s.,!?;:"'()]+$/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/** Chấm câu trả lời dạng `write`: khớp câu chính hoặc bất kỳ biến thể nào trong `accepted`. */
export function evaluateWriteAnswer(
	input: string,
	expected: string,
	accepted: readonly string[] = [],
): boolean {
	const actual = normalizeWriteAnswer(input);
	if (!actual) return false;
	const candidates = [expected, ...accepted].map(normalizeWriteAnswer).filter(Boolean);
	return candidates.includes(actual);
}

function normalizeExtraExercise(raw: unknown): JudgeExercise | WriteExercise | null {
	if (!raw || typeof raw !== "object") return null;
	const item = raw as Record<string, unknown>;
	if (item.kind === "judge" && typeof item.statement === "string" && item.statement.trim()) {
		return {
			kind: "judge",
			statement: item.statement,
			translation: typeof item.translation === "string" ? item.translation : "",
			isCorrect: Boolean(item.isCorrect),
			passageTitle: typeof item.passageTitle === "string" ? item.passageTitle : "",
			passageContent: typeof item.passageContent === "string" ? item.passageContent : "",
			bookId: typeof item.bookId === "string" ? item.bookId : null,
			audio: typeof item.audio === "string" ? item.audio : null,
			image: typeof item.image === "string" ? item.image : null,
		};
	}
	if (item.kind === "write" && typeof item.answer === "string" && item.answer.trim()) {
		const rawOriginal =
			item.rawOriginal && typeof item.rawOriginal === "object"
				? (item.rawOriginal as { answer?: { accepted?: unknown } })
				: null;
		const rawAccepted = Array.isArray(item.accepted)
			? item.accepted
			: Array.isArray(rawOriginal?.answer?.accepted)
				? rawOriginal.answer.accepted
				: [];
		const accepted = rawAccepted.filter(
			(value): value is string => typeof value === "string" && value.trim().length > 0,
		);
		return {
			kind: "write",
			prompt: typeof item.prompt === "string" ? item.prompt : "",
			answer: item.answer,
			translation: typeof item.translation === "string" ? item.translation : "",
			accepted,
			audio: typeof item.audio === "string" ? item.audio : null,
			video: typeof item.video === "string" ? item.video : null,
			thumb: typeof item.thumb === "string" ? item.thumb : null,
			image: typeof item.image === "string" ? item.image : null,
		};
	}
	return null;
}

const loadExtraExercisesNullable = createCachedLoader<Map<
	string,
	Array<JudgeExercise | WriteExercise>
> | null>(async () => {
	const file = await fetchCatalogFile("learning/extra-exercises.json.gz");
	if (!file) return null;
	try {
		const data = JSON.parse(await readMaybeGzipText(file.response)) as {
			lessons?: Array<{ lessonId?: unknown; exercises?: unknown }>;
		};
		const map = new Map<string, Array<JudgeExercise | WriteExercise>>();
		for (const entry of Array.isArray(data?.lessons) ? data.lessons : []) {
			if (typeof entry.lessonId !== "string" || !Array.isArray(entry.exercises)) continue;
			const parsed = entry.exercises
				.map(normalizeExtraExercise)
				.filter((item): item is JudgeExercise | WriteExercise => item !== null);
			if (parsed.length > 0) map.set(entry.lessonId, parsed);
		}
		return map;
	} catch (error) {
		console.warn("Không đọc được bài tập bổ sung (judge/write):", error);
		return null;
	}
});

/** Tải 374 bài tập bổ sung (`judge` và `write`) theo `lessonId`; lỗi mạng trả Map rỗng (không cache lỗi). */
export async function fetchExtraExercisesMap(): Promise<
	Map<string, Array<JudgeExercise | WriteExercise>>
> {
	return (await loadExtraExercisesNullable()) ?? new Map();
}

const loadAiLessonsNullable = createCachedLoader<CourseAiLesson[] | null>(async () => {
	const file = await fetchCatalogFile("learning/ai-lessons.json.gz");
	if (!file) return null;
	try {
		const data = JSON.parse(await readMaybeGzipText(file.response)) as {
			lessons?: unknown;
		};
		if (!Array.isArray(data?.lessons)) return null;
		return data.lessons.filter(
			(item): item is CourseAiLesson =>
				Boolean(item) &&
				typeof item === "object" &&
				typeof (item as CourseAiLesson).id === "string" &&
				typeof (item as CourseAiLesson).title === "string",
		);
	} catch (error) {
		console.warn("Không đọc được danh sách bài AI lộ trình:", error);
		return null;
	}
});

/** Tải 66 bài `"Luyện tập với AI"` gắn với các chặng trong lộ trình. */
export async function fetchAiLessons(): Promise<CourseAiLesson[]> {
	return (await loadAiLessonsNullable()) ?? [];
}

/** Tải nội dung 1 bài học; tự gộp thêm bài tập `judge`/`write` (nếu có) trước khi lưu cache RAM. */
export async function loadCourseLesson(lessonId: string): Promise<CourseLessonContent | null> {
	const cached = lessonCache.get(lessonId);
	if (cached) {
		return cached;
	}
	const [file, extrasMap] = await Promise.all([
		fetchCatalogFile(`learning/lessons/${lessonId}.json.gz`),
		fetchExtraExercisesMap(),
	]);
	if (!file) {
		return null;
	}
	try {
		const data: unknown = JSON.parse(await readMaybeGzipText(file.response));
		if (!isLessonContent(data)) {
			throw new Error("bài học sai định dạng");
		}
		const extras = extrasMap.get(lessonId) ?? [];
		const merged: CourseLessonContent =
			extras.length > 0 ? { ...data, exercises: [...data.exercises, ...extras] } : data;
		lessonCache.set(lessonId, merged);
		if (lessonCache.size > MAX_LESSON_CACHE) {
			const oldest = lessonCache.keys().next().value;
			if (oldest !== undefined) {
				lessonCache.delete(oldest);
			}
		}
		return merged;
	} catch (error) {
		console.warn(`Không đọc được bài học ${lessonId}:`, error);
		return null;
	}
}
