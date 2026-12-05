import {
	ArrowLeft,
	ChevronLeft,
	ChevronRight,
	Headphones,
	Loader2,
	Pause,
	Play,
	SkipBack,
	SkipForward,
	Sparkles,
	Type,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { lookupWordInContext, translateChapterSentences } from "../../lib/ai";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import { speakText, stopSpeaking } from "../../lib/tts";
import type {
	AppSettings,
	Book,
	Chapter,
	ReaderTheme,
	ReadingProgress,
	SavedWord,
	Sentence,
	WordHint,
	WordLookupResult,
} from "../../types/models";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";
import { SentenceRow } from "./SentenceRow";
import { normalizeWord } from "./tokenizer";
import { useBookAudio } from "./useBookAudio";
import { WordLookupSheet } from "./WordLookupSheet";

interface ReaderViewProps {
	book: Book;
	initialProgress?: ReadingProgress;
	savedWords: SavedWord[];
	settings: AppSettings;
	/** Mở trình đọc bằng nút "Nghe" thì phát luôn từ câu đang đọc dở. */
	autoPlay?: boolean;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onSaveProgress: (progress: ReadingProgress) => void;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onUpdateChapter?: (chapterIndex: number, chapter: Chapter) => void;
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
		muted: "text-slate-400",
		bar: "bg-slate-900/95 border-transparent text-slate-100",
	},
};

/** Đối chiếu vị trí ký tự với từ điển có sẵn trong câu (sách EWA) để trả nghĩa tức thì. */
function findWordHint(sentence: Sentence, wordStart: number): WordHint | null {
	for (const hint of sentence.words ?? []) {
		if (hint.textStart === wordStart) {
			return hint;
		}
	}
	return null;
}

export function ReaderView({
	book,
	initialProgress,
	savedWords,
	settings,
	autoPlay = false,
	onUpdateSettings,
	onSaveProgress,
	onSaveWord,
	onRemoveWord,
	onUpdateChapter,
	onBack,
}: ReaderViewProps) {
	const initialChapterIdx = Math.max(
		0,
		book.chapters.findIndex((chapter) => chapter.id === initialProgress?.chapterId),
	);
	const [chapterIndex, setChapterIndex] = useState(initialChapterIdx);
	const [activeSentenceIndex, setActiveSentenceIndex] = useState(
		initialProgress?.sentenceIndex ?? 0,
	);
	const [isPlaying, setIsPlaying] = useState(false);
	const [showSettings, setShowSettings] = useState(false);
	/** Câu đang mở bản dịch — chỉ câu người dùng bấm mới hiện. */
	const [openTranslations, setOpenTranslations] = useState<Set<string>>(() => new Set());
	const [ttsError, setTtsError] = useState<string | null>(null);
	const [translatingChapter, setTranslatingChapter] = useState(false);
	const [translateError, setTranslateError] = useState<string | null>(null);

	const [selectedWord, setSelectedWord] = useState<{
		word: string;
		normalized: string;
		contextSentence: string;
	} | null>(null);
	const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(null);
	const [lookupLoading, setLookupLoading] = useState(false);
	const [lookupError, setLookupError] = useState<string | null>(null);

	// Dùng ref để dừng vòng phát liên tiếp an toàn khi người dùng bấm tạm dừng hoặc chuyển chương
	const playbackTokenRef = useRef(0);
	/** Toạ độ chạm để nhận diện vuốt ngang chuyển trang. */
	const touchStartXRef = useRef(0);
	const autoPlayStartedRef = useRef(false);

	const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
	const sentences = chapter?.sentences ?? [];
	const theme = THEME_CLASSES[settings.readerTheme];

	const savedWordSet = useMemo(
		() => new Set(savedWords.map((item) => item.normalizedWord)),
		[savedWords],
	);

	// Sách EWA có bản thu sẵn: phát MP3 thật; không có hoặc lỗi thì quay về TTS.
	const audio = useBookAudio(book.audioUrl ?? null, settings.speechRate);
	const hasAudio = Boolean(book.audioUrl) && audio.error === null;
	/** Nút phát ở header sáng lên khi đang phát, bất kể nguồn là MP3 hay TTS. */
	const isPlayingNow = hasAudio ? audio.playing : isPlaying;
	/** Câu đang được phát trong file MP3 (dùng cho nút nghe lại từng dòng). */
	const [audioSentence, setAudioSentence] = useState(initialProgress?.sentenceIndex ?? 0);

	// File MP3 không kèm mốc thời gian từng câu: ước lượng vị trí theo độ dài ký tự tích luỹ.
	const sentenceRatios = useMemo(() => {
		const total = sentences.reduce((sum, sentence) => sum + sentence.original.length, 0);
		let accumulated = 0;
		return sentences.map((sentence) => {
			const ratio = total > 0 ? accumulated / total : 0;
			accumulated += sentence.original.length;
			return ratio;
		});
	}, [sentences]);

	const overallPercent = useMemo(() => {
		const total = book.chapters.reduce((sum, item) => sum + item.sentences.length, 0);
		if (total === 0) {
			return 0;
		}
		const completedBefore = book.chapters
			.slice(0, chapterIndex)
			.reduce((sum, item) => sum + item.sentences.length, 0);
		return Math.min(100, Math.round(((completedBefore + activeSentenceIndex + 1) / total) * 100));
	}, [book.chapters, chapterIndex, activeSentenceIndex]);

	// Có bản thu thì thanh tiến độ phản ánh vị trí file MP3, chưa có thì theo số câu đã đọc.
	const progressPercent =
		hasAudio && audio.duration > 0
			? Math.min(100, Math.round((audio.currentTime / audio.duration) * 100))
			: overallPercent;

	useEffect(() => {
		return () => {
			playbackTokenRef.current += 1;
			void stopSpeaking();
		};
	}, []);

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

	function reportProgress(nextChapterIdx: number, nextSentenceIdx: number) {
		const targetChapter = book.chapters[nextChapterIdx];
		if (!targetChapter) {
			return;
		}
		const totalSentences = book.chapters.reduce((acc, ch) => acc + ch.sentences.length, 0);
		const completedBefore = book.chapters
			.slice(0, nextChapterIdx)
			.reduce((acc, ch) => acc + ch.sentences.length, 0);
		const percent =
			totalSentences > 0
				? Math.min(
						100,
						Math.round(((completedBefore + nextSentenceIdx + 1) / totalSentences) * 100),
					)
				: 0;

		onSaveProgress({
			bookId: book.id,
			chapterId: targetChapter.id,
			sentenceIndex: nextSentenceIdx,
			percent,
			updatedAt: new Date().toISOString(),
		});
	}

	async function playFromSentence(startIndex: number, continuous: boolean) {
		const token = playbackTokenRef.current + 1;
		playbackTokenRef.current = token;
		setTtsError(null);
		setIsPlaying(true);

		try {
			const endIndex = continuous ? sentences.length - 1 : startIndex;
			for (let idx = startIndex; idx <= endIndex; idx += 1) {
				if (playbackTokenRef.current !== token) {
					return;
				}
				const sentence = sentences[idx];
				if (!sentence) {
					continue;
				}
				setActiveSentenceIndex(idx);
				reportProgress(chapterIndex, idx);
				await speakText({
					text: sentence.original,
					lang: settings.voiceLang,
					rate: settings.speechRate,
					voiceUri: settings.voiceUri,
				});
			}
		} catch (error) {
			setTtsError(error instanceof Error ? error.message : "Không phát được giọng đọc.");
		} finally {
			if (playbackTokenRef.current === token) {
				setIsPlaying(false);
			}
		}
	}

	// Mở bằng nút "Nghe": phát đúng một lần từ vị trí đang đọc dở.
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lần đầu, các giá trị sau đã đọc qua ref
	useEffect(() => {
		if (!autoPlay || autoPlayStartedRef.current || sentences.length === 0) {
			return;
		}
		autoPlayStartedRef.current = true;
		if (hasAudio) {
			void playSentence(activeSentenceIndex);
			return;
		}
		void playFromSentence(activeSentenceIndex, true);
	}, [autoPlay]);

	/** Nghe từ một câu cụ thể trong file MP3 (ước lượng theo độ dài ký tự). */
	async function playSentence(index: number) {
		if (!hasAudio) {
			return;
		}
		const clamped = Math.min(Math.max(index, 0), Math.max(0, sentences.length - 1));
		setAudioSentence(clamped);
		setActiveSentenceIndex(clamped);
		reportProgress(chapterIndex, clamped);
		await audio.playFromRatio(sentenceRatios[clamped] ?? 0);
	}

	async function handleStopPlayback() {
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		await stopSpeaking();
	}

	async function handleTapWord(word: string, wordStart: number, sentence: Sentence) {
		const contextSentence = sentence.original;
		const normalized = normalizeWord(word);
		if (!normalized) {
			return;
		}
		setSelectedWord({ word, normalized, contextSentence });
		setLookupResult(null);
		setLookupError(null);

		const hint = findWordHint(sentence, wordStart);
		if (hint?.translation) {
			setLookupResult({
				word: hint.word,
				translation: hint.translation,
				ipa: hint.ipa,
				partOfSpeech: hint.partOfSpeech,
				example: "",
				source: "dictionary",
			});
			setLookupLoading(false);
			return;
		}

		setLookupLoading(true);

		try {
			const result = await lookupWordInContext({
				word,
				contextSentence,
				sourceLang: book.sourceLang,
				targetLang: book.targetLang,
				geminiApiKey: settings.geminiApiKey,
			});
			setLookupResult(result);
		} catch (error) {
			setLookupError(error instanceof Error ? error.message : "Tra nghĩa thất bại.");
		} finally {
			setLookupLoading(false);
		}
	}

	function handleToggleSaveSelectedWord() {
		if (!selectedWord || !lookupResult) {
			return;
		}
		if (savedWordSet.has(selectedWord.normalized)) {
			onRemoveWord(selectedWord.normalized);
			return;
		}

		const now = new Date().toISOString();
		onSaveWord({
			id: `word-${crypto.randomUUID()}`,
			word: selectedWord.word,
			normalizedWord: selectedWord.normalized,
			translation: lookupResult.translation,
			ipa: lookupResult.ipa,
			partOfSpeech: lookupResult.partOfSpeech,
			contextSentence: selectedWord.contextSentence,
			bookId: book.id,
			masteryLevel: 0,
			nextReviewAt: now,
			intervalDays: 1,
			easeFactor: 2.5,
			createdAt: now,
		});
	}

	function toggleTranslation(sentenceId: string) {
		// Mỗi lần chỉ mở một bản dịch; bấm lại đúng câu đó thì đóng.
		setOpenTranslations((current) => (current.has(sentenceId) ? new Set() : new Set([sentenceId])));
	}

	function cycleSpeed() {
		const speeds = [...READER_AUDIO_SPEEDS];
		const currentIndex = speeds.findIndex((speed) => Math.abs(speed - settings.speechRate) < 0.01);
		const next = speeds[(currentIndex + 1) % speeds.length] ?? settings.speechRate;
		onUpdateSettings({ speechRate: next });
	}

	function handleSwitchChapter(nextIdx: number) {
		void handleStopPlayback();
		setChapterIndex(nextIdx);
		setActiveSentenceIndex(0);
		setAudioSentence(0);
		setPageIndex(0);
		setTranslateError(null);
		reportProgress(nextIdx, 0);
	}

	const needsTranslation = sentences.some((sentence) => !sentence.translation?.trim());

	// Sách EWA đặt tiêu đề chương thành câu đầu tiên; tránh in trùng nó hai lần.
	const chapterTitle = chapter?.title?.trim() ?? "";
	// Tiêu đề do crawler tự sinh ("Phần 1") không phải nội dung của sách — ẩn đi để khỏi lẫn tiếng Việt.
	const isAutoChapterTitle = /^Ph[aầ]n\s+\d+$/i.test(chapterTitle);
	const showChapterHeading =
		chapterTitle.length > 0 &&
		!isAutoChapterTitle &&
		chapterTitle !== (sentences[0]?.original.trim() ?? "");
	/** Câu đầu chương đôi khi chỉ là số thứ tự ("4.") — EWA coi đó là tiêu đề, không phải câu đọc. */
	const visibleSentences = useMemo(
		() =>
			sentences
				.map((sentence, index) => ({ sentence, index }))
				.filter(
					({ sentence, index }) =>
						// Chỉ bỏ khi chương còn câu khác; chương chỉ có đúng số thứ tự thì vẫn phải hiện.
						!(index === 0 && sentences.length > 1 && /^\d+\.?$/.test(sentence.original.trim())),
				),
		[sentences],
	);

	// EWA chia nội dung thành từng trang lật ngang, không cuộn dọc. Mỗi trang gom theo
	// độ dài ký tự để trang không bị dài quá màn hình.
	const pages = useMemo(() => {
		const CHAR_BUDGET = 420;
		const result: Array<Array<{ sentence: Sentence; index: number }>> = [];
		let current: Array<{ sentence: Sentence; index: number }> = [];
		let used = 0;
		for (const item of visibleSentences) {
			const weight = item.sentence.original.length + 24;
			if (current.length > 0 && used + weight > CHAR_BUDGET) {
				result.push(current);
				current = [];
				used = 0;
			}
			current.push(item);
			used += weight;
		}
		if (current.length > 0) {
			result.push(current);
		}
		return result;
	}, [visibleSentences]);

	const [pageIndex, setPageIndex] = useState(0);
	const currentPage = pages[Math.min(pageIndex, Math.max(0, pages.length - 1))] ?? [];

	// Đang phát: tô sáng đúng câu khớp với thời điểm audio và tự lật sang trang chứa câu đó.
	useEffect(() => {
		if (!hasAudio || !audio.playing || audio.duration <= 0) {
			return;
		}
		const ratio = Math.min(1, audio.currentTime / audio.duration);
		let spoken = 0;
		for (let index = 0; index < sentenceRatios.length; index += 1) {
			const start = sentenceRatios[index];
			if (start !== undefined && start <= ratio) {
				spoken = index;
			}
		}
		setAudioSentence(spoken);
		setActiveSentenceIndex(spoken);
	}, [audio.currentTime, audio.duration, audio.playing, hasAudio, sentenceRatios]);

	useEffect(() => {
		if (!isPlayingNow || pages.length === 0) {
			return;
		}
		const target = pages.findIndex((page) => page.some((item) => item.index === audioSentence));
		if (target >= 0 && target !== pageIndex) {
			setPageIndex(target);
		}
	}, [audioSentence, isPlayingNow, pageIndex, pages]);

	async function handleTranslateCurrentChapter() {
		if (!chapter || translatingChapter) {
			return;
		}
		setTranslatingChapter(true);
		setTranslateError(null);
		try {
			const translatedSentences = await translateChapterSentences({
				bookId: book.id,
				bookTitle: book.title,
				chapterId: chapter.id,
				isCatalog: Boolean(book.isCatalog),
				chapterIndex: chapter.orderIndex,
				sentences: chapter.sentences,
				sourceLang: book.sourceLang,
				targetLang: book.targetLang,
				geminiApiKey: settings.geminiApiKey,
			});
			onUpdateChapter?.(chapterIndex, { ...chapter, sentences: translatedSentences });
		} catch (error) {
			setTranslateError(error instanceof Error ? error.message : "Không thể dịch chương này.");
		} finally {
			setTranslatingChapter(false);
		}
	}

	return (
		<div className={`min-h-screen transition-colors ${theme.bg}`}>
			<header className={`safe-top sticky top-0 z-20 backdrop-blur-md ${theme.header}`}>
				<div className="flex w-full items-center gap-3 px-4 py-2.5">
					<button
						type="button"
						onClick={() => {
							void handleStopPlayback();
							onBack();
						}}
						aria-label="Quay lại"
						className="rounded-full p-1 transition hover:bg-black/5"
					>
						<ArrowLeft className="h-5 w-5" />
					</button>

					<div className="relative flex-1">
						<div className="reader-progress-track h-1.5 w-full rounded-full">
							<div
								className="reader-progress-fill h-full rounded-full transition-all"
								style={{ width: `${progressPercent}%` }}
							/>
							<span
								className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand shadow-sm transition-all"
								style={{ left: `${progressPercent}%` }}
							/>
						</div>
					</div>

					<button
						type="button"
						aria-label={isPlayingNow ? "Tạm dừng đọc" : "Nghe đọc"}
						onClick={() => {
							if (!hasAudio) {
								setShowSettings(true);
								return;
							}
							if (audio.playing) {
								audio.pause();
								return;
							}
							void playSentence(audioSentence);
						}}
						className={`rounded-full p-1 transition hover:bg-black/5 ${isPlayingNow ? "text-brand" : ""}`}
					>
						<Headphones className="h-5 w-5" />
					</button>

					<button
						type="button"
						onClick={() => setShowSettings(true)}
						aria-label="Cỡ chữ và hiển thị"
						className="rounded-full p-1 transition hover:bg-black/5"
					>
						<Type className="h-5 w-5" />
					</button>

					<span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f5f5f5] text-[15px] font-bold text-ink-3">
						{chapterIndex + 1}
					</span>
				</div>
			</header>

			<main
				className="mx-auto max-w-[640px] px-5 pt-6 pb-40"
				onTouchStart={(event) => {
					touchStartXRef.current = event.touches[0]?.clientX ?? 0;
				}}
				onTouchEnd={(event) => {
					const endX = event.changedTouches[0]?.clientX ?? 0;
					const delta = endX - touchStartXRef.current;
					// Vuốt sang trái = trang sau, sang phải = trang trước (như EWA trên điện thoại).
					if (Math.abs(delta) < 50 || pages.length <= 1) {
						return;
					}
					setPageIndex((current) =>
						delta < 0 ? Math.min(pages.length - 1, current + 1) : Math.max(0, current - 1),
					);
				}}
			>
				{ttsError && (
					<p className="mb-4 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600">
						{ttsError}
					</p>
				)}

				{needsTranslation && (
					<div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand/10 p-3.5">
						<div className="min-w-0 flex-1">
							<p className="text-[13px] font-semibold text-black">
								Phần này chưa có bản dịch tiếng Việt
							</p>
							<p className="mt-0.5 text-[13px] text-ink-2">
								Dịch 1 lần bằng Gemini AI — lưu lại cho các lần đọc sau.
							</p>
							{translateError && (
								<p className="mt-1.5 text-[13px] text-rose-600">{translateError}</p>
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
									Đang dịch...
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

				{showChapterHeading && (
					<h2 className="font-reader m-2 text-center text-[32px] leading-[35px] font-bold">
						{chapterTitle}
					</h2>
				)}

				<div className="space-y-[37px]">
					{currentPage.map(({ sentence, index: idx }) => (
						<SentenceRow
							key={sentence.id}
							sentence={sentence}
							fontSize={settings.fontSize}
							isActive={hasAudio ? idx === audioSentence : idx === activeSentenceIndex}
							showPlayButton={hasAudio && isPlayingNow}
							isAudioCurrent={hasAudio && idx === audioSentence}
							onPlaySentence={() => void playSentence(idx)}
							isTranslationOpen={openTranslations.has(sentence.id)}
							savedWords={savedWordSet}
							textClass={theme.text}
							onToggleTranslation={() => toggleTranslation(sentence.id)}
							onTapWord={(word, wordStart) => {
								setActiveSentenceIndex(idx);
								reportProgress(chapterIndex, idx);
								void handleTapWord(word, wordStart, sentence);
							}}
						/>
					))}
				</div>
			</main>

			{pages.length > 1 && (
				<>
					<button
						type="button"
						onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
						disabled={pageIndex === 0}
						aria-label="Trang trước"
						className="fixed top-1/2 left-3 z-10 hidden h-9 w-9 md:flex -translate-y-1/2 items-center justify-center rounded-[10px] bg-white text-slate-500 shadow-md ring-1 ring-black/5 transition hover:text-brand disabled:opacity-30"
					>
						<ChevronLeft className="h-5 w-5" />
					</button>
					<button
						type="button"
						onClick={() => setPageIndex((current) => Math.min(pages.length - 1, current + 1))}
						disabled={pageIndex >= pages.length - 1}
						aria-label="Trang sau"
						className="fixed top-1/2 right-3 z-10 hidden h-9 w-9 md:flex -translate-y-1/2 items-center justify-center rounded-[10px] bg-white text-slate-500 shadow-md ring-1 ring-black/5 transition hover:text-brand disabled:opacity-30"
					>
						<ChevronRight className="h-5 w-5" />
					</button>
				</>
			)}

			{/* Điều khiển phát: EWA không có thanh này, giữ lại vì cần dùng thực tế. */}
			<div className={`safe-bottom fixed inset-x-0 bottom-0 z-20 backdrop-blur-md ${theme.bar}`}>
				<div className="mx-auto flex max-w-[544px] flex-col items-center gap-1.5 px-4 py-2">
					{hasAudio ? (
						isPlayingNow ? (
							<div className="flex items-center justify-center gap-10 pb-1">
								<button
									type="button"
									onClick={() => void playSentence(audioSentence - 1)}
									disabled={audioSentence <= 0}
									aria-label="Nghe lại câu trước"
									className="text-brand transition hover:opacity-70 disabled:opacity-30"
								>
									<SkipBack className="h-7 w-7" fill="currentColor" />
								</button>

								<button
									type="button"
									onClick={() => audio.pause()}
									aria-label="Tạm dừng"
									className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-white shadow-md shadow-brand/30"
								>
									{audio.loading ? (
										<Loader2 className="h-6 w-6 animate-spin" />
									) : (
										<Pause className="h-6 w-6" fill="currentColor" />
									)}
								</button>

								<button
									type="button"
									onClick={() => void playSentence(audioSentence + 1)}
									disabled={audioSentence >= sentences.length - 1}
									aria-label="Nghe câu tiếp theo"
									className="text-brand transition hover:opacity-70 disabled:opacity-30"
								>
									<SkipForward className="h-7 w-7" fill="currentColor" />
								</button>
							</div>
						) : null
					) : (
						<div className="flex h-11 items-center gap-1 rounded-full bg-white px-1 shadow-lg ring-1 ring-black/5">
							<button
								type="button"
								onClick={cycleSpeed}
								aria-label="Đổi tốc độ đọc"
								className="min-w-[46px] rounded-full px-2 py-1 text-[13px] font-semibold text-ink-2 hover:bg-slate-100"
							>
								{settings.speechRate.toFixed(2).replace(/\.?0+$/, "")}x
							</button>

							<button
								type="button"
								disabled={activeSentenceIndex <= 0}
								onClick={() => {
									const prev = Math.max(0, activeSentenceIndex - 1);
									setActiveSentenceIndex(prev);
									reportProgress(chapterIndex, prev);
									if (isPlaying) {
										void playFromSentence(prev, true);
									}
								}}
								aria-label="Câu trước"
								className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
							>
								<ChevronLeft className="h-5 w-5" />
							</button>

							<button
								type="button"
								onClick={() => {
									if (isPlaying) {
										void handleStopPlayback();
									} else {
										void playFromSentence(activeSentenceIndex, true);
									}
								}}
								aria-label={isPlaying ? "Tạm dừng đọc" : "Nghe đọc"}
								className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white"
							>
								{isPlaying ? (
									<Pause className="h-4 w-4" />
								) : (
									<Play className="ml-0.5 h-4 w-4" fill="currentColor" />
								)}
							</button>

							<button
								type="button"
								disabled={activeSentenceIndex >= sentences.length - 1}
								onClick={() => {
									const next = Math.min(sentences.length - 1, activeSentenceIndex + 1);
									setActiveSentenceIndex(next);
									reportProgress(chapterIndex, next);
									if (isPlaying) {
										void playFromSentence(next, true);
									}
								}}
								aria-label="Câu tiếp theo"
								className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
							>
								<ChevronRight className="h-5 w-5" />
							</button>

							{!hasAudio && book.chapters.length > 1 && (
								<>
									<span className="mx-0.5 h-6 w-px bg-slate-200" />
									<button
										type="button"
										onClick={() => handleSwitchChapter(Math.max(0, chapterIndex - 1))}
										disabled={chapterIndex === 0}
										aria-label="Chương trước"
										className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
									>
										<ChevronLeft className="h-4 w-4" />
									</button>
									<button
										type="button"
										onClick={() =>
											handleSwitchChapter(Math.min(book.chapters.length - 1, chapterIndex + 1))
										}
										disabled={chapterIndex >= book.chapters.length - 1}
										aria-label="Chương sau"
										className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
									>
										<ChevronRight className="h-4 w-4" />
									</button>
								</>
							)}
						</div>
					)}

					{!isPlayingNow && (
						<p className={`text-[13px] ${theme.muted}`}>
							{pages.length > 0 ? `${pageIndex + 1} trong số ${pages.length}` : ""}
						</p>
					)}
				</div>
			</div>

			{showSettings && (
				<ReaderSettingsPanel
					settings={settings}
					onUpdateSettings={onUpdateSettings}
					onClose={() => setShowSettings(false)}
				/>
			)}

			{selectedWord && (
				<WordLookupSheet
					word={selectedWord.word}
					contextSentence={selectedWord.contextSentence}
					lookup={lookupResult}
					loading={lookupLoading}
					error={lookupError}
					isSaved={savedWordSet.has(selectedWord.normalized)}
					onSpeakWord={(value) => {
						void speakText({
							text: value,
							lang: settings.voiceLang,
							rate: settings.speechRate,
							voiceUri: settings.voiceUri,
						});
					}}
					onToggleSave={handleToggleSaveSelectedWord}
					onClose={() => setSelectedWord(null)}
				/>
			)}
		</div>
	);
}
