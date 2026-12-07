import { Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { speakText, stopSpeaking } from "../../../lib/tts";

interface VoiceSettings {
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
}

/**
 * Nghe câu mẫu: ưu tiên file MP3 có sẵn của EWA (chất lượng thật), máy không phát được
 * hoặc bài không có bản thu thì rơi về TTS của thiết bị.
 */
export function AudioButton({
	src,
	text,
	settings,
	label = "Nghe",
}: {
	src?: string | null;
	text?: string;
	settings: VoiceSettings;
	label?: string;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const playSeqRef = useRef(0);

	const stopCurrent = useCallback(() => {
		playSeqRef.current += 1;
		if (audioRef.current) {
			audioRef.current.pause();
			audioRef.current.src = "";
			audioRef.current = null;
		}
	}, []);

	useEffect(() => {
		return () => {
			stopCurrent();
			void stopSpeaking();
		};
	}, [stopCurrent]);

	async function play() {
		stopCurrent();
		const seq = playSeqRef.current;
		setBusy(true);
		setError(null);
		try {
			if (src) {
				const audio = new Audio(src);
				audioRef.current = audio;
				await audio.play();
				// Chờ phát xong (hoặc bị dừng) thay vì mở khóa ngay để tránh bấm đúp phát chồng.
				await new Promise<void>((resolve) => {
					const done = () => {
						audio.removeEventListener("ended", done);
						audio.removeEventListener("pause", done);
						audio.removeEventListener("error", done);
						resolve();
					};
					audio.addEventListener("ended", done, { once: true });
					audio.addEventListener("pause", done, { once: true });
					audio.addEventListener("error", done, { once: true });
				});
			} else if (text?.trim()) {
				await speakText({
					text,
					lang: settings.voiceLang,
					rate: settings.speechRate,
					voiceUri: settings.voiceUri,
				});
			}
		} catch (err) {
			if (seq !== playSeqRef.current) {
				return;
			}
			if (src && text?.trim()) {
				// File CDN lỗi (mất mạng, file bị gỡ): vẫn còn TTS để nghe được câu.
				try {
					await speakText({
						text,
						lang: settings.voiceLang,
						rate: settings.speechRate,
						voiceUri: settings.voiceUri,
					});
				} catch (fallbackError) {
					console.warn("Không phát được TTS dự phòng:", fallbackError);
					setError("Không phát được âm thanh lúc này.");
				}
			} else {
				console.warn("Không phát được âm thanh bài học:", err);
				setError("Không tải được âm thanh (kiểm tra kết nối mạng).");
			}
		} finally {
			if (seq === playSeqRef.current) {
				setBusy(false);
			}
		}
	}

	return (
		<div className="inline-flex flex-col items-start gap-1">
			<button
				type="button"
				onClick={() => void play()}
				disabled={busy}
				className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-strong hover:bg-brand-soft/70 disabled:opacity-50"
			>
				<Volume2 className="h-3.5 w-3.5" />
				{label}
			</button>
			{error && <p className="text-[11px] text-rose-600">{error}</p>}
		</div>
	);
}

/** Video minh hoạ của EWA: chỉ tải khi người dùng bấm, poster là ảnh thu nhỏ có sẵn. */
export function LessonVideo({ src, poster }: { src?: string | null; poster?: string | null }) {
	const [playing, setPlaying] = useState(false);
	const [posterError, setPosterError] = useState(false);
	const [videoError, setVideoError] = useState(false);
	const [retryKey, setRetryKey] = useState(0);

	if (!src) {
		return null;
	}
	if (!playing) {
		return (
			<button
				type="button"
				onClick={() => {
					setVideoError(false);
					setPlaying(true);
				}}
				className="relative block w-full overflow-hidden rounded-2xl bg-slate-900"
			>
				{poster && !posterError ? (
					<img
						src={poster}
						alt=""
						onError={() => setPosterError(true)}
						className="h-40 w-full object-cover opacity-90"
					/>
				) : (
					<div className="h-40 w-full" />
				)}
				<span className="absolute inset-0 flex items-center justify-center">
					<span className="rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-slate-900">
						▶ Xem video
					</span>
				</span>
			</button>
		);
	}
	if (videoError) {
		return (
			<div className="flex flex-col items-center justify-center rounded-2xl bg-slate-900 px-4 py-8 text-center text-xs text-white/90">
				<p>Không tải được video minh họa. Kiểm tra kết nối mạng rồi thử lại.</p>
				<button
					type="button"
					onClick={() => {
						setVideoError(false);
						setRetryKey((value) => value + 1);
					}}
					className="mt-3 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900"
				>
					Thử lại
				</button>
			</div>
		);
	}
	return (
		// biome-ignore lint/a11y/useMediaCaption: video ngắn của EWA không có phụ đề
		<video
			key={retryKey}
			src={src}
			poster={poster ?? undefined}
			controls
			autoPlay
			playsInline
			onError={() => setVideoError(true)}
			className="w-full rounded-2xl bg-slate-900"
		/>
	);
}
