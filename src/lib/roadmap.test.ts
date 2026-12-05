import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	buildRoadmap,
	completeLesson,
	emptyProgress,
	isUnitComplete,
	isUnitUnlocked,
	levelSummary,
	loadRoadmapProgress,
	ROADMAP_UNITS,
} from "./roadmap";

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

describe("lộ trình học", () => {
	it("sinh lộ trình cố định: 4 cấp × 4 chủ đề × 3 buổi", () => {
		const roadmap = buildRoadmap();
		expect(roadmap).toHaveLength(16);
		expect(roadmap.every((unit) => unit.lessons.length === 3)).toBe(true);
		expect(buildRoadmap().map((unit) => unit.id)).toEqual(roadmap.map((unit) => unit.id));
	});

	it("mở đơn vị kế tiếp sau khi hoàn thành đủ 3 buổi", () => {
		const first = ROADMAP_UNITS[0];
		const second = ROADMAP_UNITS[1];
		if (!first || !second) throw new Error("thiếu dữ liệu lộ trình");
		let progress = emptyProgress();
		expect(isUnitUnlocked(second, progress)).toBe(false);
		for (const lesson of first.lessons) {
			progress = completeLesson(progress, first, lesson.id).progress;
		}
		expect(isUnitComplete(first, progress)).toBe(true);
		expect(isUnitUnlocked(second, progress)).toBe(true);
	});

	it("chỉ thưởng đơn vị một lần khi đủ 3 buổi", () => {
		const unit = ROADMAP_UNITS[0];
		if (!unit) throw new Error("thiếu dữ liệu lộ trình");
		let progress = emptyProgress();
		let rewardCount = 0;
		for (const lesson of unit.lessons) {
			const result = completeLesson(progress, unit, lesson.id);
			progress = result.progress;
			if (result.unitReward) rewardCount += 1;
		}
		expect(rewardCount).toBe(1);
		const again = completeLesson(progress, unit, unit.lessons[0]?.id ?? "");
		expect(again.unitReward).toBeNull();
	});

	it("đọc tiến độ hỏng thì bắt đầu lại thay vì crash", () => {
		localStorage.setItem("linguaflow.roadmap.v1", "{bad json");
		expect(loadRoadmapProgress()).toEqual(emptyProgress());
	});

	it("tóm tắt cấp học trả đơn vị đang học", () => {
		const progress = emptyProgress();
		const summary = levelSummary(progress, "A1");
		expect(summary.completedUnits).toBe(0);
		expect(summary.totalUnits).toBe(4);
		expect(summary.currentUnit?.id).toBe("A1-1");
	});
});
