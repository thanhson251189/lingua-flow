import {
	Cloud,
	CloudOff,
	Download,
	Eye,
	EyeOff,
	KeyRound,
	LogOut,
	RefreshCw,
	Rocket,
	Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
	type AppUpdate,
	getAppVersion,
	getAvailableUpdate,
	openUpdateDownload,
} from "../../lib/appUpdate";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import type { ProfileIdentity } from "../../lib/identity";
import type { ReminderSettings } from "../../lib/reminder";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { isNativePlatform, listVoices, speakWithSettings, type VoiceOption } from "../../lib/tts";
import type { AppSettings, CefrLevel } from "../../types/models";
import { IdentitySection } from "./IdentitySection";

interface SettingsViewProps {
	settings: AppSettings;
	userEmail: string | null;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	/** Trình độ đang dùng cho khóa học/gia sư/quiz. */
	level: CefrLevel;
	onLevelChange: (level: CefrLevel) => void;
	identity: ProfileIdentity;
	onIdentityChange: (identity: ProfileIdentity) => void;
	reminder: ReminderSettings;
	onReminderChange: (settings: ReminderSettings) => void;
}

const LEVEL_OPTIONS: Array<{ id: CefrLevel; label: string }> = [
	{ id: "A1", label: "A1 · Mới bắt đầu" },
	{ id: "A2", label: "A2 · Cơ bản" },
	{ id: "B1", label: "B1 · Trung cấp" },
	{ id: "B2", label: "B2 · Khá tốt" },
];

const VOICE_OPTIONS = [
	{ code: "en-US", label: "Tiếng Anh — Mỹ (en-US)" },
	{ code: "en-GB", label: "Tiếng Anh — Anh (en-GB)" },
	{ code: "en-AU", label: "Tiếng Anh — Úc (en-AU)" },
	{ code: "es-ES", label: "Tiếng Tây Ban Nha (es-ES)" },
	{ code: "fr-FR", label: "Tiếng Pháp (fr-FR)" },
];

const VOICE_PREVIEW_TEXT = "Welcome to LinguaFlow! Enjoy bilingual reading every day.";

// Thanh trượt tốc độ lấy đúng dải của reader (0.5–1.5, bước 0.1) để không lệch thang với nút đổi tốc.
const SPEED_MIN = READER_AUDIO_SPEEDS[0];
const SPEED_MAX = READER_AUDIO_SPEEDS[READER_AUDIO_SPEEDS.length - 1];
const SPEED_STEP = (READER_AUDIO_SPEEDS[1] ?? 0) - (READER_AUDIO_SPEEDS[0] ?? 0);

export function SettingsView({
	settings,
	userEmail,
	onUpdateSettings,
	level,
	onLevelChange,
	identity,
	onIdentityChange,
	reminder,
	onReminderChange,
}: SettingsViewProps) {
	const nativePlatform = isNativePlatform();
	const [showKey, setShowKey] = useState(false);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [authMessage, setAuthMessage] = useState<string | null>(null);
	const [authLoading, setAuthLoading] = useState(false);

	const [appVersion, setAppVersion] = useState<string | null>(null);
	const [update, setUpdate] = useState<AppUpdate | null>(null);
	const [checkingUpdate, setCheckingUpdate] = useState(false);
	const [updateMessage, setUpdateMessage] = useState<string | null>(null);
	const [voices, setVoices] = useState<VoiceOption[]>([]);
	const [loadingVoices, setLoadingVoices] = useState(true);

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

	useEffect(() => {
		let cancelled = false;
		void getAppVersion().then((value) => {
			if (!cancelled) {
				setAppVersion(value);
			}
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function handleCheckUpdate() {
		setCheckingUpdate(true);
		setUpdateMessage(null);
		try {
			const result = await getAvailableUpdate();
			setUpdate(result);
			if (!result) {
				setUpdateMessage("Bạn đang dùng bản mới nhất.");
			}
		} catch (error) {
			setUpdateMessage(
				error instanceof Error ? error.message : "Không kiểm tra được bản cập nhật.",
			);
		} finally {
			setCheckingUpdate(false);
		}
	}

	async function handleAuth(mode: "signin" | "signup") {
		if (!supabase || !email.trim() || !password.trim()) {
			setAuthMessage("Nhập đầy đủ email và mật khẩu (tối thiểu 6 ký tự).");
			return;
		}
		setAuthLoading(true);
		setAuthMessage(null);
		try {
			const redirectUrl = `${window.location.origin}${window.location.pathname}`;
			const { error } =
				mode === "signin"
					? await supabase.auth.signInWithPassword({ email: email.trim(), password })
					: await supabase.auth.signUp({
							email: email.trim(),
							password,
							options: { emailRedirectTo: redirectUrl },
						});

			if (error) {
				setAuthMessage(error.message);
			} else if (mode === "signup") {
				setAuthMessage("Đăng ký thành công! Kiểm tra hộp thư nếu Supabase yêu cầu xác nhận email.");
			}
		} finally {
			setAuthLoading(false);
		}
	}

	async function handleSignOut() {
		if (!supabase) {
			return;
		}
		await supabase.auth.signOut();
		setAuthMessage("Đã đăng xuất, chuyển về chế độ cục bộ.");
	}

	return (
		<div className="mx-auto max-w-2xl space-y-5 px-4 pt-6 pb-28">
			<header>
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Cài đặt</h1>
				<p className="mt-1 text-sm text-slate-500">
					Môi trường đang chạy: {isNativePlatform() ? "Android App (Capacitor)" : "Web Browser"}
				</p>
			</header>

			<IdentitySection
				identity={identity}
				onIdentityChange={onIdentityChange}
				reminder={reminder}
				onReminderChange={onReminderChange}
			/>

			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<Rocket className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Học tập</h2>
				</div>
				<p className="mb-2 text-xs font-semibold text-slate-500">Trình độ của tôi</p>
				<div className="flex flex-wrap gap-1.5">
					{LEVEL_OPTIONS.map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => onLevelChange(item.id)}
							aria-pressed={level === item.id}
							className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
								level === item.id ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
							}`}
						>
							{item.label}
						</button>
					))}
				</div>
				<div className="mt-3 space-y-1.5 text-xs text-slate-600">
					<p>
						Ngôn ngữ mẹ đẻ: <span className="font-semibold text-slate-800">Tiếng Việt</span>
					</p>
					<p>
						Ngôn ngữ đang học: <span className="font-semibold text-slate-800">Tiếng Anh</span>
					</p>
					<p className="text-[11px] text-slate-400">
						Catalog hiện chỉ có cặp Anh–Việt; đổi ngôn ngữ sẽ cần crawl thêm dữ liệu EWA.
					</p>
				</div>
			</section>

			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<KeyRound className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Gemini API Key (cá nhân)</h2>
				</div>
				<p className="mb-3 text-xs leading-relaxed text-slate-500">
					Dùng để dịch mọi từ theo ngữ cảnh câu và tạo truyện song ngữ bằng AI miễn phí từ Google AI
					Studio. Key chỉ lưu cục bộ trên máy này.
				</p>
				<div className="relative">
					<input
						type={showKey ? "text" : "password"}
						value={settings.geminiApiKey}
						onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
						placeholder="AIza..."
						className="w-full rounded-xl border border-slate-200 py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
					/>
					<button
						type="button"
						onClick={() => setShowKey((prev) => !prev)}
						aria-label={showKey ? "Ẩn API key" : "Hiện API key"}
						className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-slate-700"
					>
						{showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
					</button>
				</div>
			</section>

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
							})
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
													});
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
							<span className="font-semibold text-slate-900">
								{settings.speechRate.toFixed(2)}x
							</span>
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

			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					{isSupabaseConfigured ? (
						<Cloud className="h-5 w-5 text-emerald-500" />
					) : (
						<CloudOff className="h-5 w-5 text-slate-500" />
					)}
					<h2 className="text-base font-semibold text-slate-900">
						Đồng bộ Supabase (Web ↔ Android)
					</h2>
				</div>

				{!isSupabaseConfigured ? (
					<p className="text-xs leading-relaxed text-slate-500">
						Đang dùng chế độ cục bộ (Guest Mode). Khi muốn đồng bộ dữ liệu giữa Web và điện thoại
						Android, điền{" "}
						<code className="rounded bg-slate-100 px-1 py-0.5">VITE_SUPABASE_URL</code> và{" "}
						<code className="rounded bg-slate-100 px-1 py-0.5">VITE_SUPABASE_ANON_KEY</code> vào
						file <code className="rounded bg-slate-100 px-1 py-0.5">.env</code> theo hướng dẫn trong{" "}
						<code className="rounded bg-slate-100 px-1 py-0.5">docs/setup-android-supabase.md</code>
						.
					</p>
				) : userEmail ? (
					<div className="flex items-center justify-between gap-3">
						<div>
							<p className="text-xs text-slate-500">Đã đăng nhập với tài khoản</p>
							<p className="text-sm font-semibold text-slate-900">{userEmail}</p>
						</div>
						<button
							type="button"
							onClick={() => void handleSignOut()}
							className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
						>
							<LogOut className="h-4 w-4" />
							Đăng xuất
						</button>
					</div>
				) : (
					<div className="space-y-3">
						<input
							type="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							placeholder="Email"
							className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand"
						/>
						<input
							type="password"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							placeholder="Mật khẩu"
							className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand"
						/>
						{authMessage && (
							<p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
								{authMessage}
							</p>
						)}
						<div className="grid grid-cols-2 gap-2">
							<button
								type="button"
								disabled={authLoading}
								onClick={() => void handleAuth("signin")}
								className="rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
							>
								Đăng nhập
							</button>
							<button
								type="button"
								disabled={authLoading}
								onClick={() => void handleAuth("signup")}
								className="rounded-xl bg-brand py-2.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
							>
								Đăng ký mới
							</button>
						</div>
					</div>
				)}
			</section>
			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<Rocket className="h-5 w-5 text-slate-500" />
					<h2 className="text-base font-semibold text-slate-900">Phiên bản & cập nhật</h2>
				</div>
				<p className="text-xs text-slate-500">
					LinguaFlow <span className="font-semibold text-slate-900">v{appVersion ?? "..."}</span> ·{" "}
					{isNativePlatform() ? "Android App" : "Web"}
				</p>

				{update && (
					<div className="mt-3 rounded-2xl bg-brand-soft p-3.5 ring-1 ring-brand-soft">
						<p className="text-xs font-semibold text-blue-800">
							Có bản mới v{update.latestVersion}
						</p>
						<button
							type="button"
							onClick={() => void openUpdateDownload(update)}
							className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
						>
							<Download className="h-3.5 w-3.5" />
							{update.apkUrl ? "Tải APK mới" : "Xem bản phát hành"}
						</button>
					</div>
				)}

				{updateMessage && (
					<p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
						{updateMessage}
					</p>
				)}

				<button
					type="button"
					disabled={checkingUpdate}
					onClick={() => void handleCheckUpdate()}
					className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
				>
					<RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
					{checkingUpdate ? "Đang kiểm tra..." : "Kiểm tra cập nhật"}
				</button>
			</section>
		</div>
	);
}
