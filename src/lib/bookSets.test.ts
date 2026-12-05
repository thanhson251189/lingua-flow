import { describe, expect, it } from "vitest";
import type { Book } from "../types/models";
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./bookSets";

function book(id: string, title: string, bookSetId?: string): Book {
	return {
		id,
		title,
		author: "EWA",
		description: "",
		level: "A2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "amber",
		isAppewa: true,
		bookSetId,
		chapters: [],
		createdAt: "2026-01-01T00:00:00.000Z",
	};
}

describe("gom sách theo bộ cấp độ", () => {
	it("gom theo bookSetId dù các bản có tiêu đề khác nhau", () => {
		const items = [
			book("a", "Twelve Years a Slave", "set-1"),
			book("b", "12 năm nô lệ", "set-1"),
			book("c", "Cuốn khác", "set-2"),
		];
		const first = items[0];
		expect(first ? bookSetKeyOf(first) : null).toBe("set:set-1");
		expect(groupBooksInto(items)).toHaveLength(2);
	});

	it("sách không có bookSetId vẫn gom theo tựa + tác giả như cũ", () => {
		const items = [book("a", "Cuốn sách"), book("b", "Cuốn sách")];
		expect(groupBooksInto(items)).toHaveLength(1);
	});

	it("bản đại diện ưu tiên bản có audio", () => {
		const noAudio = { ...book("a", "Sách"), audioUrl: null };
		const withAudio = { ...book("b", "Sách"), audioUrl: "https://example.com/a.mp3" };
		expect(
			pickDisplayVariant({ key: "k", title: "Sách", author: "EWA", variants: [noAudio, withAudio] })
				?.id,
		).toBe("b");
	});
});
