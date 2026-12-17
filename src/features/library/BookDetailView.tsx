import {
	ArrowLeft,
	Bookmark,
	BookOpen,
	ChevronDown,
	Clock,
	Headphones,
	Loader2,
	Mic,
	Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { BottomSheet } from "../../components/BottomSheet";
import { useBackHandler } from "../../lib/backStack";
import { CEFR_LEVELS, LEVEL_COLORS, LEVEL_LABELS, levelRank } from "../../lib/bookSets";
import {
	baselineRankForLevel,
	coverageForLevel,
	estimatedNewWordsPer1000,
	studyBand,
	useBookStats,
} from "../../lib/bookStats";
import { coverageDifficultyLabel, type WordCoverageStats } from "../../lib/wordCoverage";
import type { Book, CefrLevel, ReadingProgress } from "../../types/models";

interface BookDetailViewProps {
	book: Book;
	/** Các bản khác cấp độ của cùng tựa sách; mỗi bản có nội dung và audio riêng. */
	variants: Book[];
	isFavorite: boolean;
	progress?: ReadingProgress;
	userLevel?: CefrLevel;
	/** Độ phủ từ đã biết của người học (null khi chưa có nội dung chương). */
	wordCoverage?: WordCoverageStats | null;
	/** Nội dung chương đang được tải nền để đếm từ mới và vào đọc ngay. */
	loadingChapters: boolean;
	/** Người dùng vừa bấm Đọc/Nghe và app đang tải nội dung sách để mở trình đọc. */
	startingBook?: boolean;
	onToggleFavorite: () => void;
	onSelectVariant: (book: Book) => void;
	onRead: () => void;
	onListen: () => void;
	onBack: () => void;
}

/** Bốn vạch cấp độ như trong bảng chọn của EWA: càng cao thì vạch càng đậm/màu. */
function LevelBars({ level }: { level: CefrLevel }) {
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

function kindLabel(book: Book): string {
	if (book.form === "article" || book.form === "topic") {
		return "Bài viết";
	}
	if (book.isAppewa) {
		return "Sách song ngữ";
	}
	return "Truyện";
}

/**
 * Trang chi tiết sách theo đúng số đo EWA: cột 520px, bìa 116×160, tiêu đề 20/700,
 * phụ đề 17/400 màu #98A3B1, mô tả 17/400, hai nút Đọc/Nghe cao 44 bo 22.
 */
export function BookDetailView({
	book,
	variants,
	isFavorite,
	progress,
	userLevel = "A1",
	wordCoverage,
	loadingChapters,
	startingBook = false,
	onToggleFavorite,
	onSelectVariant,
	onRead,
	onListen,
	onBack,
}: BookDetailViewProps) {
	const [showLevels, setShowLevels] = useState(false);
	useBackHandler(showLevels, () => setShowLevels(false));

	const variantsByLevel = useMemo(() => {
		const map = new Map<CefrLevel, Book>();
		for (const variant of variants) {
			map.set(variant.level, variant);
		}
		return map;
	}, [variants]);

	const hasMultipleLevels = variantsByLevel.size > 1;

	const stats = useMemo(() => {
		const sentences = book.chapters.flatMap((chapter) => chapter.sentences);
		if (sentences.length === 0) {
			const estimatedMinutes = book.sentenceCount
				? Math.max(1, Math.round((book.sentenceCount * 11) / 150))
				: null;
			return { newWords: null, minutes: estimatedMinutes };
		}

		const uniqueWords = new Set<string>();
		let totalWords = 0;
		for (const sentence of sentences) {
			for (const word of sentence.words ?? []) {
				uniqueWords.add(word.word.toLowerCase());
			}
			totalWords += sentence.original.split(/\s+/).filter(Boolean).length;
		}

		return {
			newWords: uniqueWords.size,
			minutes: Math.max(1, Math.round(totalWords / 150)),
		};
	}, [book]);

	const bookStatsData = useBookStats();
	const readingStats = bookStatsData?.entries[book.id] ?? null;
	const baselineCoverage = readingStats ? coverageForLevel(readingStats, userLevel) : null;
	const band = baselineCoverage !== null ? studyBand(baselineCoverage) : null;
	const baselineRank = baselineRankForLevel(userLevel);
	const newWordsEstimate = readingStats ? estimatedNewWordsPer1000(readingStats, userLevel) : null;

	const percent = progress?.percent ?? 0;

	return (
		<div className="min-h-screen bg-white pb-28">
			<header className="mx-auto flex max-w-[680px] items-center px-4 pt-3">
				<button
					type="button"
					onClick={onBack}
					aria-label="Quay lại"
					className="rounded-full p-1.5 text-slate-700 transition hover:bg-slate-100"
				>
					<ArrowLeft className="h-5 w-5" />
				</button>
			</header>

			<main className="mx-auto max-w-[520px] px-4 pt-2">
				<div className="flex gap-5">
					<BookCover book={book} large className="h-[160px] w-[116px] shrink-0 rounded-lg" />

					<div className="min-w-0 flex-1 pt-1">
						<h1 className="text-[20px] leading-[24px] font-bold text-black">{book.title}</h1>
						<p className="mt-1 truncate text-[17px] leading-[20px] text-ink-3">
							{book.author || kindLabel(book)}
						</p>

						<button
							type="button"
							onClick={() => setShowLevels(true)}
							disabled={!hasMultipleLevels}
							className="mt-2 flex items-center gap-2 text-left disabled:cursor-default"
						>
							<LevelBars level={book.level} />
							<span className="text-[13px] leading-[16px] text-ink-3">
								{LEVEL_LABELS[book.level]}
							</span>
							{hasMultipleLevels && <ChevronDown className="h-3.5 w-3.5 text-ink-3" />}
						</button>

						<button
							type="button"
							onClick={onToggleFavorite}
							aria-label={isFavorite ? "Bỏ khỏi mục yêu thích" : "Thêm vào mục yêu thích"}
							aria-pressed={isFavorite}
							className={`mt-3 flex h-11 w-11 items-center justify-center rounded-xl border transition ${
								isFavorite
									? "border-brand/40 bg-brand-soft text-brand-strong"
									: "border-[#e5eaf0] bg-white text-brand hover:bg-brand-soft/40"
							}`}
						>
							<Bookmark className="h-[22px] w-[22px]" fill={isFavorite ? "currentColor" : "none"} />
						</button>
					</div>
				</div>

				{progress && percent > 0 && (
					<div className="mt-6">
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eff3f6]">
							<div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
						</div>
						<p className="mt-1.5 text-[13px] text-ink-3">Đã đọc {percent}%</p>
					</div>
				)}

				<p className="mt-8 text-[13px] leading-[16px] text-ink-2">Về cuốn sách</p>
				<p className="mt-2 text-[17px] leading-[22px] text-black">
					{book.description?.trim() || "Chưa có mô tả cho cuốn sách này."}
				</p>

				{wordCoverage && wordCoverage.totalTokens > 0 && (
					<div className="mt-6 rounded-2xl bg-[#f5f8fa] p-4">
						<div className="flex items-start justify-between gap-2">
							<div>
								<p className="text-[13px] font-semibold text-ink-2">Từ vựng bạn đã biết</p>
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
							Đếm theo lemma của câu EWA (was → be, running → run). Mở sách, chạm từ và chọn “Đã
							biết” để cập nhật độ phủ.
						</p>
					</div>
				)}

				{readingStats && baselineCoverage !== null && band && (
					<div className="mt-4 rounded-2xl border border-[#e5eaf0] bg-white p-4">
						<div className="flex items-start justify-between gap-2">
							<div>
								<p className="text-[13px] font-semibold text-ink-2">Độ khó đọc (ước tính)</p>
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

				<div className="mt-10">
					<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
						<Mic className="h-6 w-6 shrink-0 text-[#c6cfda]" />
						<div className="min-w-0">
							<p className="text-[17px] leading-[20px] font-semibold text-black">Giọng đọc</p>
							<p className="text-[15px] leading-[18px] text-ink-3">
								{book.audioUrl
									? (book.infographic?.voiceActing ?? "Bản thu sẵn của EWA")
									: "Giọng máy trên thiết bị"}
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
									: stats.newWords !== null
										? stats.newWords.toLocaleString("vi-VN")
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
								{book.infographic?.readTime ??
									(stats.minutes !== null ? `${stats.minutes} phút` : "Đang cập nhật")}
							</p>
						</div>
					</div>
				</div>
			</main>

			<div className="safe-bottom fixed inset-x-0 bottom-0 bg-white/95 backdrop-blur-md">
				<div className="mx-auto flex max-w-[680px] gap-2 px-4 py-3">
					<button
						type="button"
						disabled={startingBook}
						onClick={onRead}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
					>
						{startingBook ? (
							<Loader2 className="h-5 w-5 animate-spin" />
						) : (
							<BookOpen className="h-5 w-5" />
						)}
						{percent > 0 ? "Đọc tiếp" : "Đọc"}
					</button>
					<button
						type="button"
						disabled={startingBook}
						onClick={onListen}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
					>
						{startingBook ? (
							<Loader2 className="h-5 w-5 animate-spin" />
						) : (
							<Headphones className="h-5 w-5" />
						)}
						Nghe
					</button>
				</div>
			</div>

			{showLevels && (
				<BottomSheet
					label="Chọn cấp độ khó"
					onClose={() => setShowLevels(false)}
					zIndexClass="z-40"
					panelClassName="max-w-[680px] bg-white pt-5 text-slate-900"
				>
					<div className="relative flex items-center justify-center px-5">
						<h2 className="text-[20px] leading-[24px] font-bold text-black">Chọn cấp độ khó</h2>
						<button
							type="button"
							onClick={() => setShowLevels(false)}
							className="absolute top-1 right-5 text-[13px] font-bold tracking-wide text-brand uppercase"
						>
							Hủy
						</button>
					</div>

					<ul className="mt-3">
						{CEFR_LEVELS.map((level) => {
							const variant = variantsByLevel.get(level);
							const selected = level === book.level;
							return (
								<li key={level}>
									<button
										type="button"
										disabled={!variant}
										onClick={() => {
											if (!variant) {
												return;
											}
											onSelectVariant(variant);
											setShowLevels(false);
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
			)}
		</div>
	);
}
