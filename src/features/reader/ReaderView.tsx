import { useEffect, useRef, useState } from "react";
import { useBackHandler } from "../../lib/backStack";
import { resolveReadingPosition } from "../../lib/readingStats";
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
import { type ListeningPracticeConfig, shouldAutoRevealPracticeSentence } from "./listeningMode";
import { ReaderBottomBar } from "./ReaderBottomBar";
import { ReaderBanners, ReaderHeader } from "./ReaderHeader";
import { ReaderOverlays } from "./ReaderOverlays";
import { ReaderPagesViewport } from "./ReaderPagesViewport";
import { findFirstSpokenSentenceIndex } from "./readerPagination";
import {
	type BookPosition,
	loadReaderHintDismissed,
	type ReaderOutlineEntry,
	resolvePositionAtPercent,
} from "./readingNavigation";
import { useChapterTranslation } from "./useChapterTranslation";
import { useReaderLookup } from "./useReaderLookup";
import { useReaderPager } from "./useReaderPager";
import { useReaderPlayback } from "./useReaderPlayback";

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

	const chapterIndexRef = useRef(chapterIndex);
	chapterIndexRef.current = chapterIndex;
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

	const translation = useChapterTranslation({
		book,
		chapter,
		chapterIndex,
		geminiApiKey: settings.geminiApiKey,
		translateBatchSize: settings.translateBatchSize,
		onUpdateChapter,
	});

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

	function toggleHideTextMode() {
		// Nếu chữ đang mờ vì bất kỳ nút ẩn nào thì nút này bỏ ẩn toàn bộ để trạng thái icon luôn khớp thực tế.
		if (hideTextMode || practiceAutoHide) {
			if (hideTextMode) setHideTextMode(false);
			if (practiceAutoHide) playback.togglePracticeAutoHideText();
		} else {
			setHideTextMode(true);
		}
		setRevealedSentences(new Set());
		setPracticePeek({ key: "", ids: new Set() });
	}

	function revealSentence(sentenceId: string) {
		if (hideTextMode) {
			setRevealedSentences((prev) => {
				if (prev.has(sentenceId)) return prev;
				const next = new Set(prev);
				next.add(sentenceId);
				return next;
			});
			return;
		}
		if (!practicePeekScopeKey) return;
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
		translation.clearTranslateError();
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
		if (!targetChapter) return;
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

		if (!shouldContinue) return;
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

	function handleSelectOutlineEntry(entry: ReaderOutlineEntry) {
		setShowOutline(false);
		void jumpToBookPosition({
			chapterIndex: entry.chapterIndex,
			sentenceIndex: entry.sentenceIndex,
		});
	}

	function openDictationSheet() {
		if (playback.spokenSentences.length === 0) return;
		void playback.stopPlayback();
		setShowDictation(true);
	}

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

	const playbackLabel = practice
		? practice.phase === "paused"
			? "Tiếp tục luyện câu"
			: practice.phase === "finished"
				? "Đóng phiên luyện"
				: "Tạm dừng luyện câu"
		: isPlayingNow
			? "Tạm dừng đọc"
			: "Nghe đọc";

	return (
		<div className={`flex h-[100dvh] flex-col overflow-hidden transition-colors ${theme.bg}`}>
			<ReaderHeader
				headerClassName={theme.header}
				textClassName={theme.text}
				isDark={isDark}
				progressPercent={pager.progressPercent}
				resolvePosition={(percent) => resolvePositionAtPercent(book, percent)}
				onSeekPercent={(percent) =>
					void jumpToBookPosition(resolvePositionAtPercent(book, percent))
				}
				playbackLabel={playbackLabel}
				isPlayingNow={isPlayingNow}
				onTogglePlayback={playback.toggleHeaderPlayback}
				isTextHidden={isTextHidden}
				onToggleHideText={toggleHideTextMode}
				onOpenSettings={() => setShowSettings(true)}
				onOpenOutline={() => setShowOutline(true)}
				pageNumber={pages.length > 0 ? pageIndex + 1 : 1}
				onBack={() => {
					void playback.stopPlayback();
					onBack();
				}}
			/>

			<div className="flex min-h-0 flex-1 flex-col">
				<ReaderBanners
					isDark={isDark}
					textClassName={theme.text}
					showFirstHint={showFirstHint}
					onDismissFirstHint={() => setShowFirstHint(false)}
					ttsError={playback.ttsError}
					audioError={audio.error}
					onRetryAudio={() => {
						audio.reload();
						void playback.playSentence(audioSentence, true);
					}}
					needsTranslation={needsTranslation}
					translatingChapter={translation.translatingChapter}
					translateProgress={translation.translateProgress}
					translateError={translation.translateError}
					onTranslateChapter={() => void translation.translateCurrentChapter()}
					onOpenAppSettings={onOpenSettings}
				/>

				<ReaderPagesViewport
					pagerRef={pager.pagerRef}
					onPagerScroll={pager.handlePagerScroll}
					pages={pages}
					pageIndex={pageIndex}
					onScrollToPage={pager.scrollToPage}
					showChapterHeading={showChapterHeading}
					chapterTitle={chapterTitle}
					textClassName={theme.text}
					isDark={isDark}
					fontSize={settings.fontSize}
					hasAudio={hasAudio}
					audioSentence={audioSentence}
					activeSentenceIndex={activeSentenceIndex}
					isPlayingNow={isPlayingNow}
					isTextHidden={isTextHidden}
					hideTextMode={hideTextMode}
					revealedSentences={revealedSentences}
					activePracticePeekIds={activePracticePeekIds}
					autoRevealCurrentSentence={autoRevealCurrentSentence}
					currentPracticeSentenceIdx={currentPracticeSentenceIdx}
					openTranslations={openTranslations}
					savedWordSet={lookup.savedWordSet}
					knownWordSet={lookup.coverageSets.known}
					ignoredWordSet={lookup.coverageSets.ignored}
					onPlaySentence={(idx) => {
						setPracticePeek({ key: "", ids: new Set() });
						playback.playSentenceFromRow(idx);
					}}
					onRevealSentence={revealSentence}
					onExplainSentence={(sentence) => void lookup.explainSentence(sentence)}
					onToggleTranslation={toggleTranslation}
					onTapWord={(idx, word, wordStart, sentence) => {
						setActiveSentenceIndex(idx);
						pager.reportProgress(chapterIndex, idx);
						void lookup.tapWord(word, wordStart, sentence);
					}}
					onDiscussBook={onDiscussBook}
				/>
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

			<ReaderOverlays
				book={book}
				settings={settings}
				onUpdateSettings={onUpdateSettings}
				chapterIndex={chapterIndex}
				activeSentenceIndex={activeSentenceIndex}
				outlineEntries={pager.outlineEntries}
				onSelectOutlineEntry={handleSelectOutlineEntry}
				showSettings={showSettings}
				onCloseSettings={() => setShowSettings(false)}
				showOutline={showOutline}
				onCloseOutline={() => setShowOutline(false)}
				showPracticeSheet={showPracticeSheet}
				onClosePracticeSheet={() => setShowPracticeSheet(false)}
				onApplyPractice={handleApplyPractice}
				showDictation={showDictation}
				onCloseDictation={() => setShowDictation(false)}
				onSaveWord={onSaveWord}
				lookup={lookup}
				playback={playback}
				onOpenSettings={onOpenSettings}
			/>
		</div>
	);
}
