import {
	ArrowLeft,
	Bookmark,
	BookOpen,
	CheckCircle2,
	ChevronDown,
	Clock,
	Download,
	Headphones,
	Loader2,
	MessageSquareText,
	Mic,
	Sparkles,
	Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { BottomSheet } from "../../components/BottomSheet";
import { InfoTip } from "../../components/InfoTip";
import { useBackHandler } from "../../lib/backStack";
import { buildBookDiscussionDialogue, selectBookDiscussionWords } from "../../lib/bookDiscussion";
import { CEFR_LEVELS, LEVEL_COLORS, LEVEL_LABELS, levelRank } from "../../lib/bookSets";
import {
	baselineRankForLevel,
	coverageForLevel,
	estimatedNewWordsPer1000,
	studyBand,
	useBookStats,
} from "../../lib/bookStats";
import {
	downloadBookAudio,
	formatBytes,
	isBookAudioCached,
	isOfflineAudioSupported,
	listOfflineAudioBooks,
	removeBookAudio,
} from "../../lib/offlineAudio";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import { coverageDifficultyLabel, type WordCoverageStats } from "../../lib/wordCoverage";
import type { Book, CefrLevel, ReadingProgress, SavedWord } from "../../types/models";
import { TutorDialogueSession } from "../tutor/TutorDialogueSession";

export interface BookDetailDiscussionProps {
	geminiApiKey?: string;
	voiceLang?: string;
	savedWords?: readonly SavedWord[];
	focusWords?: readonly TutorFocusWord[];
	initialOpen?: boolean;
	onConfirmWord?: (normalizedWord: string) => void;
	onFinish?: () => void;
	onOpenSettings?: () => void;
}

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
	discussion?: BookDetailDiscussionProps;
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
	discussion,
	onToggleFavorite,
	onSelectVariant,
	onRead,
	onListen,
	onBack,
}: BookDetailViewProps) {
	const {
		geminiApiKey = "",
		voiceLang = "en-US",
		savedWords = [],
		focusWords = [],
		initialOpen: initialDiscuss = false,
		onConfirmWord,
		onFinish: onFinishDiscussion,
		onOpenSettings,
	} = discussion ?? {};
	const [showLevels, setShowLevels] = useState(false);
	const [showDiscussion, setShowDiscussion] = useState(initialDiscuss);
	const [discussionNotice, setDiscussionNotice] = useState<string | null>(null);
	const offlineSupported = useMemo(() => isOfflineAudioSupported(), []);
	const [audioState, setAudioState] = useState<"checking" | "missing" | "cached" | "downloading">(
		"checking",
	);
	const [audioBytes, setAudioBytes] = useState<number>(0);
	const [audioProgress, setAudioProgress] = useState<string>("");
	const [audioError, setAudioError] = useState<string | null>(null);
	const downloadAbortRef = useRef<AbortController | null>(null);
	const activeBookIdRef = useRef(book.id);
	activeBookIdRef.current = book.id;
	useBackHandler(showDiscussion, () => setShowDiscussion(false));
	useBackHandler(showLevels, () => setShowLevels(false));

	useEffect(() => {
		if (!book.audioUrl || !offlineSupported) {
			setAudioState("missing");
			setAudioBytes(0);
			setAudioError(null);
			return () => {
				downloadAbortRef.current?.abort();
				downloadAbortRef.current = null;
			};
		}
		let cancelled = false;
		setAudioState("checking");
		setAudioError(null);
		setAudioBytes(0);
		void isBookAudioCached(book.id, book.audioUrl).then((cached) => {
			if (cancelled) return;
			if (cached) {
				const meta = listOfflineAudioBooks().find((entry) => entry.bookId === book.id);
				setAudioBytes(meta?.bytes ?? 0);
				setAudioState("cached");
			} else {
				setAudioBytes(0);
				setAudioState("missing");
			}
		});
		return () => {
			cancelled = true;
			downloadAbortRef.current?.abort();
			downloadAbortRef.current = null;
		};
	}, [book.id, book.audioUrl, offlineSupported]);

	async function handleDownloadAudio() {
		if (!book.audioUrl || audioState === "downloading") return;
		downloadAbortRef.current?.abort();
		const controller = new AbortController();
		downloadAbortRef.current = controller;
		const targetBookId = book.id;
		setAudioState("downloading");
		setAudioError(null);
		setAudioProgress("0%");
		try {
			const entry = await downloadBookAudio(
				{ id: book.id, title: book.title, audioUrl: book.audioUrl },
				(loaded, total) => {
					if (controller.signal.aborted || activeBookIdRef.current !== targetBookId) return;
					if (total > 0) {
						setAudioProgress(`${Math.min(99, Math.round((loaded / total) * 100))}%`);
					} else {
						setAudioProgress(formatBytes(loaded));
					}
				},
				{ signal: controller.signal },
			);
			if (controller.signal.aborted || activeBookIdRef.current !== targetBookId) return;
			setAudioBytes(entry.bytes);
			setAudioState("cached");
		} catch (error) {
			if (activeBookIdRef.current !== targetBookId) return;
			const isAborted =
				controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError");
			setAudioState("missing");
			if (!isAborted) {
				setAudioError(
					error instanceof Error
						? error.message
						: "Không tải được audio offline. Kiểm tra kết nối mạng rồi thử lại.",
				);
			}
		} finally {
			if (downloadAbortRef.current === controller) {
				downloadAbortRef.current = null;
			}
		}
	}

	function handleCancelDownloadAudio() {
		downloadAbortRef.current?.abort();
		downloadAbortRef.current = null;
		setAudioState("missing");
		setAudioProgress("");
		setAudioError(null);
	}

	async function handleRemoveAudio() {
		await removeBookAudio(book.id, book.audioUrl);
		setAudioBytes(0);
		setAudioState("missing");
		setAudioError(null);
	}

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

	const bookDiscussion = useMemo(
		() => selectBookDiscussionWords(book, savedWords, 4),
		[book, savedWords],
	);

	const mergedFocusWords = useMemo(() => {
		const seen = new Set<string>();
		const list: TutorFocusWord[] = [];
		for (const item of [...bookDiscussion.focusWords, ...focusWords]) {
			if (seen.has(item.normalizedWord)) continue;
			seen.add(item.normalizedWord);
			list.push(item);
			if (list.length >= 4) break;
		}
		return list;
	}, [bookDiscussion.focusWords, focusWords]);

	const percent = progress?.percent ?? 0;

	if (showDiscussion) {
		return (
			<div className="min-h-screen bg-slate-50 px-4 pt-5 pb-24">
				<div className="mx-auto max-w-[520px]">
					<TutorDialogueSession
						dialogue={buildBookDiscussionDialogue(book, { bookWords: bookDiscussion.words })}
						geminiApiKey={geminiApiKey}
						level={book.level}
						voiceLang={voiceLang}
						backLabel={`Quay lại “${book.title}”`}
						onOpenSettings={onOpenSettings}
						onBack={() => setShowDiscussion(false)}
						focusWords={mergedFocusWords}
						onConfirmWord={onConfirmWord}
						onFinish={() => {
							onFinishDiscussion?.();
							setDiscussionNotice("Đã hoàn thành buổi thảo luận sách · +30 XP!");
							setShowDiscussion(false);
						}}
					/>
				</div>
			</div>
		);
	}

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
							Đếm theo lemma của câu EWA (was → be, running → run). Mở sách, chạm từ và chọn “Đã
							biết” để cập nhật độ phủ.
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

					{book.audioUrl && offlineSupported && (
						<div className="flex items-start gap-4 border-b border-[#eff3f6] py-3">
							<Download className="mt-0.5 h-6 w-6 shrink-0 text-[#c6cfda]" />
							<div className="min-w-0 flex-1">
								<div className="flex items-center gap-1.5">
									<p className="text-[17px] leading-[20px] font-semibold text-black">
										Nghe offline
									</p>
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
												onClick={() => void handleRemoveAudio()}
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
												onClick={handleCancelDownloadAudio}
												className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
											>
												Hủy
											</button>
										</>
									) : (
										<button
											type="button"
											disabled={audioState === "checking"}
											onClick={() => void handleDownloadAudio()}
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

				<div className="mt-5 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 p-4 ring-1 ring-violet-200">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<div className="flex items-center gap-1.5">
								<p className="text-sm font-bold text-violet-950">Thảo luận sách với Gia sư AI</p>
								<InfoTip
									label="Thảo luận sách với Gia sư AI"
									text="Luyện viết hoặc nói 3 câu trả lời tiếng Anh tóm tắt và liên hệ nội dung cuốn sách này. Nếu có Gemini API Key, AI sẽ chấm lỗi ngữ pháp chi tiết."
								/>
							</div>
							<p className="mt-0.5 text-xs text-violet-700">
								{percent >= 90
									? "Bạn đã đọc xong — thử tóm tắt & nêu cảm nhận bằng tiếng Anh ngay!"
									: "3 câu hỏi thảo luận ngắn giúp nhớ lâu hơn sau khi đọc."}
							</p>
						</div>
					</div>
					{discussionNotice && (
						<p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
							{discussionNotice}
						</p>
					)}
					<button
						type="button"
						onClick={() => setShowDiscussion(true)}
						className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white hover:bg-violet-700"
					>
						<MessageSquareText className="h-4 w-4" />
						{percent >= 90 ? "Thảo luận sách đã đọc" : "Mở buổi thảo luận"}
					</button>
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
