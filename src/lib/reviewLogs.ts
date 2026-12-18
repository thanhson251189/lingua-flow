import type { WordReviewLog } from "../types/models";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

export const REVIEW_LOG_LIMIT = 5000;

function num(value: unknown, fallback = 0): number {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function dateString(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return Number.isNaN(new Date(value).getTime()) ? null : value;
}

/** Validate một log từ localStorage/Supabase; trả null nếu hỏng. */
export function normalizeReviewLog(raw: unknown): WordReviewLog | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const id = typeof record.id === "string" && record.id ? record.id : "";
	const wordKey = typeof record.wordKey === "string" ? record.wordKey : "";
	const reviewedAt = dateString(record.reviewedAt);
	const dueBefore = dateString(record.dueBefore);
	const dueAfter = dateString(record.dueAfter);
	const rating = num(record.rating, 0);
	const stateBefore = num(record.stateBefore, -1);
	if (
		!id ||
		!wordKey ||
		!reviewedAt ||
		!dueBefore ||
		!dueAfter ||
		rating < 1 ||
		rating > 4 ||
		stateBefore < 0 ||
		stateBefore > 3
	) {
		return null;
	}
	return {
		id,
		wordKey,
		reviewedAt,
		rating: rating as WordReviewLog["rating"],
		stateBefore: stateBefore as WordReviewLog["stateBefore"],
		dueBefore,
		scheduledDaysBefore: Math.max(0, num(record.scheduledDaysBefore)),
		elapsedDays: Math.max(0, num(record.elapsedDays)),
		stabilityBefore: Math.max(0, num(record.stabilityBefore)),
		difficultyBefore: Math.max(0, num(record.difficultyBefore)),
		stabilityAfter: Math.max(0, num(record.stabilityAfter)),
		difficultyAfter: Math.max(0, num(record.difficultyAfter)),
		dueAfter,
		scheduledDaysAfter: Math.max(0, num(record.scheduledDaysAfter)),
		...(record.durationMs !== undefined
			? { durationMs: Math.max(0, Math.round(num(record.durationMs))) }
			: {}),
		...(typeof record.mode === "string" ? { mode: record.mode as WordReviewLog["mode"] } : {}),
		source: record.source === "auto" ? "auto" : "manual",
		early: record.early === true,
		...(record.undone === true ? { undone: true } : {}),
	};
}

export function normalizeReviewLogs(raw: unknown): WordReviewLog[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const logs: WordReviewLog[] = [];
	for (const item of raw) {
		const log = normalizeReviewLog(item);
		if (log && !seen.has(log.id)) {
			seen.add(log.id);
			logs.push(log);
		}
	}
	return logs;
}

export function loadReviewLogs(): WordReviewLog[] {
	return normalizeReviewLogs(readJson<unknown>(STORAGE_KEYS.reviewLogs, []));
}

export function saveReviewLogs(logs: WordReviewLog[]): void {
	writeJson(STORAGE_KEYS.reviewLogs, logs.slice(-REVIEW_LOG_LIMIT));
}

/** Ghi thêm log vừa ôn; cắt FIFO để không phình localStorage. */
export function appendReviewLogs(logs: WordReviewLog[] | WordReviewLog): void {
	const incoming = Array.isArray(logs) ? logs : [logs];
	if (incoming.length === 0) return;
	const current = loadReviewLogs();
	const merged = mergeReviewLogs(current, incoming);
	saveReviewLogs(merged.slice(-REVIEW_LOG_LIMIT));
}

/** Đánh dấu log vừa ôn là đã hoàn tác; trả false nếu không tìm thấy id. */
export function markReviewLogUndone(id: string, undone = true): boolean {
	const logs = loadReviewLogs();
	const index = logs.findIndex((log) => log.id === id);
	const current = logs[index];
	if (!current) return false;
	if (undone) {
		logs[index] = { ...current, undone: true };
	} else {
		const restored = { ...current };
		delete restored.undone;
		logs[index] = restored;
	}
	saveReviewLogs(logs);
	return true;
}

/** Union log theo id (giữ bản cloud khi trùng id) rồi sắp theo thời gian ôn. */
export function mergeReviewLogs(
	local: readonly WordReviewLog[],
	remote: readonly WordReviewLog[],
): WordReviewLog[] {
	const byId = new Map<string, WordReviewLog>();
	for (const log of local) byId.set(log.id, log);
	for (const log of remote) {
		const previous = byId.get(log.id);
		// "Đã hoàn tác" là cờ một chiều: một máy offline đánh dấu vẫn không bị máy kia ghi đè.
		byId.set(log.id, previous?.undone || log.undone ? { ...log, undone: true } : log);
	}
	return [...byId.values()].sort(
		(a, b) => new Date(a.reviewedAt).getTime() - new Date(b.reviewedAt).getTime(),
	);
}

/** Các từ khoá chứa log của một word (cho thống kê sau này). */
export function logsForWord(logs: readonly WordReviewLog[], wordKey: string): WordReviewLog[] {
	return logs.filter((log) => log.wordKey === wordKey);
}
