import type { Sentence, WordHint } from "../types/models";
import { expandWordForms } from "./lemma";
import { normalizeWord } from "./text";

/** Tìm gợi ý từ của câu EWA theo đúng vị trí ký tự bắt đầu. */
export function findWordHintAtStart(sentence: Sentence, textStart: number): WordHint | null {
	for (const hint of sentence.words ?? []) {
		if (hint.textStart === textStart) return hint;
	}
	return null;
}

/**
 * Lemma sẵn có trong câu EWA (Sentence.words.word là lemma, vd "was" → "be").
 * Hint nhiều từ (phrasal verb/idiom) trả null để coverage chỉ tính token đơn.
 */
export function hintLemmaAt(sentence: Sentence, textStart: number): string | null {
	const hint = findWordHintAtStart(sentence, textStart);
	if (!hint) return null;
	const normalized = normalizeWord(hint.word);
	if (!normalized || /\s/.test(normalized)) return null;
	return normalized;
}

/**
 * Mọi khoá có thể dùng cho một token: lemma hint → surface → lemma suy ra.
 * Dùng để hỏi wordStates/sổ từ: đã lưu "run" thì "running" cũng khớp.
 */
export function wordKeysForToken(sentence: Sentence, textStart: number, rawWord: string): string[] {
	const keys = new Set<string>();
	const hint = hintLemmaAt(sentence, textStart);
	if (hint) keys.add(hint);
	for (const form of expandWordForms(rawWord)) {
		if (form) keys.add(form);
	}
	return [...keys];
}

/**
 * Một khoá chuẩn duy nhất cho token để ghi trạng thái/đếm coverage.
 * Ưu tiên lemma có sẵn của EWA (đúng ngữ cảnh); không có hint thì giữ surface đã chuẩn hoá
 * (tránh đoán sai lemma với từ không chắc chắn). Việc khớp biến thể do wordKeysForToken lo.
 */
export function canonicalWordKey(sentence: Sentence, textStart: number, rawWord: string): string {
	return hintLemmaAt(sentence, textStart) ?? normalizeWord(rawWord);
}
