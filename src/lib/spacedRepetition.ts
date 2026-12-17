import type { SavedWord } from "../types/models";

export {
	getWordRetrievability,
	isMasteredWord,
	MASTERED_STABILITY_DAYS,
	previewSrsGrades,
	type ReviewMeta,
	reviewWordWithFsrs,
	SRS_GRADE_LABELS,
	SRS_GRADES,
	type SrsGrade,
	type SrsGradePreview,
	type SrsReviewOutcome,
	setWordMastered,
} from "./fsrs";

import { reviewWordWithFsrs } from "./fsrs";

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

/**
 * Đếm toàn bộ từ đã đến hạn (không lọc mastery, không cắt 20).
 * Từng "thuộc" (stability ≥ 21 ngày) vẫn quay lại khi đến due — sửa lỗi cũ.
 */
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

/**
 * Tương thích API cũ cho nơi còn dùng boolean nhớ/quên.
 * Code mới nên gọi reviewWordWithFsrs với 4 mức Again/Hard/Good/Easy.
 */
export function reviewWord(
	word: SavedWord,
	remembered: boolean,
	now: Date = new Date(),
): SavedWord {
	return reviewWordWithFsrs(word, remembered ? 3 : 1, now).word;
}
