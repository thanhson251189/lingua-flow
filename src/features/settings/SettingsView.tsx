import {
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Cloud,
	CloudOff,
	Database,
	Download,
	ExternalLink,
	Eye,
	EyeOff,
	KeyRound,
	Loader2,
	LogOut,
	RefreshCw,
	Rocket,
	SlidersHorizontal,
	Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { verifyGeminiApiKey } from "../../lib/ai";
import {
	type AppUpdate,
	getAppVersion,
	getAvailableUpdate,
	openUpdateDownload,
} from "../../lib/appUpdate";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import type { ProfileIdentity } from "../../lib/identity";
import { loadPlacementRecord } from "../../lib/placementRecord";
import { isNativePlatform } from "../../lib/platform";
import type { ReminderSettings } from "../../lib/reminder";
import { TRANSLATE_BATCH_RANGE } from "../../lib/storage";
import { getSupabaseClient, isSupabaseConfigured } from "../../lib/supabase";
import { listVoices, speakWithSettings, stopSpeaking, type VoiceOption } from "../../lib/tts";
import type { AppSettings, CefrLevel } from "../../types/models";
import { PlacementTestModal } from "../placement/PlacementTestModal";
import { BackupSection } from "./BackupSection";
import { FsrsOptimizerSection } from "./FsrsOptimizerSection";
import { HarperPackSection } from "./HarperPackSection";
import { IdentitySection } from "./IdentitySection";
import { OfflineAudioSection } from "./OfflineAudioSection";

const PUBLIC_WEB_ORIGIN = "https://thanhson251189.github.io/lingua-flow/";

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
	/** Gọi ngay sau khi đăng xuất thành công để xóa toàn bộ dữ liệu học tập cục bộ trên máy. */
	onSignedOut?: (options?: { clearApiKey?: boolean }) => void;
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
	onSignedOut,
}: SettingsViewProps) {
	const nativePlatform = isNativePlatform();
	const [showKey, setShowKey] = useState(false);
	const [verifyingKey, setVerifyingKey] = useState(false);
	const [keyStatus, setKeyStatus] = useState<{ ok: boolean; message: string } | null>(null);
	const verifyKeySeqRef = useRef(0);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [authMessage, setAuthMessage] = useState<{
		tone: "success" | "error" | "info";
		text: string;
	} | null>(null);
	const [authLoading, setAuthLoading] = useState(false);
	const [confirmSignOut, setConfirmSignOut] = useState(false);
	const [clearKeyOnSignOut, setClearKeyOnSignOut] = useState(true);
	const [placementOpen, setPlacementOpen] = useState(false);
	const [placementRecord, setPlacementRecord] = useState(() => loadPlacementRecord());
	const [showAdvanced, setShowAdvanced] = useState(false);

	const [appVersion, setAppVersion] = useState<string | null>(null);
	const [update, setUpdate] = useState<AppUpdate | null>(null);
	const [checkingUpdate, setCheckingUpdate] = useState(false);
	const [updateMessage, setUpdateMessage] = useState<string | null>(null);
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
			const result = await getAvailableUpdate({ forceRefresh: true });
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
		if (!isSupabaseConfigured || !email.trim() || !password.trim()) {
			setAuthMessage({
				tone: "error",
				text: "Nhập đầy đủ email và mật khẩu (tối thiểu 6 ký tự).",
			});
			return;
		}
		setAuthLoading(true);
		setAuthMessage(null);
		try {
			const supabase = await getSupabaseClient();
			if (!supabase) {
				setAuthMessage({ tone: "error", text: "Chưa cấu hình máy chủ tài khoản." });
				return;
			}
			// Android WebView chạy trên https://localhost nên link xác nhận email cần trỏ về trang web công khai.
			const redirectUrl = nativePlatform
				? PUBLIC_WEB_ORIGIN
				: `${window.location.origin}${window.location.pathname}`;
			const { error } =
				mode === "signin"
					? await supabase.auth.signInWithPassword({ email: email.trim(), password })
					: await supabase.auth.signUp({
							email: email.trim(),
							password,
							options: { emailRedirectTo: redirectUrl },
						});

			if (error) {
				setAuthMessage({ tone: "error", text: error.message });
			} else if (mode === "signup") {
				setPassword("");
				setAuthMessage({
					tone: "success",
					text: "Đăng ký thành công! Kiểm tra hộp thư nếu Supabase yêu cầu xác nhận email.",
				});
			} else {
				setPassword("");
				setAuthMessage({
					tone: "success",
					text: "Đăng nhập thành công! Dữ liệu học tập đang được đồng bộ.",
				});
			}
		} catch (error) {
			setAuthMessage({
				tone: "error",
				text:
					error instanceof Error
						? error.message
						: "Không kết nối được máy chủ tài khoản. Kiểm tra mạng rồi thử lại.",
			});
		} finally {
			setAuthLoading(false);
		}
	}

	async function handleVerifyKey() {
		const seq = ++verifyKeySeqRef.current;
		const keySnapshot = settings.geminiApiKey;
		setVerifyingKey(true);
		setKeyStatus(null);
		try {
			const result = await verifyGeminiApiKey(keySnapshot);
			if (seq !== verifyKeySeqRef.current) return;
			setKeyStatus(result);
		} finally {
			if (seq === verifyKeySeqRef.current) {
				setVerifyingKey(false);
			}
		}
	}

	async function handleSignOut() {
		if (!isSupabaseConfigured) {
			return;
		}
		setAuthLoading(true);
		setAuthMessage(null);
		try {
			const supabase = await getSupabaseClient();
			if (!supabase) {
				return;
			}
			const { error } = await supabase.auth.signOut();
			if (error) {
				setAuthMessage({ tone: "error", text: `Đăng xuất thất bại: ${error.message}` });
				return;
			}
			setPassword("");
			setConfirmSignOut(false);
			onSignedOut?.({ clearApiKey: clearKeyOnSignOut });
			setAuthMessage({
				tone: "info",
				text: "Đã đăng xuất và xóa sạch dữ liệu tài khoản trên máy này.",
			});
		} catch (error) {
			setAuthMessage({
				tone: "error",
				text:
					error instanceof Error
						? error.message
						: "Không thể đăng xuất lúc này. Kiểm tra kết nối mạng rồi thử lại.",
			});
		} finally {
			setAuthLoading(false);
		}
	}

	return (
		<div className="mx-auto max-w-2xl space-y-5 px-4 pt-6 pb-28">
			<header>
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Cài đặt</h1>
				<p className="mt-1 text-sm text-slate-500">
					Tùy chỉnh trình độ, giọng đọc, khóa AI và đồng bộ dữ liệu.
				</p>
			</header>

			<p className="px-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
				Hồ sơ & Học tập
			</p>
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
				<div className="mt-2 flex flex-wrap items-center gap-2">
					<span className="inline-flex items-center gap-1">
						<button
							type="button"
							onClick={() => setPlacementOpen(true)}
							className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
						>
							Kiểm tra đầu vào (~2 phút)
						</button>
						<InfoTip
							label="Kiểm tra đầu vào"
							text="Bài 15 câu tự đổi độ khó (2 đúng lên cấp, 2 sai xuống cấp) giúp gợi ý trình độ CEFR và hồ sơ 3 kỹ năng phù hợp để học không bị quá dễ hoặc quá sức."
						/>
					</span>
					{placementRecord && (
						<span className="text-[11px] text-slate-500">
							Gần nhất: {placementRecord.level} ·{" "}
							{new Date(placementRecord.completedAt).toLocaleDateString("vi-VN")}
						</span>
					)}
				</div>
				<div className="mt-3 space-y-1.5 text-xs text-slate-600">
					<p>
						Ngôn ngữ mẹ đẻ: <span className="font-semibold text-slate-800">Tiếng Việt</span>
					</p>
					<p>
						Ngôn ngữ đang học: <span className="font-semibold text-slate-800">Tiếng Anh</span>
					</p>
					<p className="text-[11px] text-slate-400">
						Hiện hỗ trợ học tiếng Anh (giải thích bằng tiếng Việt).
					</p>
				</div>
			</section>

			<p className="px-1 pt-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
				AI & Giọng đọc
			</p>
			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<KeyRound className="h-5 w-5 text-brand" />
						<h2 className="text-base font-semibold text-slate-900">Gemini API Key (cá nhân)</h2>
					</div>
					<a
						href="https://aistudio.google.com/apikey"
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
					>
						Lấy khóa miễn phí <ExternalLink className="h-3 w-3" />
					</a>
				</div>
				<p className="mb-3 text-xs leading-relaxed text-slate-500">
					Dùng để dịch mọi từ theo ngữ cảnh, tạo truyện song ngữ và chấm ngữ pháp trong Gia sư AI.
					Khóa chỉ lưu trên máy này.
				</p>
				<div className="relative">
					<input
						type={showKey ? "text" : "password"}
						value={settings.geminiApiKey}
						onChange={(e) => {
							verifyKeySeqRef.current += 1;
							setVerifyingKey(false);
							setKeyStatus(null);
							onUpdateSettings({ geminiApiKey: e.target.value });
						}}
						placeholder="Dán khóa bắt đầu bằng AIza..."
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
				<div className="mt-2.5 flex items-center justify-between gap-2">
					<button
						type="button"
						disabled={verifyingKey || !settings.geminiApiKey.trim()}
						onClick={() => void handleVerifyKey()}
						className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
					>
						{verifyingKey ? (
							<>
								<Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang kiểm tra...
							</>
						) : (
							<>
								<CheckCircle2 className="h-3.5 w-3.5" /> Kiểm tra khóa
							</>
						)}
					</button>
					{settings.geminiApiKey.trim() && (
						<button
							type="button"
							onClick={() => {
								verifyKeySeqRef.current += 1;
								setVerifyingKey(false);
								setKeyStatus(null);
								onUpdateSettings({ geminiApiKey: "" });
							}}
							className="text-xs font-medium text-slate-500 hover:text-rose-600"
						>
							Xóa khóa
						</button>
					)}
				</div>
				{keyStatus && (
					<p
						className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-medium ${
							keyStatus.ok
								? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
								: "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
						}`}
					>
						{keyStatus.message}
					</p>
				)}

				<div className="mt-4 border-t border-slate-100 pt-4">
					<div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
						<label htmlFor="translate-batch-size">Số câu mỗi đợt dịch AI</label>
						<span className="font-semibold text-brand-strong">
							{settings.translateBatchSize} câu/đợt
						</span>
					</div>
					<input
						id="translate-batch-size"
						type="range"
						min={TRANSLATE_BATCH_RANGE.min}
						max={TRANSLATE_BATCH_RANGE.max}
						step={10}
						value={settings.translateBatchSize}
						onChange={(e) => onUpdateSettings({ translateBatchSize: Number(e.target.value) })}
						className="w-full accent-brand"
					/>
					<div className="mt-1.5 flex items-center justify-between gap-2">
						<p className="text-[11px] text-slate-500">
							Sách dài sẽ tự chia thành nhiều đợt để dịch không bị quá giờ.
						</p>
						<div className="flex shrink-0 gap-1">
							{[40, 80, 120].map((preset) => (
								<button
									key={preset}
									type="button"
									onClick={() => onUpdateSettings({ translateBatchSize: preset })}
									className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
										settings.translateBatchSize === preset
											? "bg-brand text-white"
											: "bg-slate-100 text-slate-600 hover:bg-slate-200"
									}`}
								>
									{preset}
								</button>
							))}
						</div>
					</div>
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

			<p className="px-1 pt-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
				Tài khoản & Dữ liệu
			</p>
			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					{isSupabaseConfigured ? (
						<Cloud className="h-5 w-5 text-emerald-500" />
					) : (
						<CloudOff className="h-5 w-5 text-slate-500" />
					)}
					<h2 className="text-base font-semibold text-slate-900">Đồng bộ tài khoản đám mây</h2>
				</div>

				{!isSupabaseConfigured ? (
					<p className="text-xs leading-relaxed text-slate-500">
						Dữ liệu học tập hiện được lưu trực tiếp trên thiết bị này. Tính năng đồng bộ đám mây
						chưa được bật trên bản cài đặt này.
					</p>
				) : userEmail ? (
					<div className="space-y-3">
						<div className="flex items-center justify-between gap-3">
							<div>
								<p className="text-xs text-slate-500">Đã đăng nhập với tài khoản</p>
								<p className="text-sm font-semibold text-slate-900">{userEmail}</p>
							</div>
							<button
								type="button"
								disabled={authLoading}
								onClick={() => {
									setAuthMessage(null);
									setConfirmSignOut((prev) => !prev);
								}}
								className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
							>
								<LogOut className="h-4 w-4" />
								Đăng xuất
							</button>
						</div>
						{confirmSignOut && (
							<div className="space-y-2.5 rounded-2xl bg-amber-50 p-3.5 ring-1 ring-amber-200">
								<p className="text-xs leading-relaxed text-amber-900">
									Đăng xuất sẽ <strong>xóa toàn bộ dữ liệu học trên máy này</strong> (sổ từ, tiến độ
									đọc, XP cục bộ chưa kịp đồng bộ). Bạn có chắc chắn muốn tiếp tục?
								</p>
								{settings.geminiApiKey.trim().length > 0 && (
									<label className="flex items-center gap-2 text-xs text-amber-900">
										<input
											type="checkbox"
											checked={clearKeyOnSignOut}
											onChange={(e) => setClearKeyOnSignOut(e.target.checked)}
											className="h-3.5 w-3.5 accent-brand"
										/>
										Xóa luôn Gemini API Key cá nhân khỏi thiết bị này
									</label>
								)}
								<div className="flex gap-2">
									<button
										type="button"
										disabled={authLoading}
										onClick={() => void handleSignOut()}
										className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
									>
										{authLoading ? "Đang đăng xuất..." : "Xác nhận đăng xuất"}
									</button>
									<button
										type="button"
										disabled={authLoading}
										onClick={() => setConfirmSignOut(false)}
										className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
									>
										Hủy
									</button>
								</div>
							</div>
						)}
						{authMessage && (
							<p
								className={`rounded-xl px-3 py-2 text-xs ring-1 ${
									authMessage.tone === "success"
										? "bg-emerald-50 text-emerald-700 ring-emerald-200"
										: authMessage.tone === "error"
											? "bg-rose-50 text-rose-700 ring-rose-200"
											: "bg-slate-50 text-slate-700 ring-slate-200"
								}`}
							>
								{authMessage.text}
							</p>
						)}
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
							<p
								className={`rounded-xl px-3 py-2 text-xs ${
									authMessage.tone === "success"
										? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
										: authMessage.tone === "error"
											? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
											: "bg-slate-50 text-slate-700"
								}`}
							>
								{authMessage.text}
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
			<BackupSection isSignedIn={Boolean(userEmail)} />

			<p className="px-1 pt-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
				Nâng cao & Bộ nhớ đệm
			</p>
			<button
				type="button"
				aria-expanded={showAdvanced}
				onClick={() => setShowAdvanced((value) => !value)}
				className="flex w-full items-center justify-between gap-3 rounded-3xl bg-white px-5 py-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:bg-slate-50"
			>
				<div className="flex min-w-0 items-center gap-3">
					<SlidersHorizontal className="h-5 w-5 shrink-0 text-slate-500" />
					<div className="min-w-0">
						<p className="text-sm font-semibold text-slate-900">Tùy chọn nâng cao</p>
						<p className="truncate text-[11px] text-slate-500">
							Tối ưu FSRS · Gói Harper · Audio offline · Giấy phép
						</p>
					</div>
				</div>
				{showAdvanced ? (
					<ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
				) : (
					<ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
				)}
			</button>

			{showAdvanced && (
				<div className="space-y-5">
					<FsrsOptimizerSection settings={settings} onUpdateSettings={onUpdateSettings} />
					<HarperPackSection />
					<OfflineAudioSection />
					<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
						<div className="mb-3 flex items-center gap-2">
							<Database className="h-5 w-5 text-slate-500" />
							<h2 className="text-base font-semibold text-slate-900">Giấy phép dữ liệu</h2>
						</div>
						<p className="text-xs leading-relaxed text-slate-600">
							Tần suất từ: <span className="font-semibold">wordfreq</span> của Robyn Speer
							(Luminoso), dữ liệu <span className="font-semibold">CC BY-SA 4.0</span> ·{" "}
							<a
								href="https://creativecommons.org/licenses/by-sa/4.0/"
								target="_blank"
								rel="noreferrer"
								className="font-semibold text-brand-strong underline"
							>
								https://creativecommons.org/licenses/by-sa/4.0/
							</a>
							. Asset offline là top 50.000 từ tiếng Anh rút từ wordfreq 3.1.1.
						</p>
						<p className="mt-2 text-xs leading-relaxed text-slate-600">
							Độ khó đọc dùng công thức Flesch-Kincaid / Flesch Reading Ease (textstat, MIT); số âm
							tiết ước lượng bằng heuristic. FK/FRE là chỉ báo tương đối, không phải trình độ CEFR.
						</p>
						<p className="mt-2 text-xs leading-relaxed text-slate-600">
							Nội dung sách, từ điển và bài khóa: nguồn EWA. Giấy phép dữ liệu tần suất đầy đủ nằm ở
							<code className="rounded bg-slate-100 px-1">
								public/catalog/appewa/frequency/NOTICE.txt
							</code>
							.
						</p>
					</section>
				</div>
			)}

			<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="mb-3 flex items-center gap-2">
					<Rocket className="h-5 w-5 text-slate-500" />
					<h2 className="text-base font-semibold text-slate-900">Phiên bản & cập nhật</h2>
				</div>
				<p className="text-xs text-slate-500">
					LinguaFlow <span className="font-semibold text-slate-900">v{appVersion ?? "..."}</span> ·{" "}
					{isNativePlatform() ? "Ứng dụng Android" : "Trình duyệt Web"}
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
			{placementOpen && (
				<PlacementTestModal
					onClose={() => setPlacementOpen(false)}
					onApply={(nextLevel) => {
						onLevelChange(nextLevel);
						setPlacementRecord(loadPlacementRecord());
					}}
				/>
			)}
		</div>
	);
}
