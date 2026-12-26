import { useCallback, useEffect, useRef, useState } from "react";
import { speakWithSettings, stopSpeaking } from "../../lib/tts";
import {
	getSentenceAudioRange,
	type ListeningPracticeConfig,
	type ListeningPracticeSession,
	resolveAfterListening,
	resolveAfterShadowingGap,
	type SpokenSentenceItem,
} from "./listeningMode";
import type { BookAudioState } from "./useBookAudio";
import { type PracticeRecordingState, usePracticeRecorder } from "./usePracticeRecorder";

interface UseListeningPracticeArgs {
	spokenSentences: SpokenSentenceItem[];
	sentenceRatios: number[];
	audio: BookAudioState;
	hasAudio: boolean;
	voiceLang: string;
	speechRate: number;
	voiceUri: string;
	/** Cập nhật câu đang luyện để tô sáng, cuộn trang và lưu tiến độ đọc. */
	onFocus: (sentenceIndex: number) => void;
	onError: (message: string | null) => void;
}

export interface ListeningPracticeController {
	session: ListeningPracticeSession | null;
	recording: PracticeRecordingState;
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
}

/**
 * Điều khiển phiên luyện câu cho cả MP3 (mốc audioStart/audioEnd thật) và TTS.
 * Timer/chốt biên đọc trực tiếp trạng thái trong ref để callback không dùng state cũ;
 * mọi lần chuyển trạng thái đều tăng token để callback async cũ bị bỏ qua.
 */
export function useListeningPractice({
	spokenSentences,
	sentenceRatios,
	audio,
	hasAudio,
	voiceLang,
	speechRate,
	voiceUri,
	onFocus,
	onError,
}: UseListeningPracticeArgs): ListeningPracticeController {
	const [session, setSession] = useState<ListeningPracticeSession | null>(null);
	const sessionRef = useRef<ListeningPracticeSession | null>(null);
	const audioRef = useRef(audio);
	audioRef.current = audio;
	const spokenRef = useRef(spokenSentences);
	spokenRef.current = spokenSentences;
	const ratiosRef = useRef(sentenceRatios);
	ratiosRef.current = sentenceRatios;
	const hasAudioRef = useRef(hasAudio);
	hasAudioRef.current = hasAudio;
	const speechRef = useRef({ voiceLang, speechRate, voiceUri });
	speechRef.current = { voiceLang, speechRate, voiceUri };
	const onFocusRef = useRef(onFocus);
	onFocusRef.current = onFocus;
	const onErrorRef = useRef(onError);
	onErrorRef.current = onError;
	const runRef = useRef(0);
	const startAttemptRef = useRef(0);
	const waitSeqRef = useRef(0);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const deadlineRef = useRef<number | null>(null);
	const mountedRef = useRef(true);
	const boundaryRef = useRef<(listenedDurationMs: number) => void>(() => {});
	const recorder = usePracticeRecorder();
	const recorderRef = useRef(recorder);
	recorderRef.current = recorder;

	const commit = useCallback((next: ListeningPracticeSession | null) => {
		sessionRef.current = next;
		if (mountedRef.current) {
			setSession(next);
		}
	}, []);

	const clearWait = useCallback(() => {
		waitSeqRef.current += 1;
		if (timerRef.current !== null) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		if (tickRef.current !== null) {
			clearInterval(tickRef.current);
			tickRef.current = null;
		}
		deadlineRef.current = null;
	}, []);

	function lastSpokenPosition(): number {
		return Math.max(0, spokenRef.current.length - 1);
	}

	function finishSession(base: ListeningPracticeSession): void {
		runRef.current += 1;
		clearWait();
		audioRef.current.pause();
		recorderRef.current.releaseSession(true);
		commit({
			...base,
			phase: "finished",
			pausedPhase: null,
			gapDurationMs: 0,
			gapRemainingMs: 0,
		});
	}

	function beginPlaying(nextBase: ListeningPracticeSession): void {
		const item = spokenRef.current[nextBase.spokenPosition];
		if (!item) {
			finishSession(nextBase);
			return;
		}
		clearWait();
		runRef.current += 1;
		const run = runRef.current;
		const next: ListeningPracticeSession = {
			...nextBase,
			phase: "playing",
			pausedPhase: null,
			gapDurationMs: 0,
			gapRemainingMs: 0,
		};
		commit(next);
		onFocusRef.current(item.index);
		if (hasAudioRef.current) {
			if (typeof item.sentence.audioStart === "number") {
				void audioRef.current.playFromMs(item.sentence.audioStart);
			} else {
				void audioRef.current.playFromRatio(ratiosRef.current[nextBase.spokenPosition] ?? 0);
			}
			return;
		}
		void runTtsPass(run, next);
	}

	async function runTtsPass(run: number, active: ListeningPracticeSession): Promise<void> {
		const item = spokenRef.current[active.spokenPosition];
		if (!item) {
			finishSession(active);
			return;
		}
		const startedAt = performance.now();
		try {
			await speakWithSettings(item.sentence.original, speechRef.current);
		} catch (error) {
			if (run !== runRef.current) {
				return;
			}
			onErrorRef.current(error instanceof Error ? error.message : "Không phát được giọng đọc.");
			runRef.current += 1;
			clearWait();
			audioRef.current.pause();
			commit(null);
			return;
		}
		if (run !== runRef.current) {
			return;
		}
		const current = sessionRef.current;
		if (current?.phase !== "playing") {
			return;
		}
		if (current.spokenPosition !== active.spokenPosition || current.pass !== active.pass) {
			return;
		}
		handleListeningEnd(Math.max(1, Math.round(performance.now() - startedAt)));
	}

	function handleListeningEnd(listenedDurationMs: number): void {
		const current = sessionRef.current;
		if (current?.phase !== "playing") {
			return;
		}
		// Dừng ngay tại biên câu trước khi đổi pha để không lọt thêm âm thanh câu kế.
		audioRef.current.pause();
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
				recorderRef.current.startTake(current.spokenPosition);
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
	}

	/** Vào pha chờ (khoảng nhại hoặc nghỉ ngắn); `waitMs === null` = chờ người dùng bấm tiếp. */
	function startWait(
		base: ListeningPracticeSession,
		phase: "gap" | "rest",
		waitMs: number | null,
		totalMs: number = waitMs ?? 0,
	): void {
		clearWait();
		runRef.current += 1;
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
		const seq = waitSeqRef.current;
		const endsAt = Date.now() + waitMs;
		deadlineRef.current = endsAt;
		tickRef.current = setInterval(() => {
			if (waitSeqRef.current !== seq) {
				return;
			}
			const current = sessionRef.current;
			if (!current || current.phase !== phase) {
				return;
			}
			commit({ ...current, gapRemainingMs: Math.max(0, endsAt - Date.now()) });
		}, 100);
		timerRef.current = setTimeout(() => {
			if (waitSeqRef.current !== seq) {
				return;
			}
			timerRef.current = null;
			finishWait();
		}, waitMs);
	}

	function finishWait(): void {
		const current = sessionRef.current;
		if (!current || (current.phase !== "gap" && current.phase !== "rest")) {
			return;
		}
		// Chốt bản ghi trước khi đổi pha: stop() của MediaRecorder là bất đồng bộ nhưng
		// onstop sẽ tự cập nhật lastTake để HUD hiện nút nghe lại ngay sau đó.
		recorderRef.current.finishTake();
		clearWait();
		runRef.current += 1;
		audioRef.current.pause();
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
	}

	function start(config: ListeningPracticeConfig, spokenPosition: number): void {
		const count = spokenRef.current.length;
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
		runRef.current += 1;
		clearWait();
		audioRef.current.pause();
		void stopSpeaking();
		recorderRef.current.stopPlayback();
		recorderRef.current.cancelTake();
		recorderRef.current.clearLastTake();
		const startAttempt = ++startAttemptRef.current;
		if (showRecording) {
			commit(null);
			void recorderRef.current.prepare().then(() => {
				if (startAttemptRef.current !== startAttempt || !mountedRef.current) {
					return;
				}
				beginPlaying(initial);
			});
			return;
		}
		recorderRef.current.releaseSession(true);
		beginPlaying(initial);
	}

	function jumpTo(spokenPosition: number): void {
		const current = sessionRef.current;
		if (!current) {
			return;
		}
		// Phiên đã kết thúc thì stream micro đã nhả: mở lại như bắt đầu phiên mới.
		if (current.phase === "finished") {
			start(current.config, spokenPosition);
			return;
		}
		const count = spokenRef.current.length;
		if (count === 0) {
			finishSession(current);
			return;
		}
		const position = Math.min(count - 1, Math.max(0, Math.floor(spokenPosition)));
		const nextBase: ListeningPracticeSession = { ...current, spokenPosition: position, pass: 1 };
		clearWait();
		// Vô hiệu callback TTS/boundary cũ trong lúc chờ prepare để chúng không tự chuyển câu.
		runRef.current += 1;
		audioRef.current.pause();
		void stopSpeaking();
		recorderRef.current.stopPlayback();
		recorderRef.current.cancelTake();
		const showRecording = current.config.mode === "shadowing" && current.config.recordingEnabled;
		if (!showRecording) {
			recorderRef.current.releaseSession(true);
			beginPlaying(nextBase);
			return;
		}
		// Stream còn sống thì prepare trả về ngay; không commit(null) để HUD khỏi nháy mất.
		const startAttempt = ++startAttemptRef.current;
		void recorderRef.current.prepare().then(() => {
			if (startAttemptRef.current !== startAttempt || !mountedRef.current) {
				return;
			}
			// Chờ quyền micro có thể lâu: phiên bị thao tác khác đổi trong lúc đó
			// (Tạm dừng/Nghe lại/Tiếp ngay) thì tôn trọng thao tác mới.
			if (sessionRef.current !== current) {
				return;
			}
			beginPlaying(nextBase);
		});
	}

	function stop(): void {
		runRef.current += 1;
		startAttemptRef.current += 1;
		clearWait();
		audioRef.current.pause();
		void stopSpeaking();
		recorderRef.current.releaseSession(true);
		commit(null);
	}

	function pause(): void {
		const current = sessionRef.current;
		if (!current || current.phase === "paused" || current.phase === "finished") {
			return;
		}
		if (current.phase === "playing") {
			runRef.current += 1;
			if (hasAudioRef.current) {
				audioRef.current.pause();
			} else {
				void stopSpeaking();
			}
			clearWait();
			commit({ ...current, phase: "paused", pausedPhase: "playing" });
			return;
		}
		const remaining =
			deadlineRef.current !== null ? Math.max(0, deadlineRef.current - Date.now()) : 0;
		clearWait();
		audioRef.current.pause();
		recorderRef.current.pauseTake();
		commit({
			...current,
			phase: "paused",
			pausedPhase: current.phase,
			gapRemainingMs: Math.max(0, Math.round(remaining)),
		});
	}

	function resume(): void {
		const current = sessionRef.current;
		if (current?.phase !== "paused") {
			return;
		}
		recorderRef.current.stopPlayback();
		const pausedPhase = current.pausedPhase ?? "playing";
		if (pausedPhase === "playing") {
			if (hasAudioRef.current) {
				commit({ ...current, phase: "playing", pausedPhase: null });
				void audioRef.current.resume();
			} else {
				beginPlaying(current);
			}
			return;
		}
		if (pausedPhase === "gap" && current.gapDurationMs === 0) {
			commit({ ...current, phase: "gap", pausedPhase: null, gapRemainingMs: 0 });
			recorderRef.current.resumeTake();
			return;
		}
		const remaining = Math.max(1, Math.round(current.gapRemainingMs));
		startWait(
			{ ...current, phase: pausedPhase, pausedPhase: null },
			pausedPhase,
			remaining,
			current.gapDurationMs,
		);
		recorderRef.current.resumeTake();
	}

	function togglePause(): void {
		const current = sessionRef.current;
		if (!current || current.phase === "finished") {
			return;
		}
		if (current.phase === "paused") {
			resume();
			return;
		}
		pause();
	}

	function advanceNow(): void {
		const current = sessionRef.current;
		if (!current || (current.phase !== "gap" && current.phase !== "rest")) {
			return;
		}
		if (current.phase === "rest") {
			finishWait();
			return;
		}
		clearWait();
		runRef.current += 1;
		audioRef.current.pause();
		recorderRef.current.finishTake();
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
	}

	/** Chốt bản ghi giữa khoảng nhại nhưng vẫn ở nguyên câu: gap chuyển sang chờ người dùng bấm tiếp. */
	function stopTakeForReview(): void {
		const current = sessionRef.current;
		if (current?.phase !== "gap") {
			return;
		}
		clearWait();
		recorderRef.current.finishTake();
		commit({ ...current, gapDurationMs: 0, gapRemainingMs: 0 });
	}

	function replayCurrent(): void {
		const current = sessionRef.current;
		if (!current || current.phase === "finished") {
			return;
		}
		recorderRef.current.stopPlayback();
		recorderRef.current.cancelTake();
		beginPlaying(current);
	}

	function toggleRecordingPlayback(): void {
		const rec = recorderRef.current;
		if (rec.state.playingTake) {
			rec.stopPlayback();
			return;
		}
		if (!rec.state.lastTake) {
			return;
		}
		const current = sessionRef.current;
		if (current && current.phase !== "paused" && current.phase !== "finished") {
			// Nghe lại bản ghi cần yên lặng: tạm dừng audio/TTS và đồng hồ đếm ngược.
			pause();
		}
		rec.playLastTake();
	}

	function clearRecording(): void {
		recorderRef.current.clearLastTake();
	}

	boundaryRef.current = handleListeningEnd;

	const practiceInProgress =
		session !== null && session.phase !== "paused" && session.phase !== "finished";

	// Giữ màn hình sáng khi phiên luyện đang tự chạy (nhất là Shadowing tự đếm ngược):
	// nếu không, Android khóa màn hình giữa chừng sẽ treo timer/WebView và làm đứt phiên.
	useEffect(() => {
		if (!practiceInProgress) {
			return;
		}
		let sentinel: WakeLockSentinel | null = null;
		let disposed = false;
		const acquire = async () => {
			try {
				if (disposed || document.visibilityState !== "visible" || !navigator.wakeLock) {
					return;
				}
				const next = await navigator.wakeLock.request("screen");
				if (disposed) {
					void next.release();
					return;
				}
				sentinel = next;
			} catch {
				// Trình duyệt/WebView không hỗ trợ hoặc từ chối: chỉ ảnh hưởng việc giữ sáng màn hình.
			}
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible" && !sentinel) {
				void acquire();
			}
		};
		void acquire();
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			disposed = true;
			document.removeEventListener("visibilitychange", onVisibilityChange);
			if (sentinel) {
				void sentinel.release().catch(() => {});
			}
		};
	}, [practiceInProgress]);

	// Chốt biên câu bằng rAF khi đang phát MP3: nhanh hơn timeupdate (~4 lần/giây) rất nhiều,
	// nên không cần bù 120ms và không đọc lấn đầu câu kế. timeupdate vẫn cập nhật highlight.
	useEffect(() => {
		if (session?.phase !== "playing" || !hasAudio) {
			return;
		}
		const range = getSentenceAudioRange(
			spokenSentences,
			session.spokenPosition,
			audio.duration,
			sentenceRatios,
		);
		const endMs = range.endMs;
		// File MP3 có thể kết thúc ngay khi câu cuối vừa hết trước khi rAF kịp chốt biên.
		// `ended` khác với pause nên vẫn tính là hoàn thành lượt nghe, không kẹt “Đang nghe mẫu...”.
		if (audio.ended) {
			const durationMs = Math.max(
				range.startMs,
				Math.min(endMs ?? Number.POSITIVE_INFINITY, audio.duration * 1000),
			);
			boundaryRef.current(Math.max(0, durationMs - range.startMs));
			return;
		}
		if (endMs === null) {
			return;
		}
		if (!audio.playing) {
			return;
		}
		const { spokenPosition, pass } = session;
		let frame = 0;
		const check = () => {
			const current = sessionRef.current;
			if (
				current?.phase !== "playing" ||
				current.spokenPosition !== spokenPosition ||
				current.pass !== pass
			) {
				return;
			}
			if (audioRef.current.getCurrentTime() * 1000 >= endMs - 8) {
				boundaryRef.current(Math.max(0, endMs - range.startMs));
				return;
			}
			frame = requestAnimationFrame(check);
		};
		frame = requestAnimationFrame(check);
		return () => cancelAnimationFrame(frame);
	}, [
		session,
		hasAudio,
		audio.playing,
		audio.ended,
		audio.duration,
		spokenSentences,
		sentenceRatios,
	]);

	// Lỗi file MP3 giữa phiên: dừng phiên để không kẹt ở trạng thái “đang phát”.
	useEffect(() => {
		if (!audio.error || !sessionRef.current) {
			return;
		}
		runRef.current += 1;
		clearWait();
		audioRef.current.pause();
		recorderRef.current.releaseSession(true);
		commit(null);
	}, [audio.error, clearWait, commit]);

	useEffect(() => {
		// StrictMode dev chạy setup → cleanup → setup lại: phải bật lại cờ này, nếu không mọi
		// commit sau đó sẽ không tới được React state (audio vẫn phát nhưng HUD không xuất hiện).
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			runRef.current += 1;
			startAttemptRef.current += 1;
			waitSeqRef.current += 1;
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
			if (tickRef.current !== null) {
				clearInterval(tickRef.current);
			}
			audioRef.current.pause();
			void stopSpeaking();
		};
	}, []);

	return {
		session,
		recording: recorder.state,
		start,
		jumpTo,
		stop,
		togglePause,
		replayCurrent,
		advanceNow,
		stopTakeForReview,
		toggleRecordingPlayback,
		clearRecording,
	};
}
