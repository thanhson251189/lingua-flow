import fsrsWasmUrl from "fsrs-browser/fsrs_browser_bg.wasm?url";
import type { WordReviewLog } from "../types/models";

export const FSRS_OPTIMIZER_MIN_REVIEWS = 400;
export const FSRS_OPTIMIZER_MIN_WORDS = 40;
export const FSRS_OPTIMIZER_MIN_SPAN_DAYS = 30;
export const FSRS_WEIGHT_COUNT = 21;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface FsrsTrainingSet {
	ratings: Uint32Array;
	deltaTs: Uint32Array;
	lengths: Uint32Array;
	reviews: number;
	words: number;
	spanDays: number;
}

export type FsrsTrainingBuild =
	| { ok: true; data: FsrsTrainingSet }
	| { ok: false; reason: string; reviews: number; words: number; spanDays: number };

export interface FsrsOptimizeSuccess {
	ok: true;
	weights: number[];
	reviews: number;
	words: number;
	spanDays: number;
}

export type FsrsOptimizeResult = FsrsOptimizeSuccess | { ok: false; error: string };

function timeOf(log: WordReviewLog): number {
	return new Date(log.reviewedAt).getTime();
}

/**
 * Gom log đã hoàn tác-false theo từng từ, sắp theo thời gian, rồi tạo mảng phẳng
 * ratings/delta_ts/lengths cho fsrs-browser. Từ chỉ có 1 lần ôn không mang đủ tín hiệu nên bỏ.
 */
export function buildFsrsTrainingSet(
	logs: readonly WordReviewLog[],
	now: Date = new Date(),
): FsrsTrainingBuild {
	const byWord = new Map<string, WordReviewLog[]>();
	for (const log of logs) {
		if (log.undone || log.rating < 1 || log.rating > 4) continue;
		const time = timeOf(log);
		if (!Number.isFinite(time) || time > now.getTime() + DAY_MS) continue;
		const pair = byWord.get(log.wordKey) ?? [];
		pair.push(log);
		byWord.set(log.wordKey, pair);
	}
	// fsrs-rs nhận MỖI TIỀN TỐ lịch sử thành một FSRSItem: card có 10 lần ôn → 9 item
	// (độ dài 2..10), mỗi item lặp lại các review trước đó. Gửi nguyên history dài 10 như một
	// item duy nhất sẽ làm bước khởi tạo stability thiếu dữ liệu (NotEnoughData).
	interface PrefixItem {
		ratings: number[];
		deltas: number[];
		lastTime: number;
	}
	const prefixItems: PrefixItem[] = [];
	let reviews = 0;
	let words = 0;
	let earliest = Number.POSITIVE_INFINITY;
	let latest = Number.NEGATIVE_INFINITY;
	for (const group of byWord.values()) {
		if (group.length < 2) continue;
		words += 1;
		reviews += group.length;
		const sorted = [...group].sort((a, b) => timeOf(a) - timeOf(b));
		const rawRatings: number[] = [];
		const rawDeltas: number[] = [];
		let previousTime: number | null = null;
		for (const log of sorted) {
			const time = timeOf(log);
			rawRatings.push(log.rating);
			rawDeltas.push(
				previousTime === null ? 0 : Math.max(0, Math.round((time - previousTime) / DAY_MS)),
			);
			previousTime = time;
			earliest = Math.min(earliest, time);
			latest = Math.max(latest, time);
		}
		// Mặc định max_seq_len của fsrs-rs là 256; cắt bớt prefix dài hơn để không nhân bộ nhớ vô ích.
		const maxLength = Math.min(sorted.length, 256);
		for (let prefixLength = 2; prefixLength <= maxLength; prefixLength += 1) {
			const last = sorted[prefixLength - 1];
			if (!last) continue;
			prefixItems.push({
				ratings: rawRatings.slice(0, prefixLength),
				deltas: rawDeltas.slice(0, prefixLength),
				lastTime: timeOf(last),
			});
		}
	}
	prefixItems.sort((a, b) => a.lastTime - b.lastTime);
	const ratings: number[] = [];
	const deltaTs: number[] = [];
	const lengths: number[] = [];
	for (const item of prefixItems) {
		ratings.push(...item.ratings);
		deltaTs.push(...item.deltas);
		lengths.push(item.ratings.length);
	}
	const spanDays = reviews > 0 ? Math.max(1, Math.round((latest - earliest) / DAY_MS)) : 0;
	const missing: string[] = [];
	if (reviews < FSRS_OPTIMIZER_MIN_REVIEWS) missing.push(`${FSRS_OPTIMIZER_MIN_REVIEWS} lượt ôn`);
	if (words < FSRS_OPTIMIZER_MIN_WORDS)
		missing.push(`${FSRS_OPTIMIZER_MIN_WORDS} từ (từ có ≥2 lần ôn)`);
	if (spanDays < FSRS_OPTIMIZER_MIN_SPAN_DAYS)
		missing.push(`${FSRS_OPTIMIZER_MIN_SPAN_DAYS} ngày dữ liệu`);
	if (missing.length > 0) {
		return {
			ok: false,
			reason: `Cần ít nhất ${missing.join(", ")}. Hiện có ${reviews} lượt ôn, ${words} từ, ${spanDays} ngày.`,
			reviews,
			words,
			spanDays,
		};
	}
	return {
		ok: true,
		data: {
			ratings: new Uint32Array(ratings),
			deltaTs: new Uint32Array(deltaTs),
			lengths: new Uint32Array(lengths),
			reviews,
			words,
			spanDays,
		},
	};
}

/** Gọi optimizer WASM chính thức (fsrs-browser/fsrs-rs) khi người dùng chủ động yêu cầu. */
export async function optimizeFsrsWeights(
	logs: readonly WordReviewLog[],
	now: Date = new Date(),
): Promise<FsrsOptimizeResult> {
	const built = buildFsrsTrainingSet(logs, now);
	if (!built.ok) return { ok: false, error: built.reason };
	try {
		const module = await import("fsrs-browser/fsrs_browser.js");
		// Truyền URL WASM do Vite phát hành (dev + build) thay cho URL tương đối nội bộ dễ 404.
		await module.default({ module_or_path: fsrsWasmUrl });
		const optimizer = new module.Fsrs();
		let result: Float32Array;
		try {
			result = optimizer.computeParameters(
				built.data.ratings,
				built.data.deltaTs,
				built.data.lengths,
				undefined,
				false,
			);
		} finally {
			optimizer.free();
		}
		const weights = Array.from(result);
		if (
			weights.length !== FSRS_WEIGHT_COUNT ||
			!weights.every((value) => Number.isFinite(value) && value >= 0)
		) {
			return { ok: false, error: "Bộ tối ưu trả về trọng số không hợp lệ; đã giữ trọng số cũ." };
		}
		return {
			ok: true,
			weights,
			reviews: built.data.reviews,
			words: built.data.words,
			spanDays: built.data.spanDays,
		};
	} catch (error) {
		console.warn("Không tối ưu được trọng số FSRS:", error);
		return {
			ok: false,
			error: "Không chạy được bộ tối ưu trên thiết bị này; đã giữ trọng số cũ.",
		};
	}
}
