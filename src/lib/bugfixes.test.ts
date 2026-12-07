import { afterEach, describe, expect, it, vi } from "vitest";
import { expandAssembleSlots } from "../features/training/lesson/ExerciseCards";
import { dispatchBackAction, registerBackHandler } from "./backStack";
import { lookupDictionaryWord, lookupDictionaryWordDetailed } from "./dictionary";
import { countDueWords, selectDueWords } from "./spacedRepetition";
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

describe("backStack & countDueWords", () => {
	it("dispatchBackAction ưu tiên lớp đăng ký sau cùng (LIFO)", () => {
		const calls: string[] = [];
		const offA = registerBackHandler(() => {
			calls.push("A");
			return true;
		});
		const offB = registerBackHandler(() => {
			calls.push("B");
			return true;
		});
		expect(dispatchBackAction()).toBe(true);
		expect(calls).toEqual(["B"]);
		offB();
		expect(dispatchBackAction()).toBe(true);
		expect(calls).toEqual(["B", "A"]);
		offA();
		expect(dispatchBackAction()).toBe(false);
	});

	it("countDueWords đếm toàn bộ từ đến hạn thay vì bị khóa trần 20", () => {
		const now = new Date("2026-12-07T00:00:00Z");
		const words = Array.from({ length: 35 }, (_, i) => ({
			id: `w-${i}`,
			word: `word${i}`,
			normalizedWord: `word${i}`,
			translation: `nghia ${i}`,
			ipa: "",
			partOfSpeech: "",
			contextSentence: "",
			masteryLevel: 0,
			nextReviewAt: "2026-12-01T00:00:00Z",
			intervalDays: 1,
			easeFactor: 2.5,
			createdAt: "2026-12-01T00:00:00Z",
		}));
		expect(selectDueWords(words, 20, now)).toHaveLength(20);
		expect(countDueWords(words, now)).toBe(35);
	});
});
