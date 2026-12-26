import { readJson, STORAGE_KEYS, writeJson } from "../../lib/storage";
import type { Sentence } from "../../types/models";

export interface SpokenSentenceItem {
	sentence: Sentence;
	index: number;
}

interface SentenceAudioRange {
	startMs: number;
	endMs: number | null;
}

export type ListeningPracticeMode = "repeat" | "shadowing";
type ShadowingGapMode = "auto" | "manual";

export interface ListeningPracticeConfig {
	mode: ListeningPracticeMode;
	/** Số lần phát mỗi câu khi lặp; `"infinite"` = lặp tới khi người dùng dừng. */
	repeatCount: number | "infinite";
	/** Khoảng nghỉ (giây) giữa các lần lặp để kịp nghĩ/nhẩm nghĩa (0 = gần như ngay). */
	repeatGapSeconds: number;
	/** Số vòng nghe → nhại cho mỗi câu khi Shadowing. */
	shadowRounds: number;
	/** Tự đếm ngược hoặc chờ người dùng bấm “Tiếp ngay”. */
	shadowGapMode: ShadowingGapMode;
	/** Ghi âm giọng người học trong khoảng nhại để nghe lại (chỉ Shadowing). */
	recordingEnabled: boolean;
	/** Tự ẩn chữ khi câu mẫu đang phát và hiện lại khi vào khoảng nghỉ/nhại/tạm dừng. */
	autoHideText: boolean;
}

type ListeningPracticePhase = "playing" | "gap" | "rest" | "paused" | "finished";

export interface ListeningPracticeSession {
	config: ListeningPracticeConfig;
	/** Vị trí trong danh sách câu được đọc (bỏ qua tiêu đề). */
	spokenPosition: number;
	/** 1-based: lần phát hiện tại (Lặp câu) hoặc vòng hiện tại (Shadowing). */
	pass: number;
	phase: ListeningPracticePhase;
	/** Tổng thời gian chờ của phase hiện tại; 0 với gap thủ công hoặc khi đang phát. */
	gapDurationMs: number;
	gapRemainingMs: number;
	pausedPhase: "playing" | "gap" | "rest" | null;
}

type ListeningStep =
	| { type: "gap"; gapDurationMs: number | null }
	| { type: "rest"; nextPass: number; restDurationMs: number }
	| { type: "play"; spokenPosition: number; pass: number }
	| { type: "finished" };

const LISTENING_PRACTICE_STORAGE_KEY = STORAGE_KEYS.listeningPractice;
const LISTENING_REST_MS = 400;
export const REPEAT_GAP_OPTIONS = [0, 1, 2, 3, 5] as const;
const DEFAULT_REPEAT_GAP_SECONDS = 2;
const SHADOWING_GAP_RATIO = 1.3;
const MIN_SHADOWING_GAP_MS = 2000;
const MAX_SHADOWING_GAP_MS = 20_000;
export const LISTENING_COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;

const DEFAULT_LISTENING_PRACTICE_CONFIG: ListeningPracticeConfig = {
	mode: "shadowing",
	repeatCount: 3,
	repeatGapSeconds: DEFAULT_REPEAT_GAP_SECONDS,
	shadowRounds: 2,
	shadowGapMode: "auto",
	recordingEnabled: false,
	autoHideText: false,
};

function clampCount(value: unknown, fallback: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.min(5, Math.max(1, Math.round(value)));
}

function clampRepeatGapSeconds(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return DEFAULT_REPEAT_GAP_SECONDS;
	}
	return Math.round(Math.min(10, Math.max(0, value)) * 10) / 10;
}

/** Chấp nhận dữ liệu localStorage cũ/hỏng và trả về cấu hình luôn dùng được. */
function normalizeListeningPracticeConfig(raw: unknown): ListeningPracticeConfig {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return { ...DEFAULT_LISTENING_PRACTICE_CONFIG };
	}
	const value = raw as Partial<Record<keyof ListeningPracticeConfig, unknown>>;
	return {
		mode: value.mode === "repeat" ? "repeat" : "shadowing",
		repeatCount:
			value.repeatCount === "infinite"
				? "infinite"
				: clampCount(value.repeatCount, DEFAULT_LISTENING_PRACTICE_CONFIG.repeatCount as number),
		repeatGapSeconds: clampRepeatGapSeconds(value.repeatGapSeconds),
		shadowRounds: clampCount(value.shadowRounds, DEFAULT_LISTENING_PRACTICE_CONFIG.shadowRounds),
		shadowGapMode: value.shadowGapMode === "manual" ? "manual" : "auto",
		recordingEnabled: value.recordingEnabled === true,
		autoHideText: value.autoHideText === true,
	};
}

export function loadListeningPracticeConfig(): ListeningPracticeConfig {
	if (typeof localStorage === "undefined") {
		return { ...DEFAULT_LISTENING_PRACTICE_CONFIG };
	}
	return normalizeListeningPracticeConfig(readJson<unknown>(LISTENING_PRACTICE_STORAGE_KEY, null));
}

export function saveListeningPracticeConfig(config: ListeningPracticeConfig): void {
	if (typeof localStorage === "undefined") {
		return;
	}
	writeJson(LISTENING_PRACTICE_STORAGE_KEY, config);
}

/** Tổng số lần phát của một câu; Infinity cho chế độ lặp vô hạn. */
function getListeningPassLimit(config: ListeningPracticeConfig): number {
	if (config.mode === "repeat") {
		return config.repeatCount === "infinite" ? Number.POSITIVE_INFINITY : config.repeatCount;
	}
	return config.shadowRounds;
}

/**
 * Thời gian để người học nhại lại, dựa trên độ dài câu THẬT vừa phát (không phải số ký tự).
 * Dùng chung cho MP3 (audioEnd - audioStart) và TTS (thời gian phát đo được).
 */
function getShadowingGapMs(listenedDurationMs: number): number {
	if (!Number.isFinite(listenedDurationMs) || listenedDurationMs <= 0) {
		return MIN_SHADOWING_GAP_MS;
	}
	return Math.min(
		MAX_SHADOWING_GAP_MS,
		Math.max(MIN_SHADOWING_GAP_MS, Math.round(listenedDurationMs * SHADOWING_GAP_RATIO)),
	);
}

/** Thời gian nghỉ (ms) giữa hai lần lặp câu; 0s vẫn giữ khoảng đệm 400ms để không cắt sát audio. */
function getRepeatRestMs(config: ListeningPracticeConfig): number {
	if (!Number.isFinite(config.repeatGapSeconds) || config.repeatGapSeconds <= 0) {
		return LISTENING_REST_MS;
	}
	return Math.round(config.repeatGapSeconds * 1000);
}

/**
 * Quyết định bước kế tiếp sau khi vừa phát xong một lượt nghe.
 * Shadowing: luôn mở khoảng nhại. Lặp câu: nghỉ để kịp nghĩ rồi lặp tiếp, hoặc sang câu sau/hết bài.
 */
export function resolveAfterListening(
	config: ListeningPracticeConfig,
	spokenPosition: number,
	pass: number,
	lastSpokenPosition: number,
	listenedDurationMs: number,
): ListeningStep {
	if (config.mode === "shadowing") {
		return {
			type: "gap",
			gapDurationMs:
				config.shadowGapMode === "manual" ? null : getShadowingGapMs(listenedDurationMs),
		};
	}
	if (pass < getListeningPassLimit(config)) {
		return { type: "rest", nextPass: pass + 1, restDurationMs: getRepeatRestMs(config) };
	}
	if (spokenPosition < lastSpokenPosition) {
		return { type: "play", spokenPosition: spokenPosition + 1, pass: 1 };
	}
	return { type: "finished" };
}

/** Nghỉ 0s giữ chữ mờ liên tục để tránh chớp chữ; pha nhại/tạm dừng luôn hiện để đối chiếu. */
export function shouldAutoRevealPracticeSentence(session: ListeningPracticeSession): boolean {
	if (session.phase === "gap" || session.phase === "paused") {
		return true;
	}
	if (session.phase === "rest") {
		return session.config.repeatGapSeconds >= 1;
	}
	return false;
}

/** Sau khoảng nhại (tự hết giờ hoặc người dùng bấm “Tiếp ngay”). */
export function resolveAfterShadowingGap(
	config: ListeningPracticeConfig,
	spokenPosition: number,
	pass: number,
	lastSpokenPosition: number,
): ListeningStep {
	if (pass < config.shadowRounds) {
		return { type: "play", spokenPosition, pass: pass + 1 };
	}
	if (spokenPosition < lastSpokenPosition) {
		return { type: "play", spokenPosition: spokenPosition + 1, pass: 1 };
	}
	return { type: "finished" };
}

/**
 * Xác định khoảng thời gian [startMs, endMs] của một câu trong file MP3 sách.
 * Ưu tiên mốc playmap thật (`audioStart`/`audioEnd`); sách chưa có playmap thì ước lượng theo tỉ lệ ký tự.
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
	let nextStartMs: number | null = null;
	if (next) {
		if (typeof next.sentence.audioStart === "number") {
			nextStartMs = next.sentence.audioStart;
		} else if (durationMs > 0) {
			nextStartMs = Math.round((sentenceRatios[spokenPosition + 1] ?? 1) * durationMs);
		}
	} else if (durationMs > 0) {
		nextStartMs = Math.round(durationMs);
	}

	// Mốc playmap thật đã có audioEnd: dùng đúng điểm kết thúc, không kéo cả khoảng lặng sang câu sau.
	// Một số câu có playmap chồng lấn nhẹ với câu kế → kẹp lại để không đọc lấn đầu câu sau.
	const rawEnd = current.sentence.audioEnd;
	if (typeof rawEnd === "number" && Number.isFinite(rawEnd) && rawEnd >= startMs) {
		const boundedEnd =
			nextStartMs !== null && nextStartMs >= startMs ? Math.min(rawEnd, nextStartMs) : rawEnd;
		return { startMs, endMs: Math.max(startMs, Math.round(boundedEnd)) };
	}

	// Dữ liệu cũ không có audioEnd vẫn dùng cách ước lượng cũ để không hỏng sách đang cache.
	const endMs = nextStartMs !== null ? Math.max(startMs, Math.round(nextStartMs)) : null;
	return { startMs, endMs };
}
