import { describe, expect, it } from "vitest";
import {
	ANKI_COLUMNS,
	ankiFilename,
	buildAnkiTsv,
	escapeAnkiField,
	isValidAnkiItem,
} from "./ankiExport";

describe("escapeAnkiField", () => {
	it("đổi tab/xuống dòng thành khoảng trắng và gộp khoảng trắng", () => {
		expect(escapeAnkiField("  hello\t\nworld  ")).toBe("hello world");
		expect(escapeAnkiField(undefined)).toBe("");
	});
});

describe("buildAnkiTsv", () => {
	it("có directive chuẩn, 6 cột và escape đúng", () => {
		const tsv = buildAnkiTsv([
			{
				word: "colour",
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
		expect(lines[2]).toBe(`#columns:${ANKI_COLUMNS.join("\t")}`);
		expect(lines[3]).toBe("#tags column:6");
		expect(lines[4]).toBe("colour\tˈkʌlə\tnoun\tmàu sắc\tThe colour is nice.\tlinguaflow ielts");
		expect(tsv.endsWith("\n")).toBe(true);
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
