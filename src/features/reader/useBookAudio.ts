import { useCallback, useEffect, useRef, useState } from "react";
import { resolveCachedAudioObjectUrl } from "../../lib/offlineAudio";

/** Trạng thái phát file đọc có sẵn (MP3 stream từ CDN của EWA hoặc cache offline trên máy). */
export interface BookAudioState {
	playing: boolean;
	/** Thẻ audio vừa phát hết file (khác với tạm dừng). */
	ended: boolean;
	loading: boolean;
	currentTime: number;
	duration: number;
	error: string | null;
	/** Phát từ một vị trí tương đối (0..1) của file — dùng khi chưa có mốc thời gian. */
	playFromRatio: (ratio: number) => Promise<void>;
	/** Phát từ đúng mili giây (mốc audioStart của câu từ dữ liệu EWA). */
	playFromMs: (ms: number) => Promise<void>;
	/** Tua trực tiếp tới mili giây khi đang phát (không tạo lại request play để lặp câu mượt). */
	seekToMs: (ms: number) => void;
	/** Đọc vị trí hiện tại trực tiếp từ thẻ audio (không qua state timeupdate) để chốt biên câu chính xác. */
	getCurrentTime: () => number;
	/** Tiếp tục phát tiếp từ vị trí đang tạm dừng (dùng cho Shadowing). */
	resume: () => Promise<void>;
	/** Xoá lỗi + tạo lại thẻ audio để người dùng thử phát lại. */
	reload: () => void;
	pause: () => void;
}

/**
 * Phát MP3 đọc sẵn của sách. Thẻ audio chỉ được tạo khi người dùng bấm phát,
 * để mở trang không kéo metadata của file nặng vài chục MB.
 */
export function useBookAudio(url: string | null | undefined, rate: number): BookAudioState {
	const elementRef = useRef<HTMLAudioElement | null>(null);
	const objectUrlRef = useRef<string | null>(null);
	const listenersCleanupRef = useRef<(() => void) | null>(null);
	const currentUrlRef = useRef<string | null | undefined>(url);
	const pendingSeekListenerRef = useRef<(() => void) | null>(null);
	const playSeqRef = useRef(0);
	const [playing, setPlaying] = useState(false);
	const [ended, setEnded] = useState(false);
	const [loading, setLoading] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const clearPendingSeek = useCallback((element: HTMLAudioElement | null) => {
		if (element && pendingSeekListenerRef.current) {
			element.removeEventListener("loadedmetadata", pendingSeekListenerRef.current);
		}
		pendingSeekListenerRef.current = null;
	}, []);

	const teardownElement = useCallback(() => {
		const element = elementRef.current;
		if (element) {
			// Gỡ toàn bộ listener TRƯỚC khi đặt src = "" để sự kiện error bất đồng bộ của thẻ cũ
			// không bắn ngược lại state sau khi người dùng bấm "Thử lại".
			listenersCleanupRef.current?.();
			listenersCleanupRef.current = null;
			clearPendingSeek(element);
			element.pause();
			element.removeAttribute("src");
			element.load();
			elementRef.current = null;
		}
		if (objectUrlRef.current) {
			URL.revokeObjectURL(objectUrlRef.current);
			objectUrlRef.current = null;
		}
	}, [clearPendingSeek]);

	// Nếu URL sách thay đổi (đổi sách/đổi cấp độ), hủy thẻ audio cũ và request đọc cache đang chờ ngay.
	useEffect(() => {
		if (currentUrlRef.current === url) {
			return;
		}
		playSeqRef.current += 1;
		currentUrlRef.current = url;
		teardownElement();
		setPlaying(false);
		setEnded(false);
		setLoading(false);
		setCurrentTime(0);
		setDuration(0);
		setError(null);
	}, [url, teardownElement]);

	const ensureElementAsync = useCallback(
		async (seq: number): Promise<HTMLAudioElement | null> => {
			if (!url) {
				return null;
			}
			if (elementRef.current && currentUrlRef.current === url) {
				return elementRef.current;
			}

			const cachedBlobUrl = await resolveCachedAudioObjectUrl(url);
			// Người dùng đã bấm dừng hoặc đổi câu trong lúc đọc cache → thu hồi Blob URL ngay.
			if (seq !== playSeqRef.current) {
				if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl);
				return null;
			}

			teardownElement();
			currentUrlRef.current = url;
			if (cachedBlobUrl) {
				objectUrlRef.current = cachedBlobUrl;
			}
			const element = new Audio();
			element.preload = "metadata";
			element.src = cachedBlobUrl ?? url;
			const onTimeUpdate = () => setCurrentTime(element.currentTime);
			const onDurationChange = () =>
				setDuration(Number.isFinite(element.duration) ? element.duration : 0);
			const onPlay = () => {
				setPlaying(true);
				setEnded(false);
				setLoading(false);
			};
			const onPause = () => {
				setPlaying(false);
				setLoading(false);
			};
			const onWaiting = () => setLoading(true);
			const onPlaying = () => setLoading(false);
			const onEnded = () => {
				setPlaying(false);
				setEnded(true);
				setCurrentTime(Number.isFinite(element.duration) ? element.duration : 0);
			};
			const onError = () => {
				if (elementRef.current !== element) {
					return;
				}
				setError("Không phát được file đọc của sách này.");
				setPlaying(false);
				setLoading(false);
			};
			element.addEventListener("timeupdate", onTimeUpdate);
			element.addEventListener("durationchange", onDurationChange);
			element.addEventListener("play", onPlay);
			element.addEventListener("pause", onPause);
			element.addEventListener("waiting", onWaiting);
			element.addEventListener("playing", onPlaying);
			element.addEventListener("ended", onEnded);
			element.addEventListener("error", onError);
			listenersCleanupRef.current = () => {
				element.removeEventListener("timeupdate", onTimeUpdate);
				element.removeEventListener("durationchange", onDurationChange);
				element.removeEventListener("play", onPlay);
				element.removeEventListener("pause", onPause);
				element.removeEventListener("waiting", onWaiting);
				element.removeEventListener("playing", onPlaying);
				element.removeEventListener("ended", onEnded);
				element.removeEventListener("error", onError);
			};

			elementRef.current = element;
			return element;
		},
		[url, teardownElement],
	);

	useEffect(() => {
		if (elementRef.current) {
			elementRef.current.playbackRate = rate;
		}
	}, [rate]);

	useEffect(() => {
		return () => {
			teardownElement();
		};
	}, [teardownElement]);

	const pause = useCallback(() => {
		playSeqRef.current += 1;
		elementRef.current?.pause();
	}, []);

	const reload = useCallback(() => {
		playSeqRef.current += 1;
		teardownElement();
		setError(null);
		setPlaying(false);
		setEnded(false);
		setLoading(false);
		setCurrentTime(0);
	}, [teardownElement]);

	const scheduleSeekAndPlay = useCallback(
		async (applySeek: (element: HTMLAudioElement) => void) => {
			const seq = ++playSeqRef.current;
			setError(null);
			setEnded(false);
			setLoading(true);
			const element = await ensureElementAsync(seq);
			if (!element || seq !== playSeqRef.current) {
				if (seq === playSeqRef.current) setLoading(false);
				return;
			}
			clearPendingSeek(element);

			const runSeek = () => {
				pendingSeekListenerRef.current = null;
				if (seq !== playSeqRef.current) {
					return;
				}
				applySeek(element);
				// Cập nhật currentTime ngay sau seek thay vì chờ timeupdate (~250ms),
				// tránh state giữ vị trí cũ làm highlight/tự cuộn nhảy lùi về câu trước.
				if (Number.isFinite(element.currentTime)) {
					setCurrentTime(element.currentTime);
				}
			};

			// Metadata có thể chưa về; hủy listener cũ rồi mới đăng ký listener mới tránh xếp chồng.
			if (element.readyState >= 1) {
				runSeek();
			} else {
				pendingSeekListenerRef.current = runSeek;
				element.addEventListener("loadedmetadata", runSeek, { once: true });
			}
			element.playbackRate = rate;
			try {
				await element.play();
			} catch (err) {
				// Bấm Pause hoặc chuyển câu trong lúc đang tải sinh AbortError — không phải lỗi chặn phát.
				if (
					seq !== playSeqRef.current ||
					(err instanceof DOMException && err.name === "AbortError")
				) {
					setLoading(false);
					return;
				}
				if (err instanceof DOMException && err.name === "NotAllowedError") {
					setError("Trình duyệt chặn phát tự động — bấm phát lại giúp mình.");
				} else {
					setError("Không phát được file đọc của sách này.");
				}
				setLoading(false);
			}
		},
		[ensureElementAsync, clearPendingSeek, rate],
	);

	const playFromRatio = useCallback(
		async (ratio: number) => {
			await scheduleSeekAndPlay((element) => {
				if (Number.isFinite(element.duration) && element.duration > 0) {
					element.currentTime = Math.min(Math.max(ratio, 0), 1) * element.duration;
				}
			});
		},
		[scheduleSeekAndPlay],
	);

	const playFromMs = useCallback(
		async (ms: number) => {
			await scheduleSeekAndPlay((element) => {
				element.currentTime = Math.max(0, ms) / 1000;
			});
		},
		[scheduleSeekAndPlay],
	);

	const seekToMs = useCallback((ms: number) => {
		const element = elementRef.current;
		if (!element) {
			return;
		}
		const targetSec = Math.max(0, ms) / 1000;
		element.currentTime = targetSec;
		setCurrentTime(targetSec);
	}, []);

	const getCurrentTime = useCallback(() => elementRef.current?.currentTime ?? 0, []);

	const resume = useCallback(async () => {
		const element = elementRef.current;
		if (!element) {
			return;
		}
		const seq = ++playSeqRef.current;
		setError(null);
		setEnded(false);
		element.playbackRate = rate;
		try {
			await element.play();
		} catch (err) {
			if (
				seq !== playSeqRef.current ||
				(err instanceof DOMException && err.name === "AbortError")
			) {
				return;
			}
			setError("Không tiếp tục phát được file đọc của sách này.");
		}
	}, [rate]);

	return {
		playing,
		ended,
		loading,
		currentTime,
		duration,
		error,
		playFromRatio,
		playFromMs,
		seekToMs,
		getCurrentTime,
		resume,
		reload,
		pause,
	};
}
