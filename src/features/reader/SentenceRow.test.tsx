import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Sentence } from "../../types/models";
import { SentenceRow } from "./SentenceRow";

const sentence: Sentence = {
	id: "s1",
	original: "Hello world.",
	translation: "Xin chào thế giới.",
};

const noop = () => {};

function renderRow(hideOriginalText: boolean, isRevealed: boolean): string {
	return renderToStaticMarkup(
		<SentenceRow
			sentence={sentence}
			display={{
				fontSize: 20,
				textClass: "text-slate-900",
				isActive: false,
				showPlayButton: true,
				isAudioCurrent: false,
				isTranslationOpen: true,
				hideOriginalText,
				isRevealed,
			}}
			wordMarks={{ saved: new Set(), known: new Set(), ignored: new Set() }}
			actions={{
				onToggleTranslation: noop,
				onPlaySentence: noop,
				onTapWord: noop,
				onRevealSentence: noop,
			}}
		/>,
	);
}

describe("SentenceRow khi ẩn chữ", () => {
	it("câu đang mờ thì ẩn cả bong bóng dịch đã mở sẵn để không lộ đáp án", () => {
		const html = renderRow(true, false);
		expect(html).toContain("blur-[5px]");
		expect(html).not.toContain("Xin chào thế giới.");
	});

	it("khi câu hiện chữ (chưa ẩn hoặc đã mở riêng) thì bong bóng dịch hiển thị bình thường", () => {
		expect(renderRow(false, false)).toContain("Xin chào thế giới.");
		expect(renderRow(true, true)).toContain("Xin chào thế giới.");
	});
});
