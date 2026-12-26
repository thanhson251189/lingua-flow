import { useEffect, useRef, useState } from "react";
import { chooseRecorderMimeType, describeMicrophoneError } from "./practiceRecorder";

export type RecorderPhase = "idle" | "requesting" | "recording" | "paused" | "error";

export interface RecordingTake {
	url: string;
	durationMs: number;
	/** Vị trí câu (trong danh sách câu được đọc) mà bản ghi thuộc về. */
	spokenPosition: number;
}

export interface PracticeRecordingState {
	phase: RecorderPhase;
	error: string | null;
	lastTake: RecordingTake | null;
	playingTake: boolean;
}

export interface PracticeRecorderController {
	state: PracticeRecordingState;
	/** Xin quyền + mở stream một lần cho cả phiên; gọi trước khi bắt đầu luyện. */
	prepare: () => Promise<boolean>;
	startTake: (spokenPosition: number) => void;
	finishTake: () => void;
	cancelTake: () => void;
	pauseTake: () => void;
	resumeTake: () => void;
	playLastTake: () => void;
	stopPlayback: () => void;
	clearLastTake: () => void;
	/** Dừng mọi thứ của phiên (thu, phát lại, stream); tuỳ chọn xoá bản ghi. */
	releaseSession: (clearLast?: boolean) => void;
}

const INITIAL_STATE: PracticeRecordingState = {
	phase: "idle",
	error: null,
	lastTake: null,
	playingTake: false,
};

/**
 * Thu âm khoảng nhại của Shadowing bằng MediaRecorder (WebM Opus trên Android/Chrome).
 * Stream được xin một lần đầu phiên rồi tái dùng cho từng gap để tránh nhấp nháy quyền micro;
 * bản ghi chỉ nằm trong bộ nhớ (object URL), không lưu DB, và luôn bị thu hồi khi thay/xoá.
 */
export function usePracticeRecorder(): PracticeRecorderController {
	const [state, setState] = useState<PracticeRecordingState>(INITIAL_STATE);
	const stateRef = useRef<PracticeRecordingState>(INITIAL_STATE);
	const mountedRef = useRef(true);
	const streamRef = useRef<MediaStream | null>(null);
	const recorderRef = useRef<MediaRecorder | null>(null);
	const chunksRef = useRef<Blob[]>([]);
	const takeMetaRef = useRef<{ spokenPosition: number } | null>(null);
	const startedAtRef = useRef(0);
	const pausedAtRef = useRef<number | null>(null);
	const pausedTotalRef = useRef(0);
	const discardRef = useRef(false);
	const takeSeqRef = useRef(0);
	const prepareSeqRef = useRef(0);
	const playbackRef = useRef<HTMLAudioElement | null>(null);
	const lastUrlRef = useRef<string | null>(null);
	const preparePromiseRef = useRef<Promise<boolean> | null>(null);

	function patchState(patch: Partial<PracticeRecordingState>): void {
		const next = { ...stateRef.current, ...patch };
		stateRef.current = next;
		if (mountedRef.current) {
			setState(next);
		}
	}

	function elapsedMs(): number {
		if (startedAtRef.current <= 0) {
			return 0;
		}
		const end = pausedAtRef.current ?? performance.now();
		return Math.max(0, end - startedAtRef.current - pausedTotalRef.current);
	}

	function stopStreamTracks(): void {
		const stream = streamRef.current;
		if (!stream) {
			return;
		}
		streamRef.current = null;
		for (const track of stream.getTracks()) {
			track.stop();
		}
	}

	function stopPlaybackInternal(): void {
		const audio = playbackRef.current;
		if (!audio) {
			return;
		}
		playbackRef.current = null;
		audio.onended = null;
		audio.onerror = null;
		try {
			audio.pause();
			audio.currentTime = 0;
		} catch {
			// Thẻ audio đã bị trình duyệt thu hồi.
		}
		if (stateRef.current.playingTake) {
			patchState({ playingTake: false });
		}
	}

	function revokeLastUrl(): void {
		if (lastUrlRef.current) {
			URL.revokeObjectURL(lastUrlRef.current);
			lastUrlRef.current = null;
		}
	}

	function clearLastTake(): void {
		stopPlaybackInternal();
		revokeLastUrl();
		if (stateRef.current.lastTake !== null || stateRef.current.playingTake) {
			patchState({ lastTake: null, playingTake: false });
		}
	}

	async function prepare(): Promise<boolean> {
		const activeStream = streamRef.current;
		if (activeStream?.getAudioTracks().some((track) => track.readyState === "live")) {
			if (stateRef.current.error) {
				patchState({ phase: "idle", error: null });
			}
			return true;
		}
		if (preparePromiseRef.current) {
			return preparePromiseRef.current;
		}
		if (
			typeof navigator === "undefined" ||
			!navigator.mediaDevices?.getUserMedia ||
			typeof MediaRecorder === "undefined"
		) {
			patchState({
				phase: "error",
				error: "Thiết bị chưa hỗ trợ ghi âm — vẫn luyện bình thường.",
			});
			return false;
		}
		patchState({ phase: "requesting", error: null });
		const seq = ++prepareSeqRef.current;
		const promise = (async () => {
			try {
				const stream = await navigator.mediaDevices.getUserMedia({
					audio: {
						channelCount: 1,
						echoCancellation: false,
						noiseSuppression: true,
						autoGainControl: true,
					},
				});
				if (!mountedRef.current || seq !== prepareSeqRef.current) {
					for (const track of stream.getTracks()) {
						track.stop();
					}
					return false;
				}
				stopStreamTracks();
				streamRef.current = stream;
				patchState({ phase: "idle", error: null });
				return true;
			} catch (error) {
				if (!mountedRef.current || seq !== prepareSeqRef.current) {
					return false;
				}
				patchState({ phase: "error", error: describeMicrophoneError(error) });
				return false;
			}
		})();
		preparePromiseRef.current = promise;
		try {
			return await promise;
		} finally {
			if (preparePromiseRef.current === promise) {
				preparePromiseRef.current = null;
			}
		}
	}

	function startTake(spokenPosition: number): void {
		const stream = streamRef.current;
		if (!stream || typeof MediaRecorder === "undefined") {
			return;
		}
		if (recorderRef.current && recorderRef.current.state !== "inactive") {
			return;
		}
		const supported = (mimeType: string) =>
			typeof MediaRecorder.isTypeSupported === "function" &&
			MediaRecorder.isTypeSupported(mimeType);
		const mimeType = chooseRecorderMimeType(supported);
		let recorder: MediaRecorder;
		try {
			recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
		} catch {
			try {
				recorder = new MediaRecorder(stream);
			} catch {
				patchState({
					phase: "error",
					error: "Không bắt đầu được ghi âm — vẫn luyện bình thường.",
				});
				return;
			}
		}

		const seq = ++takeSeqRef.current;
		chunksRef.current = [];
		discardRef.current = false;
		takeMetaRef.current = { spokenPosition };
		startedAtRef.current = performance.now();
		pausedAtRef.current = null;
		pausedTotalRef.current = 0;

		recorder.ondataavailable = (event) => {
			if (event.data && event.data.size > 0) {
				chunksRef.current.push(event.data);
			}
		};
		recorder.onerror = () => {
			if (recorderRef.current !== recorder) {
				return;
			}
			// Vô hiệu hoá onstop sắp bắn để lỗi không bị ghi đè thành idle.
			takeSeqRef.current += 1;
			discardRef.current = true;
			recorderRef.current = null;
			takeMetaRef.current = null;
			startedAtRef.current = 0;
			pausedAtRef.current = null;
			pausedTotalRef.current = 0;
			patchState({ phase: "error", error: "Ghi âm bị lỗi — vẫn luyện bình thường." });
		};
		recorder.onstop = () => {
			if (seq !== takeSeqRef.current) {
				return;
			}
			const discarded = discardRef.current;
			discardRef.current = false;
			if (recorderRef.current === recorder) {
				recorderRef.current = null;
			}
			const durationMs = Math.round(elapsedMs());
			const meta = takeMetaRef.current;
			takeMetaRef.current = null;
			startedAtRef.current = 0;
			pausedAtRef.current = null;
			pausedTotalRef.current = 0;
			if (discarded) {
				patchState({ phase: "idle" });
				return;
			}
			const blob = new Blob(chunksRef.current, {
				type: recorder.mimeType || mimeType || "audio/webm",
			});
			chunksRef.current = [];
			if (blob.size === 0 || durationMs < 400) {
				patchState({
					phase: "idle",
					error: "Chưa thu được giọng — hãy nhại to hơn hoặc gần micro hơn.",
				});
				return;
			}
			stopPlaybackInternal();
			revokeLastUrl();
			const url = URL.createObjectURL(blob);
			lastUrlRef.current = url;
			patchState({
				phase: "idle",
				error: null,
				playingTake: false,
				lastTake: {
					url,
					durationMs: Math.max(1, durationMs),
					spokenPosition: meta?.spokenPosition ?? 0,
				},
			});
		};

		recorderRef.current = recorder;
		try {
			// Chia chunk 250ms để bản ghi đã có dữ liệu dù WebView bị ngắt giữa chừng.
			recorder.start(250);
			patchState({ phase: "recording", error: null });
		} catch {
			recorderRef.current = null;
			patchState({
				phase: "error",
				error: "Không bắt đầu được ghi âm — vẫn luyện bình thường.",
			});
		}
	}

	function finishTake(): void {
		const recorder = recorderRef.current;
		if (!recorder) {
			return;
		}
		if (recorder.state === "inactive") {
			recorderRef.current = null;
			return;
		}
		discardRef.current = false;
		try {
			recorder.stop();
		} catch {
			recorderRef.current = null;
			patchState({ phase: "idle" });
		}
	}

	function cancelTake(): void {
		const recorder = recorderRef.current;
		if (!recorder) {
			return;
		}
		// Tăng seq trước: onstop cũ của take bị bỏ sẽ không ghi đè trạng thái chuẩn bị phiên mới.
		takeSeqRef.current += 1;
		discardRef.current = true;
		if (recorder.state === "inactive") {
			recorderRef.current = null;
			patchState({ phase: "idle" });
			return;
		}
		recorderRef.current = null;
		try {
			recorder.stop();
		} catch {
			// Bỏ qua: recorder đã chết.
		}
		takeMetaRef.current = null;
		startedAtRef.current = 0;
		pausedAtRef.current = null;
		pausedTotalRef.current = 0;
		if (stateRef.current.phase === "recording" || stateRef.current.phase === "paused") {
			patchState({ phase: "idle" });
		}
	}

	function pauseTake(): void {
		const recorder = recorderRef.current;
		if (recorder?.state !== "recording") {
			return;
		}
		try {
			recorder.pause();
			pausedAtRef.current = performance.now();
			patchState({ phase: "paused" });
		} catch {
			// Một số WebView không hỗ trợ pause MediaRecorder: cứ để ghi tiếp, timer vẫn dừng.
			patchState({ phase: "recording" });
		}
	}

	function resumeTake(): void {
		const recorder = recorderRef.current;
		if (recorder?.state !== "paused") {
			return;
		}
		try {
			recorder.resume();
			if (pausedAtRef.current !== null) {
				pausedTotalRef.current += performance.now() - pausedAtRef.current;
				pausedAtRef.current = null;
			}
			patchState({ phase: "recording" });
		} catch {
			// Giữ trạng thái paused nếu không resume được.
		}
	}

	function stopPlayback(): void {
		stopPlaybackInternal();
	}

	function playLastTake(): void {
		const take = stateRef.current.lastTake;
		if (!take || typeof Audio === "undefined") {
			return;
		}
		stopPlaybackInternal();
		const audio = new Audio(take.url);
		playbackRef.current = audio;
		audio.onended = () => {
			if (playbackRef.current === audio) {
				playbackRef.current = null;
				patchState({ playingTake: false });
			}
		};
		audio.onerror = () => {
			if (playbackRef.current === audio) {
				playbackRef.current = null;
				patchState({ playingTake: false, error: "Không phát lại được bản ghi." });
			}
		};
		patchState({ playingTake: true, error: null });
		void audio.play().catch(() => {
			if (playbackRef.current === audio) {
				playbackRef.current = null;
				patchState({ playingTake: false, error: "Không phát lại được bản ghi." });
			}
		});
	}

	function releaseSession(clearLast = false): void {
		prepareSeqRef.current += 1;
		takeSeqRef.current += 1;
		discardRef.current = true;
		const recorder = recorderRef.current;
		recorderRef.current = null;
		if (recorder && recorder.state !== "inactive") {
			try {
				recorder.stop();
			} catch {
				// Bỏ qua lỗi khi đã dừng.
			}
		}
		takeMetaRef.current = null;
		startedAtRef.current = 0;
		pausedAtRef.current = null;
		pausedTotalRef.current = 0;
		chunksRef.current = [];
		stopPlaybackInternal();
		stopStreamTracks();
		if (clearLast) {
			revokeLastUrl();
			patchState({ phase: "idle", error: null, lastTake: null, playingTake: false });
			return;
		}
		patchState({ phase: "idle", error: null });
	}

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			prepareSeqRef.current += 1;
			takeSeqRef.current += 1;
			discardRef.current = true;
			const recorder = recorderRef.current;
			recorderRef.current = null;
			if (recorder && recorder.state !== "inactive") {
				try {
					recorder.stop();
				} catch {
					// Đang unmount, bỏ qua.
				}
			}
			const audio = playbackRef.current;
			playbackRef.current = null;
			if (audio) {
				audio.onended = null;
				audio.onerror = null;
				try {
					audio.pause();
				} catch {
					// Đang unmount, bỏ qua.
				}
			}
			const stream = streamRef.current;
			streamRef.current = null;
			if (stream) {
				for (const track of stream.getTracks()) {
					track.stop();
				}
			}
			if (lastUrlRef.current) {
				URL.revokeObjectURL(lastUrlRef.current);
				lastUrlRef.current = null;
			}
		};
	}, []);

	return {
		state,
		prepare,
		startTake,
		finishTake,
		cancelTake,
		pauseTake,
		resumeTake,
		playLastTake,
		stopPlayback,
		clearLastTake,
		releaseSession,
	};
}
