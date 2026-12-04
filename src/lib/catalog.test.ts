import { describe, expect, it } from "vitest";
import { decodeAppewaBookPayload } from "./catalog";

describe("decodeAppewaBookPayload", () => {
	it("chuyển từ điển dạng mảng rút gọn thành WordHint", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "Chapter 1",
					sentences: [
						{
							id: "0-0",
							original: "Pride and Prejudice",
							translation: "Kiêu hãnh và định kiến",
							words: [
								["pride", "noun", "sự kiêu", "praɪd", 0, 5],
								["and", "cconj", "và", "ənd", 6, 9],
							],
						},
					],
				},
			],
		});

		expect(chapters).toHaveLength(1);
		expect(chapters[0]?.sentences[0]?.words).toEqual([
			{
				word: "pride",
				partOfSpeech: "noun",
				translation: "sự kiêu",
				ipa: "praɪd",
				textStart: 0,
				textEnd: 5,
			},
			{
				word: "and",
				partOfSpeech: "cconj",
				translation: "và",
				ipa: "ənd",
				textStart: 6,
				textEnd: 9,
			},
		]);
	});

	it("bỏ qua từ rỗng và không tạo words khi danh sách trống", () => {
		const chapters = decodeAppewaBookPayload({
			chapters: [
				{
					id: "ch-0",
					orderIndex: 0,
					title: "Chapter 1",
					sentences: [
						{
							id: "0-0",
							original: "Hello.",
							translation: "Xin chào.",
							words: [["", "", "", "", 0, 0]],
						},
						{ id: "0-1", original: "Bye.", translation: "Tạm biệt." },
					],
				},
			],
		});

		expect(chapters[0]?.sentences[0]?.words).toBeUndefined();
		expect(chapters[0]?.sentences[1]?.words).toBeUndefined();
	});

	it("ném lỗi khi payload sai định dạng", () => {
		expect(() => decodeAppewaBookPayload({})).toThrow("không đúng định dạng");
	});
});
