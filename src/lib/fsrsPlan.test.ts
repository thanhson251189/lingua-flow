import { describe, expect, it } from "vitest";
import type { SavedWord, WordReviewLog } from "../types/models";
import {
	applyBacklogSpread,
	buildBacklogSpreadPlan,
	captureSpreadUndoEntries,
	computeTodayReviewBudget,
	countReviewedToday,
	findLeechWords,
	forecastReviewLoad,
	formatForecastDayLabel,
	isDifficultWord,
	isEligibleForSpread,
	restoreBacklogSpread,
} from "./fsrsPlan";

const NOW = new Date(2026, 11, 18, 12, 0, 0);

function word(
	id: string,
	due: Date | string,
	options?: { lapses?: number; intervalDays?: number; stability?: number; state?: 0 | 1 | 2 | 3 },
): SavedWord {
	const dueIso = typeof due === "string" ? due : due.toISOString();
	const intervalDays = options?.intervalDays ?? 1;
	return {
		id,
		word: id,
		normalizedWord: id,
		translation: "nghĩa",
		ipa: "",
		partOfSpeech: "noun",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: dueIso,
		intervalDays,
		easeFactor: 2.5,
		createdAt: "2026-12-01T00:00:00.000Z",
		srs: {
			due: dueIso,
			stability: options?.stability ?? intervalDays,
			difficulty: 5,
			elapsedDays: intervalDays,
			scheduledDays: intervalDays,
			learningSteps: 0,
			reps: 2,
			lapses: options?.lapses ?? 0,
			state: options?.state ?? 2,
			lastReview: "2026-12-17T00:00:00.000Z",
		},
	};
}

describe("forecastReviewLoad", () => {
	it("dồn quá hạn/hôm nay vào cột đầu và đếm đúng cửa sổ 7 ngày", () => {
		const words = [
			word("overdue", new Date(2026, 11, 17, 8)),
			word("laterToday", new Date(2026, 11, 18, 20)),
			word("tomorrow", new Date(2026, 11, 19, 9)),
			word("day3", new Date(2026, 11, 21, 9)),
			word("outside", new Date(2026, 11, 25, 9)),
			word("bad", "not-a-date"),
		];
		const result = forecastReviewLoad(words, NOW, 7);
		expect(result).toHaveLength(7);
		expect(result.map((day) => day.count)).toEqual([2, 1, 0, 1, 0, 0, 0]);
		expect(result[0]?.dayKey).toBe("2026-12-18");
		expect(result[1]?.dayKey).toBe("2026-12-19");
	});

	it("days=0 trả rỗng; days=1 chỉ có hôm nay", () => {
		const words = [word("a", new Date(2026, 11, 18, 20)), word("b", new Date(2026, 11, 19, 8))];
		expect(forecastReviewLoad(words, NOW, 0)).toEqual([]);
		expect(forecastReviewLoad(words, NOW, 1).map((day) => day.count)).toEqual([1]);
	});
});

describe("từ khó (leech)", () => {
	it("lọc theo ngưỡng, sắp giảm dần và không tự sửa dữ liệu", () => {
		const words = [
			word("ok", NOW, { lapses: 1 }),
			word("hard", NOW, { lapses: 6 }),
			word("harder", NOW, { lapses: 8 }),
		];
		const before = JSON.stringify(words);
		expect(findLeechWords(words).map((item) => item.normalizedWord)).toEqual(["harder", "hard"]);
		expect(findLeechWords(words, 7).map((item) => item.normalizedWord)).toEqual(["harder"]);
		expect(isDifficultWord(words[1] as SavedWord)).toBe(true);
		expect(isDifficultWord(words[0] as SavedWord)).toBe(false);
		expect(JSON.stringify(words)).toBe(before);
	});
});

describe("Ngày nhẹ & Giãn tải (FSRS Nấc C)", () => {
	function makeLog(wordKey: string, at: Date, undone = false): WordReviewLog {
		return {
			id: `log-${wordKey}-${at.getTime()}`,
			wordKey,
			rating: 3,
			reviewedAt: at.toISOString(),
			source: "manual",
			early: false,
			stateBefore: 2,
			dueBefore: at.toISOString(),
			scheduledDaysBefore: 1,
			elapsedDays: 1,
			stabilityBefore: 1,
			difficultyBefore: 5,
			stabilityAfter: 3,
			difficultyAfter: 5,
			dueAfter: at.toISOString(),
			scheduledDaysAfter: 3,
			...(undone ? { undone: true } : {}),
		};
	}

	it("countReviewedToday bỏ qua lượt đã hoàn tác và gộp trùng cùng một từ", () => {
		const logs = [
			makeLog("apple", new Date(2026, 11, 18, 9)),
			makeLog("apple", new Date(2026, 11, 18, 11)),
			makeLog("banana", new Date(2026, 11, 18, 10), true),
			makeLog("cherry", new Date(2026, 11, 17, 23)),
			makeLog("date", new Date(2026, 11, 18, 8)),
		];
		expect(countReviewedToday(logs, NOW)).toBe(2);
	});

	it("computeTodayReviewBudget kẹp số thẻ còn lại theo giới hạn ngày nhẹ", () => {
		const words = Array.from({ length: 20 }, (_, i) => word(`w${i}`, new Date(2026, 11, 17, 8)));
		const logs = [
			makeLog("w0", new Date(2026, 11, 18, 9)),
			makeLog("w1", new Date(2026, 11, 18, 9)),
		];
		expect(computeTodayReviewBudget(words, logs, 0, NOW)).toEqual({
			totalDue: 20,
			reviewedToday: 2,
			remainingBudget: null,
			effectiveDueToday: 20,
			cappedByLimit: false,
		});
		expect(computeTodayReviewBudget(words, logs, 10, NOW)).toEqual({
			totalDue: 20,
			reviewedToday: 2,
			remainingBudget: 8,
			effectiveDueToday: 8,
			cappedByLimit: true,
		});
	});

	it("buildBacklogSpreadPlan bảo vệ thẻ interval < 3 ngày / chưa Review và giãn đều phần dư", () => {
		const words = [
			word("short1", new Date(2026, 11, 17, 8), { intervalDays: 1, stability: 100 }),
			word("short2", new Date(2026, 11, 17, 8), { intervalDays: 2, stability: 100 }),
			word("learning", new Date(2026, 11, 17, 8), { intervalDays: 5, state: 1, stability: 100 }),
			...Array.from({ length: 22 }, (_, i) =>
				word(`w${i}`, new Date(2026, 11, 17, 8), {
					intervalDays: 4 + i,
					stability: i + 1,
				}),
			),
		];
		expect(isEligibleForSpread(words[0] as SavedWord)).toBe(false);
		expect(isEligibleForSpread(words[2] as SavedWord)).toBe(false);
		expect(isEligibleForSpread(words[3] as SavedWord)).toBe(true);

		const plan = buildBacklogSpreadPlan(words, { spreadDays: 5, dailyCap: 10, now: NOW });
		expect(plan.protectedCount).toBe(3);
		expect(plan.todayCount).toBe(10);
		expect(plan.movedCount).toBe(15);
		expect(plan.previewBuckets[0]?.count).toBe(10);
		expect(plan.previewBuckets.slice(1, 6).map((b) => b.count)).toEqual([3, 3, 3, 3, 3]);

		const movedKeys = new Set(plan.updates.map((u) => u.normalizedWord));
		expect(movedKeys.has("short1")).toBe(false);
		expect(movedKeys.has("short2")).toBe(false);
		expect(movedKeys.has("learning")).toBe(false);
		// w0..w6 (stability thấp nhất trong nhóm đủ điều kiện) được giữ lại hôm nay
		expect(movedKeys.has("w0")).toBe(false);
		expect(movedKeys.has("w6")).toBe(false);
		// Thẻ interval ngắn hơn trong nhóm dời nhận ngày gần nhất
		const firstMove = plan.updates[0];
		const lastMove = plan.updates[plan.updates.length - 1];
		expect(firstMove?.normalizedWord).toBe("w7");
		expect(new Date(firstMove?.newDueIso ?? 0).getTime()).toBeLessThanOrEqual(
			new Date(lastMove?.newDueIso ?? 0).getTime(),
		);

		const { nextWords, changedWords } = applyBacklogSpread(words, plan.updates, NOW);
		expect(changedWords).toHaveLength(15);
		const changed = nextWords.find((w) => w.normalizedWord === "w21");
		expect(changed?.srs?.stability).toBe(22);
		expect(changed?.srsUpdatedAt).toBe(NOW.toISOString());
		expect(new Date(changed?.srs?.due ?? 0).getTime()).toBeGreaterThan(NOW.getTime());
	});

	it("hỗ trợ dailyCap = 0 khi đã ôn đủ mục tiêu ngày nhẹ nhưng vẫn giữ nguyên thẻ < 3 ngày", () => {
		const words = [
			word("newCard", new Date(2026, 11, 17, 8), { intervalDays: 1 }),
			word("mat1", new Date(2026, 11, 17, 8), { intervalDays: 5 }),
			word("mat2", new Date(2026, 11, 17, 8), { intervalDays: 10 }),
		];
		const plan = buildBacklogSpreadPlan(words, { spreadDays: 3, dailyCap: 0, now: NOW });
		expect(plan.protectedCount).toBe(1);
		expect(plan.todayCount).toBe(1);
		expect(plan.movedCount).toBe(2);
	});

	it("captureSpreadUndoEntries và restoreBacklogSpread chỉ khôi phục đúng thẻ đã dời", () => {
		const untouched = word("untouched", new Date(2026, 11, 17, 8), { intervalDays: 1 });
		const movedA = word("movedA", new Date(2026, 11, 17, 8), { intervalDays: 6 });
		const movedB = word("movedB", new Date(2026, 11, 17, 8), { intervalDays: 8 });
		const original = [untouched, movedA, movedB];
		const updates = [
			{ normalizedWord: "movedA", newDueIso: new Date(2026, 11, 20, 9).toISOString() },
			{ normalizedWord: "movedB", newDueIso: new Date(2026, 11, 21, 9).toISOString() },
		];

		const entries = captureSpreadUndoEntries(original, updates);
		expect(entries.map((entry) => entry.normalizedWord)).toEqual(["movedA", "movedB"]);

		const { nextWords } = applyBacklogSpread(original, updates, NOW);
		// Giả lập thẻ untouched vừa được sync đổi hạn giữa lúc người dùng chuẩn bị hoàn tác.
		const syncedLater = new Date(2026, 11, 29, 9).toISOString();
		const mutated = nextWords.map((item) =>
			item.normalizedWord === "untouched" ? { ...item, nextReviewAt: syncedLater } : item,
		);

		const restoreTime = new Date(2026, 11, 18, 12, 5, 0);
		const restored = restoreBacklogSpread(mutated, entries, restoreTime);
		expect(restored.changedWords.map((item) => item.normalizedWord)).toEqual(["movedA", "movedB"]);
		expect(
			restored.nextWords.find((item) => item.normalizedWord === "untouched")?.nextReviewAt,
		).toBe(syncedLater);
		expect(restored.nextWords.find((item) => item.normalizedWord === "movedA")?.nextReviewAt).toBe(
			movedA.nextReviewAt,
		);
		expect(restored.nextWords.find((item) => item.normalizedWord === "movedB")?.srs?.due).toBe(
			movedB.srs?.due,
		);
		expect(restored.nextWords.find((item) => item.normalizedWord === "movedA")?.srsUpdatedAt).toBe(
			restoreTime.toISOString(),
		);
	});

	it("formatForecastDayLabel định dạng nhất quán hôm nay, mai và DD/MM", () => {
		expect(formatForecastDayLabel("2026-12-18", 0)).toBe("Hôm nay");
		expect(formatForecastDayLabel("2026-12-18", 0, "Nay")).toBe("Nay");
		expect(formatForecastDayLabel("2026-12-19", 1)).toBe("Mai");
		expect(formatForecastDayLabel("2026-12-23", 5)).toBe("23/12");
	});
});
