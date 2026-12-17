import type { SavedWord } from "../types/models";
import { isMasteredWord } from "./fsrs";
import { selectDueWords } from "./spacedRepetition";
import { shuffle } from "./wordBank";

export type VocabQuestionKind = "meaning" | "word" | "listen" | "spell" | "cloze";

export interface VocabQuestion {
	kind: VocabQuestionKind;
	word: string;
	translation: string;
	savedWord: SavedWord;
	options: string[];
	clozeSentence?: string;
}

function escapeRegExp(raw: string): string {
	return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Thay từ mục tiêu trong câu ngữ cảnh bằng chỗ trống `_____` (hỗ trợ khớp biến thể s/es/ed/ing
 * nếu dạng gốc không xuất hiện nguyên văn). Trả về null nếu câu ngữ cảnh rỗng hoặc không khớp.
 */
export function buildClozeSentence(word: string, contextSentence: string): string | null {
	const cleanWord = word.trim();
	const cleanSentence = contextSentence.trim();
	if (!cleanWord || !cleanSentence) {
		return null;
	}
	const escaped = escapeRegExp(cleanWord);
	const exactRegex = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "i");
	if (exactRegex.test(cleanSentence)) {
		return cleanSentence.replace(exactRegex, "_____");
	}
	const inflectedRegex = new RegExp(
		`(?<![A-Za-z0-9])${escaped}(?:s|es|ed|ing|d)?(?![A-Za-z0-9])`,
		"i",
	);
	if (inflectedRegex.test(cleanSentence)) {
		return cleanSentence.replace(inflectedRegex, "_____");
	}
	return null;
}

/**
 * Chọn tối đa `total` từ để ôn: ưu tiên từ đến hạn SRS trước, thiếu thì bù từ đang học,
 * vẫn thiếu thì lấy thêm từ đã thuộc để phiên luyện không bị hụt.
 */
export function selectTrainingWords(
	words: SavedWord[],
	total = 10,
	now: Date = new Date(),
): SavedWord[] {
	const pool = words.filter((word) => word.word.trim() && word.translation.trim());
	if (pool.length === 0) {
		return [];
	}

	const selected: SavedWord[] = [];
	const seen = new Set<string>();
	const pushWord = (item: SavedWord) => {
		if (seen.has(item.normalizedWord) || selected.length >= total) {
			return;
		}
		seen.add(item.normalizedWord);
		selected.push(item);
	};

	for (const due of selectDueWords(pool, total, now)) {
		pushWord(due);
	}
	if (selected.length < total) {
		for (const item of shuffle(pool.filter((word) => !isMasteredWord(word)))) {
			pushWord(item);
		}
	}
	if (selected.length < total) {
		for (const item of shuffle(pool)) {
			pushWord(item);
		}
	}
	return selected;
}

/**
 * Tạo bộ câu hỏi luyện từ xoay vòng 5 kiểu (nghĩa, điền từ ngữ cảnh, chọn từ, nghe, gõ lại).
 * Câu `cloze` tự rơi về `meaning` nếu từ chưa có câu ngữ cảnh khớp.
 */
export function buildVocabTrainingQuestions(
	words: SavedWord[],
	total = 10,
	now: Date = new Date(),
): VocabQuestion[] {
	const pool = words.filter((word) => word.word.trim() && word.translation.trim());
	if (pool.length < 4) {
		return [];
	}

	const picked = selectTrainingWords(pool, total, now);
	const kinds: VocabQuestionKind[] = ["meaning", "cloze", "word", "listen", "spell"];

	return picked
		.map((savedWord, position): VocabQuestion | null => {
			let kind: VocabQuestionKind = kinds[position % kinds.length] ?? "meaning";
			let clozeSentence: string | undefined;
			if (kind === "cloze") {
				const built = buildClozeSentence(savedWord.word, savedWord.contextSentence);
				if (built) {
					clozeSentence = built;
				} else {
					kind = "meaning";
				}
			}

			const englishAnswer = kind === "word" || kind === "cloze";
			const answer = englishAnswer ? savedWord.word : savedWord.translation;
			const seenOptions = new Set<string>([answer.toLowerCase()]);
			const distractors: string[] = [];

			for (const item of shuffle(
				pool.filter((candidate) => candidate.normalizedWord !== savedWord.normalizedWord),
			)) {
				const optionText = englishAnswer ? item.word : item.translation;
				const key = optionText.toLowerCase();
				if (seenOptions.has(key)) {
					continue;
				}
				seenOptions.add(key);
				distractors.push(optionText);
				if (distractors.length === 3) {
					break;
				}
			}

			if (kind !== "spell" && distractors.length < 2) {
				return null;
			}

			return {
				kind,
				word: savedWord.word,
				translation: savedWord.translation,
				savedWord,
				options: shuffle([answer, ...distractors]),
				clozeSentence,
			};
		})
		.filter((item): item is VocabQuestion => item !== null);
}
