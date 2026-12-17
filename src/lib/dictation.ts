import { normalizeWord } from "./text";

/** Ngưỡng đạt một câu nghe chép: 75% số từ mẫu (Lector dùng cùng ngưỡng). */
export const DICTATION_PASS_THRESHOLD = 0.75;
/** Mỗi phiên 5 câu để vừa 5–10 phút, bắt đầu từ câu đang đọc. */
export const DICTATION_SESSION_SIZE = 5;
/** Số lần được bấm nghe lại sau lần phát đầu. */
export const DICTATION_MAX_REPLAYS = 3;
export const DICTATION_SPEEDS = [0.75, 1, 1.25] as const;
export type DictationSpeed = (typeof DICTATION_SPEEDS)[number];

export interface DictationExpectedWord {
	text: string;
	norm: string;
	/** Vị trí ký tự bắt đầu trong câu gốc — để tra WordHint của EWA. */
	start: number;
	status: "correct" | "missing";
}

export interface DictationTypedWord {
	text: string;
	norm: string;
	status: "correct" | "wrong";
}

export interface DictationDiff {
	expected: DictationExpectedWord[];
	typed: DictationTypedWord[];
	correctWords: number;
	totalWords: number;
	/** 0..1 — tỉ lệ từ mẫu khớp được (không trừ từ gõ thừa). */
	accuracy: number;
	passed: boolean;
	isPerfect: boolean;
}

// Từ gồm chữ, số, apostrophe/gạch nối bên trong; tách giống tokenizer của trình đọc.
const WORD_PATTERN = /[A-Za-z0-9À-ỹ]+(?:['’-][A-Za-z0-9À-ỹ]+)*/g;

/** So sánh nghe chép bỏ qua hoa/thường, dấu câu và apostrophe (don't = dont). */
export function dictationNorm(raw: string): string {
	return normalizeWord(raw).replace(/[’']/g, "");
}

function scanWords(raw: string): Array<{ text: string; norm: string; start: number }> {
	const words: Array<{ text: string; norm: string; start: number }> = [];
	for (const match of raw.matchAll(WORD_PATTERN)) {
		const text = match[0];
		const norm = dictationNorm(text);
		if (text && norm) {
			words.push({ text, norm, start: match.index ?? 0 });
		}
	}
	return words;
}

/** LCS theo từ: trả từ mẫu (đúng/thiếu) và từ người học gõ (đúng/thừa). */
export function diffDictation(
	expectedText: string,
	typedText: string,
	passThreshold: number = DICTATION_PASS_THRESHOLD,
): DictationDiff {
	const expectedTokens = scanWords(expectedText);
	const typedTokens = scanWords(typedText);
	const m = expectedTokens.length;
	const n = typedTokens.length;
	const matchedExpected = Array<boolean>(m).fill(false);
	const matchedTyped = Array<boolean>(n).fill(false);

	if (m > 0 && n > 0) {
		const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
		for (let i = 1; i <= m; i += 1) {
			for (let j = 1; j <= n; j += 1) {
				const a = expectedTokens[i - 1];
				const b = typedTokens[j - 1];
				const row = dp[i];
				const prev = dp[i - 1];
				if (!a || !b || !row || !prev) continue;
				row[j] =
					a.norm === b.norm ? (prev[j - 1] ?? 0) + 1 : Math.max(prev[j] ?? 0, row[j - 1] ?? 0);
			}
		}
		let i = m;
		let j = n;
		while (i > 0 && j > 0) {
			const a = expectedTokens[i - 1];
			const b = typedTokens[j - 1];
			if (a && b && a.norm === b.norm && (dp[i]?.[j] ?? 0) === (dp[i - 1]?.[j - 1] ?? 0) + 1) {
				matchedExpected[i - 1] = true;
				matchedTyped[j - 1] = true;
				i -= 1;
				j -= 1;
			} else if ((dp[i - 1]?.[j] ?? 0) >= (dp[i]?.[j - 1] ?? 0)) {
				i -= 1;
			} else {
				j -= 1;
			}
		}
	}

	const correctWords = matchedExpected.filter(Boolean).length;
	const accuracy = m > 0 ? correctWords / m : 1;
	const passed = accuracy >= passThreshold;
	const isPerfect = correctWords === m && n === m && matchedTyped.every(Boolean);

	return {
		expected: expectedTokens.map((token, idx) => ({
			...token,
			status: matchedExpected[idx] ? "correct" : "missing",
		})),
		typed: typedTokens.map((token, idx) => ({
			text: token.text,
			norm: token.norm,
			status: matchedTyped[idx] ? "correct" : "wrong",
		})),
		correctWords,
		totalWords: m,
		accuracy,
		passed,
		isPerfect,
	};
}

/** Các từ mẫu người học đã bỏ sót/gõ sai — dùng cho Fix mode và danh sách lưu Sổ từ. */
export function missingDictationWords(diff: DictationDiff): DictationExpectedWord[] {
	return diff.expected.filter((word) => word.status === "missing");
}

/** Chấm phần gõ lại các từ sai trong Fix mode (chỉ cần đúng những từ đã thiếu). */
export function evaluateDictationFix(
	expectedWords: readonly string[],
	attempts: readonly string[],
): { allCorrect: boolean; results: boolean[] } {
	const results = expectedWords.map(
		(word, index) => dictationNorm(attempts[index] ?? "") === dictationNorm(word),
	);
	return { allCorrect: results.length > 0 && results.every(Boolean), results };
}

/** Danh sách vị trí câu (trong spokenSentences) cho một phiên nghe chép. */
export function dictationPositions(
	totalSpoken: number,
	startPosition: number,
	size: number = DICTATION_SESSION_SIZE,
): number[] {
	if (totalSpoken <= 0) return [];
	const start = Math.min(Math.max(0, startPosition), totalSpoken - 1);
	const result: number[] = [];
	for (let pos = start; pos < totalSpoken && result.length < size; pos += 1) {
		result.push(pos);
	}
	return result;
}
