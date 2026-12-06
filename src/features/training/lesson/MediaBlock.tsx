import { Volume2 } from "lucide-react";
import { useState } from "react";
import { speakText } from "../../../lib/tts";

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

	async function play() {
		if (busy) return;
		setBusy(true);
		try {
			if (src) {
				const audio = new Audio(src);
				await audio.play();
			} else if (text) {
				await speakText({
					text,
					lang: settings.voiceLang,
					rate: settings.speechRate,
					voiceUri: settings.voiceUri,
				});
			}
		} catch (error) {
			if (!src && text) {
				console.warn("Không phát được giọng đọc:", error);
			} else if (src && text) {
				// File CDN lỗi (mất mạng, file bị gỡ): vẫn còn TTS để nghe được câu.
				await speakText({
					text,
					lang: settings.voiceLang,
					rate: settings.speechRate,
					voiceUri: settings.voiceUri,
				}).catch((fallbackError: unknown) => {
					console.warn("Không phát được TTS dự phòng:", fallbackError);
				});
			}
		} finally {
			setBusy(false);
		}
	}

	return (
		<button
			type="button"
			onClick={() => void play()}
			disabled={busy}
			className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-strong hover:bg-brand-soft/70 disabled:opacity-50"
		>
			<Volume2 className="h-3.5 w-3.5" />
			{label}
		</button>
	);
}

/** Video minh hoạ của EWA: chỉ tải khi người dùng bấm, poster là ảnh thu nhỏ có sẵn. */
export function LessonVideo({ src, poster }: { src?: string | null; poster?: string | null }) {
	const [playing, setPlaying] = useState(false);
	if (!src) {
		return null;
	}
	if (!playing) {
		return (
			<button
				type="button"
				onClick={() => setPlaying(true)}
				className="relative block w-full overflow-hidden rounded-2xl bg-slate-900"
			>
				{poster ? (
					<img src={poster} alt="" className="h-40 w-full object-cover opacity-90" />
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
	return (
		// biome-ignore lint/a11y/useMediaCaption: video ngắn của EWA không có phụ đề
		<video
			src={src}
			poster={poster ?? undefined}
			controls
			autoPlay
			playsInline
			className="w-full rounded-2xl bg-slate-900"
		/>
	);
}
