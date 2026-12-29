import { Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import { isNativePlatform } from "../../lib/platform";
import { listVoices, speakWithSettings, stopSpeaking, type VoiceOption } from "../../lib/tts";
import type { AppSettings } from "../../types/models";

const VOICE_OPTIONS = [
	{ code: "en-US", label: "Tiếng Anh — Mỹ (en-US)" },
	{ code: "en-GB", label: "Tiếng Anh — Anh (en-GB)" },
	{ code: "en-AU", label: "Tiếng Anh — Úc (en-AU)" },
];

const VOICE_PREVIEW_TEXT = "Welcome to LinguaFlow! Enjoy bilingual reading every day.";

// Thanh trượt tốc độ lấy đúng dải của reader (0.5–1.5, bước 0.1) để không lệch thang với nút đổi tốc.
const SPEED_MIN = READER_AUDIO_SPEEDS[0];
const SPEED_MAX = READER_AUDIO_SPEEDS[READER_AUDIO_SPEEDS.length - 1];
const SPEED_STEP = (READER_AUDIO_SPEEDS[1] ?? 0) - (READER_AUDIO_SPEEDS[0] ?? 0);

interface TtsVoiceSectionProps {
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function TtsVoiceSection({ settings, onUpdateSettings }: TtsVoiceSectionProps) {
	const nativePlatform = isNativePlatform();
	const [voices, setVoices] = useState<VoiceOption[]>([]);
	const [loadingVoices, setLoadingVoices] = useState(true);

	useEffect(() => {
		return () => {
			void stopSpeaking();
		};
	}, []);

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
		};
	}, [nativePlatform]);

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center justify-between">
				<div className="flex items-center gap-2">
					<Volume2 className="h-5 w-5 text-indigo-500" />
					<h2 className="text-base font-semibold text-slate-900">Giọng đọc TTS</h2>
				</div>
				<button
					type="button"
					onClick={() =>
						void speakWithSettings(VOICE_PREVIEW_TEXT, {
							voiceLang: settings.voiceLang,
							speechRate: settings.speechRate,
							voiceUri: settings.voiceUri,
						}).catch((error: unknown) => console.warn("Không nghe thử được giọng:", error))
					}
					className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
				>
					Nghe thử
				</button>
			</div>

			<div className="space-y-4">
				<div>
					<label htmlFor="voice-lang" className="mb-1.5 block text-xs font-medium text-slate-600">
						Giọng đọc mặc định
					</label>
					<select
						id="voice-lang"
						value={settings.voiceLang}
						onChange={(e) => onUpdateSettings({ voiceLang: e.target.value, voiceUri: "" })}
						className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
					>
						{VOICE_OPTIONS.map((opt) => (
							<option key={opt.code} value={opt.code}>
								{opt.label}
							</option>
						))}
						{!VOICE_OPTIONS.some((opt) => opt.code === settings.voiceLang) && (
							<option value={settings.voiceLang}>Tiếng Anh ({settings.voiceLang})</option>
						)}
					</select>
				</div>

				{nativePlatform ? (
					<p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
						Android dùng giọng đọc hệ thống của máy.
					</p>
				) : (
					<div>
						<p className="mb-1.5 text-xs font-medium text-slate-600">
							Giọng đọc cụ thể (giọng hay nhất được chọn sẵn)
						</p>

						{loadingVoices ? (
							<p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
								Đang tìm giọng đọc trên thiết bị...
							</p>
						) : (
							<div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
								<button
									type="button"
									onClick={() => onUpdateSettings({ voiceUri: "" })}
									className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
										settings.voiceUri === ""
											? "bg-brand-soft font-semibold text-brand-strong ring-1 ring-brand/40"
											: "bg-slate-50 text-slate-700 hover:bg-slate-100"
									}`}
								>
									Tự động — chọn giọng tự nhiên nhất
								</button>

								{voices
									.filter((voice) =>
										voice.lang
											.toLowerCase()
											.startsWith(settings.voiceLang.slice(0, 2).toLowerCase()),
									)
									.map((voice) => (
										<button
											key={voice.id}
											type="button"
											onClick={() => {
												onUpdateSettings({ voiceUri: voice.id });
												void speakWithSettings(VOICE_PREVIEW_TEXT, {
													voiceLang: voice.lang,
													speechRate: settings.speechRate,
													voiceUri: voice.id,
												}).catch((error: unknown) =>
													console.warn("Không nghe thử được giọng:", error),
												);
											}}
											className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
												settings.voiceUri === voice.id
													? "bg-brand-soft font-semibold text-brand-strong ring-1 ring-brand/40"
													: "bg-slate-50 text-slate-700 hover:bg-slate-100"
											}`}
										>
											<span className="truncate">{voice.name}</span>
											<span className="shrink-0 text-[10px] text-slate-500">{voice.lang}</span>
										</button>
									))}
							</div>
						)}
					</div>
				)}

				<div>
					<div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600">
						<span>Tốc độ đọc mặc định</span>
						<span className="font-semibold text-slate-900">{settings.speechRate.toFixed(2)}x</span>
					</div>
					<input
						type="range"
						min={SPEED_MIN}
						max={SPEED_MAX}
						step={SPEED_STEP}
						value={settings.speechRate}
						onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
						className="w-full accent-brand"
					/>
				</div>
			</div>
		</section>
	);
}
