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
			barClassName="bg-white/95"
			mutedClassName="text-ink-3"
			isDark={false}
			hasAudio
			audioLoading={false}
			isPlayingNow={false}
			isTtsPlaying={false}
			speechRate={1}
			audioSpokenPosition={0}
			spokenCount={10}
			activeSentenceIndex={0}
			canStepTtsPrev={false}
			canStepTtsNext
			chapterIndex={0}
			chapterCount={1}
			pageIndex={1}
			pageCount={20}
			practice={null}
			recording={idleRecording}
			onTogglePracticePause={noop}
			onReplayPractice={noop}
			onAdvancePractice={noop}
			onStopPracticeRecording={noop}
			onStopPractice={noop}
			onOpenPracticeSettings={noop}
			onRestartPracticeFinished={noop}
			onToggleRecordingPlayback={noop}
			onClearRecording={noop}
			onOpenDictation={noop}
			onStepAudioSentence={noop}
			onPauseAudio={noop}
			onPlayCurrentAudio={noop}
			onCycleSpeed={noop}
			onStepTtsSentence={noop}
			onToggleTtsPlayback={noop}
			onSwitchChapter={noop}
			onScrollToPage={noop}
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
		const html = renderBar({ isPlayingNow: true });
		expect(html).toContain('aria-label="Tạm dừng"');
		expect(html).toContain("Luyện câu");
		expect(html).toContain("Nghe chép");
		expect(html).not.toContain("2 / 20");
	});
});
