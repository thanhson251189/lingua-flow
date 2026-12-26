import { type Card, createEmptyCard, fsrs, type Grade, Rating, State } from "ts-fsrs";
import type {
	ReviewMode,
	SavedWord,
	SrsCardState,
	SrsStateValue,
	WordReviewLog,
} from "../types/models";

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Thẻ Review có stability ≥ 21 ngày được coi là "đã thuộc" (word-atlas dùng cùng ngưỡng). */
export const MASTERED_STABILITY_DAYS = 21;
export const FSRS_MAX_INTERVAL = 180;

/** 1 Again (quên) · 2 Hard · 3 Good · 4 Easy — trùng giá trị Rating của ts-fsrs. */
export type SrsGrade = 1 | 2 | 3 | 4;
export const SRS_GRADES: readonly SrsGrade[] = [1, 2, 3, 4];

export const SRS_GRADE_LABELS: Record<SrsGrade, string> = {
	1: "Quên",
	2: "Khó",
	3: "Được",
	4: "Dễ",
};

function createFsrsScheduler(weights?: readonly number[] | null) {
	return fsrs({
		request_retention: 0.9,
		maximum_interval: FSRS_MAX_INTERVAL,
		enable_fuzz: false,
		enable_short_term: false,
		learning_steps: [],
		relearning_steps: [],
		...(weights ? { w: [...weights] } : {}),
	});
}

let activeWeightsKey = "";
let scheduler = createFsrsScheduler();

/**
 * Áp dụng trọng số FSRS-6 cá nhân hoá cho các lần chấm/preview tiếp theo.
 * Chỉ nhận đúng 21 số hữu hạn không âm; dữ liệu hỏng/rỗng quay về mặc định.
 */
export function setActiveFsrsWeights(weights?: readonly number[] | null): void {
	const valid =
		Array.isArray(weights) &&
		weights.length === 21 &&
		weights.every((value) => typeof value === "number" && Number.isFinite(value) && value >= 0);
	const nextKey = valid ? weights.join(",") : "";
	if (nextKey === activeWeightsKey) return;
	activeWeightsKey = nextKey;
	scheduler = createFsrsScheduler(valid ? weights : null);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function finiteOr(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function isoOrUndefined(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	return Number.isNaN(new Date(value).getTime()) ? undefined : value;
}

/** Đọc/kiểm tra trạng thái FSRS từ localStorage hoặc Supabase; trả null nếu hỏng. */
export function normalizeSrsCardState(raw: unknown): SrsCardState | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const due = isoOrUndefined(record.due);
	const stateNumber = Number(record.state);
	if (!due || !Number.isInteger(stateNumber) || stateNumber < 0 || stateNumber > 3) return null;
	const stability = Number(record.stability);
	const difficulty = Number(record.difficulty);
	const elapsedDays = Number(record.elapsedDays);
	const scheduledDays = Number(record.scheduledDays);
	const learningSteps = Number(record.learningSteps ?? 0);
	const reps = Number(record.reps ?? 0);
	const lapses = Number(record.lapses ?? 0);
	if (
		!Number.isFinite(stability) ||
		stability < 0 ||
		!Number.isFinite(difficulty) ||
		difficulty < 0 ||
		difficulty > 10 ||
		!Number.isFinite(elapsedDays) ||
		elapsedDays < 0 ||
		!Number.isFinite(scheduledDays) ||
		scheduledDays < 0 ||
		!Number.isFinite(learningSteps) ||
		learningSteps < 0 ||
		!Number.isFinite(reps) ||
		reps < 0 ||
		!Number.isFinite(lapses) ||
		lapses < 0
	) {
		return null;
	}
	const lastReview = isoOrUndefined(record.lastReview);
	return {
		due,
		stability,
		difficulty,
		elapsedDays,
		scheduledDays,
		learningSteps,
		reps,
		lapses,
		state: stateNumber as SrsStateValue,
		...(lastReview ? { lastReview } : {}),
	};
}

export function toFsrsCard(state: SrsCardState): Card {
	return {
		due: new Date(state.due),
		stability: state.stability,
		difficulty: state.difficulty,
		elapsed_days: state.elapsedDays,
		scheduled_days: state.scheduledDays,
		learning_steps: state.learningSteps,
		reps: state.reps,
		lapses: state.lapses,
		state: state.state as State,
		...(state.lastReview ? { last_review: new Date(state.lastReview) } : {}),
	};
}

export function fromFsrsCard(card: Card): SrsCardState {
	return {
		due: card.due.toISOString(),
		stability: card.stability,
		difficulty: card.difficulty,
		elapsedDays: card.elapsed_days,
		scheduledDays: card.scheduled_days,
		learningSteps: card.learning_steps,
		reps: card.reps,
		lapses: card.lapses,
		state: card.state as SrsStateValue,
		...(card.last_review ? { lastReview: card.last_review.toISOString() } : {}),
	};
}

/** Suy các field SM-2 cũ từ thẻ FSRS để UI/Supabase cũ vẫn đọc được. */
export function legacyFieldsFromCard(
	card: Card,
): Pick<SavedWord, "masteryLevel" | "nextReviewAt" | "intervalDays" | "easeFactor"> {
	const mastered = card.state === State.Review && card.stability >= MASTERED_STABILITY_DAYS;
	const difficulty = clamp(card.difficulty, 1, 10);
	return {
		nextReviewAt: card.due.toISOString(),
		intervalDays: Math.max(1, Math.round(card.scheduled_days)),
		masteryLevel: card.state === State.New ? 0 : mastered ? 3 : card.state === State.Review ? 2 : 1,
		easeFactor: clamp(1.3 + ((10 - difficulty) / 9) * 1.7, 1.3, 3),
	};
}

/**
 * Migration SM-2 → FSRS cho từ cũ: mastery 0 → New; mastery 1..3 → Review.
 * stability = intervalDays; difficulty suy từ ease; giữ nguyên nextReviewAt làm due.
 * Từ đã "thuộc" (mastery 3) được nâng stability lên 21 để không mất trạng thái đã thuộc.
 */
export function srsStateFromLegacyWord(word: SavedWord, now: Date): SrsCardState {
	const interval = Math.max(1, Math.round(finiteOr(word.intervalDays, 1)));
	const ease = clamp(finiteOr(word.easeFactor, 2.5), 1.3, 3);
	const dueDate = new Date(word.nextReviewAt);
	const dueMs = Number.isNaN(dueDate.getTime()) ? now.getTime() : dueDate.getTime();
	const mastery = clamp(Math.floor(finiteOr(word.masteryLevel, 0)), 0, 3);
	if (mastery === 0) {
		const card = createEmptyCard(new Date(dueMs));
		return fromFsrsCard(card);
	}
	const lastReviewMs = dueMs - interval * DAY_MS;
	const elapsedDays = Math.max(0, Math.floor((now.getTime() - lastReviewMs) / DAY_MS));
	const difficulty = clamp(10 - ((ease - 1.3) / 1.7) * 9, 1, 10);
	const stability = mastery >= 3 ? Math.max(interval, MASTERED_STABILITY_DAYS) : interval;
	return {
		due: new Date(dueMs).toISOString(),
		stability,
		difficulty,
		elapsedDays,
		scheduledDays: interval,
		learningSteps: 0,
		reps: mastery,
		lapses: 0,
		state: State.Review as SrsStateValue,
		lastReview: new Date(lastReviewMs).toISOString(),
	};
}

/** Trả bản đã có srs (migrate nếu chưa) — giữ nguyên object nếu đã có. */
export function migrateLegacyWord(word: SavedWord, now: Date): SavedWord {
	if (word.srs) return word;
	return {
		...word,
		srs: srsStateFromLegacyWord(word, now),
		srsSchema: 1,
		srsUpdatedAt: now.toISOString(),
	};
}

/** Lấy thẻ FSRS của từ, kể cả khi dữ liệu cũ chưa được lưu migration. */
export function cardForWord(word: SavedWord, now: Date): Card {
	return toFsrsCard(word.srs ?? srsStateFromLegacyWord(word, now));
}

export function isMasteredWord(word: SavedWord): boolean {
	if (word.srs) {
		return word.srs.state === State.Review && word.srs.stability >= MASTERED_STABILITY_DAYS;
	}
	return word.masteryLevel >= 3;
}

export interface SrsGradePreview {
	grade: SrsGrade;
	due: string;
	intervalDays: number;
	label: string;
}

export function formatSrsInterval(days: number): string {
	if (!Number.isFinite(days) || days <= 0) return "1 ngày";
	if (days < 30) return `${days} ngày`;
	if (days < 365) return `${Math.round(days / 30)} tháng`;
	return `${Math.round(days / 365)} năm`;
}

/** Xem trước 4 lựa chọn chấm thẻ: nhãn khoảng cách lấy đúng từ scheduler (như Anki). */
export function previewSrsGrades(word: SavedWord, now: Date = new Date()): SrsGradePreview[] {
	const preview = scheduler.repeat(cardForWord(word, now), now);
	return SRS_GRADES.map((grade) => {
		const next = preview[grade as Grade].card;
		const intervalDays = Math.max(1, Math.round((next.due.getTime() - now.getTime()) / DAY_MS));
		return {
			grade,
			due: next.due.toISOString(),
			intervalDays,
			label: formatSrsInterval(intervalDays),
		};
	});
}

export interface ReviewMeta {
	mode?: ReviewMode;
	source?: "manual" | "auto";
	durationMs?: number;
}

export interface SrsReviewOutcome {
	word: SavedWord;
	log: WordReviewLog;
}

/** Chấm một thẻ bằng FSRS-6 và tạo bản ghi log đầy đủ trước/sau. */
export function reviewWordWithFsrs(
	word: SavedWord,
	grade: SrsGrade,
	now: Date = new Date(),
	meta: ReviewMeta = {},
): SrsReviewOutcome {
	const before = cardForWord(word, now);
	const result = scheduler.next(before, now, grade as Grade);
	const card = result.card;
	const log: WordReviewLog = {
		id: crypto.randomUUID(),
		wordKey: word.normalizedWord,
		reviewedAt: now.toISOString(),
		rating: grade,
		stateBefore: before.state as SrsStateValue,
		dueBefore: before.due.toISOString(),
		scheduledDaysBefore: before.scheduled_days,
		elapsedDays: result.log.elapsed_days,
		stabilityBefore: before.stability,
		difficultyBefore: before.difficulty,
		stabilityAfter: card.stability,
		difficultyAfter: card.difficulty,
		dueAfter: card.due.toISOString(),
		scheduledDaysAfter: card.scheduled_days,
		...(meta.durationMs !== undefined
			? { durationMs: Math.max(0, Math.round(meta.durationMs)) }
			: {}),
		...(meta.mode ? { mode: meta.mode } : {}),
		source: meta.source ?? "manual",
		early: now.getTime() < before.due.getTime(),
	};
	const updated: SavedWord = {
		...word,
		...legacyFieldsFromCard(card),
		srs: fromFsrsCard(card),
		srsSchema: 1,
		srsUpdatedAt: now.toISOString(),
	};
	return { word: updated, log };
}

/**
 * Đánh dấu/bỏ đánh dấu "đã thuộc" thủ công, không tạo review log.
 * Đánh dấu: state Review, stability ≥ 21, due tối thiểu 21 ngày tới để không hiện trong hàng đợi.
 * Bỏ đánh dấu: hạ stability dưới ngưỡng và đưa due về ngay bây giờ để từ trở lại hàng đợi ôn.
 */
export function setWordMastered(
	word: SavedWord,
	mastered: boolean,
	now: Date = new Date(),
): SavedWord {
	const card = cardForWord(word, now);
	let next: Card = card;
	if (mastered) {
		next = {
			...card,
			state: State.Review,
			stability: Math.max(card.stability, MASTERED_STABILITY_DAYS),
			scheduled_days: Math.max(card.scheduled_days, MASTERED_STABILITY_DAYS),
			last_review: card.last_review ?? now,
		};
		const earliest = now.getTime() + MASTERED_STABILITY_DAYS * DAY_MS;
		if (next.due.getTime() < earliest) next = { ...next, due: new Date(earliest) };
	} else {
		next = {
			...card,
			stability: Math.min(card.stability, MASTERED_STABILITY_DAYS - 1),
			due: new Date(now.getTime()),
			scheduled_days: 0,
		};
	}
	return {
		...word,
		...legacyFieldsFromCard(next),
		srs: fromFsrsCard(next),
		srsSchema: 1,
		srsUpdatedAt: now.toISOString(),
	};
}

/** Độ nhớ ước tính 0..1 cho thẻ Review (null với thẻ New/Learning). */
export function getWordRetrievability(word: SavedWord, now: Date = new Date()): number | null {
	const srs = word.srs;
	if (!srs || srs.state !== State.Review) return null;
	const value = scheduler.get_retrievability(toFsrsCard(srs), now, false);
	return typeof value === "number" && Number.isFinite(value)
		? Math.max(0, Math.min(1, value))
		: null;
}

/** Tiện ích cho UI: nhãn tiếng Việt của trạng thái FSRS (chỉ để hiển thị). */
export function srsStateLabel(state: SrsStateValue): string {
	switch (state) {
		case State.New:
			return "Mới";
		case State.Learning:
			return "Đang học";
		case State.Review:
			return "Đang ôn";
		default:
			return "Ôn lại";
	}
}

/** Thời điểm đến hạn: ưu tiên due của FSRS, fallback nextReviewAt cho dữ liệu chưa migrate. */
function dueTime(word: SavedWord): number {
	const iso = word.srs?.due ?? word.nextReviewAt;
	const time = new Date(iso).getTime();
	return Number.isNaN(time) ? 0 : time;
}

/** Từ đã đến hạn ôn: đến due của FSRS (hoặc nextReviewAt cũ), kể cả từ đã "thuộc". */
export function isDueForReview(word: SavedWord, now: Date = new Date()): boolean {
	return dueTime(word) <= now.getTime();
}

/** Đếm toàn bộ từ đã đến hạn (không lọc mastery, không cắt 20). */
export function countDueWords(words: SavedWord[], now: Date = new Date()): number {
	return words.filter((word) => isDueForReview(word, now)).length;
}

/** Từ đến hạn, cũ nhất trước, tối đa maxItems cho một phiên. */
export function selectDueWords(
	words: SavedWord[],
	maxItems = 20,
	now: Date = new Date(),
): SavedWord[] {
	return words
		.filter((word) => isDueForReview(word, now))
		.sort((a, b) => dueTime(a) - dueTime(b))
		.slice(0, maxItems);
}

/** Tương thích API cũ cho nơi còn dùng boolean nhớ/quên (nhớ → Good, quên → Again). */
export function reviewWord(
	word: SavedWord,
	remembered: boolean,
	now: Date = new Date(),
): SavedWord {
	return reviewWordWithFsrs(word, remembered ? 3 : 1, now).word;
}

export { Rating };
