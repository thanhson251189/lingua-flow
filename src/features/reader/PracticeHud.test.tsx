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
			repeatGapSeconds: 2,
			shadowRounds: 2,
			shadowGapMode: "auto",
			recordingEnabled: true,
			autoHideText: false,
		},
		spokenPosition: 0,
		pass: 1,
		phase,
		gapDurationMs: phase === "gap" ? 4000 : 0,
		gapRemainingMs: phase === "gap" ? 3000 : 0,
		pausedPhase: null,
	};
}

function hud(
	sessionState: ListeningPracticeSession,
	recording: PracticeRecordingState,
	onToggleAutoHideText: () => void = noop,
): string {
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
			onToggleAutoHideText={onToggleAutoHideText}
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

	it("hàng nút đáy dùng items-stretch, nhãn gọn Nghe lại và whitespace-nowrap", () => {
		const html = hud(session("gap"), { ...idle, phase: "recording" });
		expect(html).toContain('aria-label="Nghe lại câu"');
		expect(html).toContain("whitespace-nowrap");
		expect(html).toContain("Nghe lại</button>");
		expect(html).not.toContain("Nghe lại câu</button>");
		expect(html).toContain("mt-2.5 flex items-stretch gap-1.5");
	});

	it("pha nghỉ Lặp câu >= 1s hiện đếm ngược và nút Lặp ngay; 0s (400ms) thì không", () => {
		const timedRest: ListeningPracticeSession = {
			config: {
				mode: "repeat",
				repeatCount: 3,
				repeatGapSeconds: 3,
				shadowRounds: 2,
				shadowGapMode: "auto",
				recordingEnabled: false,
				autoHideText: false,
			},
			spokenPosition: 0,
			pass: 2,
			phase: "rest",
			gapDurationMs: 3000,
			gapRemainingMs: 2400,
			pausedPhase: null,
		};
		const timedHtml = hud(timedRest, idle);
		expect(timedHtml).toContain("Nghỉ giữa lần lặp");
		expect(timedHtml).toContain("3s");
		expect(timedHtml).toContain("Lặp ngay</button>");

		const shortHtml = hud({ ...timedRest, gapDurationMs: 400, gapRemainingMs: 400 }, idle);
		expect(shortHtml).toContain("Chuẩn bị lặp lại...");
		expect(shortHtml).not.toContain("Lặp ngay</button>");
	});

	it("hiện nút bật/tắt Ẩn chữ trên HUD khi đang luyện", () => {
		const offHtml = hud(session("playing"), idle);
		expect(offHtml).toContain('aria-label="Bật tự ẩn chữ khi nghe"');
		expect(offHtml).toContain("Ẩn chữ</button>");

		const onState = session("playing");
		onState.config.autoHideText = true;
		const onHtml = hud(onState, idle);
		expect(onHtml).toContain('aria-label="Tắt tự ẩn chữ khi nghe"');
		expect(onHtml).toContain('aria-pressed="true"');
	});
});
