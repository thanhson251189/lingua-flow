import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Sentence } from "../../types/models";
import { CurrentSentenceBar } from "./CurrentSentenceBar";

const sentence: Sentence = {
	id: "s1",
	original: "She sells seashells by the seashore.",
	translation: "Cô ấy bán vỏ sò bên bờ biển.",
	words: [],
};

function renderBar(target: Sentence): string {
	return renderToStaticMarkup(
		<CurrentSentenceBar
			sentence={target}
			fontSize={20}
			isDark={false}
			textClass="text-slate-900"
			onReplay={() => {}}
			onClose={() => {}}
		/>,
	);
}

describe("CurrentSentenceBar", () => {
	it("luôn hiện chữ câu đang nghe nhưng mặc định ẩn bản dịch", () => {
		const html = renderBar(sentence);
		expect(html).toContain("She sells seashells by the seashore.");
		expect(html).toContain("Câu đang nghe");
		expect(html).not.toContain("Cô ấy bán vỏ sò bên bờ biển.");
		expect(html).toContain('aria-label="Hiện bản dịch trên dải"');
		expect(html).toContain('aria-label="Nghe lại câu đang hiển thị"');
		expect(html).toContain('aria-label="Ẩn dải câu đang nghe"');
	});

	it("ẩn nút bản dịch khi câu chưa có bản dịch", () => {
		const html = renderBar({ ...sentence, translation: "" });
		expect(html).not.toContain('aria-label="Hiện bản dịch trên dải"');
	});
});
