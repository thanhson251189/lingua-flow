import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReaderBottomBar } from "./ReaderBottomBar";
import type { PracticeRecordingState } from "./usePracticeRecorder";

const noop = () => {};

const idleRecording: PracticeRecordingState = {
	phase: "idle",
	error: null,
	lastTake: null,
	playingTake: false,
};

function renderBar(overrides: Partial<Parameters<typeof ReaderBottomBar>[0]> = {}): string {
	return renderToStaticMarkup(
		<ReaderBottomBar
			theme={{ barClassName: "bg-white/95", mutedClassName: "text-ink-3", isDark: false }}
			audio={{
				hasAudio: true,
				loading: false,
				isPlaying: false,
				spokenPosition: 0,
				spokenCount: 10,
				onPlay: noop,
				onPause: noop,
				onStepSentence: noop,
			}}
			tts={{
				isPlaying: false,
				speechRate: 1,
				canStepPrev: false,
				canStepNext: true,
				onToggle: noop,
				onStepSentence: noop,
				onCycleSpeed: noop,
			}}
			practice={{
				session: null,
				recording: idleRecording,
				onTogglePause: noop,
				onReplay: noop,
				onAdvance: noop,
				onStopRecording: noop,
				onStop: noop,
				onOpenSettings: noop,
				onRestartFinished: noop,
				onToggleRecordingPlayback: noop,
				onClearRecording: noop,
			}}
			navigation={{
				chapterIndex: 0,
				chapterCount: 1,
				pageIndex: 1,
				pageCount: 20,
				onSwitchChapter: noop,
				onScrollToPage: noop,
			}}
			onOpenDictation={noop}
			{...overrides}
		/>,
	);
}

describe("ReaderBottomBar", () => {
	it("ở trạng thái nghỉ hiện đủ hành động học và phân trang tách hàng", () => {
		const html = renderBar();
		expect(html).toContain("Nghe");
		expect(html).toContain("Luyện câu");
		expect(html).toContain("Nghe chép");
		expect(html).toContain("2 / 20");
		expect(html).toContain("Trước");
		expect(html).toContain("Sau");
	});

	it("khi đang phát audio thì hiện điều khiển phát/tạm dừng và ẩn phân trang", () => {
		const html = renderBar({
			audio: {
				hasAudio: true,
				loading: false,
				isPlaying: true,
				spokenPosition: 0,
				spokenCount: 10,
				onPlay: noop,
				onPause: noop,
				onStepSentence: noop,
			},
		});
		expect(html).toContain('aria-label="Tạm dừng"');
		expect(html).toContain("Luyện câu");
		expect(html).toContain("Nghe chép");
		expect(html).not.toContain("2 / 20");
	});
});
