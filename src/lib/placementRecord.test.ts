import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPlacementRecord, savePlacementRecord } from "./placementRecord";

class MemoryStorage implements Storage {
	private store = new Map<string, string>();
	get length() {
		return this.store.size;
	}
	clear() {
		this.store.clear();
	}
	getItem(key: string) {
		return this.store.get(key) ?? null;
	}
	key(index: number) {
		return [...this.store.keys()][index] ?? null;
	}
	removeItem(key: string) {
		this.store.delete(key);
	}
	setItem(key: string, value: string) {
		this.store.set(key, value);
	}
}

beforeEach(() => vi.stubGlobal("localStorage", new MemoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe("placementRecord", () => {
	it("lưu và đọc lại kết quả hợp lệ", () => {
		const saved = savePlacementRecord(
			{
				level: "B1",
				score: 0.6,
				answered: 15,
				correct: 9,
				dontKnow: 1,
				skillProfile: { vocabulary: 0.8, grammar: 0.6, reading: 0.4 },
				weakSkills: ["reading"],
				hasEnoughData: true,
				levelStats: {
					A1: { answered: 3, correct: 3, accuracy: 1 },
					A2: { answered: 4, correct: 3, accuracy: 0.75 },
					B1: { answered: 4, correct: 2, accuracy: 0.5 },
					B2: { answered: 2, correct: 1, accuracy: 0.5 },
				},
				bankVersion: "1.0.0",
			},
			new Date("2026-12-18T09:00:00.000Z"),
		);
		expect(saved.level).toBe("B1");
		expect(loadPlacementRecord()).toMatchObject({
			level: "B1",
			completedAt: "2026-12-18T09:00:00.000Z",
			bankVersion: "1.0.0",
		});
	});

	it("dữ liệu hỏng hoặc sai level trả null; giá trị kỹ năng được kẹp 0..1", () => {
		localStorage.setItem("linguaflow.placement.v1", "{bad");
		expect(loadPlacementRecord()).toBeNull();
		localStorage.setItem(
			"linguaflow.placement.v1",
			JSON.stringify({ level: "C2", skillProfile: {} }),
		);
		expect(loadPlacementRecord()).toBeNull();
		localStorage.setItem(
			"linguaflow.placement.v1",
			JSON.stringify({ level: "A2", skillProfile: { vocabulary: 9, grammar: -2 }, score: 2 }),
		);
		const loaded = loadPlacementRecord();
		expect(loaded?.skillProfile).toEqual({ vocabulary: 1, grammar: 0, reading: 0 });
		expect(loaded?.score).toBe(1);
	});
});
