import { afterEach, describe, expect, it, vi } from "vitest";
import { expandAssembleSlots } from "../features/training/lesson/ExerciseCards";
import { lookupDictionaryWord, lookupDictionaryWordDetailed } from "./dictionary";
import { defaultStats, resetIfNewDay } from "./userStats";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("dictionary prototype safety", () => {
	it("không crash và không trả nhầm Object.prototype.constructor khi tra 'constructor'", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				new Response(JSON.stringify({ cat: { word: "cat", meanings: [] } }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				}),
			),
		);

		const entry = await lookupDictionaryWord("constructor");
		const detailed = await lookupDictionaryWordDetailed("constructor");
		expect(entry).toBeNull();
		expect(detailed.status).toBe("not_found");
	});
});

describe("expandAssembleSlots", () => {
	it("mở rộng segment.parts thành từng ô điền riêng cho bài spell/build", () => {
		const slots = expandAssembleSlots([
			{ blank: false, text: "Lee " },
			{ blank: true, text: "hangs", parts: ["h", "a", "n", "g", "s"] },
			{ blank: false, text: " out." },
		]);
		const blanks = slots.filter((slot) => slot.blank);
		expect(blanks).toHaveLength(5);
		expect(blanks.map((slot) => slot.expected).join("")).toBe("hangs");
	});
});

describe("resetIfNewDay timezone & same-day safety", () => {
	it("không xóa streak khi todayDay bị thiếu nhưng lastActiveDay là hôm nay hoặc tương lai gần", () => {
		const today = new Date(2026, 11, 7, 10, 0, 0);
		const sameDay = {
			...defaultStats(today),
			streak: 5,
			lastActiveDay: "2026-12-7",
			todayDay: "",
		};
		expect(resetIfNewDay(sameDay, today).streak).toBe(5);

		const shiftedBack = {
			...defaultStats(today),
			streak: 7,
			lastActiveDay: "2026-12-8",
			todayDay: "2026-12-8",
		};
		expect(resetIfNewDay(shiftedBack, today).streak).toBe(7);
	});
});
