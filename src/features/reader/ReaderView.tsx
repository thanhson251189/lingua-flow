import {
	ArrowLeft,
	Languages,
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
import { READER_AUDIO_SPEEDS, READER_FONT_SIZES } from "../../lib/designTokens";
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
import { normalizeWord, tokenizeSentence } from "./tokenizer";
import { WordLookupSheet } from "./WordLookupSheet";

interface ReaderViewProps {
	book: Book;
	initialProgress?: ReadingProgress;
	savedWords: SavedWord[];
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onSaveProgress: (progress: ReadingProgress) => void;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onUpdateChapter?: (chapterIndex: number, chapter: Chapter) => void;
	onBack: () => void;
}

const THEME_CLASSES: Record<
	ReaderTheme,
	{ bg: string; header: string; text: string; muted: string; activeCard: string; bar: string }
> = {
	light: {
		bg: "bg-white",
		header: "bg-white/95 border-slate-200 text-slate-900",
		text: "text-slate-900",
		muted: "text-slate-500",
		activeCard: "bg-brand-soft/90 ring-1 ring-brand/70",
		bar: "bg-white/95 border-slate-200 text-slate-900",
	},
	sepia: {
		bg: "bg-[#faf4e8]",
		header: "bg-[#faf4e8]/95 border-[#e8dcc5] text-[#2c241b]",
		text: "text-[#2c241b]",
		muted: "text-[#7a6a53]",
		activeCard: "bg-[#f3e6cc] ring-1 ring-[#d6b77f]",
		bar: "bg-[#faf4e8]/95 border-[#e8dcc5] text-[#2c241b]",
	},
	dark: {
		bg: "bg-slate-950",
		header: "bg-slate-950/95 border-slate-800 text-slate-100",
		text: "text-slate-100",
		muted: "text-slate-400",
		activeCard: "bg-slate-800/90 ring-1 ring-brand/40",
		bar: "bg-slate-900/95 border-slate-800 text-slate-100",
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
	onUpdateSettings,
	onSaveProgress,
	onSaveWord,
	onRemoveWord,
	onUpdateChapter,
	onBack,
}: ReaderViewProps) {
	const initialChapterIdx = Math.max(
		0,
		book.chapters.findIndex((c) => c.id === initialProgress?.chapterId),
	);
	const [chapterIndex, setChapterIndex] = useState(initialChapterIdx);
	const [activeSentenceIndex, setActiveSentenceIndex] = useState(
		initialProgress?.sentenceIndex ?? 0,
	);
	const [isPlaying, setIsPlaying] = useState(false);
	const [showAppearance, setShowAppearance] = useState(false);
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

	const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
	const sentences = chapter?.sentences ?? [];
	const theme = THEME_CLASSES[settings.readerTheme];

	const savedWordSet = useMemo(
		() => new Set(savedWords.map((item) => item.normalizedWord)),
		[savedWords],
	);

	useEffect(() => {
		return () => {
			playbackTokenRef.current += 1;
			void stopSpeaking();
		};
	}, []);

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

	function cycleSpeed() {
		const speeds = [...READER_AUDIO_SPEEDS];
		let idx = speeds.findIndex((speed) => Math.abs(speed - settings.speechRate) < 0.01);
		if (idx < 0) {
			idx = speeds.reduce(
				(best, speed, i) =>
					Math.abs(speed - settings.speechRate) <
					Math.abs((speeds[best] ?? 1) - settings.speechRate)
						? i
						: best,
				0,
			);
		}
		const next = speeds[(idx + 1) % speeds.length] ?? 1;
		onUpdateSettings({ speechRate: next });
	}

	function stepFontSize(direction: -1 | 1) {
		const sizes = [...READER_FONT_SIZES];
		let idx = sizes.findIndex((size) => size >= settings.fontSize);
		if (idx < 0) {
			idx = sizes.length - 1;
		}
		if (sizes[idx] !== settings.fontSize && direction > 0) {
			idx = Math.min(sizes.length - 1, idx + 1);
		}
		const next =
			sizes[Math.min(sizes.length - 1, Math.max(0, idx + direction))] ?? settings.fontSize;
		onUpdateSettings({ fontSize: next });
	}

	function handleSwitchChapter(nextIdx: number) {
		void handleStopPlayback();
		setChapterIndex(nextIdx);
		setActiveSentenceIndex(0);
		setTranslateError(null);
		reportProgress(nextIdx, 0);
	}

	const needsTranslation = sentences.some((s) => !s.translation?.trim());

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
			<header className={`safe-top sticky top-0 z-20 border-b backdrop-blur-md ${theme.header}`}>
				<div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
					<button
						type="button"
						onClick={() => {
							void handleStopPlayback();
							onBack();
						}}
						aria-label="Quay lại thư viện"
						className="rounded-full p-2 transition hover:bg-black/5"
					>
						<ArrowLeft className="h-5 w-5" />
					</button>

					<div className="min-w-0 flex-1 text-center">
						<h1 className="truncate text-sm font-semibold">{book.title}</h1>
						{chapter && <p className={`truncate text-[11px] ${theme.muted}`}>{chapter.title}</p>}
					</div>

					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={() => {
								if (isPlaying) {
									void handleStopPlayback();
								} else {
									void playFromSentence(activeSentenceIndex, true);
								}
							}}
							aria-label={isPlaying ? "Tạm dừng đọc" : "Nghe đọc liên tục"}
							className="rounded-full bg-brand p-2 text-white shadow-xs transition hover:bg-brand-strong"
						>
							{isPlaying ? (
								<Pause className="h-4 w-4" />
							) : (
								<Play className="h-4 w-4" fill="currentColor" />
							)}
						</button>
						<button
							type="button"
							onClick={cycleSpeed}
							aria-label="Đổi tốc độ đọc"
							className="rounded-full bg-warm px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:opacity-90"
						>
							{settings.speechRate.toFixed(2).replace(/0$/, "")}x
						</button>
						<button
							type="button"
							onClick={() => onUpdateSettings({ showTranslations: !settings.showTranslations })}
							title={
								settings.showTranslations ? "Ẩn bản dịch tiếng Việt" : "Hiện bản dịch tiếng Việt"
							}
							className={`rounded-full p-2 transition ${
								settings.showTranslations ? "bg-brand/15 text-brand-strong" : "hover:bg-black/5"
							}`}
						>
							<Languages className="h-5 w-5" />
						</button>
						<button
							type="button"
							onClick={() => setShowAppearance((prev) => !prev)}
							title="Tùy chỉnh chữ và màu nền"
							className={`rounded-full p-2 transition ${
								showAppearance ? "bg-brand/15 text-brand-strong" : "hover:bg-black/5"
							}`}
						>
							<Type className="h-5 w-5" />
						</button>
					</div>
				</div>

				{showAppearance && (
					<div className="mx-auto max-w-2xl border-t border-current/10 px-4 py-3">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="flex items-center gap-1.5">
								{(["light", "sepia", "dark"] as ReaderTheme[]).map((mode) => (
									<button
										key={mode}
										type="button"
										onClick={() => onUpdateSettings({ readerTheme: mode })}
										className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition ${
											settings.readerTheme === mode
												? "bg-brand text-white"
												: "bg-black/5 hover:bg-black/10"
										}`}
									>
										{mode === "light" ? "Sáng" : mode === "sepia" ? "Sepia" : "Tối"}
									</button>
								))}
							</div>

							<div className="flex items-center gap-2 text-xs">
								<button
									type="button"
									onClick={() => stepFontSize(-1)}
									className="rounded-lg bg-black/5 px-2.5 py-1 font-semibold hover:bg-black/10"
								>
									A-
								</button>
								<span className="w-8 text-center font-medium">{settings.fontSize}</span>
								<button
									type="button"
									onClick={() => stepFontSize(1)}
									className="rounded-lg bg-black/5 px-2.5 py-1 font-semibold hover:bg-black/10"
								>
									A+
								</button>
							</div>
						</div>
					</div>
				)}
			</header>

			<div className="mx-auto w-full max-w-2xl px-4 py-2">
				<div className="reader-progress-track h-1.5 w-full overflow-hidden rounded-full">
					<div
						className="reader-progress-fill h-full rounded-full transition-all"
						style={{
							width: `${sentences.length > 0 ? Math.min(100, Math.round(((activeSentenceIndex + 1) / sentences.length) * 100)) : 0}%`,
						}}
					/>
				</div>
			</div>

			<main className="mx-auto max-w-2xl px-4 pt-5 pb-32">
				{book.chapters.length > 1 && (
					<div className="mb-5 flex gap-2 overflow-x-auto pb-1">
						{book.chapters.map((ch, idx) => (
							<button
								key={ch.id}
								type="button"
								onClick={() => handleSwitchChapter(idx)}
								className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
									idx === chapterIndex ? "bg-brand text-white" : "bg-black/5 hover:bg-black/10"
								}`}
							>
								Chương {idx + 1}
							</button>
						))}
					</div>
				)}

				{ttsError && (
					<p className="mb-4 rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600">
						{ttsError}
					</p>
				)}

				{needsTranslation && (
					<div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-3.5">
						<div className="min-w-0 flex-1">
							<p className={`text-xs font-semibold ${theme.text}`}>
								Phần này chưa có bản dịch tiếng Việt song ngữ
							</p>
							<p className={`mt-0.5 text-[11px] ${theme.muted}`}>
								Bấm dịch 1 lần bằng Gemini AI — bản dịch sẽ được lưu lại vĩnh viễn cho các lần đọc
								sau.
							</p>
							{translateError && <p className="mt-1.5 text-xs text-rose-600">{translateError}</p>}
						</div>
						<button
							type="button"
							disabled={translatingChapter}
							onClick={() => void handleTranslateCurrentChapter()}
							className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-strong disabled:opacity-60"
						>
							{translatingChapter ? (
								<>
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
									Đang dịch...
								</>
							) : (
								<>
									<Sparkles className="h-3.5 w-3.5" />
									Dịch song ngữ phần này
								</>
							)}
						</button>
					</div>
				)}

				<p className={`mb-4 text-xs ${theme.muted}`}>
					Mẹo: Chạm vào bất kỳ từ nào để tra nghĩa theo ngữ cảnh & lưu vào sổ từ.
				</p>

				<div className="space-y-4">
					{sentences.map((sentence, idx) => {
						const isActive = idx === activeSentenceIndex;
						const tokens = tokenizeSentence(sentence.original);

						return (
							<div
								key={sentence.id}
								className={`rounded-2xl p-3.5 transition-all ${
									isActive ? theme.activeCard : "hover:bg-black/[0.02]"
								}`}
							>
								<div className="flex items-start gap-2">
									<button
										type="button"
										onClick={() => void playFromSentence(idx, false)}
										aria-label={`Nghe câu ${idx + 1}`}
										className={`mt-1 shrink-0 rounded-full p-1 transition ${
											isActive && isPlaying
												? "bg-brand text-white"
												: "text-brand hover:bg-brand-soft"
										}`}
									>
										{isActive && isPlaying ? (
											<Pause className="h-3.5 w-3.5" />
										) : (
											<Play className="h-3.5 w-3.5" fill="currentColor" />
										)}
									</button>

									<div
										className={`font-reader flex-1 leading-relaxed ${theme.text}`}
										style={{ fontSize: `${settings.fontSize}px` }}
									>
										{tokens.map((token) => {
											if (!token.isWord) {
												return <span key={`${sentence.id}-p-${token.start}`}>{token.text}</span>;
											}

											const isSaved = savedWordSet.has(token.normalized);
											return (
												<button
													key={`${sentence.id}-w-${token.start}`}
													type="button"
													onClick={() => {
														setActiveSentenceIndex(idx);
														reportProgress(chapterIndex, idx);
														void handleTapWord(token.text, token.start, sentence);
													}}
													className={`inline cursor-pointer rounded-xs underline decoration-1 underline-offset-4 transition hover:bg-brand/25 ${
														isSaved
															? "decoration-brand decoration-2 font-semibold"
															: "decoration-ink-3/60"
													}`}
												>
													{token.text}
												</button>
											);
										})}
									</div>

									<button
										type="button"
										onClick={() =>
											onUpdateSettings({ showTranslations: !settings.showTranslations })
										}
										aria-label={settings.showTranslations ? "Ẩn bản dịch câu" : "Hiện bản dịch câu"}
										className={`mt-1 shrink-0 rounded-full p-1.5 transition ${
											settings.showTranslations
												? "bg-brand-soft text-brand-strong"
												: `${theme.muted} hover:bg-black/5`
										}`}
									>
										<Languages className="h-4 w-4" />
									</button>
								</div>

								{settings.showTranslations && sentence.translation && (
									<p className={`mt-2 text-sm leading-relaxed ${theme.muted}`}>
										{sentence.translation}
									</p>
								)}
							</div>
						);
					})}
				</div>
			</main>

			<div
				className={`safe-bottom fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur-md ${theme.bar}`}
			>
				<div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
					<button
						type="button"
						onClick={cycleSpeed}
						className="min-w-[54px] rounded-xl bg-black/5 px-2.5 py-1.5 text-xs font-semibold hover:bg-black/10"
					>
						{settings.speechRate.toFixed(2).replace(/\.00$/, "")}x
					</button>

					<div className="flex items-center gap-3">
						<button
							type="button"
							disabled={activeSentenceIndex <= 0}
							onClick={() => {
								const prev = Math.max(0, activeSentenceIndex - 1);
								setActiveSentenceIndex(prev);
								if (isPlaying) {
									void playFromSentence(prev, true);
								}
							}}
							aria-label="Câu trước"
							className="rounded-full p-2 transition hover:bg-black/5 disabled:opacity-30"
						>
							<SkipBack className="h-5 w-5" />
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
							aria-label={isPlaying ? "Tạm dừng đọc" : "Nghe đọc liên tục"}
							className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-md transition hover:bg-brand-strong"
						>
							{isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
						</button>

						<button
							type="button"
							disabled={activeSentenceIndex >= sentences.length - 1}
							onClick={() => {
								const next = Math.min(sentences.length - 1, activeSentenceIndex + 1);
								setActiveSentenceIndex(next);
								if (isPlaying) {
									void playFromSentence(next, true);
								}
							}}
							aria-label="Câu tiếp theo"
							className="rounded-full p-2 transition hover:bg-black/5 disabled:opacity-30"
						>
							<SkipForward className="h-5 w-5" />
						</button>
					</div>

					<span className={`min-w-[54px] text-right text-xs font-medium ${theme.muted}`}>
						{sentences.length > 0 ? `${activeSentenceIndex + 1}/${sentences.length}` : "0/0"}
					</span>
				</div>
			</div>

			{selectedWord && (
				<WordLookupSheet
					word={selectedWord.word}
					contextSentence={selectedWord.contextSentence}
					lookup={lookupResult}
					loading={lookupLoading}
					error={lookupError}
					isSaved={savedWordSet.has(selectedWord.normalized)}
					onSpeakWord={(w) => {
						void speakText({ text: w, lang: settings.voiceLang, rate: settings.speechRate });
					}}
					onToggleSave={handleToggleSaveSelectedWord}
					onClose={() => setSelectedWord(null)}
				/>
			)}
		</div>
	);
}
