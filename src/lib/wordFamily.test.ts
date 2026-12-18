import { describe, expect, it } from "vitest";
import { buildWordFamily } from "./wordFamily";
import type { WordFrequencyData } from "./wordFrequency";

function data(words: string[]): WordFrequencyData {
	const byWord = new Map(words.map((word, index) => [word, { word, zipf: 5, rank: index + 1 }]));
	return { entries: [...byWord.values()], byWord };
}

describe("buildWordFamily", () => {
	it("go: gợi ý các dạng bất quy tắc có trong dữ liệu tần suất", () => {
		expect(buildWordFamily("go", data(["go", "goes", "went", "gone", "going", "goal"]))).toEqual([
			"goes",
			"going",
			"went",
			"gone",
		]);
	});

	it("study: giữ biến thể -ies/-ied/-ing nếu tồn tại", () => {
		expect(
			buildWordFamily("study", data(["study", "studies", "studied", "studying", "student"])),
		).toEqual(["studies", "studied", "studying"]);
	});

	it("stop: thêm dạng nhân đôi phụ âm; lọc từ không có tần suất", () => {
		expect(buildWordFamily("stop", data(["stop", "stops", "stopped", "stopping"]))).toEqual([
			"stops",
			"stopped",
			"stopping",
		]);
	});

	it("không có dữ liệu hoặc từ rỗng thì rỗng", () => {
		expect(buildWordFamily("anything", null)).toEqual([]);
		expect(buildWordFamily("", data(["go"]))).toEqual([]);
	});
});
