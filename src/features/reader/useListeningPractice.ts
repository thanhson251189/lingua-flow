import { useEffect, useRef, useSyncExternalStore } from "react";
import { speakWithSettings, stopSpeaking } from "../../lib/tts";
import {
	getSentenceAudioRange,
	type ListeningPracticeConfig,
	type ListeningPracticeSession,
	type SpokenSentenceItem,
} from "./listeningMode";
import { createListeningPracticeController } from "./listeningPracticeController";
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

export interface UseListeningPracticeResult {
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
	/** Cập nhật cờ tự ẩn chữ khi nghe ngay giữa phiên mà không dừng audio (không ghi đĩa). */
	setAutoHideText: (autoHideText: boolean) => void;
}

/**
 * Wrapper React mỏng cho `createListeningPracticeController`: nối `useSyncExternalStore`,
 * giữ sáng màn hình (WakeLock), chốt biên MP3 bằng rAF và xử lý vòng đời StrictMode.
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
}: UseListeningPracticeArgs): UseListeningPracticeResult {
	const recorder = usePracticeRecorder();
	const refs = useRef({
		spokenSentences,
		sentenceRatios,
		audio,
		hasAudio,
		speech: { voiceLang, speechRate, voiceUri },
		recorder,
		onFocus,
		onError,
	});
	refs.current = {
		spokenSentences,
		sentenceRatios,
		audio,
		hasAudio,
		speech: { voiceLang, speechRate, voiceUri },
		recorder,
		onFocus,
		onError,
	};

	const controllerRef = useRef<ReturnType<typeof createListeningPracticeController> | null>(null);
	if (!controllerRef.current) {
		controllerRef.current = createListeningPracticeController({
			getSpokenSentences: () => refs.current.spokenSentences,
			getSentenceRatios: () => refs.current.sentenceRatios,
			getAudio: () => refs.current.audio,
			getHasAudio: () => refs.current.hasAudio,
			getSpeechSettings: () => refs.current.speech,
			getRecorder: () => refs.current.recorder,
			speak: speakWithSettings,
			stopSpeaking,
			onFocus: (index) => refs.current.onFocus(index),
			onError: (message) => refs.current.onError(message),
		});
	}
	const controller = controllerRef.current;

	const session = useSyncExternalStore(
		controller.subscribe,
		controller.getSnapshot,
		controller.getSnapshot,
	);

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
				next.addEventListener("release", () => {
					if (sentinel === next) {
						sentinel = null;
					}
				});
				sentinel = next;
			} catch {
				// Trình duyệt/WebView không hỗ trợ hoặc từ chối: chỉ ảnh hưởng việc giữ sáng màn hình.
			}
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) {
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
		if (audio.ended) {
			const durationMs = Math.max(
				range.startMs,
				Math.min(endMs ?? Number.POSITIVE_INFINITY, audio.duration * 1000),
			);
			controller.handleListeningEnd(Math.max(0, durationMs - range.startMs));
			return;
		}
		if (endMs === null || !audio.playing) {
			return;
		}
		const { spokenPosition, pass } = session;
		let frame = 0;
		const check = () => {
			const current = controller.getSnapshot();
			if (
				current?.phase !== "playing" ||
				current.spokenPosition !== spokenPosition ||
				current.pass !== pass
			) {
				return;
			}
			if (refs.current.audio.getCurrentTime() * 1000 >= endMs - 8) {
				controller.handleListeningEnd(Math.max(0, endMs - range.startMs));
				return;
			}
			frame = requestAnimationFrame(check);
		};
		frame = requestAnimationFrame(check);
		return () => cancelAnimationFrame(frame);
	}, [
		controller,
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
		if (!audio.error) {
			return;
		}
		controller.handleAudioError();
	}, [audio.error, controller]);

	// StrictMode dev chạy setup → cleanup → setup lại: phải bật lại cờ active trong setup.
	useEffect(() => {
		controller.activate();
		return () => {
			controller.deactivate();
		};
	}, [controller]);

	return {
		session,
		recording: recorder.state,
		start: controller.start,
		jumpTo: controller.jumpTo,
		stop: controller.stop,
		togglePause: controller.togglePause,
		replayCurrent: controller.replayCurrent,
		advanceNow: controller.advanceNow,
		stopTakeForReview: controller.stopTakeForReview,
		toggleRecordingPlayback: controller.toggleRecordingPlayback,
		clearRecording: controller.clearRecording,
		setAutoHideText: controller.setAutoHideText,
	};
}
