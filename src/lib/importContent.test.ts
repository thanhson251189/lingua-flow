import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
	buildImportedBook,
	IMPORT_ACCEPT,
	parseImportedFile,
	parsePlainText,
	parseSubtitle,
} from "./importContent";

describe("parsePlainText", () => {
	it("tách chương theo heading markdown và câu theo dấu câu", () => {
		const doc = parsePlainText(
			"# Morning\n\nThe sun rises. Birds sing!\n\n# Night\n\nWe sleep. The moon is bright.",
			"my-story.md",
		);
		expect(doc.format).toBe("txt");
		expect(doc.title).toBe("my-story");
		expect(doc.chapters).toHaveLength(2);
		expect(doc.chapters[0]?.title).toBe("Morning");
		expect(doc.chapters[0]?.sentences.map((item) => item.original)).toEqual([
			"The sun rises.",
			"Birds sing!",
		]);
		expect(doc.chapters[1]?.sentences).toHaveLength(2);
		expect(doc.totalSentences).toBe(4);
	});

	it("có một heading thật thì không cảnh báo thiếu tiêu đề", () => {
		const doc = parsePlainText("# Only chapter\n\nOne sentence.", "one.txt");
		expect(doc.chapters).toHaveLength(1);
		expect(doc.warnings).toEqual([]);
	});

	it("văn bản không heading thành một chương; rỗng thì báo lỗi", () => {
		const doc = parsePlainText("One sentence.\nAnother sentence.", "notes.txt");
		expect(doc.chapters).toHaveLength(1);
		expect(doc.chapters[0]?.title).toBe("notes");
		expect(doc.warnings.length).toBe(1);
		expect(() => parsePlainText("   ", "x.txt")).toThrow();
	});

	it("bỏ liên kết markdown nhưng giữ chữ", () => {
		const doc = parsePlainText("Read [this guide](https://example.com) now.", "x.txt");
		expect(doc.chapters[0]?.sentences[0]?.original).toBe("Read this guide now.");
	});
});

describe("parseSubtitle", () => {
	it("SRT: giữ mốc ms, gộp dòng, bỏ thẻ HTML và entity", () => {
		const srt = `1
00:00:01,500 --> 00:00:03,250
Hello <i>there</i>.

2
00:00:04,000 --> 00:00:05,750
How are you?
Fine, thanks.`;
		const doc = parseSubtitle(srt, "clip.srt", "srt");
		expect(doc.format).toBe("srt");
		expect(doc.totalSentences).toBe(2);
		expect(doc.chapters[0]?.sentences[0]).toEqual({
			original: "Hello there.",
			audioStart: 1500,
			audioEnd: 3250,
		});
		expect(doc.chapters[0]?.sentences[1]?.original).toBe("How are you? Fine, thanks.");
		expect(doc.chapters[0]?.sentences[1]?.audioEnd).toBe(5750);
	});

	it("VTT: bỏ header WEBVTT kể cả khi không có dòng trống", () => {
		const vtt = `WEBVTT
00:01.000 --> 00:03.000
First cue
second line.

00:00:05.000 --> 00:00:07.000
Second cue.`;
		const doc = parseSubtitle(vtt, "clip.vtt", "vtt");
		expect(doc.format).toBe("vtt");
		expect(doc.chapters[0]?.sentences.map((item) => item.audioStart)).toEqual([1000, 5000]);
		expect(doc.chapters[0]?.sentences[0]?.original).toBe("First cue second line.");
	});

	it("không có cue hợp lệ thì báo lỗi tiếng Việt", () => {
		expect(() => parseSubtitle("không phải phụ đề", "x.srt", "srt")).toThrow(/SRT/);
		expect(() => parseSubtitle("WEBVTT", "x.vtt", "vtt")).toThrow(/VTT/);
	});
});

function sampleEpub(): Uint8Array {
	return zipSync({
		mimetype: strToU8("application/epub+zip"),
		"META-INF/container.xml": strToU8(
			`<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
		),
		"OEBPS/content.opf": strToU8(
			`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata><dc:title>My Book</dc:title></metadata><manifest><item id="c1" href="Text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="Text/ch2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
		),
		"OEBPS/Text/ch1.xhtml": strToU8(
			`<html><head><title>Ch 1</title></head><body><h1>First Light</h1><p>The sun rises. A new day begins.</p></body></html>`,
		),
		"OEBPS/Text/ch2.xhtml": strToU8(
			`<html><body><h1>Evening</h1><p>Stars shine above us.</p><p>The city sleeps.</p></body></html>`,
		),
	});
}

describe("parseEpub", () => {
	it("đọc container/OPF/spine, giữ thứ tự chương và nội dung", () => {
		const doc = parseImportedFile("my-book.epub", sampleEpub());
		expect(doc.format).toBe("epub");
		expect(doc.title).toBe("My Book");
		expect(doc.chapters.map((chapter) => chapter.title)).toEqual(["First Light", "Evening"]);
		expect(doc.chapters[0]?.sentences.map((item) => item.original)).toEqual([
			"First Light",
			"The sun rises.",
			"A new day begins.",
		]);
		expect(doc.chapters[1]?.sentences.length).toBe(3);
		expect(doc.totalSentences).toBe(6);
	});

	it("EPUB hỏng hoặc thiếu container báo lỗi rõ", () => {
		expect(() => parseImportedFile("bad.epub", strToU8("not a zip"))).toThrow(/EPUB/);
		const noContainer = zipSync({ mimetype: strToU8("application/epub+zip") });
		expect(() => parseImportedFile("x.epub", noContainer)).toThrow(/container/);
	});

	it("từ chối đuôi không hỗ trợ và file vượt 10 MB", () => {
		expect(() => parseImportedFile("a.pdf", strToU8("x"))).toThrow(/TXT/);
		expect(() => parseImportedFile("a.txt", new Uint8Array(11 * 1024 * 1024))).toThrow(/10 MB/);
	});
});

describe("buildImportedBook", () => {
	it("tạo Book custom theo chương được chọn, giữ audioStart/audioEnd", () => {
		const doc = parseSubtitle(
			"1\n00:00:01,000 --> 00:00:02,000\nHello.\n\n2\n00:00:03,000 --> 00:00:04,000\nBye.",
			"lesson.srt",
			"srt",
		);
		const book = buildImportedBook(doc, { title: " Bài nhập ", level: "A2" });
		expect(book.title).toBe("Bài nhập");
		expect(book.author).toBe("Bài đọc của bạn");
		expect(book.chapters[0]?.sentences[0]?.audioStart).toBe(1000);
		expect(book.chapters[0]?.sentences[0]?.translation).toBe("");
		expect(book.description).toContain("lesson.srt");
		expect(book.id.startsWith("book-")).toBe(true);
	});

	it("chỉ chọn một phần chương; không chọn gì thì báo lỗi", () => {
		const doc = parsePlainText("# A\n\nOne.\n\n# B\n\nTwo.", "x.txt");
		const book = buildImportedBook(doc, {
			title: "Chọn lọc",
			level: "A1",
			chapterIds: [doc.chapters[1]?.id ?? ""],
		});
		expect(book.chapters.map((chapter) => chapter.title)).toEqual(["B"]);
		expect(book.chapters[0]?.sentences[0]?.original).toBe("Two.");
		expect(() => buildImportedBook(doc, { title: "x", level: "A1", chapterIds: [] })).toThrow();
	});
});

describe("hằng số", () => {
	it("accept có đủ 5 định dạng", () => {
		for (const ext of [".txt", ".md", ".srt", ".vtt", ".epub"])
			expect(IMPORT_ACCEPT).toContain(ext);
	});
});
