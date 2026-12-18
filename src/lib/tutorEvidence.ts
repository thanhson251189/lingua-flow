import type { SavedWord } from "../types/models";
import { selectDueWords } from "./spacedRepetition";
import type { WordStatesMap } from "./wordStates";

/** Từ đang đến hạn được gợi ý nhẹ trong một lượt gia sư. */
export interface TutorFocusWord {
	/** Từ hiển thị và được nhắc tới trong prompt. */
	word: string;
	/** Khoá chuẩn dùng để tra SavedWord khi người học xác nhận đã dùng đúng. */
	normalizedWord: string;
	translation: string;
}

/**
 * Chọn tối đa `limit` từ đến hạn cũ nhất, bỏ qua các từ đã bị đánh dấu biết/bỏ qua.
 * Dùng chung `isDueForReview` của FSRS để nhất quán với hàng đợi ôn.
 */
export function selectTutorFocusWords(
	savedWords: readonly SavedWord[],
	wordStates: WordStatesMap,
	now: Date = new Date(),
	limit = 4,
): TutorFocusWord[] {
	const candidates = savedWords.filter((word) => {
		const state = wordStates[word.normalizedWord]?.state;
		return state !== "known" && state !== "ignored";
	});
	return selectDueWords([...candidates], Math.max(0, Math.floor(limit)), now).map((word) => ({
		word: word.word,
		normalizedWord: word.normalizedWord,
		translation: word.translation,
	}));
}
