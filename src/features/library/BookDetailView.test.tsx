import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Book } from "../../types/models";
import { BookDetailView } from "./BookDetailView";

function makeBook(overrides: Partial<Book> = {}): Book {
	return {
		id: "b1",
		title: "Sample book",
		author: "Author",
		description: "Mô tả",
		level: "B1",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: "indigo",
		chapters: [],
		createdAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

function renderDetail(book: Book) {
	return renderToStaticMarkup(
		<BookDetailView
			book={book}
			variants={[book]}
			isFavorite={false}
			loadingChapters={false}
			onToggleFavorite={() => {}}
			onSelectVariant={() => {}}
			onRead={() => {}}
			onListen={() => {}}
			onBack={() => {}}
		/>,
	);
}

describe("BookDetailView — ghi chú giọng đọc sẵn", () => {
	it("ghi rõ Có giọng đọc sẵn và loại bản thu khi sách có audioUrl", () => {
		const html = renderDetail(
			makeBook({
				audioUrl: "https://storage.appewa.com/api/v1/files/audio-1",
				infographic: { voiceActing: "Phát thanh viên" },
			}),
		);
		expect(html).toContain("Có giọng đọc sẵn");
		expect(html).toContain("Bản thu MP3 · Phát thanh viên");
		expect(html).toContain('aria-label="Giải thích Giọng đọc sẵn"');
		expect(html).not.toContain("Chưa có giọng đọc sẵn");
	});

	it("dùng nhãn Bản thu của EWA khi audioUrl có nhưng thiếu voiceActing", () => {
		const html = renderDetail(makeBook({ audioUrl: "https://example.com/a.mp3" }));
		expect(html).toContain("Bản thu MP3 · Bản thu của EWA");
	});

	it("ghi rõ Chưa có giọng đọc sẵn và giọng máy TTS khi sách không có audioUrl", () => {
		const html = renderDetail(makeBook({ audioUrl: null }));
		expect(html).toContain("Chưa có giọng đọc sẵn");
		expect(html).toContain("Giọng máy trên thiết bị (TTS)");
		expect(html).not.toContain("Bản thu MP3 ·");
	});
});
