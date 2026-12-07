import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	clearMistakes,
	loadMistakes,
	recordMistakes,
	resolveReviewedMistakes,
	saveMistakes,
	totalMistakes,
} from "./mistakes";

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

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("danh sách câu sai", () => {
	it("ghi nhận, gộp trùng và sắp xếp chỉ số câu sai", () => {
		recordMistakes("l1", [3, 1, 3]);
		expect(loadMistakes()).toEqual({ l1: [1, 3] });
	});

	it("ghi đè danh sách cũ của cùng bài và bỏ bài khi không còn câu sai", () => {
		recordMistakes("l1", [1, 2]);
		recordMistakes("l1", [4]);
		expect(loadMistakes()).toEqual({ l1: [4] });
		recordMistakes("l1", []);
		expect(loadMistakes()).toEqual({});
	});

	it("xoá câu sai của nhiều bài cùng lúc", () => {
		recordMistakes("l1", [1]);
		recordMistakes("l2", [2]);
		clearMistakes(["l1", "l2"]);
		expect(loadMistakes()).toEqual({});
	});

	it("đếm tổng số câu sai", () => {
		expect(totalMistakes({ a: [1, 2], b: [3] })).toBe(3);
		expect(totalMistakes({})).toBe(0);
	});

	it("bỏ qua dữ liệu hỏng thay vì crash", () => {
		localStorage.setItem("linguaflow.mistakes.v1", "{bad json");
		expect(loadMistakes()).toEqual({});
		saveMistakes({ l1: [2] });
		expect(loadMistakes()).toEqual({ l1: [2] });
	});

	it("lọc chỉ số không hợp lệ khi đọc", () => {
		localStorage.setItem(
			"linguaflow.mistakes.v1",
			JSON.stringify({ l1: [1, -2, "x", 3.5], l2: "bad" }),
		);
		expect(loadMistakes()).toEqual({ l1: [1] });
	});

	it("resolveReviewedMistakes chỉ xóa câu trả lời đúng và giữ nguyên câu vẫn sai hoặc chưa ôn", () => {
		recordMistakes("l1", [1, 2]);
		recordMistakes("l2", [5]);
		const next = resolveReviewedMistakes(
			[
				{ lessonId: "l1", exerciseIndex: 1 },
				{ lessonId: "l1", exerciseIndex: 2 },
			],
			[1], // vị trí 1 (câu 2 của l1) vẫn làm sai
		);
		expect(next).toEqual({ l1: [2], l2: [5] });
	});
});
