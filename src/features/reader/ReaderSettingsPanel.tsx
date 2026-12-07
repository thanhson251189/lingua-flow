import { Check, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { READER_AUDIO_SPEEDS, READER_FONT_SIZES } from "../../lib/designTokens";
import {
	isNativePlatform,
	listVoices,
	speakWithSettings,
	stopSpeaking,
	type VoiceOption,
} from "../../lib/tts";
import type { AppSettings, ReaderTheme } from "../../types/models";

interface ReaderSettingsPanelProps {
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onClose: () => void;
}

const PREVIEW_TEXT = "The sky is blue and the sun is shining.";

// Bước trượt lấy từ chính dải tốc độ của reader để không lệch thang với nút đổi tốc.
const SPEED_STEP = (READER_AUDIO_SPEEDS[1] ?? 0) - (READER_AUDIO_SPEEDS[0] ?? 0);

const THEME_LABELS: Array<{ id: ReaderTheme; label: string }> = [
	{ id: "light", label: "Sáng" },
	{ id: "sepia", label: "Sepia" },
	{ id: "dark", label: "Tối" },
];

/** Bảng chọn giọng đọc thật của máy + tốc độ, cỡ chữ, nền đọc. */
export function ReaderSettingsPanel({
	settings,
	onUpdateSettings,
	onClose,
}: ReaderSettingsPanelProps) {
	const nativePlatform = isNativePlatform();
	const [voices, setVoices] = useState<VoiceOption[]>([]);
	const [loadingVoices, setLoadingVoices] = useState(true);
	const previewedRef = useRef(false);

	useEffect(() => {
		// Android đọc bằng engine TTS hệ thống qua Capacitor nên Web Speech không có giọng để chọn.
		if (nativePlatform) {
			setLoadingVoices(false);
			return;
		}
		let cancelled = false;
		void listVoices().then((items) => {
			if (!cancelled) {
				setVoices(items);
				setLoadingVoices(false);
			}
		});
		return () => {
			cancelled = true;
			// Chỉ dừng tiếng khi người dùng thực sự đã bấm nghe thử giọng trong bảng này,
			// tránh cắt ngang TTS đang đọc sách khi đóng bảng đổi cỡ chữ/màu nền.
			if (previewedRef.current) {
				void stopSpeaking();
			}
		};
	}, [nativePlatform]);

	const languagePrefix = settings.voiceLang.slice(0, 2).toLowerCase();
	const matchingVoices = voices.filter((voice) =>
		voice.lang.toLowerCase().startsWith(languagePrefix),
	);

	function previewVoice(voice: VoiceOption) {
		previewedRef.current = true;
		void speakWithSettings(PREVIEW_TEXT, {
			voiceLang: voice.lang,
			speechRate: settings.speechRate,
			voiceUri: voice.id,
		}).catch((error: unknown) => console.warn("Không nghe thử được giọng đọc:", error));
	}

	function stepFontSize(direction: -1 | 1) {
		const sizes = [...READER_FONT_SIZES];
		let currentIndex = 0;
		for (let index = 1; index < sizes.length; index += 1) {
			const size = sizes[index];
			const best = sizes[currentIndex];
			if (
				size !== undefined &&
				best !== undefined &&
				Math.abs(size - settings.fontSize) < Math.abs(best - settings.fontSize)
			) {
				currentIndex = index;
			}
		}
		const next = sizes[Math.min(sizes.length - 1, Math.max(0, currentIndex + direction))];
		if (next !== undefined && next !== settings.fontSize) {
			onUpdateSettings({ fontSize: next });
		}
	}

	return (
		<div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
			<button
				type="button"
				aria-label="Đóng bảng cài đặt đọc"
				onClick={onClose}
				className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
			/>

			<div className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
				<div className="mb-4 flex items-center justify-between">
					<h2 className="text-base font-bold text-slate-900">Giọng đọc &amp; hiển thị</h2>
					<button
						type="button"
						onClick={onClose}
						aria-label="Đóng"
						className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-5 w-5" />
					</button>
				</div>

				<section>
					<p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
						Giọng đọc ({languagePrefix.toUpperCase()})
					</p>

					{nativePlatform ? (
						<p className="rounded-xl bg-slate-50 px-3 py-3 text-xs leading-relaxed text-slate-500">
							Android dùng giọng đọc hệ thống của máy.
						</p>
					) : loadingVoices ? (
						<div className="flex items-center gap-2 py-4 text-xs text-slate-500">
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
							Đang tìm giọng đọc trên máy...
						</div>
					) : matchingVoices.length === 0 ? (
						<p className="rounded-xl bg-slate-50 px-3 py-3 text-xs leading-relaxed text-slate-500">
							Thiết bị chưa cung cấp giọng đọc nào cho ngôn ngữ này. Trên Android, hãy cài thêm
							giọng trong{" "}
							<em>Cài đặt hệ thống → Ngôn ngữ &amp; nhập liệu → Chuyển văn bản thành giọng nói</em>.
						</p>
					) : (
						<div className="space-y-1.5">
							{matchingVoices.map((voice) => {
								const selected = settings.voiceUri === voice.id;
								return (
									<button
										key={voice.id}
										type="button"
										onClick={() => {
											onUpdateSettings({ voiceUri: voice.id, voiceLang: voice.lang });
											previewVoice(voice);
										}}
										className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
											selected
												? "bg-brand-soft ring-1 ring-brand/50"
												: "bg-slate-50 hover:bg-slate-100"
										}`}
									>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium text-slate-900">{voice.name}</p>
											<p className="text-[11px] text-slate-500">{voice.lang}</p>
										</div>
										{selected && <Check className="h-4 w-4 shrink-0 text-brand-strong" />}
									</button>
								);
							})}
						</div>
					)}
				</section>

				<section className="mt-5">
					<div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-500">
						<span className="tracking-wide uppercase">Tốc độ đọc</span>
						<span className="text-slate-900">{settings.speechRate.toFixed(2)}x</span>
					</div>
					<input
						type="range"
						min={READER_AUDIO_SPEEDS[0] ?? 0.5}
						max={READER_AUDIO_SPEEDS[READER_AUDIO_SPEEDS.length - 1] ?? 1.5}
						step={SPEED_STEP}
						value={settings.speechRate}
						onChange={(event) => onUpdateSettings({ speechRate: Number(event.target.value) })}
						className="w-full accent-brand"
					/>
				</section>

				<div className="mt-5 flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-2">
						<span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
							Cỡ chữ
						</span>
						<button
							type="button"
							onClick={() => stepFontSize(-1)}
							className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-semibold hover:bg-slate-200"
						>
							A-
						</button>
						<span className="w-6 text-center text-sm font-medium">{settings.fontSize}</span>
						<button
							type="button"
							onClick={() => stepFontSize(1)}
							className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-semibold hover:bg-slate-200"
						>
							A+
						</button>
					</div>

					<div className="flex items-center gap-1.5">
						{THEME_LABELS.map((theme) => (
							<button
								key={theme.id}
								type="button"
								onClick={() => onUpdateSettings({ readerTheme: theme.id })}
								className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
									settings.readerTheme === theme.id
										? "bg-brand text-white"
										: "bg-slate-100 hover:bg-slate-200"
								}`}
							>
								{theme.label}
							</button>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
