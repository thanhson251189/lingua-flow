import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	ankiFilename,
	buildAnkiTsv,
	isValidAnkiItem,
	loadMinedMap,
	markWordsMined,
	saveMinedMap,
} from "./ankiMining";
import { STORAGE_KEYS } from "./storage";
import { MemoryStorage } from "./testHelpers";

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("ankiMining — TSV export", () => {
	it("có directive chuẩn, 6 cột và escape tab/xuống dòng đúng", () => {
		const tsv = buildAnkiTsv([
			{
				word: "  colour\t",
				ipa: "ˈkʌlə",
				partOfSpeech: "noun",
				meaning: "màu sắc",
				sentence: "The\tcolour\nis nice.",
				tags: "linguaflow ielts",
			},
		]);
		const lines = tsv.split("\n");
		expect(lines[0]).toBe("#separator:Tab");
		expect(lines[1]).toBe("#html:false");
		expect(lines[2]).toBe("#columns:Word\tIPA\tPart of speech\tMeaning\tContext sentence\tTags");
		expect(lines[3]).toBe("#tags column:6");
		expect(lines[4]).toBe("colour\tˈkʌlə\tnoun\tmàu sắc\tThe colour is nice.\tlinguaflow ielts");
		expect(tsv.endsWith("\n")).toBe(true);
	});

	it("trường tùy chọn bị bỏ trống hoặc undefined xuất ra ô rỗng, không in chữ undefined", () => {
		const tsv = buildAnkiTsv([{ word: "focus", meaning: "tập trung" }]);
		const lines = tsv.split("\n");
		expect(lines[4]).toBe("focus\t\t\ttập trung\t\t");
		expect(tsv).not.toContain("undefined");
	});

	it("isValidAnkiItem cần word và meaning", () => {
		expect(isValidAnkiItem({ word: "run", meaning: "chạy" })).toBe(true);
		expect(isValidAnkiItem({ word: "", meaning: "chạy" })).toBe(false);
		expect(isValidAnkiItem({ word: "run", meaning: "   " })).toBe(false);
	});

	it("đặt tên file theo ngày", () => {
		expect(ankiFilename(new Date(2026, 11, 17))).toBe("linguaflow-anki-2026-12-17.tsv");
	});
});

describe("ankiMining — mined tracking", () => {
	it("loadMinedMap bỏ mục hỏng khi đọc từ localStorage", () => {
		localStorage.setItem(
			STORAGE_KEYS.mined,
			JSON.stringify({
				run: { minedAt: "2026-12-17T00:00:00.000Z" },
				bad: { minedAt: "x" },
				nope: null,
			}),
		);
		expect(loadMinedMap()).toEqual({ run: { minedAt: "2026-12-17T00:00:00.000Z" } });

		localStorage.setItem(STORAGE_KEYS.mined, "null");
		expect(loadMinedMap()).toEqual({});
	});

	it("markWordsMined tạo bản đồ mới không sửa bản cũ và saveMinedMap lưu lại được", () => {
		const before = {};
		const next = markWordsMined(before, ["run", "study"], "2026-12-17T01:00:00.000Z");
		expect(before).toEqual({});
		saveMinedMap(next);
		expect(loadMinedMap()).toEqual({
			run: { minedAt: "2026-12-17T01:00:00.000Z" },
			study: { minedAt: "2026-12-17T01:00:00.000Z" },
		});
	});
});
