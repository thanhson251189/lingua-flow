import {
	ArrowLeft,
	AudioLines,
	ChevronLeft,
	ChevronRight,
	Eye,
	EyeOff,
	Headphones,
	KeyRound,
	ListTree,
	Loader2,
	NotebookPen,
	Pause,
	Play,
	SkipBack,
	SkipForward,
	Sparkles,
	Type,
	Undo2,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
	explainSentenceInContext,
	lookupWordInContext,
	translateChapterSentences,
} from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import { type DictionaryEntry, lookupDictionaryWord } from "../../lib/dictionary";
import { expandWordForms } from "../../lib/lemma";
import { resolveReadingPosition } from "../../lib/readingStats";
import { createSavedWord } from "../../lib/text";
import { speakWithSettings, stopSpeaking } from "../../lib/tts";
import { buildCoverageSets, computeWordCoverage } from "../../lib/wordCoverage";
import { canonicalWordKey, wordKeysForToken } from "../../lib/wordKeys";
import {
	applyWordStateBatch,
	restoreWordStateSnapshots,
	setWordState,
	type WordStateSnapshot,
	type WordStatesMap,
	type WordStateValue,
} from "../../lib/wordStates";
import type {
	AppSettings,
	Book,
	Chapter,
	PhraseBreakdown,
	ReaderTheme,
	ReadingProgress,
	SavedWord,
	Sentence,
	SentenceExplanation,
	WordHint,
	WordLookupResult,
} from "../../types/models";
import { DictationSheet } from "./DictationSheet";
import { ListeningPracticeSheet } from "./ListeningPracticeSheet";
import {
	type ListeningPracticeConfig,
	loadListeningPracticeConfig,
	saveListeningPracticeConfig,
} from "./listeningMode";
import { PracticeHud } from "./PracticeHud";
import { ReaderOutlineSheet } from "./ReaderOutlineSheet";
import { ReaderProgressSlider } from "./ReaderProgressSlider";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";
import {
	type BookPosition,
	buildReaderOutline,
	type ReaderOutlineEntry,
	readingPercentFor,
	resolvePositionAtPercent,
} from "./readingNavigation";
import { SentenceExplainSheet } from "./SentenceExplainSheet";
import { SentenceRow } from "./SentenceRow";
import { normalizeWord } from "./tokenizer";
import { useBookAudio } from "./useBookAudio";
import { useListeningPractice } from "./useListeningPractice";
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

/** Đối chiếu vị trí ký tự với từ điển có sẵn trong câu (sách EWA) để trả nghĩa tức thì. */
function findWordHint(sentence: Sentence, wordStart: number): WordHint | null {
	for (const hint of sentence.words ?? []) {
		if (hint.textStart === wordStart) {
			return hint;
		}
	}
	return null;
}

/** Số trang dựng nội dung quanh trang đang xem; trang ở xa để trống cho nhẹ máy. */
const PAGE_RENDER_WINDOW = 2;
const READER_HINT_KEY = "linguaflow.readerHintDismissed.v1";

function isReaderHintDismissed(): boolean {
	try {
		return localStorage.getItem(READER_HINT_KEY) === "1";
	} catch {
		return false;
	}
}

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
	onBack,
}: ReaderViewProps) {
	// Sách EWA là một dòng đọc liền mạch; tiến độ cũ (khi còn chia chương) được quy theo %.
	const initialPosition = resolveReadingPosition(book, initialProgress);
	const [chapterIndex, setChapterIndex] = useState(initialPosition.chapterIndex);
	const [activeSentenceIndex, setActiveSentenceIndex] = useState(initialPosition.sentenceIndex);
	const [isPlaying, setIsPlaying] = useState(false);
	const [hideTextMode, setHideTextMode] = useState(false);
	const [revealedSentences, setRevealedSentences] = useState<Set<string>>(() => new Set());
	const [showSettings, setShowSettings] = useState(false);
	const [showOutline, setShowOutline] = useState(false);
	const [showPracticeSheet, setShowPracticeSheet] = useState(false);
	const [showDictation, setShowDictation] = useState(false);
	const [practiceConfig, setPracticeConfig] = useState<ListeningPracticeConfig>(() =>
		loadListeningPracticeConfig(),
	);
	const [showFirstHint, setShowFirstHint] = useState(() => !isReaderHintDismissed());
	/** Câu đang mở bản dịch — chỉ câu người dùng bấm mới hiện. */
	const [openTranslations, setOpenTranslations] = useState<Set<string>>(() => new Set());
	const [ttsError, setTtsError] = useState<string | null>(null);
	const [translatingChapterIdx, setTranslatingChapterIdx] = useState<number | null>(null);
	const [translateProgress, setTranslateProgress] = useState<string | null>(null);
	const [translateError, setTranslateError] = useState<string | null>(null);
	const translatingChapter = translatingChapterIdx === chapterIndex;

	const [selectedWord, setSelectedWord] = useState<{
		word: string;
		normalized: string;
		contextSentence: string;
		sentence: Sentence;
		wordKey: string;
		candidateKeys: string[];
	} | null>(null);
	const [wordStateUndo, setWordStateUndo] = useState<{
		snapshot: WordStateSnapshot;
		count: number;
	} | null>(null);
	const wordUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(null);
	const [dictionaryEntry, setDictionaryEntry] = useState<DictionaryEntry | null>(null);
	const [lookupLoading, setLookupLoading] = useState(false);
	const [lookupError, setLookupError] = useState<string | null>(null);
	const [explainTarget, setExplainTarget] = useState<Sentence | null>(null);
	const [explainResult, setExplainResult] = useState<SentenceExplanation | null>(null);
	const [explainLoading, setExplainLoading] = useState(false);
	const [explainError, setExplainError] = useState<string | null>(null);

	// Dùng ref để dừng vòng phát liên tiếp an toàn khi người dùng bấm tạm dừng hoặc chuyển chương
	const playbackTokenRef = useRef(0);
	const autoPlayStartedRef = useRef(false);
	/** Tăng mỗi lần chạm từ: response tra nghĩa cũ không được ghi đè kết quả mới. */
	const lookupRequestRef = useRef(0);
	const explainRequestRef = useRef(0);
	const closeExplainRef = useRef<() => void>(() => {});
	/** Chỉ số chương hiện tại để callback async không ghi lỗi cho chương đã rời. */
	const chapterIndexRef = useRef(0);
	/** Gộp tiến độ đọc để không ghi đĩa/gọi cloud mỗi câu khi TTS đọc liên tục. */
	const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pendingProgressRef = useRef<ReadingProgress | null>(null);
	const lastProgressSaveRef = useRef(0);
	const lastReportedKeyRef = useRef<string>("");
	const saveProgressRef = useRef(onSaveProgress);
	saveProgressRef.current = onSaveProgress;
	/** Câu đang đọc mới nhất, để effect căn trang không phải phụ thuộc state (tránh chạy mỗi câu). */
	const activeSentenceIndexRef = useRef(activeSentenceIndex);
	/** Luôn đọc tốc độ/giọng mới nhất trong vòng lặp TTS liên tục thay vì giữ closure cũ. */
	const settingsRef = useRef(settings);
	settingsRef.current = settings;

	const closeWordLookupRef = useRef<() => void>(() => {});
	const suppressScrollSyncUntilRef = useRef(0);
	const pendingRemoteChapterJumpRef = useRef(false);

	const suppressScrollSync = useCallback((durationMs: number) => {
		suppressScrollSyncUntilRef.current = Math.max(
			suppressScrollSyncUntilRef.current,
			Date.now() + durationMs,
		);
	}, []);

	const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
	const sentences = chapter?.sentences ?? [];
	const theme = THEME_CLASSES[settings.readerTheme];
	const isDark = settings.readerTheme === "dark";

	useBackHandler(explainTarget !== null, () => closeExplainRef.current());
	useBackHandler(selectedWord !== null, () => closeWordLookupRef.current());
	useBackHandler(showSettings, () => setShowSettings(false));
	useBackHandler(showOutline, () => setShowOutline(false));
	useBackHandler(showPracticeSheet, () => setShowPracticeSheet(false));
	useBackHandler(showDictation, () => setShowDictation(false));

	useEffect(() => {
		return () => {
			if (wordUndoTimerRef.current !== null) {
				clearTimeout(wordUndoTimerRef.current);
			}
		};
	}, []);

	const savedWordSet = useMemo(
		() => new Set(savedWords.map((item) => item.normalizedWord)),
		[savedWords],
	);
	/** Mọi dạng của từ đã lưu → normalizedWord gốc, để "run" khớp cả "running"/"ran". */
	const savedWordByForm = useMemo(() => {
		const byForm = new Map<string, string>();
		for (const word of savedWords) {
			for (const form of expandWordForms(word.normalizedWord)) {
				if (!byForm.has(form)) byForm.set(form, word.normalizedWord);
			}
		}
		return byForm;
	}, [savedWords]);
	const coverageSets = useMemo(
		() => buildCoverageSets(wordStates, savedWords),
		[wordStates, savedWords],
	);
	const wordCoverage = useMemo(
		() => computeWordCoverage(book.chapters, wordStates, savedWords),
		[book.chapters, wordStates, savedWords],
	);
	const selectedWordState: WordStateValue | null = selectedWord
		? (selectedWord.candidateKeys
				.map((key) => wordStates[key]?.state)
				.find((state): state is WordStateValue => state === "known" || state === "ignored") ?? null)
		: null;

	// Sách EWA có bản thu sẵn: phát MP3 thật; không có hoặc lỗi thì quay về TTS.
	const audio = useBookAudio(book.audioUrl ?? null, settings.speechRate);
	const hasAudio = Boolean(book.audioUrl) && audio.error === null;
	/** Câu đang được phát trong file MP3 (bỏ qua tiêu đề vì EWA không đọc tiêu đề). */
	const [audioSentence, setAudioSentence] = useState(() => {
		const list = book.chapters[initialPosition.chapterIndex]?.sentences ?? [];
		for (let index = initialPosition.sentenceIndex; index < list.length; index += 1) {
			if (!list[index]?.isHeading) {
				return index;
			}
		}
		return initialPosition.sentenceIndex;
	});
	const audioSentenceRef = useRef(audioSentence);
	audioSentenceRef.current = audioSentence;

	/** Câu được đọc thành tiếng: bỏ tiêu đề sách/chương (EWA cũng không đọc tiêu đề). */
	const spokenSentences = useMemo(
		() =>
			sentences
				.map((sentence, index) => ({ sentence, index }))
				.filter((item) => !item.sentence.isHeading),
		[sentences],
	);

	/** Có mốc thời gian chính xác từng câu (playmap EWA) hay phải ước lượng theo ký tự. */
	const hasSentenceTimings = useMemo(
		() => spokenSentences.some((item) => typeof item.sentence.audioStart === "number"),
		[spokenSentences],
	);

	// File MP3 không kèm mốc thời gian từng câu: ước lượng vị trí theo độ dài ký tự tích luỹ
	// của phần NỘI DUNG ĐƯỢC ĐỌC (bỏ tiêu đề) trên toàn sách, nên audio khớp nội dung.
	const sentenceRatios = useMemo(() => {
		const total = spokenSentences.reduce((sum, item) => sum + item.sentence.original.length, 0);
		let accumulated = 0;
		return spokenSentences.map((item) => {
			const ratio = total > 0 ? accumulated / total : 0;
			accumulated += item.sentence.original.length;
			return ratio;
		});
	}, [spokenSentences]);

	const practiceApi = useListeningPractice({
		spokenSentences,
		sentenceRatios,
		audio,
		hasAudio,
		voiceLang: settings.voiceLang,
		speechRate: settings.speechRate,
		voiceUri: settings.voiceUri,
		onFocus: handlePracticeFocus,
		onError: setTtsError,
	});
	const practice = practiceApi.session;
	/** Nút phát ở header sáng lên khi đang phát, kể cả lúc đang nghe mẫu/chờ nhại. */
	const isPlayingNow = practice
		? practice.phase !== "paused" && practice.phase !== "finished"
		: hasAudio
			? audio.playing
			: isPlaying;

	/** Vị trí trong danh sách câu được đọc của một câu bất kỳ; -1 nếu là tiêu đề. */
	function spokenPositionOf(sentenceIndex: number): number {
		return spokenSentences.findIndex((item) => item.index === sentenceIndex);
	}

	/** Câu được đọc gần nhất tại hoặc sau vị trí hiển thị (tiêu đề thì nhảy sang câu kế). */
	function resolveSpokenStart(sentenceIndex: number): number {
		const exact = spokenPositionOf(sentenceIndex);
		if (exact >= 0) {
			return exact;
		}
		const next = spokenSentences.findIndex((item) => item.index >= sentenceIndex);
		return next >= 0 ? next : Math.max(spokenSentences.length - 1, 0);
	}

	/** Vị trí hiện tại trong danh sách câu được đọc (dùng cho nút câu trước/tiếp). */
	const audioSpokenPosition = resolveSpokenStart(audioSentence);

	// Thanh tiến độ luôn phản ánh đúng vị trí đang đọc (kể cả khi vừa kéo trang hoặc mục lục),
	// không lệch theo vị trí file MP3 cũ; khi audio chạy, highlight và activeSentenceIndex vẫn cập nhật theo audio.
	const progressPercent = useMemo(
		() => readingPercentFor(book, chapterIndex, activeSentenceIndex),
		[book, chapterIndex, activeSentenceIndex],
	);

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

		const progressKey = `${book.id}:${targetChapter.id}:${nextSentenceIdx}`;
		if (lastReportedKeyRef.current === progressKey) {
			return;
		}
		lastReportedKeyRef.current = progressKey;

		pendingProgressRef.current = {
			bookId: book.id,
			chapterId: targetChapter.id,
			sentenceIndex: nextSentenceIdx,
			percent,
			updatedAt: new Date().toISOString(),
		};
		const elapsed = Date.now() - lastProgressSaveRef.current;
		if (elapsed >= 5000) {
			flushProgress();
			return;
		}
		if (progressTimerRef.current === null) {
			progressTimerRef.current = setTimeout(() => {
				progressTimerRef.current = null;
				flushProgress();
			}, 5000 - elapsed);
		}
	}

	/** Ghi ngay tiến độ đang chờ (dùng khi hết thời gian gộp hoặc rời trình đọc). */
	function flushProgress() {
		if (progressTimerRef.current !== null) {
			clearTimeout(progressTimerRef.current);
			progressTimerRef.current = null;
		}
		const pending = pendingProgressRef.current;
		if (!pending) {
			return;
		}
		pendingProgressRef.current = null;
		lastProgressSaveRef.current = Date.now();
		saveProgressRef.current(pending);
	}

	/** Hook báo đã bắt đầu một câu mới trong phiên luyện: đồng bộ highlight, trang và tiến độ. */
	function handlePracticeFocus(sentenceIndex: number) {
		activeSentenceIndexRef.current = sentenceIndex;
		setActiveSentenceIndex(sentenceIndex);
		const spokenPos = resolveSpokenStart(sentenceIndex);
		const audioIdx = spokenSentences[spokenPos]?.index ?? sentenceIndex;
		audioSentenceRef.current = audioIdx;
		setAudioSentence(audioIdx);
		reportProgress(chapterIndexRef.current, sentenceIndex);
	}

	// Rời trình đọc: lưu nốt tiến độ còn chờ gộp.
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ dùng ref, không cần chạy lại
	useEffect(() => {
		return () => flushProgress();
	}, []);

	async function playFromSentence(startIndex: number) {
		const token = playbackTokenRef.current + 1;
		playbackTokenRef.current = token;
		setTtsError(null);
		setIsPlaying(true);

		try {
			const endIndex = sentences.length - 1;
			for (let idx = startIndex; idx <= endIndex; idx += 1) {
				if (playbackTokenRef.current !== token) {
					return;
				}
				const sentence = sentences[idx];
				// Tiêu đề sách/chương không đọc thành tiếng (giống EWA).
				if (!sentence || sentence.isHeading) {
					continue;
				}
				setActiveSentenceIndex(idx);
				reportProgress(chapterIndex, idx);
				const currentSettings = settingsRef.current;
				await speakWithSettings(sentence.original, {
					voiceLang: currentSettings.voiceLang,
					speechRate: currentSettings.speechRate,
					voiceUri: currentSettings.voiceUri,
				});
				if (playbackTokenRef.current !== token) {
					return;
				}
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
		void playFromSentence(activeSentenceIndex);
	}, [autoPlay]);

	/** Nghe từ một câu cụ thể trong file MP3; tiêu đề nhảy sang câu nội dung kế tiếp. */
	async function playSentence(sentenceIndex: number, forceAudio = false) {
		if ((!hasAudio && !(forceAudio && book.audioUrl)) || spokenSentences.length === 0) {
			return;
		}
		const position = resolveSpokenStart(sentenceIndex);
		const target = spokenSentences[position];
		if (!target) {
			return;
		}
		audioSentenceRef.current = target.index;
		setAudioSentence(target.index);
		setActiveSentenceIndex(target.index);
		reportProgress(chapterIndex, target.index);
		// Có playmap thì tua đúng mili giây; dữ liệu cũ mới ước lượng theo tỉ lệ ký tự.
		if (typeof target.sentence.audioStart === "number") {
			await audio.playFromMs(target.sentence.audioStart);
		} else {
			await audio.playFromRatio(sentenceRatios[position] ?? 0);
		}
	}

	/** Sang câu trước/tiếp trong phần được đọc (bỏ qua tiêu đề). */
	async function stepSpokenSentence(delta: number) {
		const next = Math.min(spokenSentences.length - 1, Math.max(0, audioSpokenPosition + delta));
		const target = spokenSentences[next];
		if (target) {
			await playSentence(target.index);
		}
	}
	function toggleHideTextMode() {
		setHideTextMode((prev) => !prev);
		setRevealedSentences(new Set());
	}

	function revealSentence(sentenceId: string) {
		setRevealedSentences((prev) => {
			if (prev.has(sentenceId)) {
				return prev;
			}
			const next = new Set(prev);
			next.add(sentenceId);
			return next;
		});
	}

	/** Câu bắt đầu TTS: câu đang xem nếu là nội dung, ngược lại lấy câu nội dung kế. */
	function resolveTtsStart(): number {
		const current = sentences[activeSentenceIndex];
		if (current && !current.isHeading) {
			return activeSentenceIndex;
		}
		return stepTtsSentence(1);
	}

	/** Với sách đọc bằng TTS: tìm câu nội dung kế/trước, bỏ qua tiêu đề. */
	function stepTtsSentence(delta: number): number {
		let index = activeSentenceIndex;
		for (let step = 0; step < sentences.length; step += 1) {
			index += delta;
			const sentence = sentences[index];
			if (!sentence) {
				return activeSentenceIndex;
			}
			if (!sentence.isHeading) {
				return index;
			}
		}
		return activeSentenceIndex;
	}

	async function handleStopPlayback() {
		playbackTokenRef.current += 1;
		practiceApi.stop();
		setIsPlaying(false);
		await stopSpeaking();
	}

	async function handleTapWord(word: string, wordStart: number, sentence: Sentence) {
		const contextSentence = sentence.original;
		const normalized = normalizeWord(word);
		if (!normalized) {
			return;
		}
		// Mỗi lần chạm là một request mới: bỏ qua response của lần chạm trước (có thể về muộn).
		const requestId = lookupRequestRef.current + 1;
		lookupRequestRef.current = requestId;
		const candidateKeys = wordKeysForToken(sentence, wordStart, word);
		const wordKey = canonicalWordKey(sentence, wordStart, word) || normalized;
		setSelectedWord({ word, normalized, contextSentence, sentence, wordKey, candidateKeys });
		setLookupResult(null);
		setDictionaryEntry(null);
		setLookupError(null);

		const hint = findWordHint(sentence, wordStart);
		const hasQuickResult = Boolean(hint?.translation);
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
		} else {
			setLookupLoading(true);
		}

		// 1) Bổ sung chi tiết từ từ điển EWA đã xuất sẵn (nghĩa, ví dụ, phát âm, ảnh).
		let entry: DictionaryEntry | null = null;
		try {
			entry = await lookupDictionaryWord(normalized);
		} catch {
			entry = null;
		}
		if (lookupRequestRef.current !== requestId) {
			return;
		}
		setDictionaryEntry(entry);
		if (entry) {
			if (hasQuickResult) {
				return;
			}
			const fromDictionary = lookupFromDictionary(entry, hint?.partOfSpeech ?? "");
			if (fromDictionary) {
				setLookupResult(fromDictionary);
				setLookupLoading(false);
				return;
			}
		} else if (hasQuickResult) {
			return;
		}

		// 2) Không có trong từ điển → gọi AI theo ngữ cảnh (như trước).
		setLookupLoading(true);

		try {
			const result = await lookupWordInContext({
				word,
				contextSentence,
				sourceLang: book.sourceLang,
				targetLang: book.targetLang,
				geminiApiKey: settings.geminiApiKey,
			});
			if (lookupRequestRef.current !== requestId) {
				return;
			}
			setLookupResult(result);
		} catch (error) {
			if (lookupRequestRef.current !== requestId) {
				return;
			}
			setLookupError(error instanceof Error ? error.message : "Tra nghĩa thất bại.");
		} finally {
			if (lookupRequestRef.current === requestId) {
				setLookupLoading(false);
			}
		}
	}

	/** Kết quả tra nhanh từ bản ghi từ điển EWA (dùng khi sách không có gợi ý sẵn). */
	function lookupFromDictionary(
		entry: DictionaryEntry,
		fallbackPos: string,
	): WordLookupResult | null {
		const translation = entry.meanings.flatMap((meaning) => meaning.translations)[0];
		if (!translation) {
			return null;
		}
		const example = entry.meanings.flatMap((meaning) => meaning.examples).find((item) => item.text);
		return {
			word: entry.word,
			translation,
			ipa: entry.ipa,
			partOfSpeech: entry.meanings.find((meaning) => meaning.pos)?.pos ?? fallbackPos,
			example: example?.text ?? "",
			source: "dictionary",
		};
	}

	/** Đóng khung tra từ và vô hiệu hoá request đang bay để nó không mở lại kết quả cũ. */
	const handleCloseWordLookup = useCallback(() => {
		lookupRequestRef.current += 1;
		setSelectedWord(null);
		setDictionaryEntry(null);
		setLookupLoading(false);
	}, []);
	closeWordLookupRef.current = handleCloseWordLookup;

	const handleCloseExplain = useCallback(() => {
		explainRequestRef.current += 1;
		setExplainTarget(null);
		setExplainResult(null);
		setExplainError(null);
		setExplainLoading(false);
	}, []);
	closeExplainRef.current = handleCloseExplain;

	async function handleExplainSentence(sentence: Sentence) {
		handleCloseWordLookup();
		setOpenTranslations(new Set());
		const requestId = explainRequestRef.current + 1;
		explainRequestRef.current = requestId;
		setExplainTarget(sentence);
		setExplainResult(null);
		setExplainError(null);
		setExplainLoading(true);

		try {
			const explanation = await explainSentenceInContext({
				sentence: sentence.original,
				translation: sentence.translation,
				sourceLang: book.sourceLang,
				targetLang: book.targetLang,
				geminiApiKey: settings.geminiApiKey,
			});
			if (explainRequestRef.current !== requestId) {
				return;
			}
			setExplainResult(explanation);
		} catch (error) {
			if (explainRequestRef.current !== requestId) {
				return;
			}
			setExplainError(
				error instanceof Error ? error.message : "Không thể giải thích câu này lúc này.",
			);
		} finally {
			if (explainRequestRef.current === requestId) {
				setExplainLoading(false);
			}
		}
	}

	function handleToggleSavePhrase(phrase: PhraseBreakdown) {
		const normalized = normalizeWord(phrase.phrase);
		if (!normalized) {
			return;
		}
		if (savedWordSet.has(normalized)) {
			onRemoveWord(normalized);
			return;
		}
		onSaveWord(
			createSavedWord({
				word: phrase.phrase,
				normalizedWord: normalized,
				translation: phrase.meaning,
				partOfSpeech: phrase.type,
				contextSentence: explainTarget?.original ?? "",
				bookId: book.id,
			}),
		);
	}

	function findSavedWordForKeys(keys: string[]): string | null {
		for (const key of keys) {
			const normalized = savedWordByForm.get(key);
			if (normalized) return normalized;
		}
		return null;
	}

	function handleToggleSaveSelectedWord() {
		if (!selectedWord || !lookupResult?.translation?.trim() || lookupResult.source === "fallback") {
			return;
		}
		const savedMatch = findSavedWordForKeys(selectedWord.candidateKeys);
		if (savedMatch) {
			onRemoveWord(savedMatch);
			return;
		}

		onSaveWord(
			createSavedWord({
				word: selectedWord.word,
				normalizedWord: selectedWord.normalized,
				translation: lookupResult.translation,
				ipa: lookupResult.ipa,
				partOfSpeech: lookupResult.partOfSpeech,
				contextSentence: selectedWord.contextSentence,
				bookId: book.id,
			}),
		);
	}

	/** Đặt "đã biết"/"bỏ qua" cho từ đang tra; bấm lại cùng trạng thái để bỏ đánh dấu. */
	function handleSetSelectedWordState(nextState: WordStateValue | null) {
		if (!selectedWord) return;
		let next = wordStates;
		for (const key of selectedWord.candidateKeys) {
			if (next[key]) next = setWordState(next, key, null);
		}
		const target = nextState !== null && selectedWordState !== nextState ? nextState : null;
		if (target) next = setWordState(next, selectedWord.wordKey, target);
		onChangeWordStates(next);
	}

	function clearWordUndoTimer() {
		if (wordUndoTimerRef.current !== null) {
			clearTimeout(wordUndoTimerRef.current);
			wordUndoTimerRef.current = null;
		}
	}

	/** Đánh dấu toàn bộ từ mới còn lại trong sách là đã biết, kèm Undo. */
	function handleMarkRemainingKnown() {
		const keys = wordCoverage.newWordKeys;
		if (keys.length === 0) return;
		const batch = applyWordStateBatch(wordStates, keys, "known");
		if (batch.changedKeys.length === 0) return;
		onChangeWordStates(batch.next);
		setShowOutline(false);
		setWordStateUndo({ snapshot: batch.previous, count: batch.changedKeys.length });
		clearWordUndoTimer();
		wordUndoTimerRef.current = setTimeout(() => {
			setWordStateUndo(null);
			wordUndoTimerRef.current = null;
		}, 10_000);
	}

	function handleUndoWordState() {
		if (!wordStateUndo) return;
		onChangeWordStates(restoreWordStateSnapshots(wordStates, wordStateUndo.snapshot));
		setWordStateUndo(null);
		clearWordUndoTimer();
	}

	function toggleTranslation(sentenceId: string) {
		// Mỗi lần chỉ mở một bản dịch; bấm lại đúng câu đó thì đóng.
		setOpenTranslations((current) => (current.has(sentenceId) ? new Set() : new Set([sentenceId])));
	}

	function cycleSpeed() {
		const speeds = [...READER_AUDIO_SPEEDS];
		let currentIndex = speeds.findIndex((speed) => Math.abs(speed - settings.speechRate) < 0.01);
		// Cài đặt cũ dùng thang 0.05 (0.95, 0.75, 1.35…) không có trong dải mới: lấy tốc độ
		// gần nhất rồi mới sang tốc độ kế tiếp, tránh findIndex = -1 nhảy về 0.5x.
		if (currentIndex < 0) {
			currentIndex = 0;
			let bestDistance = Number.POSITIVE_INFINITY;
			for (let index = 0; index < speeds.length; index += 1) {
				const distance = Math.abs((speeds[index] ?? settings.speechRate) - settings.speechRate);
				if (distance < bestDistance) {
					bestDistance = distance;
					currentIndex = index;
				}
			}
		}
		const next = speeds[(currentIndex + 1) % speeds.length] ?? settings.speechRate;
		onUpdateSettings({ speechRate: next });
	}

	function handleSwitchChapter(nextIdx: number) {
		void handleStopPlayback();
		setChapterIndex(nextIdx);
		setActiveSentenceIndex(0);
		setAudioSentence(0);
		setTranslateError(null);
		reportProgress(nextIdx, 0);
	}

	/** Bắt đầu / áp dụng cấu hình phiên luyện. Đang đọc dở thì bắt đầu lại từ câu hiện tại. */
	function handleApplyPractice(config: ListeningPracticeConfig) {
		saveListeningPracticeConfig(config);
		setPracticeConfig(config);
		setShowPracticeSheet(false);
		setTtsError(null);
		const currentSession = practiceApi.session;
		const startPos = currentSession
			? currentSession.spokenPosition
			: resolveSpokenStart(activeSentenceIndex);
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		practiceApi.start(config, startPos);
	}

	/** “Luyện lại từ đầu” sau khi đi hết phần đang đọc. */
	function handleRestartPractice() {
		const config = practiceApi.session?.config ?? practiceConfig;
		setTtsError(null);
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		practiceApi.start(config, 0);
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

	const [pageIndex, setPageIndex] = useState(0);
	const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
	const pagerRef = useRef<HTMLDivElement | null>(null);

	// Ước lượng chiều cao thực tế từng câu dựa trên chiều rộng cột chữ và chiều cao vùng đọc hiện tại
	// để tự động nhét kín vừa vặn màn hình (trên desktop cao ~800px chứa nhiều câu hơn hẳn điện thoại,
	// không còn bị trắng 70–80% trang như khi khóa cứng 420 ký tự).
	const pages = useMemo(() => {
		const containerWidth = viewportSize.width > 0 ? viewportSize.width : 390;
		const containerHeight = viewportSize.height > 0 ? viewportSize.height : 620;
		// Khung nội dung max-w-[640px] px-5 (40px), cộng nút dịch 36px + gap 12px = 88px ngoài phần chữ.
		const textWidth = Math.max(200, Math.min(containerWidth, 640) - 88);
		// Vùng chiều cao khả dụng sau khi trừ pt-6 + pb-8 (56px) và dự phòng an toàn ~14% để vừa khít cả khi hiện thanh phát.
		const usableHeight = Math.max(180, (containerHeight - 56) * 0.86);
		const avgCharWidth = settings.fontSize * 0.51;
		const charsPerLine = Math.max(18, Math.floor(textWidth / avgCharWidth));
		const bodyLineHeight = Math.round(settings.fontSize * 1.45);
		const rowGap = 28;

		const estimateSentenceHeight = (sentence: Sentence): number => {
			if (sentence.isHeading) {
				const hSize = Math.round(settings.fontSize * (sentence.headingLevel === 1 ? 1.7 : 1.5));
				const hCharsPerLine = Math.max(12, Math.floor(textWidth / (hSize * 0.55)));
				const hLines = Math.max(1, Math.ceil(sentence.original.length / hCharsPerLine));
				return hLines * Math.round(hSize * 1.15);
			}
			const lines = Math.max(1, Math.ceil(sentence.original.length / charsPerLine));
			return Math.max(36, lines * bodyLineHeight);
		};

		const result: Array<Array<{ sentence: Sentence; index: number }>> = [];
		let current: Array<{ sentence: Sentence; index: number }> = [];
		let usedHeight = 0;
		if (showChapterHeading) {
			const hLines = Math.max(
				1,
				Math.ceil(chapterTitle.length / Math.max(12, Math.floor(textWidth / 17.5))),
			);
			usedHeight += hLines * 36 + 16;
		}

		for (const item of visibleSentences) {
			const itemHeight = estimateSentenceHeight(item.sentence);
			const gap = current.length > 0 ? rowGap : 0;
			if (current.length > 0 && usedHeight + gap + itemHeight > usableHeight) {
				result.push(current);
				current = [];
				usedHeight = 0;
			}
			current.push(item);
			usedHeight += (current.length > 1 ? rowGap : 0) + itemHeight;
		}
		if (current.length > 0) {
			result.push(current);
		}
		return result;
	}, [
		visibleSentences,
		settings.fontSize,
		viewportSize.width,
		viewportSize.height,
		showChapterHeading,
		chapterTitle,
	]);
	const pageIndexRef = useRef(0);
	const scrollFrameRef = useRef<number | null>(null);
	const autoPageRef = useRef<number | null>(null);
	pageIndexRef.current = pageIndex;
	activeSentenceIndexRef.current = activeSentenceIndex;
	chapterIndexRef.current = chapterIndex;

	// Mục lục: ưu tiên tiêu đề mục/chương thật; sách EWA không có tiêu đề mục (hoặc chỉ có tên sách)
	// thì dùng danh sách trang làm mục lục dự phòng để vẫn nhảy nhanh tới đoạn muốn đọc.
	const outlineEntries = useMemo<ReaderOutlineEntry[]>(() => {
		const fromBook = buildReaderOutline(book);
		if (fromBook.length > 0) {
			return fromBook;
		}
		return pages.map((page, index) => {
			const first = page.find((item) => !item.sentence.isHeading) ?? page[0];
			const preview = (first?.sentence.original ?? "").replace(/\s+/g, " ").trim();
			return {
				id: `page-${chapterIndex}-${index}`,
				label: `Trang ${index + 1}`,
				chapterIndex,
				sentenceIndex: page[0]?.index ?? 0,
				level: 0,
				hint: preview.length > 110 ? `${preview.slice(0, 109)}…` : preview,
			};
		});
	}, [book, pages, chapterIndex]);

	/** Cập nhật câu đang đọc và tiến độ khi người dùng lật trang bằng mắt (không bấm audio). */
	function syncProgressForPage(targetPage: number) {
		const page = pages[targetPage];
		if (!page || page.length === 0) {
			return;
		}
		// Nếu là trang cuối cùng thì lấy câu cuối để thanh tiến độ đạt 100%, còn lại lấy câu đầu trang.
		const item = targetPage === pages.length - 1 ? page[page.length - 1] : page[0];
		if (!item) {
			return;
		}
		activeSentenceIndexRef.current = item.index;
		setActiveSentenceIndex(item.index);
		// Đổi trang bằng tay khi đang tạm dừng cũng phải dời con trỏ audio/TTS theo trang mới,
		// nếu không bấm Nghe sẽ phát lại từ vị trí cũ.
		const spokenPos = resolveSpokenStart(item.index);
		const audioIdx = spokenSentences[spokenPos]?.index ?? item.index;
		audioSentenceRef.current = audioIdx;
		setAudioSentence(audioIdx);
		reportProgress(chapterIndexRef.current, item.index);
	}

	/** Trang ở xa không dựng DOM để giữ mở sách/chương nhanh trên máy yếu. */
	function scrollToPage(target: number, behavior: ScrollBehavior = "smooth", recordPage = true) {
		const pager = pagerRef.current;
		if (!pager || pager.clientWidth === 0) {
			return;
		}
		const clamped = Math.max(0, Math.min(pages.length - 1, target));
		suppressScrollSync(behavior === "smooth" ? 600 : 150);
		pager.scrollTo({ left: clamped * pager.clientWidth, behavior });
		const changed = clamped !== pageIndexRef.current;
		pageIndexRef.current = clamped;
		setPageIndex(clamped);
		if (recordPage && changed && !isPlayingNow) {
			syncProgressForPage(clamped);
		}
	}

	/** Nhảy tới chương/câu cụ thể từ thanh tiến độ hoặc mục lục. */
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

		const activeSession = practiceApi.session;
		const wasPracticeActive =
			activeSession !== null &&
			activeSession.phase !== "paused" &&
			activeSession.phase !== "finished";
		const wasAudioPlaying = hasAudio && audio.playing;
		const wasTtsPlaying = !hasAudio && isPlaying;
		const shouldContinue =
			options.continuePlayback ?? (wasPracticeActive || wasAudioPlaying || wasTtsPlaying);
		const practiceConfigToResume = activeSession?.config ?? null;
		const sameChapter = targetChapterIndex === chapterIndex;

		playbackTokenRef.current += 1;
		practiceApi.stop();
		setIsPlaying(false);

		if (!sameChapter) {
			// Sách nhiều chương cũ: đổi chương rồi để layout effect căn đúng trang chứa câu đích.
			pendingRemoteChapterJumpRef.current = true;
			activeSentenceIndexRef.current = targetIndex;
			setChapterIndex(targetChapterIndex);
			setActiveSentenceIndex(targetIndex);
			const nextSpoken = targetChapter.sentences.findIndex(
				(sentence, index) => index >= targetIndex && !sentence.isHeading,
			);
			const audioIdx =
				nextSpoken >= 0 ? nextSpoken : Math.max(0, targetChapter.sentences.length - 1);
			audioSentenceRef.current = audioIdx;
			setAudioSentence(audioIdx);
			reportProgress(targetChapterIndex, targetIndex);
			return;
		}

		const spokenPos = resolveSpokenStart(targetIndex);
		const audioIdx = spokenSentences[spokenPos]?.index ?? targetIndex;
		activeSentenceIndexRef.current = targetIndex;
		audioSentenceRef.current = audioIdx;
		setActiveSentenceIndex(targetIndex);
		setAudioSentence(audioIdx);
		reportProgress(chapterIndex, targetIndex);

		let targetPage = pages.findIndex((page) => page.some((item) => item.index === targetIndex));
		if (targetPage < 0) {
			targetPage = pages.findIndex((page) => page.some((item) => item.index >= targetIndex));
		}
		if (targetPage < 0) {
			targetPage = Math.max(0, pages.length - 1);
		}
		scrollToPage(targetPage, "auto", false);

		if (!shouldContinue) {
			return;
		}
		if (wasPracticeActive && practiceConfigToResume) {
			practiceApi.start(practiceConfigToResume, resolveSpokenStart(targetIndex));
			return;
		}
		if (hasAudio) {
			await playSentence(targetIndex);
			return;
		}
		if (wasTtsPlaying) {
			await playFromSentence(targetIndex);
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

	function handlePlaySentenceFromRow(sentenceIndex: number) {
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		const activeSession = practiceApi.session;
		if (activeSession) {
			const targetPosition = resolveSpokenStart(sentenceIndex);
			if (activeSession.phase !== "finished" && activeSession.spokenPosition === targetPosition) {
				practiceApi.replayCurrent();
			} else {
				practiceApi.jumpTo(targetPosition);
			}
			return;
		}
		if (hasAudio) {
			void playSentence(sentenceIndex);
		} else {
			void playFromSentence(sentenceIndex);
		}
	}

	function handlePagerScroll() {
		if (scrollFrameRef.current !== null) {
			return;
		}
		scrollFrameRef.current = requestAnimationFrame(() => {
			scrollFrameRef.current = null;
			const pager = pagerRef.current;
			if (!pager || pager.clientWidth === 0) {
				return;
			}
			const next = Math.max(
				0,
				Math.min(pages.length - 1, Math.round(pager.scrollLeft / pager.clientWidth)),
			);
			const changed = next !== pageIndexRef.current;
			pageIndexRef.current = next;
			setPageIndex(next);
			if (changed && !isPlayingNow && Date.now() >= suppressScrollSyncUntilRef.current) {
				syncProgressForPage(next);
			}
		});
	}

	useEffect(() => {
		return () => {
			if (scrollFrameRef.current !== null) {
				cancelAnimationFrame(scrollFrameRef.current);
			}
		};
	}, []);

	// Đo kích thước thực tế của khung đọc (kể cả khi mở toàn màn hình desktop, xoay ngang hoặc ẩn/hiện thanh phát)
	// để phân trang khớp chiều cao màn hình và căn lại đúng trang đang xem.
	useLayoutEffect(() => {
		const pager = pagerRef.current;
		if (!pager) {
			return;
		}
		const initialW = pager.clientWidth;
		const initialH = pager.clientHeight;
		if (initialW > 0 && initialH > 0) {
			setViewportSize((prev) =>
				prev.width === initialW && prev.height === initialH
					? prev
					: { width: initialW, height: initialH },
			);
		}
		if (typeof ResizeObserver === "undefined") {
			return;
		}
		let lastWidth = initialW;
		const observer = new ResizeObserver(() => {
			const width = pager.clientWidth;
			const height = pager.clientHeight;
			if (width === 0 || height === 0) {
				return;
			}
			setViewportSize((prev) =>
				Math.abs(prev.width - width) < 4 && Math.abs(prev.height - height) < 88
					? prev
					: { width, height },
			);
			if (width !== lastWidth) {
				lastWidth = width;
				suppressScrollSync(150);
				pager.scrollLeft = pageIndexRef.current * width;
			}
		});
		observer.observe(pager);
		return () => observer.disconnect();
	}, [suppressScrollSync]);

	// Mở sách: nhảy đúng trang chứa câu đang đọc dở (kể cả tiến độ cũ quy theo %).
	// Chỉ áp dụng một lần sau khi đã có kích thước thật của khung đọc để không cuộn giật 2 lần trên desktop.
	const initialPageAppliedRef = useRef(false);
	function applyInitialPage() {
		const pager = pagerRef.current;
		if (
			initialPageAppliedRef.current ||
			!pager ||
			pager.clientWidth === 0 ||
			viewportSize.width === 0 ||
			pages.length === 0
		) {
			return;
		}
		initialPageAppliedRef.current = true;
		const resume = pages.findIndex((page) =>
			page.some((item) => item.index === activeSentenceIndex),
		);
		const target = Math.max(resume, 0);
		suppressScrollSync(150);
		pager.scrollLeft = target * pager.clientWidth;
		pageIndexRef.current = target;
		setPageIndex(target);
	}
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ căn trang lần đầu, sau đó có hiệu ứng riêng
	useLayoutEffect(() => {
		applyInitialPage();
	}, [pages, activeSentenceIndex, viewportSize.width]);

	// Khi thiết bị kia đồng bộ tiến độ mới về trong lúc đang mở sẵn cuốn sách này (và người dùng
	// chưa đang phát audio/TTS hay mở sheet), tự lật theo đúng vị trí mới.
	const lastSyncedAtRef = useRef<string | undefined>(initialProgress?.updatedAt);
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ phản ứng khi mốc updatedAt từ đám mây mới hơn
	useEffect(() => {
		const remoteUpdatedAt = initialProgress?.updatedAt;
		if (!remoteUpdatedAt || remoteUpdatedAt === lastSyncedAtRef.current) {
			return;
		}
		const prevMs = lastSyncedAtRef.current ? new Date(lastSyncedAtRef.current).getTime() : 0;
		const nextMs = new Date(remoteUpdatedAt).getTime();
		lastSyncedAtRef.current = remoteUpdatedAt;
		if (
			Number.isNaN(nextMs) ||
			nextMs <= prevMs ||
			isPlayingNow ||
			selectedWord !== null ||
			showSettings
		) {
			return;
		}
		const pending = pendingProgressRef.current;
		if (pending && new Date(pending.updatedAt).getTime() >= nextMs) {
			return;
		}
		const nextPos = resolveReadingPosition(book, initialProgress);
		const progressKey = `${book.id}:${book.chapters[nextPos.chapterIndex]?.id ?? ""}:${nextPos.sentenceIndex}`;
		if (progressKey === lastReportedKeyRef.current) {
			return;
		}
		lastReportedKeyRef.current = progressKey;
		activeSentenceIndexRef.current = nextPos.sentenceIndex;
		setActiveSentenceIndex(nextPos.sentenceIndex);

		const targetList = book.chapters[nextPos.chapterIndex]?.sentences ?? [];
		let resolvedAudioIdx = nextPos.sentenceIndex;
		for (let idx = nextPos.sentenceIndex; idx < targetList.length; idx += 1) {
			if (!targetList[idx]?.isHeading) {
				resolvedAudioIdx = idx;
				break;
			}
		}
		setAudioSentence(resolvedAudioIdx);

		if (nextPos.chapterIndex !== chapterIndexRef.current) {
			pendingRemoteChapterJumpRef.current = true;
			setChapterIndex(nextPos.chapterIndex);
			return;
		}

		const targetPage = pages.findIndex((page) =>
			page.some((item) => item.index === nextPos.sentenceIndex),
		);
		if (targetPage >= 0 && targetPage !== pageIndexRef.current) {
			const behavior = Math.abs(targetPage - pageIndexRef.current) <= 2 ? "smooth" : "auto";
			scrollToPage(targetPage, behavior, false);
		}
	}, [initialProgress?.updatedAt]);

	// Sách cũ còn nhiều chương: đổi chương thì quay về trang đầu (trừ khi vừa nhảy tới câu cụ thể từ Realtime).
	const appliedChapterRef = useRef(chapterIndex);
	useLayoutEffect(() => {
		if (appliedChapterRef.current === chapterIndex) {
			return;
		}
		appliedChapterRef.current = chapterIndex;
		if (pendingRemoteChapterJumpRef.current) {
			pendingRemoteChapterJumpRef.current = false;
			return;
		}
		const pager = pagerRef.current;
		if (!pager) {
			return;
		}
		suppressScrollSync(150);
		pager.scrollLeft = 0;
		pageIndexRef.current = 0;
		setPageIndex(0);
	}, [chapterIndex, suppressScrollSync]);

	// Đổi cỡ chữ hoặc kích thước màn hình làm số trang đổi: căn lại scrollLeft theo trang đang đọc để không lệch/văng.
	useLayoutEffect(() => {
		const pager = pagerRef.current;
		if (!pager || pager.clientWidth === 0) {
			return;
		}
		const readingPage = pages.findIndex((page) =>
			page.some((item) => item.index === activeSentenceIndexRef.current),
		);
		const target =
			readingPage >= 0
				? readingPage
				: Math.max(0, Math.min(pages.length - 1, pageIndexRef.current));
		suppressScrollSync(150);
		pager.scrollLeft = target * pager.clientWidth;
		pageIndexRef.current = target;
		setPageIndex(target);
	}, [pages, suppressScrollSync]);

	const reportProgressRef = useRef(reportProgress);
	reportProgressRef.current = reportProgress;

	// Đang phát: tô sáng đúng câu khớp với thời điểm audio. Việc chốt biên câu/luyện tập nằm ở
	// useListeningPractice (rAF + audioEnd thật), không dùng timeupdate nữa để khỏi lố câu.
	useEffect(() => {
		if (!hasAudio || !audio.playing || audio.duration <= 0) {
			return;
		}
		const currentMs = audio.currentTime * 1000;

		if (hasSentenceTimings) {
			// Có playmap: tìm câu cuối cùng đã bắt đầu trước thời điểm hiện tại — khớp chính xác.
			let timed: { index: number } | null = null;
			for (const item of spokenSentences) {
				const start = item.sentence.audioStart;
				if (typeof start === "number" && start <= currentMs) {
					timed = item;
				}
			}
			if (timed) {
				audioSentenceRef.current = timed.index;
				setAudioSentence(timed.index);
				setActiveSentenceIndex(timed.index);
				reportProgressRef.current(chapterIndexRef.current, timed.index);
			}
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
		const target = spokenSentences[spoken];
		if (!target) {
			return;
		}
		audioSentenceRef.current = target.index;
		setAudioSentence(target.index);
		setActiveSentenceIndex(target.index);
		reportProgressRef.current(chapterIndexRef.current, target.index);
	}, [
		audio.currentTime,
		audio.duration,
		audio.playing,
		hasAudio,
		hasSentenceTimings,
		sentenceRatios,
		spokenSentences,
	]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: scrollToPage là hàm thuần trong render
	useEffect(() => {
		if (!isPlayingNow) {
			autoPageRef.current = null;
			return;
		}
		if (pages.length === 0) {
			return;
		}
		const readingIndex = hasAudio ? audioSentence : activeSentenceIndex;
		const target = pages.findIndex((page) => page.some((item) => item.index === readingIndex));
		if (target < 0 || autoPageRef.current === target) {
			return;
		}
		autoPageRef.current = target;
		if (target !== pageIndexRef.current) {
			scrollToPage(target, "smooth", false);
		}
	}, [audioSentence, activeSentenceIndex, hasAudio, isPlayingNow, pages]);

	async function handleTranslateCurrentChapter() {
		if (!chapter || translatingChapterIdx !== null) {
			return;
		}
		const startBookId = book.id;
		const startChapterIndex = chapterIndex;
		const startChapter = chapter;
		setTranslatingChapterIdx(startChapterIndex);
		setTranslateProgress(null);
		setTranslateError(null);
		try {
			const translatedSentences = await translateChapterSentences({
				bookId: startBookId,
				bookTitle: book.title,
				chapterId: startChapter.id,
				isCatalog: Boolean(book.isAppewa),
				chapterIndex: startChapter.orderIndex,
				sentences: startChapter.sentences,
				sourceLang: book.sourceLang,
				targetLang: book.targetLang,
				geminiApiKey: settings.geminiApiKey,
				batchSize: settings.translateBatchSize,
				onProgress: (info) => {
					if (info.totalBatches > 1) {
						setTranslateProgress(`Đợt ${info.completedBatches}/${info.totalBatches}`);
					}
					onUpdateChapter?.(startBookId, startChapterIndex, {
						...startChapter,
						sentences: info.sentences,
					});
				},
			});
			onUpdateChapter?.(startBookId, startChapterIndex, {
				...startChapter,
				sentences: translatedSentences,
			});
		} catch (error) {
			// Người dùng đã chuyển chương: lỗi của chương cũ không được hiện ở chương mới.
			if (chapterIndexRef.current !== startChapterIndex) {
				return;
			}
			setTranslateError(error instanceof Error ? error.message : "Không thể dịch chương này.");
		} finally {
			setTranslatingChapterIdx(null);
			setTranslateProgress(null);
		}
	}

	const practiceLaunchButton = (
		<button
			type="button"
			onClick={() => setShowPracticeSheet(true)}
			className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-violet-700"
		>
			<AudioLines className="h-3.5 w-3.5" /> Luyện câu
		</button>
	);

	function openDictationSheet() {
		if (spokenSentences.length === 0) return;
		void handleStopPlayback();
		setShowDictation(true);
	}

	const dictationLaunchButton = (
		<button
			type="button"
			onClick={openDictationSheet}
			disabled={spokenSentences.length === 0}
			className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-40"
		>
			<NotebookPen className="h-3.5 w-3.5" /> Nghe chép
		</button>
	);

	return (
		<div className={`flex h-[100dvh] flex-col overflow-hidden transition-colors ${theme.bg}`}>
			<header className={`safe-top z-20 shrink-0 backdrop-blur-md ${theme.header}`}>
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

					<ReaderProgressSlider
						value={progressPercent}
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
						onClick={() => {
							if (practice) {
								if (practice.phase === "finished") {
									practiceApi.stop();
								} else {
									practiceApi.togglePause();
								}
								return;
							}
							if (!hasAudio) {
								if (isPlaying) {
									void handleStopPlayback();
								} else {
									void playFromSentence(resolveTtsStart());
								}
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
						onClick={toggleHideTextMode}
						aria-label="Ẩn chữ để luyện nghe"
						aria-pressed={hideTextMode}
						className={`rounded-full p-1 transition hover:bg-black/5 ${hideTextMode ? "text-brand" : ""}`}
					>
						{hideTextMode ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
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
								try {
									localStorage.setItem(READER_HINT_KEY, "1");
								} catch {
									// Bỏ qua nếu bộ nhớ bị khóa
								}
							}}
							className="shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-strong"
						>
							Đã hiểu
						</button>
					</div>
				)}

				{(ttsError || audio.error) && (
					<div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-600">
						<span>{ttsError ?? audio.error}</span>
						{audio.error && (
							<button
								type="button"
								onClick={() => {
									audio.reload();
									void playSentence(audioSentence, true);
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
					{/* EWA lật trang bằng cách cuộn ngang: trang kế bên nằm sẵn cạnh trang hiện tại,
					    ngón tay kéo theo nội dung và nhả ra thì tự bắt vào trang gần nhất. */}
					<div
						ref={pagerRef}
						onScroll={handlePagerScroll}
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
												<SentenceRow
													key={sentence.id}
													sentence={sentence}
													fontSize={settings.fontSize}
													isActive={
														!sentence.isHeading &&
														(hasAudio ? idx === audioSentence : idx === activeSentenceIndex)
													}
													showPlayButton={!sentence.isHeading}
													isAudioCurrent={
														!sentence.isHeading &&
														isPlayingNow &&
														(hasAudio ? idx === audioSentence : idx === activeSentenceIndex)
													}
													onPlaySentence={() => handlePlaySentenceFromRow(idx)}
													hideOriginalText={hideTextMode}
													isRevealed={revealedSentences.has(sentence.id)}
													onRevealSentence={() => revealSentence(sentence.id)}
													onExplainSentence={() => void handleExplainSentence(sentence)}
													isTranslationOpen={openTranslations.has(sentence.id)}
													savedWords={savedWordSet}
													knownWords={coverageSets.known}
													ignoredWords={coverageSets.ignored}
													textClass={theme.text}
													isDark={isDark}
													onToggleTranslation={() => toggleTranslation(sentence.id)}
													onTapWord={(word, wordStart) => {
														setActiveSentenceIndex(idx);
														reportProgress(chapterIndex, idx);
														void handleTapWord(word, wordStart, sentence);
													}}
												/>
											))}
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
								onClick={() => scrollToPage(pageIndex - 1)}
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
								onClick={() => scrollToPage(pageIndex + 1)}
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

			{/* Điều khiển phát: EWA không có thanh này, giữ lại vì cần dùng thực tế. */}
			<div className={`safe-bottom z-20 shrink-0 backdrop-blur-md ${theme.bar}`}>
				<div className="mx-auto flex max-w-[544px] flex-col items-center gap-1.5 px-4 py-2">
					{practice ? (
						<PracticeHud
							session={practice}
							totalSpoken={spokenSentences.length}
							isDark={isDark}
							onTogglePause={practiceApi.togglePause}
							onReplay={practiceApi.replayCurrent}
							onAdvanceNow={practiceApi.advanceNow}
							onStopRecording={practiceApi.stopTakeForReview}
							onStop={practiceApi.stop}
							onOpenSettings={() => setShowPracticeSheet(true)}
							onRestartFinished={handleRestartPractice}
							recording={practiceApi.recording}
							onToggleRecordingPlayback={practiceApi.toggleRecordingPlayback}
							onClearRecording={practiceApi.clearRecording}
						/>
					) : (
						<>
							{hasAudio ? (
								isPlayingNow ? (
									<div className="flex flex-col items-center gap-2 pb-1">
										<div className="flex items-center justify-center gap-10">
											<button
												type="button"
												onClick={() => void stepSpokenSentence(-1)}
												disabled={audioSpokenPosition <= 0}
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
												onClick={() => void stepSpokenSentence(1)}
												disabled={audioSpokenPosition >= spokenSentences.length - 1}
												aria-label="Nghe câu tiếp theo"
												className="text-brand transition hover:opacity-70 disabled:opacity-30"
											>
												<SkipForward className="h-7 w-7" fill="currentColor" />
											</button>
										</div>

										<div className="flex flex-wrap items-center justify-center gap-1.5">
											{practiceLaunchButton}
											{dictationLaunchButton}
										</div>
									</div>
								) : null
							) : (
								<div className="flex flex-col items-center gap-1.5">
									<div
										className={`flex h-11 items-center gap-1 rounded-full px-1 shadow-lg ring-1 ${
											isDark
												? "bg-slate-800 text-slate-100 ring-white/10"
												: "bg-white text-slate-900 ring-black/5"
										}`}
									>
										<button
											type="button"
											onClick={cycleSpeed}
											aria-label="Đổi tốc độ đọc"
											className={`min-w-[46px] rounded-full px-2 py-1 text-[13px] font-semibold ${
												isDark
													? "text-slate-200 hover:bg-slate-700"
													: "text-ink-2 hover:bg-slate-100"
											}`}
										>
											{settings.speechRate.toFixed(2).replace(/\.?0+$/, "")}x
										</button>

										<button
											type="button"
											disabled={stepTtsSentence(-1) === activeSentenceIndex}
											onClick={() => {
												const prev = stepTtsSentence(-1);
												setActiveSentenceIndex(prev);
												reportProgress(chapterIndex, prev);
												if (isPlaying) {
													void playFromSentence(prev);
												}
											}}
											aria-label="Câu trước"
											className={`rounded-full p-1.5 disabled:opacity-30 ${
												isDark
													? "text-slate-200 hover:bg-slate-700"
													: "text-slate-600 hover:bg-slate-100"
											}`}
										>
											<ChevronLeft className="h-5 w-5" />
										</button>

										<button
											type="button"
											onClick={() => {
												if (isPlaying) {
													void handleStopPlayback();
												} else {
													void playFromSentence(activeSentenceIndex);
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
											disabled={stepTtsSentence(1) === activeSentenceIndex}
											onClick={() => {
												const next = stepTtsSentence(1);
												setActiveSentenceIndex(next);
												reportProgress(chapterIndex, next);
												if (isPlaying) {
													void playFromSentence(next);
												}
											}}
											aria-label="Câu tiếp theo"
											className={`rounded-full p-1.5 disabled:opacity-30 ${
												isDark
													? "text-slate-200 hover:bg-slate-700"
													: "text-slate-600 hover:bg-slate-100"
											}`}
										>
											<ChevronRight className="h-5 w-5" />
										</button>

										{!hasAudio && book.chapters.length > 1 && (
											<>
												<span
													className={`mx-0.5 h-6 w-px ${isDark ? "bg-slate-700" : "bg-slate-200"}`}
												/>
												<button
													type="button"
													onClick={() => handleSwitchChapter(Math.max(0, chapterIndex - 1))}
													disabled={chapterIndex === 0}
													aria-label="Chương trước"
													className={`rounded-full p-1.5 disabled:opacity-30 ${
														isDark
															? "text-slate-300 hover:bg-slate-700"
															: "text-slate-500 hover:bg-slate-100"
													}`}
												>
													<ChevronLeft className="h-4 w-4" />
												</button>
												<button
													type="button"
													onClick={() =>
														handleSwitchChapter(
															Math.min(book.chapters.length - 1, chapterIndex + 1),
														)
													}
													disabled={chapterIndex >= book.chapters.length - 1}
													aria-label="Chương sau"
													className={`rounded-full p-1.5 disabled:opacity-30 ${
														isDark
															? "text-slate-300 hover:bg-slate-700"
															: "text-slate-500 hover:bg-slate-100"
													}`}
												>
													<ChevronRight className="h-4 w-4" />
												</button>
											</>
										)}
									</div>

									<div className="flex flex-wrap items-center justify-center gap-1.5">
										{practiceLaunchButton}
										{dictationLaunchButton}
									</div>
								</div>
							)}

							{/* Sách có file đọc vẫn cần lối sang chương khác khi đang tạm dừng (khi đang phát
					    thanh điều khiển đã chiếm chỗ nên không thêm hàng này). */}
							{hasAudio && !isPlayingNow && book.chapters.length > 1 && (
								<div className={`flex items-center justify-center gap-5 ${theme.muted}`}>
									<button
										type="button"
										onClick={() => handleSwitchChapter(Math.max(0, chapterIndex - 1))}
										disabled={chapterIndex === 0}
										aria-label="Chương trước"
										className="rounded-full p-1.5 transition hover:bg-black/5 disabled:opacity-30"
									>
										<ChevronLeft className="h-5 w-5" />
									</button>
									<span className="text-[13px] font-medium">
										Chương {chapterIndex + 1}/{book.chapters.length}
									</span>
									<button
										type="button"
										onClick={() =>
											handleSwitchChapter(Math.min(book.chapters.length - 1, chapterIndex + 1))
										}
										disabled={chapterIndex >= book.chapters.length - 1}
										aria-label="Chương sau"
										className="rounded-full p-1.5 transition hover:bg-black/5 disabled:opacity-30"
									>
										<ChevronRight className="h-5 w-5" />
									</button>
								</div>
							)}

							{!isPlayingNow && (
								<div
									className={`grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1 ${theme.muted}`}
								>
									<button
										type="button"
										onClick={() => scrollToPage(pageIndex - 1)}
										disabled={pageIndex === 0}
										aria-label="Trang trước"
										className="inline-flex items-center justify-self-start gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-semibold whitespace-nowrap transition hover:bg-black/5 disabled:opacity-30"
									>
										<ChevronLeft className="h-4 w-4" />
										Trước
									</button>

									<div className="flex items-center justify-center gap-1">
										{hasAudio && (
											<button
												type="button"
												onClick={() => void playSentence(audioSentence)}
												className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-brand-strong"
											>
												<Play className="h-3 w-3" fill="currentColor" /> Nghe
											</button>
										)}
										{practiceLaunchButton}
										<button
											type="button"
											onClick={openDictationSheet}
											disabled={spokenSentences.length === 0}
											aria-label="Nghe chép câu"
											title="Nghe chép câu"
											className="inline-flex items-center rounded-full bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-700 disabled:opacity-40"
										>
											Chép
										</button>
										<span className="text-xs whitespace-nowrap tabular-nums">
											{pages.length > 0 ? `${pageIndex + 1} / ${pages.length}` : ""}
										</span>
									</div>

									<button
										type="button"
										onClick={() => scrollToPage(pageIndex + 1)}
										disabled={pageIndex >= pages.length - 1}
										aria-label="Trang sau"
										className="inline-flex items-center justify-self-end gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-semibold whitespace-nowrap transition hover:bg-black/5 disabled:opacity-30"
									>
										Sau
										<ChevronRight className="h-4 w-4" />
									</button>
								</div>
							)}
						</>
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

			{showOutline && (
				<ReaderOutlineSheet
					bookTitle={book.title}
					entries={outlineEntries}
					currentChapterIndex={chapterIndex}
					currentSentenceIndex={activeSentenceIndex}
					onSelect={handleSelectOutlineEntry}
					coverage={wordCoverage}
					onMarkRemainingKnown={handleMarkRemainingKnown}
					onClose={() => setShowOutline(false)}
				/>
			)}

			{showPracticeSheet && (
				<ListeningPracticeSheet
					initialConfig={practice?.config ?? practiceConfig}
					hasSession={practice !== null}
					startHint={`Bắt đầu từ câu ${
						(practice ? practice.spokenPosition : resolveSpokenStart(activeSentenceIndex)) + 1
					}/${spokenSentences.length}.`}
					onStart={handleApplyPractice}
					onClose={() => setShowPracticeSheet(false)}
				/>
			)}

			{showDictation && (
				<DictationSheet
					bookId={book.id}
					spokenSentences={spokenSentences}
					sentenceRatios={sentenceRatios}
					startPosition={resolveSpokenStart(activeSentenceIndex)}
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

			{selectedWord && (
				<WordLookupSheet
					word={selectedWord.word}
					contextSentence={selectedWord.contextSentence}
					lookup={lookupResult}
					dictionary={dictionaryEntry}
					loading={lookupLoading}
					error={lookupError}
					isSaved={findSavedWordForKeys(selectedWord.candidateKeys) !== null}
					wordState={selectedWordState}
					onSetWordState={handleSetSelectedWordState}
					onSpeakWord={(value) => {
						void speakWithSettings(value, {
							voiceLang: settings.voiceLang,
							speechRate: settings.speechRate,
							voiceUri: settings.voiceUri,
						});
					}}
					onToggleSave={handleToggleSaveSelectedWord}
					onExplainSentence={() => void handleExplainSentence(selectedWord.sentence)}
					onOpenSettings={onOpenSettings}
					onClose={handleCloseWordLookup}
				/>
			)}

			{wordStateUndo && (
				<div
					role="status"
					className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl"
				>
					<span>Đã đánh dấu {wordStateUndo.count} từ là đã biết.</span>
					<button
						type="button"
						onClick={handleUndoWordState}
						className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
					>
						<Undo2 className="h-3.5 w-3.5" /> Hoàn tác
					</button>
				</div>
			)}

			{explainTarget && (
				<SentenceExplainSheet
					sentence={explainTarget.original}
					explanation={explainResult}
					loading={explainLoading}
					error={explainError}
					savedWords={savedWordSet}
					onSpeakSentence={(value) => {
						void speakWithSettings(value, {
							voiceLang: settings.voiceLang,
							speechRate: settings.speechRate,
							voiceUri: settings.voiceUri,
						});
					}}
					onToggleSavePhrase={handleToggleSavePhrase}
					onOpenSettings={onOpenSettings}
					onClose={handleCloseExplain}
				/>
			)}
		</div>
	);
}
