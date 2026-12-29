import { CheckCircle2, Clock, Download, Loader2, Mic, Sparkles, Trash2 } from "lucide-react";
import { BottomSheet } from "../../components/BottomSheet";
import { InfoTip } from "../../components/InfoTip";
import { CEFR_LEVELS, LEVEL_COLORS, LEVEL_LABELS, levelRank } from "../../lib/bookSets";
import type { BookStatsEntry } from "../../lib/bookStats";
import { formatBytes } from "../../lib/offlineAudio";
import { coverageDifficultyLabel, type WordCoverageStats } from "../../lib/wordCoverage";
import type { Book, CefrLevel } from "../../types/models";
import type { OfflineAudioState } from "./useOfflineBookAudio";

/** Bốn vạch cấp độ như trong bảng chọn của EWA: càng cao thì vạch càng đậm/màu. */
export function LevelBars({ level }: { level: CefrLevel }) {
	const color = LEVEL_COLORS[level];
	const activeFrom = levelRank(level);
	return (
		<span className="flex items-end gap-[2px]">
			{[0, 1, 2, 3].map((index) => (
				<span
					key={index}
					className="w-[3px] rounded-sm"
					style={{
						height: 6 + index * 3,
						backgroundColor: index <= activeFrom ? color : "#d5dbe3",
					}}
				/>
			))}
		</span>
	);
}

interface BookCoverageAndDifficultyCardsProps {
	wordCoverage?: WordCoverageStats | null;
	readingStats: BookStatsEntry | null;
	userLevel: CefrLevel;
	baselineCoverage: number | null;
	band: "Dễ" | "Vừa sức" | "Khó" | null;
	baselineRank: number;
	newWordsEstimate: number | null;
}

export function BookCoverageAndDifficultyCards({
	wordCoverage,
	readingStats,
	userLevel,
	baselineCoverage,
	band,
	baselineRank,
	newWordsEstimate,
}: BookCoverageAndDifficultyCardsProps) {
	return (
		<>
			{wordCoverage && wordCoverage.totalTokens > 0 && (
				<div className="mt-6 rounded-2xl bg-[#f5f8fa] p-4">
					<div className="flex items-start justify-between gap-2">
						<div>
							<div className="flex items-center gap-1.5">
								<p className="text-[13px] font-semibold text-ink-2">Từ vựng bạn đã biết</p>
								<InfoTip
									label="Từ vựng bạn đã biết"
									text="Tỷ lệ từ trong sách bạn đã đánh dấu “Đã biết” (gộp theo dạng gốc lemma). Từ mức 95–98% thường là vừa sức nhất để đọc mở rộng."
								/>
							</div>
							<p className="mt-0.5 text-2xl font-bold text-black">
								{wordCoverage.coverage}%{" "}
								<span className="text-xs font-medium text-ink-3">
									{wordCoverage.knownWords}/{wordCoverage.uniqueWords} từ · còn{" "}
									{wordCoverage.newWords} từ mới
								</span>
							</p>
						</div>
						{wordCoverage.knownWords > 0 && (
							<span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-strong ring-1 ring-brand/20">
								{coverageDifficultyLabel(wordCoverage)}
							</span>
						)}
					</div>
					<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
						<div
							className="h-full rounded-full bg-brand"
							style={{ width: `${wordCoverage.coverage}%` }}
						/>
					</div>
					<p className="mt-2 text-[11px] leading-relaxed text-ink-3">
						Đếm theo lemma của câu EWA (was → be, running → run). Mở sách, chạm từ và chọn “Đã biết”
						để cập nhật độ phủ.
					</p>
				</div>
			)}

			{readingStats && baselineCoverage !== null && band && (
				<div className="mt-4 rounded-2xl border border-[#e5eaf0] bg-white p-4">
					<div className="flex items-start justify-between gap-2">
						<div>
							<div className="flex items-center gap-1.5">
								<p className="text-[13px] font-semibold text-ink-2">Độ khó đọc (ước tính)</p>
								<InfoTip
									label="Độ khó đọc"
									text="i+1 nghĩa là 95–98% từ trong sách thuộc nhóm từ phổ biến phù hợp cấp bạn. Flesch-Kincaid thấp hơn hoặc FRE cao hơn nghĩa là câu văn ngắn và dễ đọc hơn."
								/>
							</div>
							<p className="mt-0.5 text-2xl font-bold text-black">
								{baselineCoverage}%{" "}
								<span className="text-xs font-medium text-ink-3">
									từ phổ biến · {userLevel} · top {baselineRank.toLocaleString("vi-VN")}
								</span>
							</p>
						</div>
						<span
							className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
								band === "Vừa sức"
									? "bg-emerald-50 text-emerald-700 ring-emerald-200"
									: band === "Dễ"
										? "bg-sky-50 text-sky-700 ring-sky-200"
										: "bg-amber-50 text-amber-800 ring-amber-200"
							}`}
						>
							{band === "Vừa sức" ? "Vừa sức · i+1" : band}
						</span>
					</div>
					<div className="mt-3 grid grid-cols-3 gap-2 text-center">
						<div className="rounded-xl bg-[#f5f8fa] px-2 py-2">
							<p className="text-sm font-bold text-slate-900">
								{readingStats.fleschKincaid.toFixed(1)}
							</p>
							<p className="mt-0.5 text-[10px] text-ink-3">Flesch-Kincaid</p>
						</div>
						<div className="rounded-xl bg-[#f5f8fa] px-2 py-2">
							<p className="text-sm font-bold text-slate-900">
								{readingStats.fleschReadingEase.toFixed(0)}
							</p>
							<p className="mt-0.5 text-[10px] text-ink-3">Flesch Reading Ease</p>
						</div>
						<div className="rounded-xl bg-[#f5f8fa] px-2 py-2">
							<p className="text-sm font-bold text-slate-900">{readingStats.avgSentenceLength}</p>
							<p className="mt-0.5 text-[10px] text-ink-3">từ / câu</p>
						</div>
					</div>
					<p className="mt-2 text-[11px] leading-relaxed text-ink-3">
						Ước lượng {userLevel}: {baselineCoverage}% token thuộc top{" "}
						{baselineRank.toLocaleString("vi-VN")} từ phổ biến (wordfreq), tương đương khoảng{" "}
						{newWordsEstimate ?? "?"} từ mới/1.000 token. Dải 95–98% là i+1. FK/FRE chỉ là chỉ báo
						tương đối, không phải CEFR.
					</p>
				</div>
			)}
		</>
	);
}

interface BookMetadataRowsProps {
	book: Book;
	newWords: number | null;
	minutes: number | null;
	loadingChapters: boolean;
	offlineSupported: boolean;
	audioState: OfflineAudioState;
	audioBytes: number;
	audioProgress: string;
	audioError: string | null;
	onDownloadAudio: () => void;
	onCancelDownload: () => void;
	onRemoveAudio: () => void;
}

export function BookMetadataRows({
	book,
	newWords,
	minutes,
	loadingChapters,
	offlineSupported,
	audioState,
	audioBytes,
	audioProgress,
	audioError,
	onDownloadAudio,
	onCancelDownload,
	onRemoveAudio,
}: BookMetadataRowsProps) {
	return (
		<div className="mt-10">
			<div className="flex items-start gap-4 border-b border-[#eff3f6] py-3">
				<Mic
					className={`mt-0.5 h-6 w-6 shrink-0 ${book.audioUrl ? "text-emerald-600" : "text-[#c6cfda]"}`}
				/>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
						<p className="text-[17px] leading-[20px] font-semibold text-black">Giọng đọc</p>
						<InfoTip
							label="Giọng đọc sẵn"
							text="Sách có giọng đọc sẵn là bản thu MP3 gốc của EWA (giọng đọc được thu âm sẵn), phát đúng bản thu và có thể tải nghe offline. Sách chưa có giọng đọc sẵn sẽ phát bằng giọng máy tổng hợp (TTS) của thiết bị. Nếu mạng lỗi không tải được MP3, trình đọc tự chuyển sang giọng máy."
						/>
						<span
							className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ${
								book.audioUrl
									? "bg-emerald-50 text-emerald-700 ring-emerald-200"
									: "bg-slate-100 text-slate-600 ring-slate-200"
							}`}
						>
							{book.audioUrl ? "Có giọng đọc sẵn" : "Chưa có giọng đọc sẵn"}
						</span>
					</div>
					<p className="mt-1 text-[15px] leading-[20px] text-ink-3">
						{book.audioUrl
							? `Bản thu MP3 · ${book.infographic?.voiceActing ?? "Bản thu của EWA"}`
							: "Giọng máy trên thiết bị (TTS)"}
					</p>
				</div>
			</div>

			<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
				<Sparkles className="h-6 w-6 shrink-0 text-[#c6cfda]" />
				<div className="min-w-0">
					<p className="text-[17px] leading-[20px] font-semibold text-black">
						{book.infographic?.wordsCount ? "Số từ" : "Từ mới"}
					</p>
					<p className="text-[15px] leading-[18px] text-ink-3">
						{book.infographic?.wordsCount
							? `${book.infographic.wordsCount} từ`
							: newWords !== null
								? newWords.toLocaleString("vi-VN")
								: loadingChapters
									? "Đang đếm..."
									: "Đang cập nhật"}
					</p>
				</div>
			</div>

			<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
				<Clock className="h-6 w-6 shrink-0 text-[#c6cfda]" />
				<div className="min-w-0">
					<p className="text-[17px] leading-[20px] font-semibold text-black">Thời gian đọc</p>
					<p className="text-[15px] leading-[18px] text-ink-3">
						{book.infographic?.readTime ?? (minutes !== null ? `${minutes} phút` : "Đang cập nhật")}
					</p>
				</div>
			</div>

			{book.audioUrl && offlineSupported && (
				<div className="flex items-start gap-4 border-b border-[#eff3f6] py-3">
					<Download className="mt-0.5 h-6 w-6 shrink-0 text-[#c6cfda]" />
					<div className="min-w-0 flex-1">
						<div className="flex items-center gap-1.5">
							<p className="text-[17px] leading-[20px] font-semibold text-black">Nghe offline</p>
							<InfoTip
								label="Nghe offline"
								text="Tải file MP3 của cuốn sách này vào bộ nhớ đệm trình duyệt/app. Sau khi tải, trình đọc tự phát bản lưu trên máy ngay cả khi mất mạng."
							/>
						</div>
						<div className="mt-1.5 flex flex-wrap items-center gap-2">
							{audioState === "cached" ? (
								<>
									<span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
										<CheckCircle2 className="h-3.5 w-3.5" /> Đã lưu
										{audioBytes > 0 ? ` (${formatBytes(audioBytes)})` : ""}
									</span>
									<button
										type="button"
										onClick={onRemoveAudio}
										className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
									>
										<Trash2 className="h-3 w-3" /> Xóa
									</button>
								</>
							) : audioState === "downloading" ? (
								<>
									<span className="inline-flex items-center gap-1 text-xs font-medium text-brand-strong">
										<Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải {audioProgress}...
									</span>
									<button
										type="button"
										onClick={onCancelDownload}
										className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
									>
										Hủy
									</button>
								</>
							) : (
								<button
									type="button"
									disabled={audioState === "checking"}
									onClick={onDownloadAudio}
									className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
								>
									<Download className="h-3.5 w-3.5" /> Tải audio offline
								</button>
							)}
						</div>
						{audioError && <p className="mt-1 text-xs text-rose-600">{audioError}</p>}
					</div>
				</div>
			)}
		</div>
	);
}

interface BookLevelSheetProps {
	currentLevel: CefrLevel;
	variantsByLevel: Map<CefrLevel, Book>;
	onSelect: (variant: Book) => void;
	onClose: () => void;
}

export function BookLevelSheet({
	currentLevel,
	variantsByLevel,
	onSelect,
	onClose,
}: BookLevelSheetProps) {
	return (
		<BottomSheet
			label="Chọn cấp độ khó"
			onClose={onClose}
			zIndexClass="z-40"
			panelClassName="max-w-[680px] bg-white pt-5 text-slate-900"
		>
			<div className="relative flex items-center justify-center px-5">
				<h2 className="text-[20px] leading-[24px] font-bold text-black">Chọn cấp độ khó</h2>
				<button
					type="button"
					onClick={onClose}
					className="absolute top-1 right-5 text-[13px] font-bold tracking-wide text-brand uppercase"
				>
					Hủy
				</button>
			</div>

			<ul className="mt-3">
				{CEFR_LEVELS.map((level) => {
					const variant = variantsByLevel.get(level);
					const selected = level === currentLevel;
					return (
						<li key={level}>
							<button
								type="button"
								disabled={!variant}
								onClick={() => {
									if (!variant) return;
									onSelect(variant);
									onClose();
								}}
								className="flex w-full items-center gap-4 px-8 py-3.5 transition hover:bg-slate-50 disabled:opacity-40"
							>
								<LevelBars level={level} />
								<span className="flex-1 text-left text-[17px] leading-[20px] font-semibold text-black">
									{LEVEL_LABELS[level]}
								</span>
								<span
									className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
										selected ? "border-brand" : "border-[#d5dbe3]"
									}`}
								>
									{selected && <span className="h-3 w-3 rounded-full bg-brand" />}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</BottomSheet>
	);
}
