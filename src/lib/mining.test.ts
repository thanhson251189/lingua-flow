import { describe, expect, it } from "vitest";
import { isWordMined, markWordsMined, normalizeMinedMap } from "./mining";

describe("mining map", () => {
	it("normalize bỏ mục hỏng", () => {
		expect(
			normalizeMinedMap({
				run: { minedAt: "2026-12-17T00:00:00.000Z" },
				bad: { minedAt: "x" },
				nope: null,
			}),
		).toEqual({ run: { minedAt: "2026-12-17T00:00:00.000Z" } });
		expect(normalizeMinedMap(null)).toEqual({});
	});

	it("markWordsMined thêm mốc, không sửa map cũ, và isWordMined nhận đúng", () => {
		const before = {};
		const next = markWordsMined(before, ["run", "study"], "2026-12-17T01:00:00.000Z");
		expect(next.run?.minedAt).toBe("2026-12-17T01:00:00.000Z");
		expect(before).toEqual({});
		expect(isWordMined(next, "run")).toBe(true);
		expect(isWordMined(next, "eat")).toBe(false);
	});
});
