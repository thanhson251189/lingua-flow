import type { SavedWord } from "../types/models";

const MIN_EASE = 1.3;
const MAX_EASE = 3;
const MAX_INTERVAL_DAYS = 180;

function addDays(date: Date, days: number): Date {
	const next = new Date(date);
	next.setDate(next.getDate() + days);
	return next;
}

/** Từ đã đến hạn ôn (nextReviewAt trong quá khứ hoặc hôm nay). */
export function isDueForReview(word: SavedWord, now: Date = new Date()): boolean {
	const due = new Date(word.nextReviewAt);
	return Number.isNaN(due.getTime()) || due.getTime() <= now.getTime();
}

/** Sắp xếp ưu tiên từ lâu chưa ôn nhất, giới hạn số lượng cho một phiên. */
export function selectDueWords(
	words: SavedWord[],
	maxItems = 20,
	now: Date = new Date(),
): SavedWord[] {
	return words
		.filter((word) => word.masteryLevel < 3 && isDueForReview(word, now))
		.sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime())
		.slice(0, maxItems);
}

/** SM-2 rút gọn: nhớ thì giãn khoảng ôn, quên thì ôn lại sớm. */
export function reviewWord(
	word: SavedWord,
	remembered: boolean,
	now: Date = new Date(),
): SavedWord {
	const ease = remembered
		? Math.min(MAX_EASE, word.easeFactor + 0.1)
		: Math.max(MIN_EASE, word.easeFactor - 0.2);
	const intervalDays = remembered
		? Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(word.intervalDays * ease)))
		: 1;
	const masteryLevel = remembered
		? Math.min(3, word.masteryLevel + 1)
		: Math.max(0, word.masteryLevel - 1);

	return {
		...word,
		easeFactor: Number(ease.toFixed(2)),
		intervalDays,
		masteryLevel,
		nextReviewAt: addDays(now, intervalDays).toISOString(),
	};
}
