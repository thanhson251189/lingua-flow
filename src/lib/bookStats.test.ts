import { describe, expect, it } from "vitest";
import {
	type BookStatsEntry,
	baselineKeyForLevel,
	baselineRankForLevel,
	coverageForLevel,
	estimatedNewWordsPer1000,
	i1Distance,
	isComfortableBook,
	studyBand,
} from "./bookStats";

function entry(coverage: Partial<Record<"2k" | "3k" | "5k" | "10k", number>>): BookStatsEntry {
	return {
		tokens: 1000,
		types: 300,
		sentences: 50,
		avgSentenceLength: 20,
		syllablesPerWord: 1.4,
		fleschKincaid: 5,
		fleschReadingEase: 80,
		coverage: { "2k": 70, "3k": 85, "5k": 90, "10k": 95, ...coverage },
	};
}

describe("baseline theo cấp", () => {
	it("A1 → 3k; A2/B1 → 5k; B2/C1 → 10k", () => {
		expect(baselineKeyForLevel("A1")).toBe("3k");
		expect(baselineKeyForLevel("A2")).toBe("5k");
		expect(baselineKeyForLevel("B1")).toBe("5k");
		expect(baselineKeyForLevel("B2")).toBe("10k");
		expect(baselineRankForLevel("A1")).toBe(3000);
		expect(baselineRankForLevel("B2")).toBe(10000);
	});

	it("coverageForLevel lấy đúng mốc", () => {
		const e = entry({ "3k": 96, "5k": 92 });
		expect(coverageForLevel(e, "A1")).toBe(96);
		expect(coverageForLevel(e, "A2")).toBe(92);
	});
});

describe("studyBand / i+1", () => {
	it("dải 95–98 là Vừa sức; >98 Dễ; <95 Khó", () => {
		expect(studyBand(94.9)).toBe("Khó");
		expect(studyBand(95)).toBe("Vừa sức");
		expect(studyBand(98)).toBe("Vừa sức");
		expect(studyBand(98.1)).toBe("Dễ");
	});

	it("isComfortableBook đúng biên 95 và 98", () => {
		expect(isComfortableBook(entry({ "5k": 95 }), "A2")).toBe(true);
		expect(isComfortableBook(entry({ "5k": 98 }), "B1")).toBe(true);
		expect(isComfortableBook(entry({ "5k": 98.1 }), "A2")).toBe(false);
		expect(isComfortableBook(entry({ "5k": 94.9 }), "A2")).toBe(false);
	});

	it("i1Distance gần 96.5 hơn thì nhỏ hơn; từ mới/1000 được suy ra", () => {
		const a = entry({ "5k": 96 });
		const b = entry({ "5k": 90 });
		expect(i1Distance(a, "A2")).toBeLessThan(i1Distance(b, "A2"));
		expect(estimatedNewWordsPer1000(a, "A2")).toBe(40);
		expect(estimatedNewWordsPer1000(b, "A2")).toBe(100);
	});
});
