import type { Sentence } from "../../types/models";

export interface SpokenSentenceItem {
	sentence: Sentence;
	index: number;
}

export interface SentenceAudioRange {
	startMs: number;
	endMs: number | null;
}

const MIN_SHADOWING_MS = 2000;
const MAX_SHADOWING_MS = 7000;

/**
 * Xác định khoảng thời gian [startMs, endMs] của một câu trong file MP3 sách.
 * Ưu tiên mốc playmap thật (`audioStart`); nếu sách chưa có playmap thì ước lượng theo tỉ lệ ký tự.
 */
export function getSentenceAudioRange(
	spokenSentences: SpokenSentenceItem[],
	spokenPosition: number,
	durationSec: number,
	sentenceRatios: number[],
): SentenceAudioRange {
	const current = spokenSentences[spokenPosition];
	const durationMs = Number.isFinite(durationSec) && durationSec > 0 ? durationSec * 1000 : 0;
	if (!current) {
		return { startMs: 0, endMs: durationMs > 0 ? Math.round(durationMs) : null };
	}

	const startMs =
		typeof current.sentence.audioStart === "number"
			? Math.max(0, current.sentence.audioStart)
			: Math.round((sentenceRatios[spokenPosition] ?? 0) * durationMs);

	const next = spokenSentences[spokenPosition + 1];
	let endMs: number | null = null;
	if (next) {
		if (typeof next.sentence.audioStart === "number") {
			endMs = Math.max(startMs, next.sentence.audioStart);
		} else if (durationMs > 0) {
			endMs = Math.max(startMs, Math.round((sentenceRatios[spokenPosition + 1] ?? 1) * durationMs));
		}
	} else if (durationMs > 0) {
		endMs = Math.max(startMs, Math.round(durationMs));
	}

	return { startMs, endMs };
}

/**
 * Tính khoảng nghỉ (ms) để người học nhại lại câu vừa nghe trong chế độ Shadowing,
 * tỉ lệ với độ dài câu và tốc độ phát hiện tại, kẹp trong [2000, 7000] ms.
 */
export function computeShadowingDelayMs(text: string, speechRate: number): number {
	const cleaned = text.trim();
	const safeRate = Number.isFinite(speechRate) && speechRate > 0 ? Math.max(0.5, speechRate) : 1;
	const estimated = Math.round((1400 + cleaned.length * 55) / safeRate);
	return Math.min(MAX_SHADOWING_MS, Math.max(MIN_SHADOWING_MS, estimated));
}
