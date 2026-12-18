import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WordReviewLog } from "../types/models";
import {
	appendReviewLogs,
	loadReviewLogs,
	markReviewLogUndone,
	mergeReviewLogs,
	normalizeReviewLog,
	REVIEW_LOG_LIMIT,
} from "./reviewLogs";

class MemoryStorage implements Storage {
	private store = new Map<string, string>();
	get length(): number {
		return this.store.size;
	}
	clear(): void {
		this.store.clear();
	}
	getItem(key: string): string | null {
		return this.store.get(key) ?? null;
	}
	key(index: number): string | null {
		return [...this.store.keys()][index] ?? null;
	}
	removeItem(key: string): void {
		this.store.delete(key);
	}
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

beforeEach(() => vi.stubGlobal("localStorage", new MemoryStorage()));
afterEach(() => vi.unstubAllGlobals());

function log(id: string, reviewedAt = "2026-12-17T08:00:00.000Z"): WordReviewLog {
	return {
		id,
		wordKey: "study",
		reviewedAt,
		rating: 3,
		stateBefore: 0,
		dueBefore: reviewedAt,
		scheduledDaysBefore: 0,
		elapsedDays: 0,
		stabilityBefore: 0,
		difficultyBefore: 0,
		stabilityAfter: 2.3,
		difficultyAfter: 3.6,
		dueAfter: "2026-12-20T08:00:00.000Z",
		scheduledDaysAfter: 3,
		source: "manual",
		early: false,
	};
}

describe("normalizeReviewLog", () => {
	it("nhận log hợp lệ và từ chối log thiếu/hỏng", () => {
		expect(normalizeReviewLog(log("a"))).toMatchObject({ id: "a", rating: 3 });
		expect(normalizeReviewLog({ ...log("a"), rating: 9 })).toBeNull();
		expect(normalizeReviewLog({ ...log("a"), reviewedAt: "x" })).toBeNull();
		expect(normalizeReviewLog(null)).toBeNull();
	});
});

describe("mergeReviewLogs", () => {
	it("union theo id, giữ bản remote khi trùng, sắp theo reviewedAt", () => {
		const local = [log("b", "2026-12-17T09:00:00.000Z"), log("a")];
		const remote = [{ ...log("a"), rating: 4 as const }, log("c", "2026-12-18T08:00:00.000Z")];
		const merged = mergeReviewLogs(local, remote);
		expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
		expect(merged[0]?.rating).toBe(4);
	});

	it("giữ cờ undone nếu một trong hai bản đã hoàn tác", () => {
		const local = [{ ...log("u"), undone: true }];
		const remote = [log("u")];
		expect(mergeReviewLogs(local, remote)[0]?.undone).toBe(true);
		expect(mergeReviewLogs(remote, local)[0]?.undone).toBe(true);
	});
});

describe("markReviewLogUndone", () => {
	it("đánh dấu đúng log, giữ nguyên các log khác và trả false khi không có id", () => {
		appendReviewLogs([log("a"), log("b")]);
		expect(markReviewLogUndone("a")).toBe(true);
		expect(loadReviewLogs().find((item) => item.id === "a")?.undone).toBe(true);
		expect(loadReviewLogs().find((item) => item.id === "b")?.undone).toBeUndefined();
		expect(markReviewLogUndone("missing")).toBe(false);
		expect(markReviewLogUndone("a", false)).toBe(true);
		expect(loadReviewLogs().find((item) => item.id === "a")?.undone).toBeUndefined();
	});
});

describe("appendReviewLogs", () => {
	it("ghi nối tiếp, không nhân đôi id cũ và giữ cap tối đa", () => {
		appendReviewLogs(log("a"));
		appendReviewLogs([{ ...log("a"), rating: 4 as const }, log("b")]);
		expect(loadReviewLogs().map((item) => item.id)).toEqual(["a", "b"]);

		const many = Array.from({ length: REVIEW_LOG_LIMIT + 5 }, (_, index) =>
			log(`bulk-${index}`, new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString()),
		);
		appendReviewLogs(many);
		expect(loadReviewLogs().length).toBe(REVIEW_LOG_LIMIT);
	});
});
