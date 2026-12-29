import {
	ArrowLeft,
	Eye,
	EyeOff,
	Headphones,
	KeyRound,
	ListTree,
	Loader2,
	Sparkles,
	Type,
} from "lucide-react";
import { ReaderProgressSlider } from "./ReaderProgressSlider";
import { type BookPosition, saveReaderHintDismissed } from "./readingNavigation";

interface ReaderHeaderProps {
	headerClassName: string;
	textClassName: string;
	isDark: boolean;
	progressPercent: number;
	resolvePosition: (percent: number) => BookPosition;
	onSeekPercent: (percent: number) => void;
	playbackLabel: string;
	isPlayingNow: boolean;
	onTogglePlayback: () => void;
	isTextHidden: boolean;
	onToggleHideText: () => void;
	onOpenSettings: () => void;
	onOpenOutline: () => void;
	pageNumber: number;
	onBack: () => void;
}

export function ReaderHeader({
	headerClassName,
	isDark,
	progressPercent,
	resolvePosition,
	onSeekPercent,
	playbackLabel,
	isPlayingNow,
	onTogglePlayback,
	isTextHidden,
	onToggleHideText,
	onOpenSettings,
	onOpenOutline,
	pageNumber,
	onBack,
}: ReaderHeaderProps) {
	return (
		<header className={`safe-top z-20 shrink-0 backdrop-blur-md ${headerClassName}`}>
			<div className="flex w-full items-center gap-3 px-4 py-2.5">
				<button
					type="button"
					onClick={onBack}
					aria-label="Quay lại"
					className="rounded-full p-1 transition hover:bg-black/5"
				>
					<ArrowLeft className="h-5 w-5" />
				</button>

				<ReaderProgressSlider
					value={progressPercent}
					ariaLabel="Tiến độ đọc — kéo để chuyển đến đoạn muốn đọc"
					getValueText={(percent) => {
						const target = resolvePosition(percent);
						return `${Math.round(percent)}% · câu ${target.sentenceIndex + 1}`;
					}}
					onSeek={onSeekPercent}
				/>

				<button
					type="button"
					aria-label={playbackLabel}
					onClick={onTogglePlayback}
					className={`rounded-full p-1 transition hover:bg-black/5 ${isPlayingNow ? "text-brand" : ""}`}
				>
					<Headphones className="h-5 w-5" />
				</button>

				<button
					type="button"
					onClick={onToggleHideText}
					aria-label={isTextHidden ? "Bỏ ẩn chữ để đọc" : "Ẩn chữ để luyện nghe"}
					aria-pressed={isTextHidden}
					className={`rounded-full p-1 transition hover:bg-black/5 ${isTextHidden ? "text-brand" : ""}`}
				>
					{isTextHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
				</button>

				<button
					type="button"
					onClick={onOpenSettings}
					aria-label="Cỡ chữ và hiển thị"
					className="rounded-full p-1 transition hover:bg-black/5"
				>
					<Type className="h-5 w-5" />
				</button>

				<button
					type="button"
					onClick={onOpenOutline}
					aria-label="Mở mục lục"
					title="Mục lục"
					className={`flex h-9 min-w-9 items-center justify-center gap-1 rounded-[10px] px-2 text-[13px] font-bold transition hover:opacity-80 ${
						isDark ? "bg-slate-800 text-slate-300" : "bg-[#f5f5f5] text-ink-3"
					}`}
				>
					<ListTree className="h-4 w-4" />
					<span>{pageNumber}</span>
				</button>
			</div>
		</header>
	);
}

interface ReaderBannersProps {
	isDark: boolean;
	textClassName: string;
	showFirstHint: boolean;
	onDismissFirstHint: () => void;
	ttsError: string | null;
	audioError: string | null;
	onRetryAudio: () => void;
	needsTranslation: boolean;
	translatingChapter: boolean;
	translateProgress: string | null;
	translateError: string | null;
	onTranslateChapter: () => void;
	onOpenAppSettings?: () => void;
}

export function ReaderBanners({
	isDark,
	textClassName,
	showFirstHint,
	onDismissFirstHint,
	ttsError,
	audioError,
	onRetryAudio,
	needsTranslation,
	translatingChapter,
	translateProgress,
	translateError,
	onTranslateChapter,
	onOpenAppSettings,
}: ReaderBannersProps) {
	return (
		<>
			{showFirstHint && (
				<div
					className={`mx-4 mt-2 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2 text-xs ${
						isDark
							? "bg-sky-950/80 text-sky-200 ring-1 ring-sky-800"
							: "bg-brand-soft/80 text-brand-strong"
					}`}
				>
					<span>
						Mẹo: vuốt ngang để lật trang · chạm vào từ để tra nghĩa · bấm biểu tượng dịch để xem
						nghĩa câu.
					</span>
					<button
						type="button"
						onClick={() => {
							onDismissFirstHint();
							saveReaderHintDismissed();
						}}
						className="shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-strong"
					>
						Đã hiểu
					</button>
				</div>
			)}

			{(ttsError || audioError) && (
				<div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600">
					<span>{ttsError ?? audioError}</span>
					{audioError && (
						<button
							type="button"
							onClick={onRetryAudio}
							className={`rounded-lg px-2.5 py-1 text-[12px] font-semibold ${
								isDark ? "bg-slate-800 text-rose-300" : "bg-white text-rose-600"
							}`}
						>
							Thử lại
						</button>
					)}
				</div>
			)}

			{needsTranslation && (
				<div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand/10 p-3.5">
					<div className="min-w-0 flex-1">
						<p className={`text-[13px] font-semibold ${textClassName}`}>
							Phần này chưa có bản dịch tiếng Việt
						</p>
						<p className={`mt-0.5 text-[13px] ${isDark ? "text-slate-300" : "text-ink-2"}`}>
							Dịch 1 lần bằng Gemini AI — lưu lại cho các lần đọc sau.
						</p>
						{translateError && (
							<div className="mt-1.5 text-[13px] text-rose-600">
								<p>{translateError}</p>
								{onOpenAppSettings && /API Key|Cài đặt/i.test(translateError) && (
									<button
										type="button"
										onClick={onOpenAppSettings}
										className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
									>
										<KeyRound className="h-3.5 w-3.5" /> Mở Cài đặt
									</button>
								)}
							</div>
						)}
					</div>
					<button
						type="button"
						disabled={translatingChapter}
						onClick={onTranslateChapter}
						className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
					>
						{translatingChapter ? (
							<>
								<Loader2 className="h-3.5 w-3.5 animate-spin" />
								{translateProgress ? `Đang dịch (${translateProgress})...` : "Đang dịch..."}
							</>
						) : (
							<>
								<Sparkles className="h-3.5 w-3.5" />
								Dịch phần này
							</>
						)}
					</button>
				</div>
			)}
		</>
	);
}
