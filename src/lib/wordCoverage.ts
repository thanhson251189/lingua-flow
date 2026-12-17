import type { Chapter, SavedWord } from "../types/models";
import { isMasteredWord } from "./fsrs";
import { expandWordForms } from "./lemma";
import { normalizeWord } from "./text";
import { canonicalWordKey, wordKeysForToken } from "./wordKeys";
import type { WordStatesMap } from "./wordStates";

// Cùng biên từ với features/reader/tokenizer.ts; module này cố ý không import từ features/
// để dùng được từ cả thư viện lẫn trình đọc mà không tạo phụ thuộc ngược.
const WORD_PATTERN = /[A-Za-zÀ-ỹ]+(?:['’-][A-Za-zÀ-ỹ]+)*/g;

export interface WordCoverageStats {
	/** Tổng số token là từ (bỏ tiêu đề sách/chương). */
	totalTokens: number;
	/** Số từ khác nhau theo khoá chuẩn (lemma hint nếu có). */
	uniqueWords: number;
	knownTokens: number;
	/** % token đã đánh dấu biết (0–100, làm tròn 1 chữ số). */
	coverage: number;
	knownWords: number;
	learningWords: number;
	ignoredWords: number;
	newWords: number;
	/** Khoá các từ chưa có trạng thái/lưu — dùng cho "đánh dấu còn lại là biết". */
	newWordKeys: string[];
}

type WordKind = "known" | "ignored" | "learning" | "new";

interface CoverageSets {
	known: Set<string>;
	ignored: Set<string>;
	learning: Set<string>;
}

function addForms(target: Set<string>, raw: string): void {
	for (const form of expandWordForms(raw)) {
		target.add(form);
	}
}

/**
 * Dựng các tập khoá từ từ wordStates + sổ từ. Từ đã "thuộc" trong sổ từ (mastery 3)
 * cũng được coi là đã biết để coverage không tụt khi người dùng chưa đánh dấu tay.
 */
export function buildCoverageSets(
	wordStates: WordStatesMap,
	savedWords: readonly SavedWord[],
): CoverageSets {
	const known = new Set<string>();
	const ignored = new Set<string>();
	const learning = new Set<string>();
	for (const [key, entry] of Object.entries(wordStates)) {
		const target = entry.state === "known" ? known : ignored;
		addForms(target, key);
	}
	for (const word of savedWords) {
		const target = isMasteredWord(word) ? known : learning;
		addForms(target, word.normalizedWord);
	}
	return { known, ignored, learning };
}

function classifyToken(keys: readonly string[], sets: CoverageSets): WordKind {
	if (keys.some((key) => sets.known.has(key))) return "known";
	if (keys.some((key) => sets.ignored.has(key))) return "ignored";
	if (keys.some((key) => sets.learning.has(key))) return "learning";
	return "new";
}

/**
 * Tính độ phủ từ đã biết của một cuốn sách: đếm token, dùng lemma hint EWA cho từng token
 * và xếp mỗi từ vào known / ignored / learning / new.
 */
export function computeWordCoverage(
	chapters: readonly Chapter[],
	wordStates: WordStatesMap,
	savedWords: readonly SavedWord[],
): WordCoverageStats {
	const sets = buildCoverageSets(wordStates, savedWords);
	let totalTokens = 0;
	let knownTokens = 0;
	const uniqueKinds = new Map<string, WordKind>();
	const newWordKeys = new Set<string>();

	for (const chapter of chapters) {
		for (const sentence of chapter.sentences) {
			if (sentence.isHeading) continue;
			for (const match of sentence.original.matchAll(WORD_PATTERN)) {
				const rawWord = match[0];
				if (!rawWord) continue;
				const start = match.index ?? 0;
				const keys = wordKeysForToken(sentence, start, rawWord);
				const kind = classifyToken(keys, sets);
				const key = canonicalWordKey(sentence, start, rawWord) || normalizeWord(rawWord);
				if (!key) continue;
				totalTokens += 1;
				if (kind === "known") knownTokens += 1;
				if (!uniqueKinds.has(key)) {
					uniqueKinds.set(key, kind);
				} else if (kind === "known" && uniqueKinds.get(key) !== "known") {
					uniqueKinds.set(key, "known");
				}
				if (kind === "new") newWordKeys.add(key);
			}
		}
	}

	let knownWords = 0;
	let learningWords = 0;
	let ignoredWords = 0;
	let newWords = 0;
	for (const kind of uniqueKinds.values()) {
		if (kind === "known") knownWords += 1;
		else if (kind === "learning") learningWords += 1;
		else if (kind === "ignored") ignoredWords += 1;
		else newWords += 1;
	}

	return {
		totalTokens,
		uniqueWords: uniqueKinds.size,
		knownTokens,
		coverage: totalTokens > 0 ? Math.round((knownTokens / totalTokens) * 1000) / 10 : 0,
		knownWords,
		learningWords,
		ignoredWords,
		newWords,
		newWordKeys: [...newWordKeys],
	};
}

/** Nhãn mức vừa sức theo ngưỡng LWT (>=95 dễ, >=85 vừa sức, còn lại khó). */
export function coverageDifficultyLabel(stats: WordCoverageStats): "Dễ" | "Vừa sức" | "Khó" {
	if (stats.coverage >= 95) return "Dễ";
	if (stats.coverage >= 85) return "Vừa sức";
	return "Khó";
}
