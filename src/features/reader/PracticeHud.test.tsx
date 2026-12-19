import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ListeningPracticeSession } from "./listeningMode";
import { PracticeHud } from "./PracticeHud";
import type { PracticeRecordingState } from "./usePracticeRecorder";

const noop = () => {};

function session(phase: ListeningPracticeSession["phase"]): ListeningPracticeSession {
	return {
		config: {
			mode: "shadowing",
			repeatCount: 3,
			shadowRounds: 2,
			shadowGapMode: "auto",
			recordingEnabled: true,
		},
		spokenPosition: 0,
		pass: 1,
		phase,
		gapDurationMs: phase === "gap" ? 4000 : 0,
		gapRemainingMs: phase === "gap" ? 3000 : 0,
		pausedPhase: null,
	};
}

function hud(sessionState: ListeningPracticeSession, recording: PracticeRecordingState): string {
	return renderToStaticMarkup(
		<PracticeHud
			session={sessionState}
			totalSpoken={29}
			isDark={false}
			recording={recording}
			onTogglePause={noop}
			onReplay={noop}
			onAdvanceNow={noop}
			onStopRecording={noop}
			onStop={noop}
			onOpenSettings={noop}
			onRestartFinished={noop}
			onToggleRecordingPlayback={noop}
			onClearRecording={noop}
		/>,
	);
}

describe("PracticeHud — điều khiển trong khoảng nhại", () => {
	const idle: PracticeRecordingState = {
		phase: "idle",
		error: null,
		lastTake: null,
		playingTake: false,
	};

	it("đang ghi âm thì hiện cả Dừng thu âm lẫn Tiếp ngay", () => {
		const html = hud(session("gap"), { ...idle, phase: "recording" });
		expect(html).toContain("Dừng thu âm</button>");
		expect(html).toContain("Tiếp ngay</button>");
		expect(html).not.toContain("Nghe bản ghi</button>");
	});

	it("đã có bản ghi thì hiện Nghe bản ghi, ẩn Dừng thu âm", () => {
		const html = hud(session("gap"), {
			...idle,
			lastTake: { url: "blob:x", durationMs: 3400, spokenPosition: 0 },
		});
		expect(html).toContain("Nghe bản ghi</button>");
		expect(html).not.toContain("Dừng thu âm</button>");
	});

	it("đang phát câu mẫu thì không hiện hai nút của gap", () => {
		const html = hud(session("playing"), idle);
		expect(html).not.toContain("Dừng thu âm</button>");
		expect(html).not.toContain("Tiếp ngay</button>");
	});
});
