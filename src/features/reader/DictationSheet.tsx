import { Check, Eye, Loader2, Play, RotateCcw, SkipForward, Volume2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { InfoTip } from "../../components/InfoTip";
import {
	DICTATION_MAX_REPLAYS,
	DICTATION_SPEEDS,
	type DictationDiff,
	type DictationSpeed,
	dictationPositions,
	diffDictation,
	evaluateDictationFix,
	missingDictationWords,
} from "../../lib/dictation";
import { lookupDictionaryWord } from "../../lib/dictionary";
import { createSavedWord } from "../../lib/text";
import { speakText, stopSpeaking } from "../../lib/tts";
import { findWordHintAtStart } from "../../lib/wordKeys";
import type { SavedWord, Sentence } from "../../types/models";
import { getSentenceAudioRange, type SpokenSentenceItem } from "./listeningMode";
import { useBookAudio } from "./useBookAudio";

interface DictationSheetProps {
	bookId: string;
	spokenSentences: SpokenSentenceItem[];
	sentenceRatios: number[];
	/** Vị trí (trong spokenSentences) bắt đầu phiên — thường là câu đang đọc. */
	startPosition: number;
	audioUrl?: string | null;
	settings: { voiceLang: string; speechRate: number; voiceUri: string };
	onSaveWrongWords: (words: SavedWord[]) => void;
	onClose: () => void;
}

interface DictationAttemptRecord {
	sentence: Sentence;
	diff: DictationDiff;
}

interface MistakeEntry {
	word: string;
	normalizedWord: string;
	translation: string;
	ipa: string;
	partOfSpeech: string;
	contextSentence: string;
}

type DictationPhase = "intro" | "practice" | "summary";

/**
 * Nghe chép câu: ẩn chữ, phát đúng đoạn MP3 của câu (audioStart/audioEnd), gõ lại;
 * sai thì Fix mode chỉ bắt gõ lại các từ thiếu; cuối phiên lưu từ sai vào Sổ từ.
 */
export function DictationSheet({
	bookId,
	spokenSentences,
	sentenceRatios,
	startPosition,
	audioUrl,
	settings,
	onSaveWrongWords,
	onClose,
}: DictationSheetProps) {
	const positions = useMemo(
		() => dictationPositions(spokenSentences.length, startPosition),
		[spokenSentences.length, startPosition],
	);
	const [phase, setPhase] = useState<DictationPhase>("intro");
	const [currentIndex, setCurrentIndex] = useState(0);
	const [typedText, setTypedText] = useState("");
	const [feedback, setFeedback] = useState<{ diff: DictationDiff; fixed: boolean } | null>(null);
	const [fixValues, setFixValues] = useState<string[]>([]);
	const [fixResults, setFixResults] = useState<boolean[] | null>(null);
	const [results, setResults] = useState<DictationAttemptRecord[]>([]);
	const [replaysLeft, setReplaysLeft] = useState(DICTATION_MAX_REPLAYS);
	const [speed, setSpeed] = useState<DictationSpeed>(1);
	const [speaking, setSpeaking] = useState(false);
	const [ttsError, setTtsError] = useState<string | null>(null);
	const [savingMistakes, setSavingMistakes] = useState(false);
	const [savedMistakes, setSavedMistakes] = useState(false);
	const inputRef = useRef<HTMLInputElement | null>(null);
	const audio = useBookAudio(audioUrl ?? null, speed);
	const audioRef = useRef(audio);
	audioRef.current = audio;

	const currentPosition = positions[currentIndex];
	const currentItem = currentPosition !== undefined ? spokenSentences[currentPosition] : undefined;
	const currentSentence = currentItem?.sentence;
	const range =
		currentPosition !== undefined
			? getSentenceAudioRange(spokenSentences, currentPosition, audio.duration, sentenceRatios)
			: null;
	const isPlaying = audio.playing || speaking;

	useEffect(() => {
		return () => {
			audioRef.current.pause();
			void stopSpeaking();
		};
	}, []);

	// Dừng MP3 ở cuối câu: useBookAudio phát cả file nên tự canh mốc audioEnd.
	useEffect(() => {
		if (phase !== "practice" || feedback || !audio.playing) return;
		const endMs = range?.endMs;
		if (endMs === null || endMs === undefined) return;
		if (audio.currentTime * 1000 >= endMs - 40) {
			audio.pause();
		}
	}, [audio, feedback, phase, range?.endMs]);

	const mistakes = useMemo<MistakeEntry[]>(() => {
		const map = new Map<string, MistakeEntry>();
		for (const record of results) {
			for (const word of missingDictationWords(record.diff)) {
				if (map.has(word.norm)) continue;
				const hint = findWordHintAtStart(record.sentence, word.start);
				map.set(word.norm, {
					word: word.text,
					normalizedWord: word.norm,
					translation: hint?.translation ?? "",
					ipa: hint?.ipa ?? "",
					partOfSpeech: hint?.partOfSpeech ?? "",
					contextSentence: record.sentence.original,
				});
			}
		}
		return [...map.values()];
	}, [results]);

	const firstTryPassed = results.filter((record) => record.diff.passed).length;
	const averageAccuracy =
		results.length > 0
			? Math.round(
					(results.reduce((sum, record) => sum + record.diff.accuracy, 0) / results.length) * 100,
				)
			: 0;

	function resetSentenceState() {
		setTypedText("");
		setFeedback(null);
		setFixValues([]);
		setFixResults(null);
		setReplaysLeft(DICTATION_MAX_REPLAYS);
		setTtsError(null);
		setSpeaking(false);
	}

	async function playSentenceAt(index: number) {
		const pos = positions[index];
		if (pos === undefined) return;
		const item = spokenSentences[pos];
		if (!item) return;
		setTtsError(null);
		void stopSpeaking();
		if (audioUrl && audio.error === null && typeof item.sentence.audioStart === "number") {
			const itemRange = getSentenceAudioRange(spokenSentences, pos, audio.duration, sentenceRatios);
			await audio.playFromMs(itemRange.startMs);
			return;
		}
		setSpeaking(true);
		try {
			await speakText({
				text: item.sentence.original,
				lang: settings.voiceLang,
				rate: settings.speechRate * speed,
				voiceUri: settings.voiceUri,
			});
		} catch (error) {
			setTtsError(error instanceof Error ? error.message : "Không đọc được câu mẫu.");
		} finally {
			setSpeaking(false);
		}
	}

	function handleStart() {
		setResults([]);
		setSavedMistakes(false);
		setCurrentIndex(0);
		resetSentenceState();
		setPhase("practice");
		inputRef.current?.focus();
		void playSentenceAt(0);
	}

	function handleReplay() {
		if (replaysLeft <= 0) return;
		setReplaysLeft((left) => Math.max(0, left - 1));
		void playSentenceAt(currentIndex);
	}

	function handleSubmit() {
		if (!currentSentence || feedback || !typedText.trim()) return;
		const diff = diffDictation(currentSentence.original, typedText);
		audio.pause();
		void stopSpeaking();
		setSpeaking(false);
		setFeedback({ diff, fixed: false });
		setResults((previous) => [...previous, { sentence: currentSentence, diff }]);
		if (!diff.passed) {
			const missing = missingDictationWords(diff);
			setFixValues(missing.map(() => ""));
			setFixResults(null);
			setTimeout(() => inputRef.current?.focus(), 0);
		}
	}

	function handleFixCheck() {
		if (!feedback) return;
		const missing = missingDictationWords(feedback.diff);
		const evaluation = evaluateDictationFix(
			missing.map((word) => word.text),
			fixValues,
		);
		setFixResults(evaluation.results);
		if (evaluation.allCorrect) {
			setFeedback({ ...feedback, fixed: true });
		}
	}

	function handleNext() {
		const next = currentIndex + 1;
		if (next >= positions.length) {
			setPhase("summary");
			return;
		}
		setCurrentIndex(next);
		resetSentenceState();
		void playSentenceAt(next);
	}

	async function handleSaveMistakes() {
		if (savingMistakes || savedMistakes || mistakes.length === 0) return;
		setSavingMistakes(true);
		try {
			const words: SavedWord[] = [];
			for (const mistake of mistakes) {
				let translation = mistake.translation;
				let ipa = mistake.ipa;
				let partOfSpeech = mistake.partOfSpeech;
				if (!translation) {
					try {
						const entry = await lookupDictionaryWord(mistake.normalizedWord);
						if (entry) {
							translation = entry.meanings.flatMap((meaning) => meaning.translations)[0] ?? "";
							ipa = ipa || entry.ipa;
							partOfSpeech =
								partOfSpeech || entry.meanings.find((meaning) => meaning.pos)?.pos || "";
						}
					} catch {
						// Không tải được từ điển thì vẫn lưu từ với context để người học bổ sung sau.
					}
				}
				words.push(
					createSavedWord({
						word: mistake.word,
						normalizedWord: mistake.normalizedWord,
						translation: translation || "Chưa có nghĩa",
						ipa,
						partOfSpeech,
						contextSentence: mistake.contextSentence,
						bookId,
					}),
				);
			}
			onSaveWrongWords(words);
			setSavedMistakes(true);
		} finally {
			setSavingMistakes(false);
		}
	}

	const missingWords = feedback ? missingDictationWords(feedback.diff) : [];
	const canContinue = feedback?.diff.passed === true || feedback?.fixed === true;

	return (
		<BottomSheet
			label="Nghe chép câu"
			onClose={onClose}
			centerOnDesktop
			showHandle
			panelClassName="max-w-xl bg-white p-0 text-slate-900"
		>
			<div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3">
				<div>
					<div className="flex items-center gap-1.5">
						<h2 className="text-lg font-bold text-slate-900">Nghe chép câu</h2>
						<InfoTip
							label="Nghe chép câu"
							text="Nếu gõ dưới 75%, chế độ Fix mode sẽ chỉ yêu cầu gõ lại đúng các từ bị thiếu/sai. Cuối phiên bạn có thể lưu toàn bộ từ sai vào Sổ từ để ôn lại bằng SRS."
						/>
					</div>
					<p className="mt-0.5 text-xs text-slate-500">
						Nghe câu, ẩn chữ, gõ lại đúng những gì bạn nghe được.
					</p>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="Đóng nghe chép"
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
				>
					<X className="h-4 w-4" />
				</button>
			</div>

			<div className="px-5 pb-5">
				{phase === "intro" && (
					<div className="space-y-4">
						<div className="rounded-2xl bg-brand-soft/60 p-4 text-sm leading-relaxed text-slate-700">
							<p className="font-semibold text-brand-strong">
								{positions.length} câu · bắt đầu từ câu {(positions[0] ?? 0) + 1}
							</p>
							<ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
								<li>Nghe câu mẫu (ẩn chữ), được nghe lại tối đa {DICTATION_MAX_REPLAYS} lần.</li>
								<li>Gõ lại câu vào ô, sai chính tả hay thiếu từ đều được chỉ rõ.</li>
								<li>Chưa đạt 75% thì chỉ cần gõ lại những từ sai (Fix mode).</li>
								<li>Cuối phiên, lưu từ sai vào Sổ từ để ôn SRS.</li>
							</ol>
						</div>
						<button
							type="button"
							disabled={positions.length === 0}
							onClick={handleStart}
							className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
						>
							<Eye className="h-4 w-4" /> Bắt đầu nghe chép
						</button>
					</div>
				)}

				{phase === "practice" && currentSentence && (
					<div>
						<div className="flex items-center justify-between text-xs font-semibold text-slate-500">
							<span>
								Câu {currentIndex + 1}/{positions.length}
							</span>
							<span>Còn {replaysLeft} lượt nghe lại</span>
						</div>

						<div className="mt-2 flex flex-wrap items-center gap-2">
							<button
								type="button"
								onClick={handleReplay}
								disabled={replaysLeft <= 0 || audio.loading}
								className="inline-flex items-center gap-1.5 rounded-xl bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-strong transition hover:bg-brand-soft/70 disabled:opacity-50"
							>
								{audio.loading ? (
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
								) : (
									<Play className="h-3.5 w-3.5" />
								)}
								Nghe lại
							</button>
							<fieldset
								className="m-0 flex items-center gap-1 border-0 p-0"
								aria-label="Tốc độ đọc"
							>
								{DICTATION_SPEEDS.map((value) => (
									<button
										key={value}
										type="button"
										aria-pressed={speed === value}
										onClick={() => setSpeed(value)}
										className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
											speed === value
												? "bg-slate-900 text-white"
												: "bg-slate-100 text-slate-600 hover:bg-slate-200"
										}`}
									>
										{value}×
									</button>
								))}
							</fieldset>
							{isPlaying && (
								<span className="inline-flex items-center gap-1 text-[11px] text-brand-strong">
									<Volume2 className="h-3.5 w-3.5" /> Đang phát...
								</span>
							)}
						</div>

						{audio.error && (
							<p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
								Không phát được MP3 của sách ({audio.error}) — đang dùng giọng máy.
							</p>
						)}
						{ttsError && (
							<p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
								{ttsError}
							</p>
						)}

						<input
							ref={inputRef}
							type="text"
							value={typedText}
							onChange={(event) => setTypedText(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.preventDefault();
									handleSubmit();
								}
							}}
							disabled={Boolean(feedback)}
							autoCapitalize="off"
							autoCorrect="off"
							spellCheck={false}
							enterKeyHint="done"
							placeholder="Gõ lại câu bạn vừa nghe..."
							aria-label="Câu nghe chép"
							className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none focus:border-brand focus:bg-white"
						/>

						{!feedback && (
							<button
								type="button"
								onClick={handleSubmit}
								disabled={!typedText.trim()}
								className="mt-3 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
							>
								Nộp bài
							</button>
						)}

						{feedback && (
							<div className="mt-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200">
								<div className="flex items-center justify-between gap-2 text-xs font-semibold">
									<span className={feedback.diff.passed ? "text-emerald-700" : "text-amber-800"}>
										{feedback.diff.passed
											? "Đạt! Khớp từ tốt."
											: feedback.fixed
												? "Đã sửa đúng các từ sai."
												: "Chưa đạt 75% — sửa các từ còn thiếu."}
									</span>
									<span className="text-slate-600">
										{feedback.diff.correctWords}/{feedback.diff.totalWords} từ ·{" "}
										{Math.round(feedback.diff.accuracy * 100)}%
									</span>
								</div>

								<div className="mt-2 flex flex-wrap gap-x-1.5 gap-y-1 text-sm font-semibold">
									{feedback.diff.expected.map((word, idx) => (
										<span
											// biome-ignore lint/suspicious/noArrayIndexKey: câu có thể lặp từ
											key={`${word.text}-${idx}`}
											className={
												word.status === "correct"
													? "text-emerald-700"
													: "rounded bg-rose-50 px-1 text-rose-700 underline decoration-rose-300 underline-offset-4"
											}
										>
											{word.text}
										</span>
									))}
								</div>

								{feedback.diff.typed.some((word) => word.status === "wrong") && (
									<p className="mt-1.5 text-[11px] text-amber-800">
										Bạn gõ thừa:{" "}
										{feedback.diff.typed
											.filter((word) => word.status === "wrong")
											.map((word) => word.text)
											.join(", ")}
									</p>
								)}

								{!feedback.diff.passed && !feedback.fixed && (
									<div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
										<p className="text-xs font-semibold text-slate-700">
											Fix mode · Gõ lại {missingWords.length} từ còn thiếu/sai
										</p>
										<div className="mt-2 space-y-2">
											{missingWords.map((word, idx) => (
												<div key={`${word.text}-${word.start}`} className="flex items-center gap-2">
													<span className="w-28 shrink-0 truncate text-xs text-slate-500">
														{/* Không hiện đáp án — chỉ hiện từ sai cần gõ lại. */}
														Từ {idx + 1} ({word.text.length} chữ)
													</span>
													<input
														type="text"
														value={fixValues[idx] ?? ""}
														onChange={(event) => {
															const next = [...fixValues];
															next[idx] = event.target.value;
															setFixValues(next);
														}}
														onKeyDown={(event) => {
															if (event.key === "Enter") {
																event.preventDefault();
																handleFixCheck();
															}
														}}
														autoCapitalize="off"
														autoCorrect="off"
														spellCheck={false}
														aria-label={`Từ sai thứ ${idx + 1}`}
														className={`flex-1 rounded-lg border px-2.5 py-1.5 text-sm outline-none focus:border-brand ${
															fixResults
																? fixResults[idx]
																	? "border-emerald-300 bg-emerald-50"
																	: "border-rose-300 bg-rose-50"
																: "border-slate-200 bg-slate-50"
														}`}
													/>
												</div>
											))}
										</div>
										<button
											type="button"
											onClick={handleFixCheck}
											className="mt-2 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
										>
											Kiểm tra từ sai
										</button>
										{fixResults && !fixResults.every(Boolean) && (
											<p className="mt-1.5 text-[11px] text-rose-600">
												Còn {fixResults.filter((ok) => !ok).length} từ chưa đúng — thử lại nhé.
											</p>
										)}
									</div>
								)}

								<div className="mt-3 flex gap-2">
									{canContinue ? (
										<button
											type="button"
											onClick={handleNext}
											className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
										>
											{currentIndex + 1 >= positions.length ? "Xem tổng kết" : "Câu tiếp theo"}
											<SkipForward className="h-4 w-4" />
										</button>
									) : (
										<button
											type="button"
											onClick={handleNext}
											className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-200"
										>
											Bỏ qua câu này
										</button>
									)}
								</div>
							</div>
						)}
					</div>
				)}

				{phase === "summary" && (
					<div className="space-y-4">
						<div className="rounded-2xl bg-brand-soft/60 p-4">
							<p className="text-sm font-semibold text-brand-strong">Tổng kết phiên nghe chép</p>
							<p className="mt-1 text-2xl font-bold text-slate-900">
								{firstTryPassed}/{results.length} câu đạt ngay lần đầu
							</p>
							<p className="mt-1 text-xs text-slate-600">
								Độ khớp trung bình: {averageAccuracy}% · {mistakes.length} từ cần luyện
							</p>
						</div>

						{mistakes.length > 0 ? (
							<div>
								<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
									Từ cần luyện
								</p>
								<div className="mt-2 flex flex-wrap gap-1.5">
									{mistakes.map((mistake) => (
										<span
											key={mistake.normalizedWord}
											className="rounded-lg bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200"
										>
											{mistake.word}
										</span>
									))}
								</div>
								<button
									type="button"
									disabled={savingMistakes || savedMistakes}
									onClick={() => void handleSaveMistakes()}
									className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
								>
									{savingMistakes ? (
										<Loader2 className="h-4 w-4 animate-spin" />
									) : (
										<Check className="h-4 w-4" />
									)}
									{savedMistakes ? "Đã lưu vào Sổ từ" : `Lưu ${mistakes.length} từ sai vào Sổ từ`}
								</button>
							</div>
						) : (
							<p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
								Tuyệt vời — không có từ sai nào trong phiên này!
							</p>
						)}

						<div className="flex gap-2">
							<button
								type="button"
								onClick={handleStart}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
							>
								<RotateCcw className="h-4 w-4" /> Làm lại
							</button>
							<button
								type="button"
								onClick={onClose}
								className="flex-1 rounded-2xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
							>
								Đóng
							</button>
						</div>
					</div>
				)}
			</div>
		</BottomSheet>
	);
}
