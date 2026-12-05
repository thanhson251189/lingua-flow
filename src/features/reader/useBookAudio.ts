import { useCallback, useEffect, useRef, useState } from "react";

/** Trạng thái phát file đọc có sẵn (MP3 stream từ CDN của EWA). */
export interface BookAudioState {
	playing: boolean;
	loading: boolean;
	currentTime: number;
	duration: number;
	error: string | null;
	play: () => Promise<void>;
	/** Phát từ một vị trí tương đối (0..1) của file — dùng để nghe lại từ một câu. */
	playFromRatio: (ratio: number) => Promise<void>;
	pause: () => void;
	toggle: () => void;
	seekBy: (seconds: number) => void;
	seekToRatio: (ratio: number) => void;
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

	const play = useCallback(async () => {
		const element = ensureElement();
		if (!element) {
			return;
		}
		setError(null);
		setLoading(true);
		element.playbackRate = rate;
		try {
			await element.play();
		} catch {
			setError("Trình duyệt chặn phát tự động — bấm phát lại giúp mình.");
			setLoading(false);
		}
	}, [ensureElement, rate]);

	const pause = useCallback(() => {
		elementRef.current?.pause();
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

	const toggle = useCallback(() => {
		if (elementRef.current && !elementRef.current.paused) {
			pause();
			return;
		}
		void play();
	}, [pause, play]);

	const seekBy = useCallback((seconds: number) => {
		const element = elementRef.current;
		if (!element || !Number.isFinite(element.duration)) {
			return;
		}
		element.currentTime = Math.min(
			Math.max(0, element.currentTime + seconds),
			Math.max(0, element.duration - 0.5),
		);
	}, []);

	const seekToRatio = useCallback((ratio: number) => {
		const element = elementRef.current;
		if (!element || !Number.isFinite(element.duration)) {
			return;
		}
		element.currentTime = Math.min(Math.max(0, ratio), 1) * element.duration;
	}, []);

	return {
		playing,
		loading,
		currentTime,
		duration,
		error,
		play,
		playFromRatio,
		pause,
		toggle,
		seekBy,
		seekToRatio,
	};
}

/** Định dạng giây thành mm:ss (hoặc h:mm:ss với sách dài). */
export function formatAudioTime(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds <= 0) {
		return "0:00";
	}
	const total = Math.floor(seconds);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const rest = total % 60;
	if (hours > 0) {
		return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
	}
	return `${minutes}:${String(rest).padStart(2, "0")}`;
}
