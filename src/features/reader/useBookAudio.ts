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
	const [playing, setPlaying] = useState(false);
	const [loading, setLoading] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const ensureElement = useCallback((): HTMLAudioElement | null => {
		if (!url) {
			return null;
		}
		if (elementRef.current) {
			return elementRef.current;
		}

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
		element.addEventListener("pause", () => setPlaying(false));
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
	}, [url]);

	useEffect(() => {
		if (elementRef.current) {
			elementRef.current.playbackRate = rate;
		}
	}, [rate]);

	useEffect(() => {
		return () => {
			const element = elementRef.current;
			if (!element) {
				return;
			}
			element.pause();
			element.src = "";
			elementRef.current = null;
		};
	}, []);

	const pause = useCallback(() => {
		elementRef.current?.pause();
	}, []);

	const reload = useCallback(() => {
		const element = elementRef.current;
		if (element) {
			element.pause();
			element.src = "";
		}
		elementRef.current = null;
		setError(null);
		setPlaying(false);
		setLoading(false);
		setCurrentTime(0);
	}, []);

	const playFromRatio = useCallback(
		async (ratio: number) => {
			const element = ensureElement();
			if (!element) {
				return;
			}
			setError(null);
			setLoading(true);
			const applySeek = () => {
				if (Number.isFinite(element.duration) && element.duration > 0) {
					element.currentTime = Math.min(Math.max(ratio, 0), 1) * element.duration;
				}
			};
			// Metadata có thể chưa về; khi đó đợi sự kiện rồi mới tua.
			if (element.readyState >= 1) {
				applySeek();
			} else {
				element.addEventListener("loadedmetadata", applySeek, { once: true });
			}
			element.playbackRate = rate;
			try {
				await element.play();
			} catch {
				setError("Trình duyệt chặn phát tự động — bấm phát lại giúp mình.");
				setLoading(false);
			}
		},
		[ensureElement, rate],
	);

	const playFromMs = useCallback(
		async (ms: number) => {
			const element = ensureElement();
			if (!element) {
				return;
			}
			setError(null);
			setLoading(true);
			const applySeek = () => {
				element.currentTime = Math.max(0, ms) / 1000;
			};
			if (element.readyState >= 1) {
				applySeek();
			} else {
				element.addEventListener("loadedmetadata", applySeek, { once: true });
			}
			element.playbackRate = rate;
			try {
				await element.play();
			} catch {
				setError("Trình duyệt chặn phát tự động — bấm phát lại giúp mình.");
				setLoading(false);
			}
		},
		[ensureElement, rate],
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
