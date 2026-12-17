import { describe, expect, it } from "vitest";
import {
	getWordFrequency,
	sortWordsByFrequency,
	type WordFrequencyData,
	zipfBand,
} from "./wordFrequency";

function makeData(words: Array<[string, number]>): WordFrequencyData {
	const entries = words.map(([word, zipf], index) => ({ word, zipf, rank: index + 1 }));
	return { entries, byWord: new Map(entries.map((entry) => [entry.word, entry])) };
}

describe("getWordFrequency", () => {
	const data = makeData([
		["study", 5.2],
		["work", 5.8],
	]);

	it("tra exact rồi lemma ứng viên", () => {
		expect(getWordFrequency(data, "study")?.zipf).toBe(5.2);
		expect(getWordFrequency(data, "studies")?.word).toBe("study");
		expect(getWordFrequency(data, "Worked")?.word).toBe("work");
		expect(getWordFrequency(data, "serendipity")).toBeNull();
	});
});

describe("zipfBand", () => {
	it("phân dải đúng mốc", () => {
		expect(zipfBand(7.5)).toBe("Rất phổ biến");
		expect(zipfBand(5)).toBe("Phổ biến");
		expect(zipfBand(3.5)).toBe("Trung bình");
		expect(zipfBand(2)).toBe("Hiếm");
	});
});

describe("sortWordsByFrequency", () => {
	it("xếp giảm dần, từ thiếu dữ liệu cuối và giữ thứ tự gốc khi equal", () => {
		const data = makeData([
			["rare", 3.2],
			["common", 6.1],
			["mid", 4.7],
		]);
		const sorted = sortWordsByFrequency(
			[{ word: "unknown" }, { word: "rare" }, { word: "common" }, { word: "mid" }],
			(item) => item.word,
			data,
		);
		expect(sorted.map((item) => item.word)).toEqual(["common", "mid", "rare", "unknown"]);
	});
});
