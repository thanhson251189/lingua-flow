import { ChevronDown, ChevronUp, Rocket, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import type { ProfileIdentity } from "../../lib/identity";
import { loadPlacementRecord } from "../../lib/placement";
import type { ReminderSettings } from "../../lib/reminder";
import type { AppSettings, CefrLevel } from "../../types/models";
import { PlacementTestModal } from "../placement/PlacementTestModal";
import { AiKeySection } from "./AiKeySection";
import { AppUpdateSection, DataLicensesSection } from "./AppUpdateSection";
import { BackupSection } from "./BackupSection";
import { CloudAccountSection } from "./CloudAccountSection";
import { FsrsOptimizerSection } from "./FsrsOptimizerSection";
import { HarperPackSection } from "./HarperPackSection";
import { IdentitySection } from "./IdentitySection";
import { OfflineAudioSection } from "./OfflineAudioSection";
import { TtsVoiceSection } from "./TtsVoiceSection";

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
	const [placementOpen, setPlacementOpen] = useState(false);
	const [placementRecord, setPlacementRecord] = useState(() => loadPlacementRecord());
	const [showAdvanced, setShowAdvanced] = useState(false);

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
			<AiKeySection settings={settings} onUpdateSettings={onUpdateSettings} />
			<TtsVoiceSection settings={settings} onUpdateSettings={onUpdateSettings} />

			<p className="px-1 pt-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
				Tài khoản & Dữ liệu
			</p>
			<CloudAccountSection
				userEmail={userEmail}
				hasApiKey={settings.geminiApiKey.trim().length > 0}
				onSignedOut={onSignedOut}
			/>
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
					<DataLicensesSection />
				</div>
			)}

			<AppUpdateSection />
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
