import { describe, expect, it } from "vitest";
import type { ReadingProgress, SavedWord, WordReviewLog } from "../types/models";
import {
	mergeInventory,
	mergeProgress,
	mergeReviewLogs,
	mergeUserStats,
	mergeWordLists,
} from "./syncMerge";
import { defaultStats } from "./userStats";

function makeWord(
	normalizedWord: string,
	createdAt: string,
	overrides: Partial<SavedWord> = {},
): SavedWord {
	return {
		id: `word-${normalizedWord}`,
		word: normalizedWord,
		normalizedWord,
		translation: `nghĩa ${normalizedWord}`,
		ipa: "",
		partOfSpeech: "",
		contextSentence: "",
		masteryLevel: 0,
		nextReviewAt: createdAt,
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt,
		...overrides,
	};
}

function makeProgress(bookId: string, percent: number, updatedAt: string): ReadingProgress {
	return { bookId, chapterId: "", sentenceIndex: 0, percent, updatedAt };
}

describe("mergeWordLists", () => {
	it("hợp nhất từ cục bộ và cloud theo normalizedWord", () => {
		const local = [makeWord("apple", "2026-01-01T00:00:00.000Z")];
		const cloudWord = {
			...makeWord("apple", "2026-01-02T00:00:00.000Z"),
			translation: "quả táo (cloud)",
		};
		const merged = mergeWordLists(local, [
			cloudWord,
			makeWord("banana", "2026-01-01T00:00:00.000Z"),
		]);

		expect(merged).toHaveLength(2);
		expect(merged.find((word) => word.normalizedWord === "apple")?.translation).toBe(
			"quả táo (cloud)",
		);
	});

	it("giữ bản có lịch ôn SRS xa hơn khi trùng từ (không mất tiến độ học offline)", () => {
		const local = [
			makeWord("apple", "2026-01-01T00:00:00.000Z", {
				translation: "táo (local)",
				masteryLevel: 4,
				intervalDays: 30,
				nextReviewAt: "2026-03-01T00:00:00.000Z",
			}),
		];
		const cloud = [
			makeWord("apple", "2026-01-05T00:00:00.000Z", {
				translation: "táo (cloud)",
				masteryLevel: 1,
				intervalDays: 2,
				nextReviewAt: "2026-01-10T00:00:00.000Z",
			}),
		];

		const [merged] = mergeWordLists(local, cloud);
		expect(merged?.translation).toBe("táo (local)");
	});

	it("hòa nextReviewAt thì so masteryLevel rồi intervalDays", () => {
		const local = [
			makeWord("apple", "2026-01-01T00:00:00.000Z", {
				masteryLevel: 2,
				intervalDays: 10,
				nextReviewAt: "2026-02-01T00:00:00.000Z",
				translation: "táo (local)",
			}),
		];
		const cloud = [
			makeWord("apple", "2026-01-02T00:00:00.000Z", {
				masteryLevel: 3,
				intervalDays: 1,
				nextReviewAt: "2026-02-01T00:00:00.000Z",
				translation: "táo (cloud)",
			}),
		];

		expect(mergeWordLists(local, cloud)[0]?.translation).toBe("táo (cloud)");
	});

	it("sắp xếp từ mới tạo lên trước", () => {
		const merged = mergeWordLists(
			[makeWord("old", "2026-01-01T00:00:00.000Z")],
			[makeWord("new", "2026-02-01T00:00:00.000Z")],
		);
		expect(merged.map((word) => word.normalizedWord)).toEqual(["new", "old"]);
	});
});

describe("mergeProgress", () => {
	it("giữ tiến độ có updatedAt mới hơn cho từng sách", () => {
		const local = {
			bookA: makeProgress("bookA", 10, "2026-01-01T00:00:00.000Z"),
			bookB: makeProgress("bookB", 20, "2026-03-01T00:00:00.000Z"),
		};
		const cloud = {
			bookA: makeProgress("bookA", 90, "2026-02-01T00:00:00.000Z"),
			bookB: makeProgress("bookB", 30, "2026-01-15T00:00:00.000Z"),
		};

		const merged = mergeProgress(local, cloud);
		expect(merged.bookA?.percent).toBe(90);
		expect(merged.bookB?.percent).toBe(20);
	});

	it("so sánh updatedAt bằng getTime thay vì so chuỗi (Z vs +offset)", () => {
		// Bản cloud trông "mới hơn" khi so chuỗi (15 > 10) nhưng thực tế cũ hơn theo thời gian.
		const local = { bookA: makeProgress("bookA", 80, "2026-01-05T10:00:00.000Z") };
		const cloud = { bookA: makeProgress("bookA", 20, "2026-01-05T15:00:00+09:00") };

		expect(mergeProgress(local, cloud).bookA?.percent).toBe(80);
	});
});

describe("mergeUserStats", () => {
	it("so sánh đúng ngày giữa tháng 9 và tháng 10 kể cả dữ liệu cũ không có số 0", () => {
		const local = {
			...defaultStats(new Date(2026, 9, 1)),
			lastActiveDay: "2026-9-30",
			todayDay: "2026-9-30",
			todayMinutes: 5,
			xp: 100,
		};
		const remote = {
			...defaultStats(new Date(2026, 9, 1)),
			lastActiveDay: "2026-10-1",
			todayDay: "2026-10-1",
			todayMinutes: 12,
			xp: 150,
		};
		const merged = mergeUserStats(local, remote);
		expect(merged.lastActiveDay).toBe("2026-10-01");
		expect(merged.todayDay).toBe("2026-10-01");
		expect(merged.todayMinutes).toBe(12);
	});

	it("không hồi sinh coin đã tiêu khi thiết bị mới có tiến độ cao hơn", () => {
		const local = { ...defaultStats(), xp: 300, coins: 20, streakShields: 0, totalMinutes: 30 };
		const remote = { ...defaultStats(), xp: 200, coins: 100, streakShields: 2, totalMinutes: 20 };
		const merged = mergeUserStats(local, remote);
		expect(merged.xp).toBe(300);
		expect(merged.coins).toBe(20);
		expect(merged.streakShields).toBe(0);
	});

	it("giữ đúng coin vừa tiêu trong Shop nhờ updatedAt ngay cả khi XP không đổi", () => {
		const local = {
			...defaultStats(),
			xp: 200,
			coins: 20,
			updatedAt: "2026-12-07T10:05:00.000Z",
		};
		const remote = {
			...defaultStats(),
			xp: 200,
			coins: 100,
			updatedAt: "2026-12-07T10:00:00.000Z",
		};
		const merged = mergeUserStats(local, remote);
		expect(merged.coins).toBe(20);
	});

	it("máy mới tinh không ghi đè mục tiêu ngày trên cloud bằng mặc định 10 phút", () => {
		const freshLocal = { ...defaultStats(), dailyGoalMinutes: 10 };
		const remote = { ...defaultStats(), xp: 50, dailyGoalMinutes: 20 };
		const merged = mergeUserStats(freshLocal, remote);
		expect(merged.dailyGoalMinutes).toBe(20);
	});
});

describe("mergeInventory", () => {
	it("không làm mất lượt gợi ý vừa mua thêm (1 -> 2)", () => {
		const local = { hintTokens: 2, xpBoostUntil: null, updatedAt: "2026-12-07T10:05:00.000Z" };
		const remote = { hintTokens: 1, xpBoostUntil: null, updatedAt: "2026-12-07T10:00:00.000Z" };
		expect(mergeInventory(local, remote).hintTokens).toBe(2);
	});

	it("đồng bộ đúng về 0 khi tiêu lượt gợi ý cuối cùng (1 -> 0)", () => {
		const local = { hintTokens: 1, xpBoostUntil: null, updatedAt: "2026-12-07T10:00:00.000Z" };
		const remote = { hintTokens: 0, xpBoostUntil: null, updatedAt: "2026-12-07T10:05:00.000Z" };
		expect(mergeInventory(local, remote).hintTokens).toBe(0);
	});

	it("dữ liệu legacy không có updatedAt vẫn không xóa mất lượt gợi ý", () => {
		const local = { hintTokens: 1, xpBoostUntil: null };
		const remote = { hintTokens: 2, xpBoostUntil: null };
		expect(mergeInventory(local, remote).hintTokens).toBe(2);
	});
});

function srsCard(due: string, reps = 1) {
	return {
		due,
		stability: 5,
		difficulty: 4,
		elapsedDays: 0,
		scheduledDays: 5,
		learningSteps: 0,
		reps,
		lapses: 0,
		state: 2 as const,
	};
}

describe("mergeWordLists — FSRS LWW", () => {
	it("srsUpdatedAt mới hơn thắng dù due gần hơn (không còn 'due xa hơn thắng')", () => {
		const local = makeWord("apple", "2026-01-01T00:00:00.000Z", {
			translation: "táo (local mới)",
			srs: srsCard("2026-01-10T00:00:00.000Z", 2),
			srsUpdatedAt: "2026-02-01T00:00:00.000Z",
		});
		const cloud = makeWord("apple", "2026-01-01T00:00:00.000Z", {
			translation: "táo (cloud cũ)",
			srs: srsCard("2026-03-01T00:00:00.000Z", 1),
			srsUpdatedAt: "2026-01-15T00:00:00.000Z",
		});
		expect(mergeWordLists([local], [cloud])[0]?.translation).toBe("táo (local mới)");
		expect(mergeWordLists([cloud], [local])[0]?.translation).toBe("táo (local mới)");
	});

	it("bản cloud mới hơn theo srsUpdatedAt thì cloud thắng", () => {
		const local = makeWord("apple", "2026-01-01T00:00:00.000Z", {
			translation: "local",
			srs: srsCard("2026-02-01T00:00:00.000Z"),
			srsUpdatedAt: "2026-01-10T00:00:00.000Z",
		});
		const cloud = makeWord("apple", "2026-01-01T00:00:00.000Z", {
			translation: "cloud",
			srs: srsCard("2026-02-01T00:00:00.000Z"),
			srsUpdatedAt: "2026-01-11T00:00:00.000Z",
		});
		expect(mergeWordLists([local], [cloud])[0]?.translation).toBe("cloud");
	});

	it("một bên có srs thì bản có srs thắng", () => {
		const local = makeWord("apple", "2026-01-01T00:00:00.000Z", {
			translation: "local",
			srs: srsCard("2026-02-01T00:00:00.000Z"),
			srsUpdatedAt: "2026-01-10T00:00:00.000Z",
		});
		const cloud = makeWord("apple", "2026-01-01T00:00:00.000Z", { translation: "cloud" });
		expect(mergeWordLists([local], [cloud])[0]?.translation).toBe("local");
	});
});

describe("mergeReviewLogs", () => {
	it("union theo id, giữ bản remote khi trùng id và sắp theo reviewedAt", () => {
		const base: WordReviewLog = {
			id: "a",
			wordKey: "apple",
			reviewedAt: "2026-01-01T00:00:00.000Z",
			rating: 3,
			stateBefore: 0,
			dueBefore: "2026-01-01T00:00:00.000Z",
			scheduledDaysBefore: 0,
			elapsedDays: 0,
			stabilityBefore: 0,
			difficultyBefore: 0,
			stabilityAfter: 2.3,
			difficultyAfter: 3.6,
			dueAfter: "2026-01-04T00:00:00.000Z",
			scheduledDaysAfter: 3,
			source: "manual",
			early: false,
		};
		const local = [base, { ...base, id: "b", reviewedAt: "2026-01-03T00:00:00.000Z" }];
		const remote = [
			{ ...base, rating: 4 as const },
			{ ...base, id: "c", reviewedAt: "2026-01-02T00:00:00.000Z" },
		];
		const merged = mergeReviewLogs(local, remote);
		expect(merged.map((item) => item.id)).toEqual(["a", "c", "b"]);
		expect(merged[0]?.rating).toBe(4);
	});
});
