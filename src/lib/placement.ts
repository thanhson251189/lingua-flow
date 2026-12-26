import { PLACEMENT_BANK, PLACEMENT_BANK_VERSION } from "../data/placementBank";
import {
	PLACEMENT_LEVELS,
	PLACEMENT_SKILLS,
	type PlacementLevel,
	type PlacementQuestion,
	type PlacementSkill,
} from "../types/placement";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

export {
	PLACEMENT_BANK,
	PLACEMENT_BANK_VERSION,
	PLACEMENT_LEVELS,
	PLACEMENT_SKILLS,
	type PlacementLevel,
	type PlacementQuestion,
	type PlacementSkill,
};

export const PLACEMENT_MAX_QUESTIONS = 15;
export const PLACEMENT_START_LEVEL: PlacementLevel = "A2";
/** Hai câu cùng đúng (hoặc cùng sai) liên tiếp thì đổi cấp một bậc. */
export const PLACEMENT_STREAK_TO_MOVE = 2;
/** Một cấp chỉ được chấm khi có tối thiểu số câu trả lời này. */
export const PLACEMENT_MIN_LEVEL_ANSWERS = 2;
/** Tỉ lệ đúng tối thiểu để một cấp đạt (60%). */
export const PLACEMENT_PASS_RATIO = 0.6;

export interface PlacementAnswer {
	readonly questionId: string;
	readonly level: PlacementLevel;
	readonly skill: PlacementSkill;
	/** null là người học bấm "Không biết". */
	readonly selected: string | null;
	readonly correct: boolean;
	/** Đúng khi selected === null; vẫn tính là sai để điều hướng và chấm điểm. */
	readonly dontKnow: boolean;
}

export interface PlacementSession {
	readonly currentLevel: PlacementLevel;
	readonly askedIds: readonly string[];
	readonly answers: readonly PlacementAnswer[];
	/** Số câu đúng liên tiếp; về 0 sau khi đổi cấp hoặc khi gặp câu không đúng. */
	readonly correctStreak: number;
	/** Số câu sai liên tiếp; về 0 sau khi đổi cấp hoặc khi gặp câu đúng. */
	readonly wrongStreak: number;
	/** true khi đã trả lời đủ 15 câu hoặc không còn câu chưa hỏi trong ngân hàng. */
	readonly done: boolean;
}

export interface PickPlacementQuestionOptions {
	/** Ngân hàng thay thế (chủ yếu cho test); mặc định là PLACEMENT_BANK. */
	readonly bank?: readonly PlacementQuestion[];
	/** Hàm ngẫu nhiên trả về số trong [0, 1). Bỏ trống để thứ tự tất định theo ngân hàng. */
	readonly random?: () => number;
}

export interface AnswerPlacementQuestionOptions {
	/** Ngân hàng dùng để biết khi nào đã hết câu; mặc định là PLACEMENT_BANK. */
	readonly bank?: readonly PlacementQuestion[];
}

export interface PlacementLevelStat {
	readonly answered: number;
	readonly correct: number;
	/** 0..1; bằng 0 khi chưa có câu nào ở cấp này. */
	readonly accuracy: number;
}

export interface PlacementResult {
	/** Cấp CEFR ước lượng: cấp cao nhất có ≥2 câu và ≥60% đúng; không đủ dữ liệu thì A1. */
	readonly level: PlacementLevel;
	/** Tỉ lệ đúng trên toàn bộ câu đã trả lời (0..1). */
	readonly score: number;
	readonly answered: number;
	readonly correct: number;
	readonly dontKnow: number;
	/** Tỉ lệ đúng theo từng kỹ năng (0..1), bằng 0 nếu kỹ năng chưa có câu nào. */
	readonly skillProfile: Record<PlacementSkill, number>;
	/** Kỹ năng đã có câu trả lời nhưng đúng dưới 60%, theo thứ tự PLACEMENT_SKILLS. */
	readonly weakSkills: readonly PlacementSkill[];
	/** Có ít nhất một cấp đủ điều kiện số câu để chấm hay không. */
	readonly hasEnoughData: boolean;
	readonly levelStats: Record<PlacementLevel, PlacementLevelStat>;
	readonly bankVersion: string;
}

function clampLevelIndex(index: number): number {
	return Math.min(PLACEMENT_LEVELS.length - 1, Math.max(0, index));
}

function shiftedLevel(level: PlacementLevel, delta: 1 | -1): PlacementLevel {
	const next = PLACEMENT_LEVELS[clampLevelIndex(PLACEMENT_LEVELS.indexOf(level) + delta)];
	return next ?? level;
}

function pickOne<T>(items: readonly T[], random: (() => number) | undefined): T {
	const first = items[0];
	if (first === undefined) {
		throw new Error("Không có ứng viên để chọn.");
	}
	if (!random || items.length === 1) {
		return first;
	}
	const value = random();
	if (!Number.isFinite(value) || value < 0 || value >= 1) {
		throw new RangeError("random() phải trả về số trong khoảng [0, 1).");
	}
	return items[Math.min(items.length - 1, Math.floor(value * items.length))] ?? first;
}

/** Cấp gần currentLevel nhất còn câu chưa hỏi; cùng khoảng cách thì ưu tiên cấp thấp hơn. */
function nearestAvailableLevel(
	currentLevel: PlacementLevel,
	unused: readonly PlacementQuestion[],
): PlacementLevel {
	const currentIndex = PLACEMENT_LEVELS.indexOf(currentLevel);
	let chosen = currentLevel;
	let smallestDistance = Number.POSITIVE_INFINITY;
	for (const [index, level] of PLACEMENT_LEVELS.entries()) {
		if (!unused.some((question) => question.level === level)) {
			continue;
		}
		const distance = Math.abs(index - currentIndex);
		if (distance < smallestDistance) {
			smallestDistance = distance;
			chosen = level;
		}
	}
	return chosen;
}

function countSkills(answers: readonly PlacementAnswer[]): Record<PlacementSkill, number> {
	const counts: Record<PlacementSkill, number> = { vocabulary: 0, grammar: 0, reading: 0 };
	for (const answer of answers) {
		counts[answer.skill] += 1;
	}
	return counts;
}

/** Tạo phiên mới: bắt đầu ở A2, chưa hỏi câu nào. */
export function createPlacementSession(): PlacementSession {
	return {
		currentLevel: PLACEMENT_START_LEVEL,
		askedIds: [],
		answers: [],
		correctStreak: 0,
		wrongStreak: 0,
		done: false,
	};
}

/**
 * Chọn câu chưa hỏi ở cấp hiện tại, ưu tiên kỹ năng đang có ít câu trả lời nhất.
 * Hết câu ở cấp hiện tại thì dùng cấp gần nhất còn câu (cùng khoảng cách thì cấp thấp hơn).
 * Trả về null khi phiên đã xong, đã đủ 15 câu hoặc không còn câu nào chưa hỏi.
 */
export function pickNextPlacementQuestion(
	session: PlacementSession,
	options: PickPlacementQuestionOptions = {},
): PlacementQuestion | null {
	if (
		session.done ||
		session.askedIds.length >= PLACEMENT_MAX_QUESTIONS ||
		session.answers.length >= PLACEMENT_MAX_QUESTIONS
	) {
		return null;
	}

	const bank = options.bank ?? PLACEMENT_BANK;
	const asked = new Set(session.askedIds);
	const unused = bank.filter((question) => !asked.has(question.id));
	if (unused.length === 0) {
		return null;
	}

	const level = nearestAvailableLevel(session.currentLevel, unused);
	const atLevel = unused.filter((question) => question.level === level);
	const skillCounts = countSkills(session.answers);
	const availableSkills = PLACEMENT_SKILLS.filter((skill) =>
		atLevel.some((question) => question.skill === skill),
	);
	const fewest = Math.min(...availableSkills.map((skill) => skillCounts[skill]));
	const balancedSkills = availableSkills.filter((skill) => skillCounts[skill] === fewest);
	const skill = pickOne(balancedSkills, options.random);
	const pool = atLevel.filter((question) => question.skill === skill);
	return pickOne(pool, options.random);
}

/**
 * Ghi nhận câu trả lời và trả về phiên mới (không sửa session/question đầu vào).
 * selected = null nghĩa là "Không biết": tính như sai để cập nhật chuỗi và hạ cấp.
 * Ném lỗi nếu phiên đã xong, câu đã được trả lời, hoặc lựa chọn không có trong options.
 */
export function answerPlacementQuestion(
	session: PlacementSession,
	question: PlacementQuestion,
	selected: string | null,
	options: AnswerPlacementQuestionOptions = {},
): PlacementSession {
	if (
		session.done ||
		session.answers.length >= PLACEMENT_MAX_QUESTIONS ||
		session.askedIds.length >= PLACEMENT_MAX_QUESTIONS
	) {
		throw new Error("Phiên kiểm tra đã kết thúc.");
	}
	if (session.askedIds.includes(question.id)) {
		throw new Error("Câu hỏi này đã được trả lời trong phiên.");
	}
	if (selected !== null && !question.options.includes(selected)) {
		throw new Error("Lựa chọn không nằm trong các đáp án của câu hỏi.");
	}
	if (!question.options.includes(question.answer)) {
		throw new Error("Câu hỏi không hợp lệ: đáp án không khớp lựa chọn nào.");
	}

	const correct = selected !== null && selected === question.answer;
	let correctStreak = correct ? session.correctStreak + 1 : 0;
	let wrongStreak = correct ? 0 : session.wrongStreak + 1;
	let currentLevel = session.currentLevel;
	if (correctStreak >= PLACEMENT_STREAK_TO_MOVE) {
		currentLevel = shiftedLevel(currentLevel, 1);
		correctStreak = 0;
		wrongStreak = 0;
	} else if (wrongStreak >= PLACEMENT_STREAK_TO_MOVE) {
		currentLevel = shiftedLevel(currentLevel, -1);
		correctStreak = 0;
		wrongStreak = 0;
	}

	const answer: PlacementAnswer = {
		questionId: question.id,
		level: question.level,
		skill: question.skill,
		selected,
		correct,
		dontKnow: selected === null,
	};
	const answers = [...session.answers, answer];
	const askedIds = [...session.askedIds, question.id];
	const bank = options.bank ?? PLACEMENT_BANK;
	const asked = new Set(askedIds);
	const bankExhausted = !bank.some((item) => !asked.has(item.id));

	return {
		...session,
		currentLevel,
		askedIds,
		answers,
		correctStreak,
		wrongStreak,
		done: answers.length >= PLACEMENT_MAX_QUESTIONS || bankExhausted,
	};
}

/**
 * Chấm tất định từ danh sách câu trả lời.
 * Cấp = cấp cao nhất có ít nhất 2 câu và tỉ lệ đúng ≥ 60%; không cấp nào đạt thì A1.
 */
export function evaluatePlacement(answers: readonly PlacementAnswer[]): PlacementResult {
	const levelStats: Record<
		PlacementLevel,
		{ answered: number; correct: number; accuracy: number }
	> = {
		A1: { answered: 0, correct: 0, accuracy: 0 },
		A2: { answered: 0, correct: 0, accuracy: 0 },
		B1: { answered: 0, correct: 0, accuracy: 0 },
		B2: { answered: 0, correct: 0, accuracy: 0 },
	};
	const skillCorrect: Record<PlacementSkill, number> = { vocabulary: 0, grammar: 0, reading: 0 };
	const skillAnswered: Record<PlacementSkill, number> = { vocabulary: 0, grammar: 0, reading: 0 };
	let correct = 0;
	let dontKnow = 0;

	for (const answer of answers) {
		const levelStat = levelStats[answer.level];
		levelStat.answered += 1;
		if (answer.correct) {
			levelStat.correct += 1;
			correct += 1;
			skillCorrect[answer.skill] += 1;
		}
		skillAnswered[answer.skill] += 1;
		if (answer.selected === null) {
			dontKnow += 1;
		}
	}

	for (const level of PLACEMENT_LEVELS) {
		const stat = levelStats[level];
		stat.accuracy = stat.answered === 0 ? 0 : stat.correct / stat.answered;
	}

	let level: PlacementLevel = "A1";
	const descendingLevels = [...PLACEMENT_LEVELS].reverse();
	for (const candidate of descendingLevels) {
		const stat = levelStats[candidate];
		if (stat.answered >= PLACEMENT_MIN_LEVEL_ANSWERS && stat.accuracy >= PLACEMENT_PASS_RATIO) {
			level = candidate;
			break;
		}
	}
	const hasEnoughData = PLACEMENT_LEVELS.some(
		(candidate) => levelStats[candidate].answered >= PLACEMENT_MIN_LEVEL_ANSWERS,
	);

	const skillProfile: Record<PlacementSkill, number> = { vocabulary: 0, grammar: 0, reading: 0 };
	for (const skill of PLACEMENT_SKILLS) {
		skillProfile[skill] =
			skillAnswered[skill] === 0 ? 0 : skillCorrect[skill] / skillAnswered[skill];
	}
	const weakSkills = PLACEMENT_SKILLS.filter(
		(skill) => skillAnswered[skill] > 0 && skillProfile[skill] < PLACEMENT_PASS_RATIO,
	);

	return {
		level,
		score: answers.length === 0 ? 0 : correct / answers.length,
		answered: answers.length,
		correct,
		dontKnow,
		skillProfile,
		weakSkills,
		hasEnoughData,
		levelStats,
		bankVersion: PLACEMENT_BANK_VERSION,
	};
}

export interface PlacementRecord {
	level: PlacementLevel;
	score: number;
	skillProfile: Record<PlacementSkill, number>;
	completedAt: string;
	bankVersion: string;
}

const VALID_PLACEMENT_LEVELS = new Set<string>(PLACEMENT_LEVELS);

export function loadPlacementRecord(): PlacementRecord | null {
	const parsed = readJson<unknown>(STORAGE_KEYS.placement, null);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	const record = parsed as Record<string, unknown>;
	const level = record.level;
	const profile = record.skillProfile;
	if (typeof level !== "string" || !VALID_PLACEMENT_LEVELS.has(level)) return null;
	if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;
	const skills = profile as Record<string, unknown>;
	const pick = (key: PlacementSkill): number => {
		const value = Number(skills[key]);
		return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
	};
	return {
		level: level as PlacementLevel,
		score: Number.isFinite(Number(record.score))
			? Math.max(0, Math.min(1, Number(record.score)))
			: 0,
		skillProfile: {
			vocabulary: pick("vocabulary"),
			grammar: pick("grammar"),
			reading: pick("reading"),
		},
		completedAt:
			typeof record.completedAt === "string" && Number.isFinite(Date.parse(record.completedAt))
				? record.completedAt
				: new Date(0).toISOString(),
		bankVersion: typeof record.bankVersion === "string" ? record.bankVersion : "",
	};
}

export function savePlacementRecord(
	result: PlacementResult,
	now: Date = new Date(),
): PlacementRecord {
	const record: PlacementRecord = {
		level: result.level,
		score: result.score,
		skillProfile: result.skillProfile,
		completedAt: now.toISOString(),
		bankVersion: result.bankVersion,
	};
	writeJson(STORAGE_KEYS.placement, record);
	return record;
}
