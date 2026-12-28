import {
	ArrowLeft,
	ChevronLeft,
	ChevronRight,
	Eye,
	EyeOff,
	Headphones,
	KeyRound,
	ListTree,
	Loader2,
	Sparkles,
	Type,
	Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { translateChapterSentences } from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import { resolveReadingPosition } from "../../lib/readingStats";
import { speakWithSettings } from "../../lib/tts";
import type { WordStatesMap } from "../../lib/wordStates";
import type {
	AppSettings,
	Book,
	Chapter,
	ReaderTheme,
	ReadingProgress,
	SavedWord,
} from "../../types/models";
import { CurrentSentenceBar } from "./CurrentSentenceBar";
import { DictationSheet } from "./DictationSheet";
import { ListeningPracticeSheet } from "./ListeningPracticeSheet";
import { type ListeningPracticeConfig, shouldAutoRevealPracticeSentence } from "./listeningMode";
import { ReaderBottomBar } from "./ReaderBottomBar";
import { ReaderOutlineSheet } from "./ReaderOutlineSheet";
import { ReaderProgressSlider } from "./ReaderProgressSlider";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";
import { findFirstSpokenSentenceIndex } from "./readerPagination";
import {
	type BookPosition,
	loadReaderHintDismissed,
	type ReaderOutlineEntry,
	resolvePositionAtPercent,
	saveReaderHintDismissed,
} from "./readingNavigation";
import { SentenceExplainSheet } from "./SentenceExplainSheet";
import { SentenceRow } from "./SentenceRow";
import { useReaderLookup } from "./useReaderLookup";
import { useReaderPager } from "./useReaderPager";
import { useReaderPlayback } from "./useReaderPlayback";
import { WordLookupSheet } from "./WordLookupSheet";

interface ReaderViewProps {
	book: Book;
	initialProgress?: ReadingProgress;
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	onChangeWordStates: (next: WordStatesMap) => void;
	settings: AppSettings;
	/** Mở trình đọc bằng nút "Nghe" thì phát luôn từ câu đang đọc dở. */
	autoPlay?: boolean;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onSaveProgress: (progress: ReadingProgress) => void;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onUpdateChapter?: (bookId: string, chapterIndex: number, chapter: Chapter) => void;
	onOpenSettings?: () => void;
	/** Mở buổi thảo luận sách với Gia sư AI sau khi đọc tới trang cuối. */
	onDiscussBook?: () => void;
	onBack: () => void;
}

const THEME_CLASSES: Record<
	ReaderTheme,
	{ bg: string; header: string; text: string; muted: string; bar: string }
> = {
	light: {
		bg: "bg-white",
		header: "bg-white/95 border-transparent text-slate-900",
		text: "text-black",
		muted: "text-ink-3",
		bar: "bg-white/95 border-transparent text-slate-900",
	},
	sepia: {
		bg: "bg-[#faf4e8]",
		header: "bg-[#faf4e8]/95 border-transparent text-[#2c241b]",
		text: "text-[#2c241b]",
		muted: "text-[#7a6a53]",
		bar: "bg-[#faf4e8]/95 border-transparent text-[#2c241b]",
	},
	dark: {
		bg: "bg-slate-950",
		header: "bg-slate-950/95 border-transparent text-slate-100",
		text: "text-slate-100",
		muted: "text-slate-500",
		bar: "bg-slate-900/95 border-transparent text-slate-100",
	},
};

/** Số trang dựng nội dung quanh trang đang xem; trang ở xa để trống cho nhẹ máy. */
const PAGE_RENDER_WINDOW = 2;

export function ReaderView({
	book,
	initialProgress,
	savedWords,
	wordStates,
	onChangeWordStates,
	settings,
	autoPlay = false,
	onUpdateSettings,
	onSaveProgress,
	onSaveWord,
	onRemoveWord,
	onUpdateChapter,
	onOpenSettings,
	onDiscussBook,
	onBack,
}: ReaderViewProps) {
	// Sách EWA là một dòng đọc liền mạch; tiến độ cũ (khi còn chia chương) được quy theo %.
	const initialPosition = resolveReadingPosition(book, initialProgress);
	const [chapterIndex, setChapterIndex] = useState(initialPosition.chapterIndex);
	const [activeSentenceIndex, setActiveSentenceIndex] = useState(initialPosition.sentenceIndex);
	const [hideTextMode, setHideTextMode] = useState(false);
	const [hasHeardInSession, setHasHeardInSession] = useState(false);
	// Câu mở tay khi bật nút mắt: giữ hiện tới khi bỏ ẩn, không bị phiên luyện thu hồi.
	const [revealedSentences, setRevealedSentences] = useState<Set<string>>(() => new Set());
	// Câu mở lén khi chỉ bật tự ẩn chữ, gắn theo khoá pha/lượt phát để tự mất hiệu lực ở pha hoặc lượt tiếp theo.
	const [practicePeek, setPracticePeek] = useState<{ key: string; ids: Set<string> }>({
		key: "",
		ids: new Set(),
	});
	const [showSettings, setShowSettings] = useState(false);
	const [showOutline, setShowOutline] = useState(false);
	const [showPracticeSheet, setShowPracticeSheet] = useState(false);
	const [showDictation, setShowDictation] = useState(false);
	const [showFirstHint, setShowFirstHint] = useState(() => !loadReaderHintDismissed());
	/** Câu đang mở bản dịch — chỉ câu người dùng bấm mới hiện. */
	const [openTranslations, setOpenTranslations] = useState<Set<string>>(() => new Set());
	const [translatingChapterIdx, setTranslatingChapterIdx] = useState<number | null>(null);
	const [translateProgress, setTranslateProgress] = useState<string | null>(null);
	const [translateError, setTranslateError] = useState<string | null>(null);
	const translatingChapter = translatingChapterIdx === chapterIndex;

	const chapterIndexRef = useRef(chapterIndex);
	chapterIndexRef.current = chapterIndex;
	const bookRef = useRef(book);
	bookRef.current = book;
	const reportProgressRef = useRef<(chapterIdx: number, sentenceIdx: number) => void>(() => {});

	const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
	const sentences = chapter?.sentences ?? [];
	const theme = THEME_CLASSES[settings.readerTheme];
	const isDark = settings.readerTheme === "dark";

	const needsTranslation = sentences.some((sentence) => !sentence.translation?.trim());
	// Sách EWA đặt tiêu đề chương thành câu đầu tiên; tránh in trùng nó hai lần.
	const chapterTitle = chapter?.title?.trim() ?? "";
	const isAutoChapterTitle = /^Ph[aầ]n\s+\d+$/i.test(chapterTitle);
	const showChapterHeading =
		chapterTitle.length > 0 &&
		!isAutoChapterTitle &&
		chapterTitle !== (sentences[0]?.original.trim() ?? "");

	const lookup = useReaderLookup({
		bookId: book.id,
		chapters: book.chapters,
		sourceLang: book.sourceLang,
		targetLang: book.targetLang,
		geminiApiKey: settings.geminiApiKey,
		savedWords,
		wordStates,
		onChangeWordStates,
		onSaveWord,
		onRemoveWord,
		onBeforeExplain: () => setOpenTranslations(new Set()),
		onAfterMarkRemainingKnown: () => setShowOutline(false),
	});

	const playback = useReaderPlayback({
		bookTitle: book.title,
		audioUrl: book.audioUrl ?? null,
		sentences,
		initialSentenceIndex: initialPosition.sentenceIndex,
		activeSentenceIndex,
		settings,
		autoPlay,
		onUpdateSettings,
		onFocusSentence: (sentenceIndex) => {
			setActiveSentenceIndex(sentenceIndex);
			reportProgressRef.current(chapterIndexRef.current, sentenceIndex);
		},
	});

	const pager = useReaderPager({
		book,
		chapterIndex,
		sentences,
		initialProgress,
		activeSentenceIndex,
		fontSize: settings.fontSize,
		showChapterHeading,
		chapterTitle,
		isPlayingNow: playback.isPlayingNow,
		readingHighlightIndex: playback.hasAudio ? playback.audioSentence : activeSentenceIndex,
		followAudio: settings.readerFollowAudio !== false,
		canApplyRemoteProgress: !playback.isPlayingNow && lookup.selectedWord === null && !showSettings,
		onSaveProgress,
		onManualPageSentence: (sentenceIndex) => {
			setActiveSentenceIndex(sentenceIndex);
			playback.syncAudioCursorForDisplaySentence(sentenceIndex);
		},
		onRemotePositionSync: (nextPos) => {
			setActiveSentenceIndex(nextPos.sentenceIndex);
			const targetList = book.chapters[nextPos.chapterIndex]?.sentences ?? [];
			playback.syncAudioCursorToSentence(
				findFirstSpokenSentenceIndex(targetList, nextPos.sentenceIndex),
			);
			if (nextPos.chapterIndex !== chapterIndexRef.current) {
				setChapterIndex(nextPos.chapterIndex);
			}
		},
	});
	reportProgressRef.current = pager.reportProgress;

	useBackHandler(showSettings, () => setShowSettings(false));
	useBackHandler(showOutline, () => setShowOutline(false));
	useBackHandler(showPracticeSheet, () => setShowPracticeSheet(false));
	useBackHandler(showDictation, () => setShowDictation(false));

	// Bấm ra chỗ khác thì đóng bản dịch đang mở (trừ khi bấm vào chính nút dịch).
	useEffect(() => {
		if (openTranslations.size === 0) {
			return;
		}
		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (target instanceof Element && target.closest("[data-translation-toggle]")) {
				return;
			}
			setOpenTranslations(new Set());
		};
		document.addEventListener("pointerdown", handlePointerDown);
		return () => document.removeEventListener("pointerdown", handlePointerDown);
	}, [openTranslations]);

	function toggleHideTextMode() {
		// Nếu chữ đang mờ vì bất kỳ nút ẩn nào thì nút này bỏ ẩn toàn bộ để trạng thái icon luôn khớp thực tế.
		if (hideTextMode || practiceAutoHide) {
			if (hideTextMode) {
				setHideTextMode(false);
			}
			if (practiceAutoHide) {
				playback.togglePracticeAutoHideText();
			}
		} else {
			setHideTextMode(true);
		}
		setRevealedSentences(new Set());
		setPracticePeek({ key: "", ids: new Set() });
	}

	function revealSentence(sentenceId: string) {
		if (hideTextMode) {
			setRevealedSentences((prev) => {
				if (prev.has(sentenceId)) {
					return prev;
				}
				const next = new Set(prev);
				next.add(sentenceId);
				return next;
			});
			return;
		}
		if (!practicePeekScopeKey) {
			return;
		}
		const currentKey = practicePeekScopeKey;
		setPracticePeek((prev) => {
			const next = new Set(prev.key === currentKey ? prev.ids : []);
			next.add(sentenceId);
			return { key: currentKey, ids: next };
		});
	}

	function replayPracticeWithHiddenText() {
		setPracticePeek({ key: "", ids: new Set() });
		playback.practiceApi.replayCurrent();
	}

	function toggleTranslation(sentenceId: string) {
		// Mỗi lần chỉ mở một bản dịch; bấm lại đúng câu đó thì đóng.
		setOpenTranslations((current) => (current.has(sentenceId) ? new Set() : new Set([sentenceId])));
	}

	function handleSwitchChapter(nextIdx: number) {
		void playback.stopPlayback();
		setHasHeardInSession(false);
		setChapterIndex(nextIdx);
		setActiveSentenceIndex(0);
		playback.syncAudioCursorToSentence(0);
		setTranslateError(null);
		pager.reportProgress(nextIdx, 0);
	}

	function handleApplyPractice(config: ListeningPracticeConfig) {
		setShowPracticeSheet(false);
		playback.applyPractice(config);
	}

	async function jumpToBookPosition(
		position: BookPosition,
		options: { continuePlayback?: boolean } = {},
	) {
		const lastChapterIndex = Math.max(book.chapters.length - 1, 0);
		const targetChapterIndex = Math.min(Math.max(position.chapterIndex, 0), lastChapterIndex);
		const targetChapter = book.chapters[targetChapterIndex];
		if (!targetChapter) {
			return;
		}
		const targetIndex = Math.min(
			Math.max(position.sentenceIndex, 0),
			Math.max(targetChapter.sentences.length - 1, 0),
		);

		const activeSession = playback.practiceApi.session;
		const wasPracticeActive =
			activeSession !== null &&
			activeSession.phase !== "paused" &&
			activeSession.phase !== "finished";
		const wasAudioPlaying = playback.hasAudio && playback.audio.playing;
		const wasTtsPlaying = !playback.hasAudio && playback.isPlaying;
		const shouldContinue =
			options.continuePlayback ?? (wasPracticeActive || wasAudioPlaying || wasTtsPlaying);
		const practiceConfigToResume = activeSession?.config ?? null;
		const sameChapter = targetChapterIndex === chapterIndex;

		playback.cancelActivePlayback();

		if (!sameChapter) {
			pager.skipNextChapterPageReset();
			setChapterIndex(targetChapterIndex);
			setActiveSentenceIndex(targetIndex);
			const fallbackAudio = Math.max(0, targetChapter.sentences.length - 1);
			const firstSpoken = findFirstSpokenSentenceIndex(targetChapter.sentences, targetIndex);
			const audioIdx =
				targetChapter.sentences[firstSpoken] && !targetChapter.sentences[firstSpoken].isHeading
					? firstSpoken
					: fallbackAudio;
			playback.syncAudioCursorToSentence(audioIdx);
			pager.reportProgress(targetChapterIndex, targetIndex);
			return;
		}

		const spokenPos = playback.resolveSpokenStart(targetIndex);
		const audioIdx = playback.spokenSentences[spokenPos]?.index ?? targetIndex;
		playback.syncAudioCursorToSentence(audioIdx);
		setActiveSentenceIndex(targetIndex);
		pager.reportProgress(chapterIndex, targetIndex);
		pager.scrollToSentence(targetIndex, "auto");

		if (!shouldContinue) {
			return;
		}
		if (wasPracticeActive && practiceConfigToResume) {
			playback.practiceApi.start(practiceConfigToResume, playback.resolveSpokenStart(targetIndex));
			return;
		}
		if (playback.hasAudio) {
			await playback.playSentence(targetIndex);
			return;
		}
		if (wasTtsPlaying) {
			await playback.playFromSentence(targetIndex);
		}
	}

	function handleSeekPercent(percent: number) {
		void jumpToBookPosition(resolvePositionAtPercent(book, percent));
	}

	function handleSelectOutlineEntry(entry: ReaderOutlineEntry) {
		setShowOutline(false);
		void jumpToBookPosition({
			chapterIndex: entry.chapterIndex,
			sentenceIndex: entry.sentenceIndex,
		});
	}

	async function handleTranslateCurrentChapter() {
		if (!chapter || translatingChapterIdx !== null) {
			return;
		}
		const startChapterIndex = chapterIndex;
		const startChapter = chapter;
		const resolveTarget = () => {
			const currentBook = bookRef.current;
			const currentChapter = currentBook.chapters[startChapterIndex] ?? startChapter;
			return { bookId: currentBook.id, chapter: currentChapter };
		};
		setTranslatingChapterIdx(startChapterIndex);
		setTranslateProgress(null);
		setTranslateError(null);
		try {
			const translatedSentences = await translateChapterSentences({
				bookId: bookRef.current.id,
				bookTitle: bookRef.current.title,
				chapterId: startChapter.id,
				isCatalog: Boolean(bookRef.current.isAppewa),
				chapterIndex: startChapter.orderIndex,
				sentences: startChapter.sentences,
				sourceLang: bookRef.current.sourceLang,
				targetLang: bookRef.current.targetLang,
				geminiApiKey: settings.geminiApiKey,
				batchSize: settings.translateBatchSize,
				onProgress: (info) => {
					if (info.totalBatches > 1) {
						setTranslateProgress(`Đợt ${info.completedBatches}/${info.totalBatches}`);
					}
					const target = resolveTarget();
					onUpdateChapter?.(target.bookId, startChapterIndex, {
						...target.chapter,
						sentences: info.sentences,
					});
				},
			});
			const target = resolveTarget();
			onUpdateChapter?.(target.bookId, startChapterIndex, {
				...target.chapter,
				sentences: translatedSentences,
			});
		} catch (error) {
			if (chapterIndexRef.current !== startChapterIndex) {
				return;
			}
			setTranslateError(error instanceof Error ? error.message : "Không thể dịch chương này.");
		} finally {
			setTranslatingChapterIdx(null);
			setTranslateProgress(null);
		}
	}

	function openDictationSheet() {
		if (playback.spokenSentences.length === 0) return;
		void playback.stopPlayback();
		setShowDictation(true);
	}

	const { pages, pageIndex } = pager;
	const { practice, isPlayingNow, hasAudio, audio, audioSentence, spokenSentences } = playback;
	const practiceAutoHide = Boolean(
		practice && practice.phase !== "finished" && practice.config.autoHideText,
	);
	const isTextHidden = hideTextMode || practiceAutoHide;
	const currentPracticeSentenceIdx = practice
		? (spokenSentences[practice.spokenPosition]?.index ?? -1)
		: -1;
	const autoRevealCurrentSentence =
		practiceAutoHide && practice !== null && shouldAutoRevealPracticeSentence(practice);
	useEffect(() => {
		if (isPlayingNow) {
			setHasHeardInSession(true);
		}
	}, [isPlayingNow]);

	const highlightedSentenceIndex = hasAudio ? audioSentence : activeSentenceIndex;
	const highlightedSentence = sentences[highlightedSentenceIndex];
	// Giữ thẻ khi tạm dừng để người học đọc lại câu vừa nghe (kể cả đang ẩn chữ);
	// ẩn khi chưa từng phát, phiên luyện đã kết thúc hoặc đang mở Nghe chép (tránh lộ đáp án).
	const showCurrentSentenceBar =
		settings.readerShowCurrentSentence !== false &&
		hasHeardInSession &&
		!showDictation &&
		highlightedSentence !== undefined &&
		!highlightedSentence.isHeading &&
		practice?.phase !== "finished";

	// Khoá gồm cả pha + câu + lần/vòng (không rỗng khi đang luyện): sang pha/lượt mới hoặc phiên mới thì bản
	// mở lén tự mất hiệu lực ngay, không nháy khung hình và không sống lại ở nhịp nghỉ sau. Câu mở bằng nút mắt không dùng khoá này.
	const practicePeekScopeKey =
		practiceAutoHide && practice
			? `${practice.phase}:${practice.spokenPosition}:${practice.pass}`
			: "";
	const activePracticePeekIds =
		practicePeek.key === practicePeekScopeKey ? practicePeek.ids : new Set<string>();

	return (
		<div className={`flex h-[100dvh] flex-col overflow-hidden transition-colors ${theme.bg}`}>
			<header className={`safe-top z-20 shrink-0 backdrop-blur-md ${theme.header}`}>
				<div className="flex w-full items-center gap-3 px-4 py-2.5">
					<button
						type="button"
						onClick={() => {
							void playback.stopPlayback();
							onBack();
						}}
						aria-label="Quay lại"
						className="rounded-full p-1 transition hover:bg-black/5"
					>
						<ArrowLeft className="h-5 w-5" />
					</button>

					<ReaderProgressSlider
						value={pager.progressPercent}
						ariaLabel="Tiến độ đọc — kéo để chuyển đến đoạn muốn đọc"
						getValueText={(percent) => {
							const target = resolvePositionAtPercent(book, percent);
							return `${Math.round(percent)}% · câu ${target.sentenceIndex + 1}`;
						}}
						onSeek={handleSeekPercent}
					/>

					<button
						type="button"
						aria-label={
							practice
								? practice.phase === "paused"
									? "Tiếp tục luyện câu"
									: practice.phase === "finished"
										? "Đóng phiên luyện"
										: "Tạm dừng luyện câu"
								: isPlayingNow
									? "Tạm dừng đọc"
									: "Nghe đọc"
						}
						onClick={playback.toggleHeaderPlayback}
						className={`rounded-full p-1 transition hover:bg-black/5 ${isPlayingNow ? "text-brand" : ""}`}
					>
						<Headphones className="h-5 w-5" />
					</button>

					<button
						type="button"
						onClick={toggleHideTextMode}
						aria-label={isTextHidden ? "Bỏ ẩn chữ để đọc" : "Ẩn chữ để luyện nghe"}
						aria-pressed={isTextHidden}
						className={`rounded-full p-1 transition hover:bg-black/5 ${isTextHidden ? "text-brand" : ""}`}
					>
						{isTextHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
					</button>

					<button
						type="button"
						onClick={() => setShowSettings(true)}
						aria-label="Cỡ chữ và hiển thị"
						className="rounded-full p-1 transition hover:bg-black/5"
					>
						<Type className="h-5 w-5" />
					</button>

					<button
						type="button"
						onClick={() => setShowOutline(true)}
						aria-label="Mở mục lục"
						title="Mục lục"
						className={`flex h-9 min-w-9 items-center justify-center gap-1 rounded-[10px] px-2 text-[13px] font-bold transition hover:opacity-80 ${
							isDark ? "bg-slate-800 text-slate-300" : "bg-[#f5f5f5] text-ink-3"
						}`}
					>
						<ListTree className="h-4 w-4" />
						<span>{pages.length > 0 ? pageIndex + 1 : 1}</span>
					</button>
				</div>
			</header>

			<div className="flex min-h-0 flex-1 flex-col">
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
								setShowFirstHint(false);
								saveReaderHintDismissed();
							}}
							className="shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-strong"
						>
							Đã hiểu
						</button>
					</div>
				)}

				{(playback.ttsError || audio.error) && (
					<div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600">
						<span>{playback.ttsError ?? audio.error}</span>
						{audio.error && (
							<button
								type="button"
								onClick={() => {
									audio.reload();
									void playback.playSentence(audioSentence, true);
								}}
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
							<p className={`text-[13px] font-semibold ${theme.text}`}>
								Phần này chưa có bản dịch tiếng Việt
							</p>
							<p className={`mt-0.5 text-[13px] ${isDark ? "text-slate-300" : "text-ink-2"}`}>
								Dịch 1 lần bằng Gemini AI — lưu lại cho các lần đọc sau.
							</p>
							{translateError && (
								<div className="mt-1.5 text-[13px] text-rose-600">
									<p>{translateError}</p>
									{onOpenSettings && /API Key|Cài đặt/i.test(translateError) && (
										<button
											type="button"
											onClick={onOpenSettings}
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
							onClick={() => void handleTranslateCurrentChapter()}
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

				<div className="relative min-h-0 flex-1">
					<div
						ref={pager.pagerRef}
						onScroll={pager.handlePagerScroll}
						className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
					>
						{pages.map((page, pageIdx) => (
							<section
								key={page[0]?.sentence.id ?? `page-${pageIdx}`}
								aria-label={`Trang ${pageIdx + 1} trên ${pages.length}`}
								className="h-full w-full shrink-0 snap-start overflow-y-auto overscroll-y-contain"
							>
								{Math.abs(pageIdx - pageIndex) <= PAGE_RENDER_WINDOW && (
									<div className="mx-auto max-w-[640px] px-5 pt-6 pb-8">
										{showChapterHeading && pageIdx === 0 && (
											<h2
												className={`font-reader m-2 text-center text-[32px] leading-[35px] font-bold ${theme.text}`}
											>
												{chapterTitle}
											</h2>
										)}
										<div className="space-y-7">
											{page.map(({ sentence, index: idx }) => (
												<div key={sentence.id} data-sentence-index={idx}>
													<SentenceRow
														sentence={sentence}
														display={{
															fontSize: settings.fontSize,
															isActive:
																!sentence.isHeading &&
																(hasAudio ? idx === audioSentence : idx === activeSentenceIndex),
															showPlayButton: !sentence.isHeading,
															isAudioCurrent:
																!sentence.isHeading &&
																isPlayingNow &&
																(hasAudio ? idx === audioSentence : idx === activeSentenceIndex),
															hideOriginalText: isTextHidden,
															isRevealed: hideTextMode
																? revealedSentences.has(sentence.id)
																: activePracticePeekIds.has(sentence.id) ||
																	(autoRevealCurrentSentence && idx === currentPracticeSentenceIdx),
															isTranslationOpen: openTranslations.has(sentence.id),
															textClass: theme.text,
															isDark,
														}}
														wordMarks={{
															saved: lookup.savedWordSet,
															known: lookup.coverageSets.known,
															ignored: lookup.coverageSets.ignored,
														}}
														actions={{
															onPlaySentence: () => {
																setPracticePeek({ key: "", ids: new Set() });
																playback.playSentenceFromRow(idx);
															},
															onRevealSentence: () => revealSentence(sentence.id),
															onExplainSentence: () => void lookup.explainSentence(sentence),
															onToggleTranslation: () => toggleTranslation(sentence.id),
															onTapWord: (word, wordStart) => {
																setActiveSentenceIndex(idx);
																pager.reportProgress(chapterIndex, idx);
																void lookup.tapWord(word, wordStart, sentence);
															},
														}}
													/>
												</div>
											))}
											{onDiscussBook && pages.length > 0 && pageIdx === pages.length - 1 && (
												<div className="mt-4 rounded-2xl bg-violet-50 p-3.5 text-center ring-1 ring-violet-200">
													<p className="text-xs font-semibold text-violet-950">
														Bạn đã đi tới trang cuối của cuốn sách!
													</p>
													<button
														type="button"
														onClick={onDiscussBook}
														className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
													>
														<Sparkles className="h-3.5 w-3.5" /> Thảo luận với Gia sư AI
													</button>
												</div>
											)}
										</div>
									</div>
								)}
							</section>
						))}
					</div>

					{pages.length > 1 && (
						<>
							<button
								type="button"
								onClick={() => pager.scrollToPage(pageIndex - 1)}
								disabled={pageIndex === 0}
								aria-label="Trang trước"
								className={`absolute top-1/2 left-3 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[10px] shadow-md ring-1 transition hover:text-brand disabled:opacity-30 md:flex ${
									isDark
										? "bg-slate-800 text-slate-300 ring-white/10"
										: "bg-white text-slate-500 ring-black/5"
								}`}
							>
								<ChevronLeft className="h-5 w-5" />
							</button>
							<button
								type="button"
								onClick={() => pager.scrollToPage(pageIndex + 1)}
								disabled={pageIndex >= pages.length - 1}
								aria-label="Trang sau"
								className={`absolute top-1/2 right-3 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[10px] shadow-md ring-1 transition hover:text-brand disabled:opacity-30 md:flex ${
									isDark
										? "bg-slate-800 text-slate-300 ring-white/10"
										: "bg-white text-slate-500 ring-black/5"
								}`}
							>
								<ChevronRight className="h-5 w-5" />
							</button>
						</>
					)}
				</div>
			</div>

			{showCurrentSentenceBar && highlightedSentence && (
				<CurrentSentenceBar
					sentence={highlightedSentence}
					fontSize={settings.fontSize}
					isDark={isDark}
					textClass={theme.text}
					onReplay={() => playback.playSentenceFromRow(highlightedSentenceIndex)}
					onClose={() => onUpdateSettings({ readerShowCurrentSentence: false })}
				/>
			)}

			<ReaderBottomBar
				theme={{ barClassName: theme.bar, mutedClassName: theme.muted, isDark }}
				audio={{
					hasAudio,
					loading: audio.loading,
					isPlaying: isPlayingNow,
					spokenPosition: playback.audioSpokenPosition,
					spokenCount: spokenSentences.length,
					onPlay: () => void playback.playSentence(audioSentence),
					onPause: () => audio.pause(),
					onStepSentence: (delta) => void playback.stepSpokenSentence(delta),
				}}
				tts={{
					isPlaying: playback.isPlaying,
					speechRate: settings.speechRate,
					canStepPrev: playback.stepTtsSentence(-1) !== activeSentenceIndex,
					canStepNext: playback.stepTtsSentence(1) !== activeSentenceIndex,
					onToggle: () => {
						if (playback.isPlaying) {
							void playback.stopPlayback();
						} else {
							void playback.playFromSentence(activeSentenceIndex);
						}
					},
					onStepSentence: (delta) => {
						const target = playback.stepTtsSentence(delta);
						setActiveSentenceIndex(target);
						pager.reportProgress(chapterIndex, target);
						if (playback.isPlaying) {
							void playback.playFromSentence(target);
						}
					},
					onCycleSpeed: playback.cycleSpeed,
				}}
				practice={{
					session: practice,
					recording: playback.practiceApi.recording,
					onTogglePause: playback.practiceApi.togglePause,
					onReplay: replayPracticeWithHiddenText,
					onAdvance: playback.practiceApi.advanceNow,
					onStopRecording: playback.practiceApi.stopTakeForReview,
					onStop: playback.practiceApi.stop,
					onOpenSettings: () => setShowPracticeSheet(true),
					onToggleAutoHideText: playback.togglePracticeAutoHideText,
					onRestartFinished: playback.restartPractice,
					onToggleRecordingPlayback: playback.practiceApi.toggleRecordingPlayback,
					onClearRecording: playback.practiceApi.clearRecording,
				}}
				navigation={{
					chapterIndex,
					chapterCount: book.chapters.length,
					pageIndex,
					pageCount: pages.length,
					onSwitchChapter: handleSwitchChapter,
					onScrollToPage: pager.scrollToPage,
				}}
				onOpenDictation={openDictationSheet}
			/>

			{showSettings && (
				<ReaderSettingsPanel
					settings={settings}
					onUpdateSettings={onUpdateSettings}
					onClose={() => setShowSettings(false)}
				/>
			)}

			{showOutline && (
				<ReaderOutlineSheet
					bookTitle={book.title}
					entries={pager.outlineEntries}
					currentChapterIndex={chapterIndex}
					currentSentenceIndex={activeSentenceIndex}
					onSelect={handleSelectOutlineEntry}
					coverage={lookup.wordCoverage}
					onMarkRemainingKnown={lookup.markRemainingKnown}
					onClose={() => setShowOutline(false)}
				/>
			)}

			{showPracticeSheet && (
				<ListeningPracticeSheet
					initialConfig={practice?.config ?? playback.practiceConfig}
					hasSession={practice !== null}
					startHint={`Bắt đầu từ câu ${
						(practice
							? practice.spokenPosition
							: playback.resolveSpokenStart(activeSentenceIndex)) + 1
					}/${spokenSentences.length}.`}
					onStart={handleApplyPractice}
					onClose={() => setShowPracticeSheet(false)}
				/>
			)}

			{showDictation && (
				<DictationSheet
					bookId={book.id}
					spokenSentences={spokenSentences}
					sentenceRatios={playback.sentenceRatios}
					startPosition={playback.resolveSpokenStart(activeSentenceIndex)}
					audioUrl={book.audioUrl ?? null}
					settings={{
						voiceLang: settings.voiceLang,
						speechRate: settings.speechRate,
						voiceUri: settings.voiceUri,
					}}
					onSaveWrongWords={(words) => {
						for (const word of words) onSaveWord(word);
					}}
					onClose={() => setShowDictation(false)}
				/>
			)}

			{lookup.selectedWord && (
				<WordLookupSheet
					word={lookup.selectedWord.word}
					contextSentence={lookup.selectedWord.contextSentence}
					lookup={lookup.lookupResult}
					dictionary={lookup.dictionaryEntry}
					loading={lookup.lookupLoading}
					error={lookup.lookupError}
					isSaved={lookup.isSelectedWordSaved}
					wordState={lookup.selectedWordState}
					onSetWordState={lookup.setSelectedWordState}
					onSpeakWord={(value) => {
						void speakWithSettings(value, {
							voiceLang: settings.voiceLang,
							speechRate: settings.speechRate,
							voiceUri: settings.voiceUri,
						});
					}}
					onToggleSave={lookup.toggleSaveSelectedWord}
					onExplainSentence={() => {
						const sentence = lookup.selectedWord?.sentence;
						if (sentence) void lookup.explainSentence(sentence);
					}}
					onOpenSettings={onOpenSettings}
					onClose={lookup.closeWordLookup}
				/>
			)}

			{lookup.wordStateUndo && (
				<div
					role="status"
					className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl"
				>
					<span>Đã đánh dấu {lookup.wordStateUndo.count} từ là đã biết.</span>
					<button
						type="button"
						onClick={lookup.undoWordState}
						className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
					>
						<Undo2 className="h-3.5 w-3.5" /> Hoàn tác
					</button>
				</div>
			)}

			{lookup.explainTarget && (
				<SentenceExplainSheet
					sentence={lookup.explainTarget.original}
					explanation={lookup.explainResult}
					loading={lookup.explainLoading}
					error={lookup.explainError}
					savedWords={lookup.savedWordSet}
					onSpeakSentence={(value) => {
						void speakWithSettings(value, {
							voiceLang: settings.voiceLang,
							speechRate: settings.speechRate,
							voiceUri: settings.voiceUri,
						});
					}}
					onToggleSavePhrase={lookup.toggleSavePhrase}
					onOpenSettings={onOpenSettings}
					onClose={lookup.closeExplain}
				/>
			)}
		</div>
	);
}
