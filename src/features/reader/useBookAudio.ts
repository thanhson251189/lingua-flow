import { useCallback, useEffect, useRef, useState } from "react";

/** Trạng thái phát file đọc có sẵn (MP3 stream từ CDN của EWA). */
export interface BookAudioState {
	playing: boolean;
	loading: boolean;
	currentTime: number;
	duration: number;
	error: string | null;
	/** Phát từ một vị trí tương đối (0..1) của file — dùng khi chưa có mốc thời gian. */
	playFromRatio: (ratio: number) => Promise<void>;
	/** Phát từ đúng mili giây (mốc audioStart của câu từ dữ liệu EWA). */
	playFromMs: (ms: number) => Promise<void>;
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
	const currentUrlRef = useRef<string | null | undefined>(url);
	const pendingSeekListenerRef = useRef<(() => void) | null>(null);
	const playSeqRef = useRef(0);
	const [playing, setPlaying] = useState(false);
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
		if (!element) {
			return;
		}
		clearPendingSeek(element);
		element.pause();
		element.src = "";
		elementRef.current = null;
	}, [clearPendingSeek]);

	// Nếu URL sách thay đổi (đổi sách/đổi cấp độ), hủy thẻ audio cũ ngay.
	useEffect(() => {
		if (currentUrlRef.current === url) {
			return;
		}
		currentUrlRef.current = url;
		teardownElement();
		setPlaying(false);
		setLoading(false);
		setCurrentTime(0);
		setDuration(0);
		setError(null);
	}, [url, teardownElement]);

	const ensureElement = useCallback((): HTMLAudioElement | null => {
		if (!url) {
			return null;
		}
		if (elementRef.current && currentUrlRef.current === url) {
			return elementRef.current;
		}

		teardownElement();
		currentUrlRef.current = url;
		const element = new Audio();
		element.preload = "metadata";
		element.src = url;
		element.addEventListener("timeupdate", () => setCurrentTime(element.currentTime));
		element.addEventListener("durationchange", () =>
			setDuration(Number.isFinite(element.duration) ? element.duration : 0),
		);
		element.addEventListener("play", () => {
			setPlaying(true);
			setLoading(false);
		});
		element.addEventListener("pause", () => {
			setPlaying(false);
			setLoading(false);
		});
		element.addEventListener("waiting", () => setLoading(true));
		element.addEventListener("playing", () => setLoading(false));
		element.addEventListener("ended", () => {
			setPlaying(false);
			setCurrentTime(Number.isFinite(element.duration) ? element.duration : 0);
		});
		element.addEventListener("error", () => {
			setError("Không phát được file đọc của sách này.");
			setPlaying(false);
			setLoading(false);
		});

		elementRef.current = element;
		return element;
	}, [url, teardownElement]);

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
		setLoading(false);
		setCurrentTime(0);
	}, [teardownElement]);

	const scheduleSeekAndPlay = useCallback(
		async (applySeek: (element: HTMLAudioElement) => void) => {
			const element = ensureElement();
			if (!element) {
				return;
			}
			const seq = ++playSeqRef.current;
			setError(null);
			setLoading(true);
			clearPendingSeek(element);

			const runSeek = () => {
				pendingSeekListenerRef.current = null;
				if (seq !== playSeqRef.current) {
					return;
				}
				applySeek(element);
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
		[ensureElement, clearPendingSeek, rate],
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

	return {
		playing,
		loading,
		currentTime,
		duration,
		error,
		playFromRatio,
		playFromMs,
		reload,
		pause,
	};
}
