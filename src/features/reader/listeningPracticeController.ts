import {
	type ListeningPracticeConfig,
	type ListeningPracticeSession,
	resolveAfterListening,
	resolveAfterShadowingGap,
	type SpokenSentenceItem,
} from "./listeningMode";
import type { PracticeRecorderController } from "./usePracticeRecorder";

export interface SpeechSettings {
	voiceLang: string;
	speechRate: number;
	voiceUri: string;
}

export interface PracticeAudioControls {
	pause: () => void;
	resume: () => Promise<void> | void;
	playFromMs: (ms: number) => Promise<void> | void;
	playFromRatio: (ratio: number) => Promise<void> | void;
}

export interface ListeningPracticeControllerDeps {
	getSpokenSentences: () => SpokenSentenceItem[];
	getSentenceRatios: () => number[];
	getAudio: () => PracticeAudioControls;
	getHasAudio: () => boolean;
	getSpeechSettings: () => SpeechSettings;
	getRecorder: () => PracticeRecorderController;
	speak: (text: string, settings: SpeechSettings) => Promise<void>;
	stopSpeaking: () => Promise<void> | void;
	onFocus: (sentenceIndex: number) => void;
	onError: (message: string | null) => void;
	now?: () => number;
	perfNow?: () => number;
}

export interface ListeningPracticeController {
	subscribe: (listener: () => void) => () => void;
	getSnapshot: () => ListeningPracticeSession | null;
	start: (config: ListeningPracticeConfig, spokenPosition: number) => void;
	/** Chuyển phiên đang chạy sang câu khác từ Vòng 1, giữ nguyên phiên và stream micro đang mở. */
	jumpTo: (spokenPosition: number) => void;
	stop: () => void;
	togglePause: () => void;
	replayCurrent: () => void;
	advanceNow: () => void;
	/** Chốt bản ghi đang thu trong khoảng nhại, giữ nguyên câu để nghe lại. */
	stopTakeForReview: () => void;
	/** Phát/dừng bản ghi giọng vừa nói; tạm dừng phiên nếu đang chạy để nghe rõ. */
	toggleRecordingPlayback: () => void;
	/** Xoá bản ghi hiện tại (dừng phát nếu đang phát). */
	clearRecording: () => void;
	/** Cập nhật cờ tự ẩn chữ khi nghe ngay giữa phiên mà không dừng audio (không ghi đĩa). */
	setAutoHideText: (autoHideText: boolean) => void;
	/** Báo đã nghe hết lượt hiện tại (từ rAF chốt biên MP3 hoặc sự kiện ended). */
	handleListeningEnd: (listenedDurationMs: number) => void;
	/** Dừng phiên khi file MP3 gặp lỗi giữa chừng. */
	handleAudioError: () => void;
	/** Bật/tắt nhận cập nhật state (hỗ trợ React StrictMode setup → cleanup → setup). */
	activate: () => void;
	deactivate: () => void;
}

/**
 * Bộ điều khiển thuần (không phụ thuộc React) cho phiên luyện nghe lặp câu & shadowing.
 * Mọi lần chuyển trạng thái đều tăng token để callback async/timer cũ tự bị bỏ qua.
 */
export function createListeningPracticeController(
	deps: ListeningPracticeControllerDeps,
): ListeningPracticeController {
	const now = deps.now ?? (() => Date.now());
	const perfNow = deps.perfNow ?? (() => performance.now());

	let session: ListeningPracticeSession | null = null;
	let active = true;
	let runSeq = 0;
	let startAttemptSeq = 0;
	let waitSeq = 0;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let tick: ReturnType<typeof setInterval> | null = null;
	let deadline: number | null = null;
	const listeners = new Set<() => void>();

	const commit = (next: ListeningPracticeSession | null) => {
		session = next;
		if (!active) {
			return;
		}
		for (const listener of listeners) {
			listener();
		}
	};

	const clearWait = () => {
		waitSeq += 1;
		if (timer !== null) {
			clearTimeout(timer);
			timer = null;
		}
		if (tick !== null) {
			clearInterval(tick);
			tick = null;
		}
		deadline = null;
	};

	const lastSpokenPosition = () => Math.max(0, deps.getSpokenSentences().length - 1);

	const finishSession = (base: ListeningPracticeSession) => {
		runSeq += 1;
		clearWait();
		deps.getAudio().pause();
		deps.getRecorder().releaseSession(true);
		commit({
			...base,
			phase: "finished",
			pausedPhase: null,
			gapDurationMs: 0,
			gapRemainingMs: 0,
		});
	};

	const runTtsPass = async (run: number, currentActive: ListeningPracticeSession) => {
		const item = deps.getSpokenSentences()[currentActive.spokenPosition];
		if (!item) {
			finishSession(currentActive);
			return;
		}
		const startedAt = perfNow();
		try {
			await deps.speak(item.sentence.original, deps.getSpeechSettings());
		} catch (error) {
			if (run !== runSeq) {
				return;
			}
			deps.onError(error instanceof Error ? error.message : "Không phát được giọng đọc.");
			runSeq += 1;
			clearWait();
			deps.getAudio().pause();
			commit(null);
			return;
		}
		if (run !== runSeq) {
			return;
		}
		if (session?.phase !== "playing") {
			return;
		}
		if (
			session.spokenPosition !== currentActive.spokenPosition ||
			session.pass !== currentActive.pass
		) {
			return;
		}
		handleListeningEnd(Math.max(1, Math.round(perfNow() - startedAt)));
	};

	const beginPlaying = (nextBase: ListeningPracticeSession) => {
		const item = deps.getSpokenSentences()[nextBase.spokenPosition];
		if (!item) {
			finishSession(nextBase);
			return;
		}
		clearWait();
		runSeq += 1;
		const run = runSeq;
		const next: ListeningPracticeSession = {
			...nextBase,
			phase: "playing",
			pausedPhase: null,
			gapDurationMs: 0,
			gapRemainingMs: 0,
		};
		commit(next);
		deps.onFocus(item.index);
		if (deps.getHasAudio()) {
			if (typeof item.sentence.audioStart === "number") {
				void deps.getAudio().playFromMs(item.sentence.audioStart);
			} else {
				void deps.getAudio().playFromRatio(deps.getSentenceRatios()[nextBase.spokenPosition] ?? 0);
			}
			return;
		}
		void runTtsPass(run, next);
	};

	const finishWait = () => {
		const current = session;
		if (!current || (current.phase !== "gap" && current.phase !== "rest")) {
			return;
		}
		// Chốt bản ghi trước khi đổi pha: stop() của MediaRecorder là bất đồng bộ nhưng
		// onstop sẽ tự cập nhật lastTake để HUD hiện nút nghe lại ngay sau đó.
		deps.getRecorder().finishTake();
		clearWait();
		runSeq += 1;
		deps.getAudio().pause();
		if (current.phase === "rest") {
			beginPlaying(current);
			return;
		}
		const step = resolveAfterShadowingGap(
			current.config,
			current.spokenPosition,
			current.pass,
			lastSpokenPosition(),
		);
		if (step.type === "play") {
			beginPlaying({
				...current,
				spokenPosition: step.spokenPosition,
				pass: step.pass,
			});
			return;
		}
		finishSession(current);
	};

	/** Vào pha chờ (khoảng nhại hoặc nghỉ ngắn); `waitMs === null` = chờ người dùng bấm tiếp. */
	const startWait = (
		base: ListeningPracticeSession,
		phase: "gap" | "rest",
		waitMs: number | null,
		totalMs: number = waitMs ?? 0,
	) => {
		clearWait();
		runSeq += 1;
		commit({
			...base,
			phase,
			pausedPhase: null,
			gapDurationMs: totalMs,
			gapRemainingMs: waitMs ?? 0,
		});
		if (waitMs === null || waitMs <= 0) {
			return;
		}
		const seq = waitSeq;
		const endsAt = now() + waitMs;
		deadline = endsAt;
		tick = setInterval(() => {
			if (waitSeq !== seq) {
				return;
			}
			if (!session || session.phase !== phase) {
				return;
			}
			commit({ ...session, gapRemainingMs: Math.max(0, endsAt - now()) });
		}, 100);
		timer = setTimeout(() => {
			if (waitSeq !== seq) {
				return;
			}
			timer = null;
			finishWait();
		}, waitMs);
	};

	const handleListeningEnd = (listenedDurationMs: number) => {
		const current = session;
		if (current?.phase !== "playing") {
			return;
		}
		// Dừng ngay tại biên câu trước khi đổi pha để không lọt thêm âm thanh câu kế.
		deps.getAudio().pause();
		const step = resolveAfterListening(
			current.config,
			current.spokenPosition,
			current.pass,
			lastSpokenPosition(),
			listenedDurationMs,
		);
		if (step.type === "gap") {
			startWait(current, "gap", step.gapDurationMs);
			if (current.config.recordingEnabled) {
				deps.getRecorder().startTake(current.spokenPosition);
			}
			return;
		}
		if (step.type === "rest") {
			startWait({ ...current, pass: step.nextPass }, "rest", step.restDurationMs);
			return;
		}
		if (step.type === "play") {
			beginPlaying({
				...current,
				spokenPosition: step.spokenPosition,
				pass: step.pass,
			});
			return;
		}
		finishSession(current);
	};

	const start = (config: ListeningPracticeConfig, spokenPosition: number) => {
		const count = deps.getSpokenSentences().length;
		if (count === 0) {
			return;
		}
		const position = Math.min(count - 1, Math.max(0, Math.floor(spokenPosition)));
		const showRecording = config.mode === "shadowing" && config.recordingEnabled;
		const initial: ListeningPracticeSession = {
			config: { ...config },
			spokenPosition: position,
			pass: 1,
			phase: "playing",
			gapDurationMs: 0,
			gapRemainingMs: 0,
			pausedPhase: null,
		};
		runSeq += 1;
		clearWait();
		deps.getAudio().pause();
		void deps.stopSpeaking();
		const rec = deps.getRecorder();
		rec.stopPlayback();
		rec.cancelTake();
		rec.clearLastTake();
		const startAttempt = ++startAttemptSeq;
		if (showRecording) {
			commit(null);
			void rec.prepare().then(() => {
				if (startAttemptSeq !== startAttempt || !active) {
					return;
				}
				beginPlaying(initial);
			});
			return;
		}
		rec.releaseSession(true);
		beginPlaying(initial);
	};

	const jumpTo = (spokenPosition: number) => {
		const current = session;
		if (!current) {
			return;
		}
		// Phiên đã kết thúc thì stream micro đã nhả: mở lại như bắt đầu phiên mới.
		if (current.phase === "finished") {
			start(current.config, spokenPosition);
			return;
		}
		const count = deps.getSpokenSentences().length;
		if (count === 0) {
			finishSession(current);
			return;
		}
		const position = Math.min(count - 1, Math.max(0, Math.floor(spokenPosition)));
		const nextBase: ListeningPracticeSession = { ...current, spokenPosition: position, pass: 1 };
		clearWait();
		// Vô hiệu callback TTS/boundary cũ trong lúc chờ prepare để chúng không tự chuyển câu.
		runSeq += 1;
		deps.getAudio().pause();
		void deps.stopSpeaking();
		const rec = deps.getRecorder();
		rec.stopPlayback();
		rec.cancelTake();
		const showRecording = current.config.mode === "shadowing" && current.config.recordingEnabled;
		if (!showRecording) {
			rec.releaseSession(true);
			beginPlaying(nextBase);
			return;
		}
		// Stream còn sống thì prepare trả về ngay; không commit(null) để HUD khỏi nháy mất.
		const startAttempt = ++startAttemptSeq;
		void rec.prepare().then(() => {
			if (startAttemptSeq !== startAttempt || !active) {
				return;
			}
			// Chờ quyền micro có thể lâu: phiên bị thao tác khác đổi trong lúc đó
			// (Tạm dừng/Nghe lại/Tiếp ngay) thì tôn trọng thao tác mới.
			if (session !== current) {
				return;
			}
			beginPlaying(nextBase);
		});
	};

	const stop = () => {
		runSeq += 1;
		startAttemptSeq += 1;
		clearWait();
		deps.getAudio().pause();
		void deps.stopSpeaking();
		deps.getRecorder().releaseSession(true);
		commit(null);
	};

	const pause = () => {
		const current = session;
		if (!current || current.phase === "paused" || current.phase === "finished") {
			return;
		}
		if (current.phase === "playing") {
			runSeq += 1;
			if (deps.getHasAudio()) {
				deps.getAudio().pause();
			} else {
				void deps.stopSpeaking();
			}
			clearWait();
			commit({ ...current, phase: "paused", pausedPhase: "playing" });
			return;
		}
		const remaining = deadline !== null ? Math.max(0, deadline - now()) : 0;
		clearWait();
		deps.getAudio().pause();
		deps.getRecorder().pauseTake();
		commit({
			...current,
			phase: "paused",
			pausedPhase: current.phase,
			gapRemainingMs: Math.max(0, Math.round(remaining)),
		});
	};

	const resume = () => {
		const current = session;
		if (current?.phase !== "paused") {
			return;
		}
		deps.getRecorder().stopPlayback();
		const pausedPhase = current.pausedPhase ?? "playing";
		if (pausedPhase === "playing") {
			if (deps.getHasAudio()) {
				commit({ ...current, phase: "playing", pausedPhase: null });
				void deps.getAudio().resume();
			} else {
				beginPlaying(current);
			}
			return;
		}
		if (pausedPhase === "gap" && current.gapDurationMs === 0) {
			commit({ ...current, phase: "gap", pausedPhase: null, gapRemainingMs: 0 });
			deps.getRecorder().resumeTake();
			return;
		}
		const remaining = Math.max(1, Math.round(current.gapRemainingMs));
		startWait(
			{ ...current, phase: pausedPhase, pausedPhase: null },
			pausedPhase,
			remaining,
			current.gapDurationMs,
		);
		deps.getRecorder().resumeTake();
	};

	const togglePause = () => {
		const current = session;
		if (!current || current.phase === "finished") {
			return;
		}
		if (current.phase === "paused") {
			resume();
			return;
		}
		pause();
	};

	const advanceNow = () => {
		finishWait();
	};

	/** Chốt bản ghi giữa khoảng nhại nhưng vẫn ở nguyên câu: gap chuyển sang chờ người dùng bấm tiếp. */
	const stopTakeForReview = () => {
		const current = session;
		if (current?.phase !== "gap") {
			return;
		}
		clearWait();
		deps.getRecorder().finishTake();
		commit({ ...current, gapDurationMs: 0, gapRemainingMs: 0 });
	};

	const replayCurrent = () => {
		const current = session;
		if (!current || current.phase === "finished") {
			return;
		}
		deps.getRecorder().stopPlayback();
		deps.getRecorder().cancelTake();
		beginPlaying(current);
	};

	const toggleRecordingPlayback = () => {
		const rec = deps.getRecorder();
		if (rec.state.playingTake) {
			rec.stopPlayback();
			return;
		}
		if (!rec.state.lastTake) {
			return;
		}
		const current = session;
		if (current && current.phase !== "paused" && current.phase !== "finished") {
			// Nghe lại bản ghi cần yên lặng: tạm dừng audio/TTS và đồng hồ đếm ngược.
			pause();
		}
		rec.playLastTake();
	};

	const clearRecording = () => {
		deps.getRecorder().clearLastTake();
	};

	const setAutoHideText = (autoHideText: boolean) => {
		const current = session;
		if (!current || current.config.autoHideText === autoHideText) {
			return;
		}
		commit({ ...current, config: { ...current.config, autoHideText } });
	};

	const handleAudioError = () => {
		if (!session) {
			return;
		}
		runSeq += 1;
		clearWait();
		deps.getAudio().pause();
		deps.getRecorder().releaseSession(true);
		commit(null);
	};

	const activate = () => {
		active = true;
	};

	const deactivate = () => {
		active = false;
		runSeq += 1;
		startAttemptSeq += 1;
		clearWait();
		deps.getAudio().pause();
		void deps.stopSpeaking();
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => session,
		start,
		jumpTo,
		stop,
		togglePause,
		replayCurrent,
		advanceNow,
		stopTakeForReview,
		toggleRecordingPlayback,
		clearRecording,
		setAutoHideText,
		handleListeningEnd,
		handleAudioError,
		activate,
		deactivate,
	};
}
