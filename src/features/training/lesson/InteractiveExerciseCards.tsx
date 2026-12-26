import { Mic, MicOff, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	type DialogExercise,
	evaluateWriteAnswer,
	type SpeakExercise,
	type WriteExercise,
} from "../../../lib/courseCatalog";
import {
	evaluateSpokenSentence,
	isSpeechRecognitionSupported,
	type SpeechMatchResult,
	type SpeechRecognitionHandle,
	startSpeechRecognition,
} from "../../../lib/stt";
import { shuffle } from "../../../lib/wordBank";
import { type CardProps, CardShell, ContinueButton } from "./cardPrimitives";
import { AudioButton, LessonVideo } from "./MediaBlock";
import { RichText } from "./RichText";

/** Luyện nói: nghe câu mẫu, nói qua micro để chấm từng từ hoặc tự xác nhận. */
export function SpeakCard({ exercise, settings, onDone }: CardProps<SpeakExercise>) {
	const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
	const [listening, setListening] = useState(false);
	const [partialText, setPartialText] = useState("");
	const [transcript, setTranscript] = useState("");
	const [matchResult, setMatchResult] = useState<SpeechMatchResult | null>(null);
	const [micError, setMicError] = useState<string | null>(null);
	const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);
	const speakStartedAtRef = useRef(0);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
		};
	}, []);

	async function handleToggleSpeak() {
		if (listening) {
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
			setListening(false);
			return;
		}
		setMicError(null);
		setPartialText("");
		speakStartedAtRef.current = Date.now();
		setListening(true);
		const handle = startSpeechRecognition({
			lang: settings.voiceLang || "en-US",
			onPartial: (text) => {
				if (mountedRef.current) {
					setPartialText(text);
				}
			},
		});
		speechHandleRef.current = handle;
		try {
			const spoken = await handle.promise;
			if (!mountedRef.current) {
				return;
			}
			const durationMs = Date.now() - speakStartedAtRef.current;
			setTranscript(spoken);
			setMatchResult(evaluateSpokenSentence(exercise.text, spoken, 70, { durationMs }));
		} catch (error) {
			if (!mountedRef.current) {
				return;
			}
			const msg = error instanceof Error ? error.message : "Không nhận diện được giọng nói.";
			if (!/Đã dừng thu âm|Đã hủy thu âm/i.test(msg)) {
				setMicError(msg);
			}
		} finally {
			if (mountedRef.current) {
				setListening(false);
			}
			if (speechHandleRef.current === handle) {
				speechHandleRef.current = null;
			}
		}
	}

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Luyện nói</p>
			<p className="mt-3 text-lg font-bold text-slate-900">
				<RichText text={exercise.text} />
			</p>
			{exercise.ipa && <p className="mt-1 text-xs text-slate-500">/{exercise.ipa}/</p>}
			<p className="mt-1 text-sm text-slate-600">
				<RichText text={exercise.translation} />
			</p>
			<div className="mt-3 flex flex-wrap items-center gap-2">
				<AudioButton
					src={exercise.audio}
					text={exercise.text}
					settings={settings}
					label="Nghe câu mẫu"
				/>
				<span className="inline-flex items-center gap-1 text-xs text-slate-500">
					<Volume2 className="h-3.5 w-3.5" /> nói to theo câu mẫu
				</span>
			</div>

			{listening && (
				<div className="mt-3 rounded-2xl bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800 ring-1 ring-sky-200">
					<p className="font-semibold">Đang nghe... hãy đọc to câu mẫu</p>
					{partialText && <p className="mt-1 italic text-sky-700">“{partialText}”</p>}
				</div>
			)}

			{micError && (
				<p className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
					{micError}
				</p>
			)}

			{matchResult && (
				<div
					className={`mt-3 rounded-2xl p-3.5 ring-1 ${
						matchResult.passed ? "bg-emerald-50 ring-emerald-200" : "bg-amber-50 ring-amber-200"
					}`}
				>
					<div className="flex items-center justify-between gap-2 text-xs font-semibold">
						<span className={matchResult.passed ? "text-emerald-700" : "text-amber-800"}>
							{matchResult.passed ? "Khớp câu tốt!" : "Chưa khớp đủ — thử nói lại nhé"}
						</span>
						<span className="text-slate-700">Điểm shadowing: {matchResult.overall}/100</span>
					</div>
					<div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
						<div className="rounded-xl bg-white/70 px-1 py-1.5">
							<p className="text-[10px] text-slate-500">Khớp từ</p>
							<p className="text-sm font-bold text-slate-800">{matchResult.completeness}%</p>
						</div>
						<div className="rounded-xl bg-white/70 px-1 py-1.5">
							<p className="text-[10px] text-slate-500">Chuẩn từ</p>
							<p className="text-sm font-bold text-slate-800">{matchResult.pronunciation}%</p>
						</div>
						<div className="rounded-xl bg-white/70 px-1 py-1.5">
							<p className="text-[10px] text-slate-500">Trôi chảy</p>
							<p className="text-sm font-bold text-slate-800">{matchResult.fluency}%</p>
						</div>
						<div className="rounded-xl bg-white/70 px-1 py-1.5">
							<p className="text-[10px] text-slate-500">Tốc độ</p>
							<p className="text-sm font-bold text-slate-800">{matchResult.paceLabel ?? "—"}</p>
						</div>
					</div>
					<div className="mt-2 flex flex-wrap gap-1.5 text-sm font-semibold">
						{matchResult.words.map((item, idx) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: câu có thể lặp từ giống nhau
								key={`${item.word}-${idx}`}
								className={
									item.matched
										? "text-emerald-700"
										: "text-rose-600 underline decoration-rose-300 underline-offset-4"
								}
							>
								{item.word}
							</span>
						))}
					</div>
					{matchResult.weakWords.length > 0 && (
						<p className="mt-2 text-[11px] text-slate-600">
							Từ cần luyện:{" "}
							<span className="font-semibold">{matchResult.weakWords.join(", ")}</span>
						</p>
					)}
					{matchResult.wordsPerMinute !== null && (
						<p className="mt-1 text-[11px] text-slate-500">
							~{matchResult.wordsPerMinute} từ/phút ({matchResult.paceLabel}; mốc tự nhiên ~150
							từ/phút).
							{matchResult.extraWords.length > 0
								? ` Nói thêm: ${matchResult.extraWords.join(", ")}.`
								: ""}
						</p>
					)}
					{transcript && (
						<p className="mt-2 text-[11px] text-slate-500">Bạn vừa nói: “{transcript}”</p>
					)}
					<p className="mt-2 text-[10px] leading-relaxed text-slate-500">
						Ước lượng theo từ nhận dạng được (không chấm âm vị). Nghe lại câu mẫu và thử lại nếu còn
						từ đỏ.
					</p>
				</div>
			)}

			{speechSupported && (
				<button
					type="button"
					onClick={() => void handleToggleSpeak()}
					className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold text-white transition ${
						listening
							? "animate-pulse bg-rose-600 hover:bg-rose-700"
							: "bg-slate-900 hover:bg-slate-800"
					}`}
				>
					{listening ? (
						<>
							<MicOff className="h-4 w-4" /> Đang nghe... (bấm để dừng)
						</>
					) : (
						<>
							<Mic className="h-4 w-4" /> {matchResult ? "Nói lại" : "Bấm để nói"}
						</>
					)}
				</button>
			)}

			{matchResult?.passed ? (
				<ContinueButton onClick={() => onDone(true)}>Tiếp tục</ContinueButton>
			) : (
				<button
					type="button"
					onClick={() => {
						speechHandleRef.current?.stop();
						onDone(true);
					}}
					className={`mt-2 w-full rounded-2xl py-2.5 text-sm font-semibold transition ${
						speechSupported
							? "bg-slate-100 text-slate-700 hover:bg-slate-200"
							: "bg-brand text-white hover:bg-brand-strong"
					}`}
				>
					{speechSupported ? "Bỏ qua / Tự xác nhận đã nói" : "Tôi đã nói xong"}
				</button>
			)}
		</CardShell>
	);
}

/** Hội thoại ngắn: từng lượt chọn câu trả lời đúng. */
export function DialogCard({ exercise, settings, onDone }: CardProps<DialogExercise>) {
	const [lineIndex, setLineIndex] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [hadMistake, setHadMistake] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const line = exercise.lines[lineIndex];
	const options = useMemo(() => (line ? shuffle([...new Set(line.options)]) : []), [line]);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	if (!line) {
		return (
			<CardShell>
				<p className="text-sm text-slate-600">Hội thoại này chưa có lượt nào.</p>
				<ContinueButton onClick={() => onDone(true)}>Tiếp tục</ContinueButton>
			</CardShell>
		);
	}

	function choose(option: string) {
		if (!line || selected !== null) return;
		setSelected(option);
		const correct = option === line.answer;
		if (!correct) {
			setHadMistake(true);
		}
		timerRef.current = setTimeout(() => {
			timerRef.current = null;
			if (lineIndex + 1 >= exercise.lines.length) {
				onDone(!hadMistake && correct);
				return;
			}
			setSelected(null);
			setLineIndex((value) => value + 1);
		}, 800);
	}

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
				Hội thoại {lineIndex + 1}/{exercise.lines.length}
			</p>
			{line.video ? (
				<LessonVideo src={line.video} poster={line.thumb} />
			) : (
				exercise.video && <LessonVideo src={exercise.video} poster={exercise.thumb} />
			)}
			<div className="mt-3 flex items-start gap-3">
				{exercise.partnerAvatar && (
					<img
						src={exercise.partnerAvatar}
						alt=""
						className="h-10 w-10 shrink-0 rounded-full object-cover"
					/>
				)}
				<div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-800">
					<p className="font-medium">
						<RichText text={line.prompt} />
					</p>
					{line.hint && (
						<p className="mt-1 text-xs text-slate-500">
							<RichText text={line.hint} />
						</p>
					)}
				</div>
			</div>
			<div className="mt-3 grid gap-2">
				{options.map((option) => {
					const chosen = option === selected;
					const correct = option === line.answer;
					let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
					if (selected !== null && correct) {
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
							<RichText text={option} />
						</button>
					);
				})}
			</div>
			<div className="mt-3">
				<AudioButton text={line.prompt} settings={settings} label="Nghe câu hỏi" />
			</div>
		</CardShell>
	);
}

/** Tự viết/nói câu tiếng Anh từ gợi ý tiếng Việt (`writeStudiedFromText`). */
export function WriteCard({ exercise, settings, onDone }: CardProps<WriteExercise>) {
	const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
	const [draft, setDraft] = useState("");
	const [submitted, setSubmitted] = useState(false);
	const [isRight, setIsRight] = useState(false);
	const [listening, setListening] = useState(false);
	const [micError, setMicError] = useState<string | null>(null);
	const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
		};
	}, []);

	async function toggleMic() {
		if (listening) {
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
			setListening(false);
			return;
		}
		setMicError(null);
		setListening(true);
		const handle = startSpeechRecognition({
			lang: settings.voiceLang || "en-US",
			onPartial: (text) => {
				if (mountedRef.current) setDraft(text);
			},
		});
		speechHandleRef.current = handle;
		try {
			const spoken = await handle.promise;
			if (mountedRef.current) setDraft(spoken);
		} catch (error) {
			if (!mountedRef.current) return;
			const msg = error instanceof Error ? error.message : "Không nhận diện được giọng nói.";
			if (!/Đã dừng thu âm|Đã hủy thu âm/i.test(msg)) setMicError(msg);
		} finally {
			if (mountedRef.current) setListening(false);
			if (speechHandleRef.current === handle) speechHandleRef.current = null;
		}
	}

	function check() {
		if (submitted || !draft.trim()) return;
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setIsRight(evaluateWriteAnswer(draft, exercise.answer, exercise.accepted));
		setSubmitted(true);
	}

	const alternativeAnswers = exercise.accepted
		.filter((item) => item.toLowerCase() !== exercise.answer.toLowerCase())
		.slice(0, 3);

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
				Viết câu tiếng Anh
			</p>
			<LessonVideo src={exercise.video} poster={exercise.thumb} />
			{exercise.image && (
				<img src={exercise.image} alt="" className="mt-3 w-full rounded-2xl object-cover" />
			)}
			<p className="mt-3 text-lg font-bold text-slate-900">
				<RichText text={exercise.prompt || exercise.translation} />
			</p>
			{exercise.audio && (
				<div className="mt-2">
					<AudioButton src={exercise.audio} text={exercise.answer} settings={settings} />
				</div>
			)}

			<textarea
				value={draft}
				disabled={submitted}
				onChange={(event) => setDraft(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === "Enter" && !event.shiftKey) {
						event.preventDefault();
						check();
					}
				}}
				rows={2}
				placeholder={listening ? "Đang nghe tiếng Anh..." : "Gõ hoặc nói bằng tiếng Anh..."}
				className="mt-3 w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-brand disabled:bg-slate-50"
			/>
			{micError && (
				<p className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700 ring-1 ring-rose-200">
					{micError}
				</p>
			)}

			{!submitted ? (
				<div className="mt-3 flex gap-2">
					{speechSupported && (
						<button
							type="button"
							onClick={() => void toggleMic()}
							aria-label={listening ? "Dừng ghi âm" : "Nói bằng micro"}
							className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
								listening
									? "animate-pulse bg-rose-600 text-white"
									: "bg-slate-100 text-slate-700 hover:bg-slate-200"
							}`}
						>
							{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
						</button>
					)}
					<button
						type="button"
						disabled={!draft.trim()}
						onClick={check}
						className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
					>
						Kiểm tra
					</button>
				</div>
			) : (
				<div className="mt-3">
					<div
						className={`rounded-2xl px-4 py-3 text-xs ring-1 ${
							isRight
								? "bg-emerald-50 text-emerald-800 ring-emerald-200"
								: "bg-rose-50 text-rose-800 ring-rose-200"
						}`}
					>
						<p className="font-bold">{isRight ? "Chính xác!" : "Chưa khớp — xem đáp án mẫu:"}</p>
						<p className="mt-1 text-sm font-semibold text-slate-900">{exercise.answer}</p>
						{alternativeAnswers.length > 0 && (
							<p className="mt-1 text-[11px] text-slate-600">
								Cũng chấp nhận: {alternativeAnswers.join(" · ")}
							</p>
						)}
					</div>
					<ContinueButton onClick={() => onDone(isRight)}>Tiếp tục</ContinueButton>
				</div>
			)}
		</CardShell>
	);
}
