import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListeningPracticeConfig, SpokenSentenceItem } from "./listeningMode";
import { createListeningPracticeController } from "./listeningPracticeController";
import type { PracticeRecorderController } from "./usePracticeRecorder";

function makeItems(): SpokenSentenceItem[] {
	return [
		{
			index: 0,
			sentence: { id: "s1", original: "First.", translation: "", audioStart: 0, audioEnd: 1000 },
		},
		{
			index: 1,
			sentence: {
				id: "s2",
				original: "Second.",
				translation: "",
				audioStart: 1000,
				audioEnd: 2000,
			},
		},
	];
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function createFakeRecorder(
	prepareImpl: () => Promise<boolean> = async () => true,
): PracticeRecorderController {
	const rec: PracticeRecorderController = {
		state: { phase: "idle", error: null, lastTake: null, playingTake: false },
		prepare: vi.fn(prepareImpl),
		startTake: vi.fn(),
		finishTake: vi.fn(),
		cancelTake: vi.fn(),
		pauseTake: vi.fn(),
		resumeTake: vi.fn(),
		playLastTake: vi.fn(),
		stopPlayback: vi.fn(),
		clearLastTake: vi.fn(),
		releaseSession: vi.fn(),
	};
	return rec;
}

function setup(
	overrides: {
		hasAudio?: boolean;
		recorder?: PracticeRecorderController;
		speak?: () => Promise<void>;
	} = {},
) {
	const items = makeItems();
	const audio = {
		pause: vi.fn(),
		resume: vi.fn(),
		playFromMs: vi.fn(),
		playFromRatio: vi.fn(),
	};
	const recorder = overrides.recorder ?? createFakeRecorder();
	const onFocus = vi.fn();
	const onError = vi.fn();
	const speak = overrides.speak ?? vi.fn(async () => {});
	const stopSpeaking = vi.fn();
	const controller = createListeningPracticeController({
		getSpokenSentences: () => items,
		getSentenceRatios: () => [0, 0.5],
		getAudio: () => audio,
		getHasAudio: () => overrides.hasAudio ?? true,
		getSpeechSettings: () => ({ voiceLang: "en-US", speechRate: 1, voiceUri: "" }),
		getRecorder: () => recorder,
		speak,
		stopSpeaking,
		onFocus,
		onError,
		now: () => Date.now(),
		perfNow: () => Date.now(),
	});
	return { controller, audio, recorder, onFocus, onError, speak, stopSpeaking };
}

const REPEAT_CONFIG: ListeningPracticeConfig = {
	mode: "repeat",
	repeatCount: 2,
	repeatGapSeconds: 1,
	shadowRounds: 1,
	shadowGapMode: "auto",
	recordingEnabled: false,
	autoHideText: false,
};

const SHADOW_CONFIG: ListeningPracticeConfig = {
	mode: "shadowing",
	repeatCount: 1,
	repeatGapSeconds: 0,
	shadowRounds: 1,
	shadowGapMode: "auto",
	recordingEnabled: true,
	autoHideText: false,
};

describe("createListeningPracticeController", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("chế độ repeat lặp đủ số vòng, đếm ngược rest, chuyển câu và finished ở câu cuối", () => {
		const { controller, audio, onFocus } = setup();

		controller.start(REPEAT_CONFIG, 0);
		expect(controller.getSnapshot()).toMatchObject({
			spokenPosition: 0,
			pass: 1,
			phase: "playing",
		});
		expect(onFocus).toHaveBeenLastCalledWith(0);
		expect(audio.playFromMs).toHaveBeenLastCalledWith(0);

		// Kết thúc lần phát 1 → nghỉ rest 1s cho pass 2.
		controller.handleListeningEnd(1000);
		expect(controller.getSnapshot()).toMatchObject({
			spokenPosition: 0,
			pass: 2,
			phase: "rest",
		});

		vi.advanceTimersByTime(1000);
		expect(controller.getSnapshot()).toMatchObject({
			spokenPosition: 0,
			pass: 2,
			phase: "playing",
		});

		// Kết thúc lần phát 2 → chuyển sang câu 2 pass 1 (sau nghỉ ngắn).
		controller.handleListeningEnd(1000);
		expect(controller.getSnapshot()).toMatchObject({ spokenPosition: 1, pass: 1 });
		if (controller.getSnapshot()?.phase === "rest") {
			vi.advanceTimersByTime(1000);
		}
		expect(controller.getSnapshot()).toMatchObject({
			spokenPosition: 1,
			pass: 1,
			phase: "playing",
		});

		controller.handleListeningEnd(1000);
		if (controller.getSnapshot()?.phase === "rest") {
			vi.advanceTimersByTime(1000);
		}
		controller.handleListeningEnd(1000);
		expect(controller.getSnapshot()?.phase).toBe("finished");
	});

	it("shadowing ghi âm: chờ prepare, startTake/finishTake, stopTakeForReview và nghe lại tự pause", async () => {
		const prep = deferred<boolean>();
		const recorder = createFakeRecorder(() => prep.promise);
		const { controller } = setup({ recorder });

		controller.start(SHADOW_CONFIG, 0);
		expect(controller.getSnapshot()).toBeNull();
		expect(recorder.prepare).toHaveBeenCalledTimes(1);

		prep.resolve(true);
		await Promise.resolve();
		expect(controller.getSnapshot()).toMatchObject({ phase: "playing", spokenPosition: 0 });

		controller.handleListeningEnd(1000);
		expect(controller.getSnapshot()?.phase).toBe("gap");
		expect(recorder.startTake).toHaveBeenCalledWith(0);

		controller.stopTakeForReview();
		expect(recorder.finishTake).toHaveBeenCalledTimes(1);
		expect(controller.getSnapshot()).toMatchObject({
			phase: "gap",
			gapDurationMs: 0,
			gapRemainingMs: 0,
		});

		// Nghe lại bản ghi sẽ tự tạm dừng phiên đang mở.
		recorder.state = {
			phase: "idle",
			error: null,
			playingTake: false,
			lastTake: { url: "blob:test", durationMs: 800, spokenPosition: 0 },
		};
		controller.toggleRecordingPlayback();
		expect(controller.getSnapshot()).toMatchObject({ phase: "paused", pausedPhase: "gap" });
		expect(recorder.playLastTake).toHaveBeenCalledTimes(1);
	});

	it("jumpTo khi đang chờ quyền micro không ghi đè thao tác mới của người dùng", async () => {
		let callCount = 0;
		const secondPrep = deferred<boolean>();
		const recorder = createFakeRecorder(() => {
			callCount += 1;
			return callCount === 1 ? Promise.resolve(true) : secondPrep.promise;
		});
		const { controller } = setup({ recorder });

		controller.start(SHADOW_CONFIG, 0);
		await Promise.resolve();
		expect(controller.getSnapshot()?.spokenPosition).toBe(0);

		controller.jumpTo(1);
		// Người dùng bấm Tạm dừng trong lúc micro đang chờ quyền.
		controller.togglePause();
		expect(controller.getSnapshot()?.phase).toBe("paused");

		secondPrep.resolve(true);
		await Promise.resolve();
		expect(controller.getSnapshot()).toMatchObject({ phase: "paused", spokenPosition: 0 });
	});

	it("pause và resume bảo toàn thời gian còn lại của pha rest", () => {
		const { controller } = setup();
		controller.start(REPEAT_CONFIG, 0);
		controller.handleListeningEnd(1000);
		expect(controller.getSnapshot()?.phase).toBe("rest");

		vi.advanceTimersByTime(400);
		controller.togglePause();
		expect(controller.getSnapshot()).toMatchObject({
			phase: "paused",
			pausedPhase: "rest",
			gapRemainingMs: 600,
		});

		vi.advanceTimersByTime(2000);
		expect(controller.getSnapshot()?.phase).toBe("paused");

		controller.togglePause();
		expect(controller.getSnapshot()).toMatchObject({ phase: "rest" });
		vi.advanceTimersByTime(599);
		expect(controller.getSnapshot()?.phase).toBe("rest");
		vi.advanceTimersByTime(1);
		expect(controller.getSnapshot()?.phase).toBe("playing");
	});

	it("lỗi TTS gọi onError và xóa phiên; callback TTS cũ sau stop bị bỏ qua", async () => {
		const ttsCall = deferred<void>();
		const speak = vi.fn(() => ttsCall.promise);
		const { controller, onError } = setup({ hasAudio: false, speak });

		controller.start(REPEAT_CONFIG, 0);
		controller.stop();
		expect(controller.getSnapshot()).toBeNull();

		ttsCall.resolve();
		await Promise.resolve();
		expect(controller.getSnapshot()).toBeNull();
		expect(onError).not.toHaveBeenCalled();

		const failingSpeak = vi.fn(async () => {
			throw new Error("Lỗi TTS");
		});
		const second = setup({ hasAudio: false, speak: failingSpeak });
		second.controller.start(REPEAT_CONFIG, 0);
		await Promise.resolve();
		await Promise.resolve();
		expect(second.onError).toHaveBeenCalledWith("Lỗi TTS");
		expect(second.controller.getSnapshot()).toBeNull();
	});

	it("setAutoHideText bật/tắt ngay giữa phiên mà không ngắt audio hay đổi pha", () => {
		const { controller, audio } = setup();
		expect(controller.setAutoHideText(true)).toBeUndefined();
		expect(controller.getSnapshot()).toBeNull();

		controller.start({ ...REPEAT_CONFIG, autoHideText: false }, 0);
		const pauseCallsBefore = audio.pause.mock.calls.length;
		controller.setAutoHideText(true);
		expect(controller.getSnapshot()).toMatchObject({
			phase: "playing",
			spokenPosition: 0,
			pass: 1,
			config: { autoHideText: true },
		});
		expect(audio.pause.mock.calls.length).toBe(pauseCallsBefore);
		expect(audio.playFromMs).toHaveBeenCalledTimes(1);

		controller.setAutoHideText(false);
		expect(controller.getSnapshot()?.config.autoHideText).toBe(false);
	});
});
