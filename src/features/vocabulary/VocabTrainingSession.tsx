import { Keyboard, Lightbulb, Sparkles, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SrsGrade } from "../../lib/fsrs";
import { speakText, stopSpeaking } from "../../lib/tts";
import { evaluateSpelling, isAcceptedSpelling } from "../../lib/typing";
import { buildVocabTrainingQuestions, type VocabQuestion } from "../../lib/vocabTraining";
import type { ReviewMode, SavedWord } from "../../types/models";

interface VocabTrainingSessionProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onReviewBatch?: (results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>) => void;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
	/** Lối tắt đi thẳng tới màn thêm bộ từ khi sổ từ chưa đủ 4 từ. */
	onAddPack?: () => void;
	/** Giới hạn số câu của phiên ôn (vd khi bật Ngày nhẹ). */
	maxSessionSize?: number;
}

const TOTAL = 10;

/**
 * Luyện từ vựng kiểu EWA trên chính sổ từ của người học: xoay vòng 5 kiểu
 * (chọn nghĩa, điền từ ngữ cảnh, chọn từ, nghe rồi chọn, gõ lại từ) và cập nhật lịch SRS.
 */
export function VocabTrainingSession({
	words,
	voiceLang,
	voiceUri,
	speechRate,
	onReviewBatch,
	onFinish,
	onExit,
	onAddPack,
	maxSessionSize,
}: VocabTrainingSessionProps) {
	const [index, setIndex] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [typed, setTyped] = useState("");
	const [done, setDone] = useState(false);
	const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const reviewResultsRef = useRef<Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>>(
		[],
	);
	const flushedRef = useRef(false);
	const onReviewBatchRef = useRef(onReviewBatch);
	onReviewBatchRef.current = onReviewBatch;

	const flushReviews = useCallback(() => {
		if (flushedRef.current || reviewResultsRef.current.length === 0) {
			return;
		}
		flushedRef.current = true;
		onReviewBatchRef.current?.(reviewResultsRef.current);
	}, []);

	useEffect(() => {
		return () => {
			if (advanceTimerRef.current !== null) {
				clearTimeout(advanceTimerRef.current);
			}
			flushReviews();
			void stopSpeaking();
		};
	}, [flushReviews]);

	// Chốt danh sách câu hỏi đúng 1 lần lúc mở phiên (useState) để cloud sync không xáo lại giữa chừng.
	const sessionTotal =
		typeof maxSessionSize === "number" && maxSessionSize > 0
			? Math.min(TOTAL, Math.max(1, Math.round(maxSessionSize)))
			: TOTAL;
	const [questions] = useState<VocabQuestion[]>(() =>
		buildVocabTrainingQuestions(words, sessionTotal),
	);

	const question = questions[index];

	// Câu dạng nghe: tự phát âm ngay khi sang câu mới.
	useEffect(() => {
		if (done || !question || question.kind !== "listen") {
			return;
		}
		void speakText({
			text: question.word,
			lang: voiceLang,
			rate: speechRate,
			voiceUri,
		}).catch((error: unknown) => console.warn("Không đọc được từ:", error));
		return () => {
			void stopSpeaking();
		};
	}, [done, question, voiceLang, speechRate, voiceUri]);

	function handleExit() {
		flushReviews();
		void stopSpeaking();
		onExit();
	}

	if (questions.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				Cần ít nhất 4 từ trong sổ từ để luyện tập. Hãy đọc sách và lưu thêm từ, hoặc thêm nhanh một
				bộ từ theo chủ đề.
				{onAddPack && (
					<button
						type="button"
						onClick={onAddPack}
						className="mt-4 block w-full rounded-xl bg-brand py-2.5 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thêm bộ từ ngay
					</button>
				)}
				<button
					type="button"
					onClick={onExit}
					className="mt-2 block w-full rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700"
				>
					Quay lại
				</button>
			</div>
		);
	}

	if (done || !question) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto h-9 w-9 text-brand" />
				<p className="mt-2 text-base font-bold text-slate-900">Xong phiên luyện từ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{questions.length} câu
				</p>
				<button
					type="button"
					onClick={() => {
						flushReviews();
						onFinish(correct, questions.length);
					}}
					className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng
				</button>
			</div>
		);
	}

	function advance(targetWord: SavedWord, isCorrect: boolean) {
		reviewResultsRef.current.push({
			word: targetWord,
			grade: isCorrect ? 3 : 1,
			mode: question?.kind,
		});
		if (isCorrect) setCorrect((value) => value + 1);
		advanceTimerRef.current = setTimeout(
			() => {
				advanceTimerRef.current = null;
				setSelected(null);
				setTyped("");
				if (index + 1 >= questions.length) {
					flushReviews();
					setDone(true);
					return;
				}
				setIndex((value) => value + 1);
			},
			isCorrect ? 650 : 1200,
		);
	}

	// Giữ tham chiếu tường minh để các callback bên dưới không phải làm việc với kiểu union.
	const current: VocabQuestion = question;
	const isEnglishAnswer = current.kind === "word" || current.kind === "cloze";
	const answerText = isEnglishAnswer ? current.word : current.translation;

	function choose(option: string) {
		if (selected !== null) return;
		setSelected(option);
		advance(current.savedWord, option === answerText);
	}

	function submitTyped() {
		if (selected !== null || !typed.trim()) return;
		setSelected(typed);
		advance(current.savedWord, isAcceptedSpelling(typed, current.word));
	}

	const isSpell = current.kind === "spell";
	const isListen = current.kind === "listen";
	const isCloze = current.kind === "cloze";
	const spellingFeedback = isSpell ? evaluateSpelling(typed, current.word) : null;
	const spellAccepted = selected !== null && isAcceptedSpelling(selected, current.word);

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>
					Câu {index + 1}/{questions.length} · đúng {correct}
				</span>
				<button
					type="button"
					onClick={handleExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				{isSpell ? (
					<>
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Viết từ tiếng Anh
						</p>
						<p className="mt-1 text-lg font-bold text-slate-900">{question.translation}</p>
						<input
							value={typed}
							onChange={(event) => setTyped(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.preventDefault();
									submitTyped();
								}
							}}
							autoCapitalize="off"
							autoCorrect="off"
							spellCheck={false}
							placeholder="Gõ từ rồi Enter"
							className="mt-3 w-full rounded-2xl border border-slate-200 px-4 py-3 text-center text-base font-semibold tracking-wide outline-none focus:border-brand"
						/>
						{spellingFeedback && spellingFeedback.typed.length > 0 && (
							<div className="mt-2 flex flex-wrap justify-center gap-1">
								<span className="sr-only">So khớp từng ký tự</span>
								{spellingFeedback.typed.map((char, idx) => (
									<span
										// biome-ignore lint/suspicious/noArrayIndexKey: so theo vị trí ký tự
										key={`${idx}-${char.char}`}
										className={`inline-flex h-8 w-6 items-center justify-center rounded-md border text-base font-bold ${
											char.status === "correct"
												? "border-emerald-200 bg-emerald-50 text-emerald-700"
												: "border-rose-200 bg-rose-50 text-rose-600"
										}`}
									>
										{char.char}
									</span>
								))}
							</div>
						)}
						<button
							type="button"
							disabled={selected !== null || !typed.trim()}
							onClick={submitTyped}
							className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
						>
							<Keyboard className="h-4 w-4" /> Kiểm tra
						</button>
						{selected !== null && spellingFeedback && (
							<div className="mt-2 text-center">
								<p
									className={`text-sm font-semibold ${spellAccepted ? "text-emerald-600" : "text-rose-600"}`}
								>
									{spellAccepted
										? spellingFeedback.usedVariant
											? `Chính xác! “${selected}” là biến thể Anh–Mỹ của “${question.word}”.`
											: "Chính xác!"
										: `Đáp án: ${question.word}`}
								</p>
								{!spellAccepted && (
									<>
										<p className="mt-1 text-[11px] text-slate-500">So từng ký tự:</p>
										<div className="mt-1 flex flex-wrap justify-center gap-1">
											{spellingFeedback.answer.map((char, idx) => (
												<span
													// biome-ignore lint/suspicious/noArrayIndexKey: so theo vị trí ký tự
													key={`ans-${idx}-${char.char}`}
													className={`inline-flex h-8 w-6 items-center justify-center rounded-md border text-base font-bold ${
														char.status === "correct"
															? "border-emerald-200 bg-emerald-50 text-emerald-700"
															: "border-rose-300 bg-white text-rose-600 underline decoration-dotted"
													}`}
												>
													{char.char}
												</span>
											))}
										</div>
										{spellingFeedback.firstMismatchIndex !== null && (
											<p className="mt-1 text-[11px] text-rose-600">
												Lệch từ ký tự thứ {spellingFeedback.firstMismatchIndex + 1}.
											</p>
										)}
									</>
								)}
							</div>
						)}
					</>
				) : (
					<>
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							{isCloze
								? "Điền từ vào câu ngữ cảnh"
								: isListen
									? "Nghe và chọn nghĩa"
									: question.kind === "word"
										? "Từ nào có nghĩa"
										: "Nghĩa của từ"}
						</p>
						{isCloze && question.clozeSentence ? (
							<div className="mt-2 space-y-1.5">
								<p className="text-base leading-relaxed font-semibold text-slate-900">
									{question.clozeSentence.split("_____").map((part, idx, arr) => (
										<span
											// biome-ignore lint/suspicious/noArrayIndexKey: tách cố định theo chỗ trống
											key={idx}
										>
											{part}
											{idx < arr.length - 1 && (
												<span className="mx-1 inline-block rounded-lg bg-brand-soft px-2.5 py-0.5 text-sm font-bold text-brand-strong">
													{selected !== null ? question.word : "_____"}
												</span>
											)}
										</span>
									))}
								</p>
								<p className="text-xs text-slate-500">Gợi ý nghĩa: {question.translation}</p>
							</div>
						) : isListen ? (
							<button
								type="button"
								onClick={() =>
									void speakText({
										text: question.word,
										lang: voiceLang,
										rate: speechRate,
										voiceUri,
									}).catch((error: unknown) => console.warn("Không đọc được từ:", error))
								}
								className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-strong"
							>
								<Volume2 className="h-4 w-4" /> Nghe từ
							</button>
						) : question.kind === "word" ? (
							<p className="mt-1 text-xl font-bold text-slate-900">{question.translation}</p>
						) : (
							<p className="mt-1 text-2xl font-bold text-slate-900">{question.word}</p>
						)}

						<div className="mt-3 grid gap-2">
							{question.options.map((option) => {
								const chosen = option === selected;
								const isCorrect = option === answerText;
								let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
								if (selected !== null && isCorrect) {
									style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
								} else if (selected !== null && chosen) {
									style = "bg-rose-50 text-rose-700 ring-rose-300";
								}
								return (
									<button
										key={option}
										type="button"
										disabled={selected !== null}
										onClick={() => choose(option)}
										className={`rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
									>
										{option}
									</button>
								);
							})}
						</div>
					</>
				)}
			</div>

			<p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
				<Lightbulb className="h-3.5 w-3.5" /> Trả lời đúng ngay lần đầu mới được tính điểm
			</p>
		</div>
	);
}
