import { Bookmark, BookmarkCheck, Check, Mic, MicOff, Volume2, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type {
	BuildExercise,
	CourseExercise,
	DialogExercise,
	ExplainExercise,
	PassageExercise,
	PickExercise,
	SpeakExercise,
	SpellExercise,
	WordCardExercise,
} from "../../../lib/course";
import {
	evaluateSpokenSentence,
	isSpeechRecognitionSupported,
	type SpeechMatchResult,
	type SpeechRecognitionHandle,
	startSpeechRecognition,
} from "../../../lib/stt";
import { createSavedWord, normalizeWord } from "../../../lib/text";
import { shuffle } from "../../../lib/wordBank";
import type { SavedWord } from "../../../types/models";
import { AudioButton, LessonVideo } from "./MediaBlock";
import { RichText } from "./RichText";

export interface VoiceSettings {
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
}

export interface CardProps<T extends CourseExercise> {
	exercise: T;
	settings: VoiceSettings;
	/** Gọi đúng một lần khi người dùng bấm tiếp tục (đúng/sai tính cho điểm bài). */
	onDone: (correct: boolean) => void;
}

function ContinueButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
		>
			{children}
		</button>
	);
}

function CardShell({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">{children}</div>
	);
}

/** Thẻ giảng giải: video/câu mẫu + nghĩa tiếng Việt, không tính điểm. */
export function ExplainCard({ exercise, settings, onDone }: CardProps<ExplainExercise>) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Nghe và hiểu</p>
			<div className="mt-3">
				<LessonVideo src={exercise.video} poster={exercise.thumb} />
			</div>
			<p className="mt-3 text-xl font-bold text-slate-900">
				<RichText text={exercise.text} />
			</p>
			{exercise.audio && (
				<div className="mt-2">
					<AudioButton src={exercise.audio} text={exercise.text} settings={settings} />
				</div>
			)}
			<p className="mt-2 text-sm text-slate-600">
				<RichText text={exercise.translation} />
			</p>
			{exercise.description && (
				<div className="mt-3 rounded-2xl bg-slate-50 px-4 py-3">
					<p className="text-xs text-slate-500">
						<RichText text={exercise.description} />
					</p>
					{exercise.descriptionTranslation && (
						<p className="mt-1 text-xs text-slate-600">
							<RichText text={exercise.descriptionTranslation} />
						</p>
					)}
				</div>
			)}
			<ContinueButton onClick={() => onDone(true)}>Đã hiểu, tiếp tục</ContinueButton>
		</CardShell>
	);
}

interface WordCardProps extends CardProps<WordCardExercise> {
	savedWords?: Set<string>;
	onSaveWord?: (word: SavedWord) => void;
	onRemoveWord?: (normalizedWord: string) => void;
}

/** Thẻ từ vựng: nghĩa, phiên âm, ví dụ và nút lưu 1 chạm vào sổ từ. */
export function WordCard({
	exercise,
	settings,
	savedWords,
	onSaveWord,
	onRemoveWord,
	onDone,
}: WordCardProps) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Từ mới</p>
			<div className="mt-3 space-y-3">
				{exercise.words.map((word) => {
					const normalized = normalizeWord(word.word);
					const isSaved = normalized.length > 0 && (savedWords?.has(normalized) ?? false);
					const canToggleSave =
						normalized.length > 0 &&
						word.meanings.length > 0 &&
						Boolean(onSaveWord) &&
						Boolean(onRemoveWord);
					return (
						<div key={word.word} className="rounded-2xl bg-slate-50 px-4 py-3">
							<div className="flex items-center justify-between gap-2">
								<p className="text-lg font-bold text-slate-900">{word.word}</p>
								<div className="flex items-center gap-1.5">
									<AudioButton src={word.audio} text={word.word} settings={settings} label="" />
									{canToggleSave && (
										<button
											type="button"
											onClick={() => {
												if (isSaved) {
													onRemoveWord?.(normalized);
												} else {
													onSaveWord?.(
														createSavedWord({
															word: word.word,
															normalizedWord: normalized,
															translation: word.meanings.join(", "),
															ipa: word.ipa ? `/${word.ipa}/` : "",
															contextSentence: word.examples[0]?.text ?? "",
														}),
													);
												}
											}}
											aria-label={isSaved ? `Bỏ lưu ${word.word}` : `Lưu từ ${word.word}`}
											className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
												isSaved
													? "bg-emerald-100 text-emerald-700"
													: "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-soft hover:text-brand-strong"
											}`}
										>
											{isSaved ? (
												<>
													<BookmarkCheck className="h-3.5 w-3.5" /> Đã lưu
												</>
											) : (
												<>
													<Bookmark className="h-3.5 w-3.5" /> Lưu từ
												</>
											)}
										</button>
									)}
								</div>
							</div>
							{word.ipa && <p className="text-xs text-slate-500">/{word.ipa}/</p>}
							<p className="mt-1 text-sm text-slate-700">{word.meanings.join(", ")}</p>
							{word.examples[0] && (
								<div className="mt-1.5 text-xs text-slate-500">
									<p>“{word.examples[0].text}”</p>
									{word.examples[0].translation && <p>{word.examples[0].translation}</p>}
								</div>
							)}
						</div>
					);
				})}
			</div>
			<ContinueButton onClick={() => onDone(true)}>Đã hiểu, tiếp tục</ContinueButton>
		</CardShell>
	);
}

/** Bài đọc ngắn của EWA (kind = texts). */
export function PassageCard({ exercise, settings, onDone }: CardProps<PassageExercise>) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Bài đọc</p>
			{exercise.images[0] && (
				<img src={exercise.images[0]} alt="" className="mt-3 w-full rounded-2xl object-cover" />
			)}
			<p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
				{exercise.content}
			</p>
			<div className="mt-3">
				<AudioButton text={exercise.content} settings={settings} label="Đọc bài" />
			</div>
			<ContinueButton onClick={() => onDone(true)}>Đọc xong, tiếp tục</ContinueButton>
		</CardShell>
	);
}

/** Trắc nghiệm 1 đáp án: đúng thì chuyển ngay, sai thì hiện đáp án đúng. */
export function PickCard({ exercise, settings, onDone }: CardProps<PickExercise>) {
	const [selected, setSelected] = useState<string | null>(null);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const options = useMemo(() => shuffle([...new Set(exercise.options)]), [exercise.options]);
	const answered = selected !== null;
	const promptSide = exercise.prompt;

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
				{exercise.answerLanguage === "studied" ? "Chọn câu tiếng Anh đúng" : "Chọn nghĩa đúng"}
			</p>
			<LessonVideo src={exercise.video} poster={exercise.thumb} />
			{exercise.image && (
				<img src={exercise.image} alt="" className="mt-3 w-full rounded-2xl object-cover" />
			)}
			{promptSide && (
				<p className="mt-3 text-lg font-semibold text-slate-900">
					<RichText text={promptSide} />
				</p>
			)}
			{exercise.audio && (
				<div className="mt-2">
					<AudioButton src={exercise.audio} text={exercise.prompt} settings={settings} />
				</div>
			)}
			<div className="mt-3 grid gap-2">
				{options.map((option) => {
					const chosen = option === selected;
					const correct = option === exercise.answer;
					let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
					if (answered && correct) {
						style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
					} else if (answered && chosen) {
						style = "bg-rose-50 text-rose-700 ring-rose-300";
					}
					return (
						<button
							key={option}
							type="button"
							disabled={answered}
							onClick={() => {
								setSelected(option);
								timerRef.current = setTimeout(() => {
									timerRef.current = null;
									onDone(option === exercise.answer);
								}, 700);
							}}
							className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
						>
							<span>
								<RichText text={option} />
							</span>
							{answered && correct && <Check className="h-4 w-4" />}
							{answered && chosen && !correct && <X className="h-4 w-4" />}
						</button>
					);
				})}
			</div>
		</CardShell>
	);
}

export interface AssemblePart {
	blank: boolean;
	expected: string;
	/** True khi ô này là một ký tự/mảnh trong cùng một từ (`segment.parts`), để render gọn khít. */
	isSubPart: boolean;
}

/**
 * Mở rộng danh sách segment thành từng ô điền: nếu segment có `parts` (VD "hangs" → ["h","a","n","g","s"]),
 * mỗi phần tử trong `parts` trở thành 1 ô điền riêng để người học ghép đủ cả từ.
 */
export function expandAssembleSlots(segments: BuildExercise["segments"]): AssemblePart[] {
	const result: AssemblePart[] = [];
	for (const segment of segments) {
		if (!segment.blank) {
			result.push({ blank: false, expected: segment.text, isSubPart: false });
			continue;
		}
		if (Array.isArray(segment.parts) && segment.parts.length > 0) {
			const isSubPart = segment.parts.length > 1;
			for (const part of segment.parts) {
				result.push({ blank: true, expected: part, isSubPart });
			}
		} else {
			result.push({ blank: true, expected: segment.text, isSubPart: false });
		}
	}
	return result;
}

/** Ghép câu/ghép âm tiết: bấm các mảnh trong khay để điền vào chỗ trống. */
function AssembleCard({
	segments,
	tray,
	translation,
	audio,
	video,
	thumb,
	settings,
	title,
	onDone,
}: {
	segments: BuildExercise["segments"];
	tray: string[];
	translation: string;
	audio?: string | null;
	video?: string | null;
	thumb?: string | null;
	settings: VoiceSettings;
	title: string;
	onDone: (correct: boolean) => void;
}) {
	const slots = useMemo(() => expandAssembleSlots(segments), [segments]);
	const blankCount = slots.filter((slot) => slot.blank).length;
	const [filled, setFilled] = useState<Array<{ piece: string; trayIndex: number } | null>>(() =>
		Array(blankCount).fill(null),
	);
	const [checked, setChecked] = useState<boolean | null>(null);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const shuffled = useMemo(() => shuffle(tray), [tray]);
	const usedTrayIndices = new Set(
		filled
			.map((slot) => slot?.trayIndex)
			.filter((value): value is number => typeof value === "number"),
	);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	let blankCursor = 0;
	const fullText = slots
		.map((slot) => (slot.blank ? (filled[blankCursor++]?.piece ?? "") : slot.expected))
		.join("");
	const expected = segments.map((segment) => segment.text).join("");

	function place(piece: string, trayIndex: number) {
		if (checked !== null || usedTrayIndices.has(trayIndex)) return;
		const next = [...filled];
		const index = next.indexOf(null);
		if (index === -1) return;
		next[index] = { piece, trayIndex };
		setFilled(next);
	}

	function remove(index: number) {
		if (checked !== null) return;
		const next = [...filled];
		next[index] = null;
		setFilled(next);
	}

	const insufficientTray = blankCount > 0 && tray.length < blankCount;
	const ready = insufficientTray || filled.every((slot) => slot !== null);

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
			<LessonVideo src={video} poster={thumb} />
			{translation && (
				<p className="mt-3 text-sm text-slate-600">
					<RichText text={translation} />
				</p>
			)}
			<div className="mt-3 rounded-2xl bg-slate-50 px-3 py-3 text-base leading-relaxed text-slate-900">
				{(() => {
					let blankIndex = 0;
					let offset = 0;
					return slots.map((slot) => {
						const key = `${offset}:${slot.blank ? "b" : "t"}:${slot.expected}`;
						offset += Math.max(1, slot.expected.length);
						if (!slot.blank) {
							return <span key={key}>{slot.expected}</span>;
						}
						const current = blankIndex;
						blankIndex += 1;
						const value = filled[current]?.piece ?? "";
						const correct = checked !== null && value === slot.expected;
						return (
							<button
								key={key}
								type="button"
								onClick={() => remove(current)}
								className={`inline-flex justify-center rounded-lg py-0.5 font-semibold ${
									slot.isSubPart ? "mx-[1px] min-w-7 px-1.5" : "mx-0.5 min-w-14 px-2"
								} ${
									checked === null
										? value
											? "bg-brand-soft text-brand-strong"
											: "bg-white ring-1 ring-dashed ring-slate-300"
										: correct
											? "bg-emerald-100 text-emerald-700"
											: "bg-rose-100 text-rose-700"
								}`}
							>
								{value || (slot.isSubPart ? "_" : "…")}
							</button>
						);
					});
				})()}
			</div>

			{checked === null && blankCount > 0 && (
				<div className="mt-3 flex flex-wrap gap-2">
					{shuffled.map((piece, index) => {
						const used = usedTrayIndices.has(index);
						return (
							<button
								// biome-ignore lint/suspicious/noArrayIndexKey: khay có thể có mảnh trùng nhau
								key={`${piece}-${index}`}
								type="button"
								disabled={used}
								onClick={() => place(piece, index)}
								className={`rounded-xl px-3 py-2 text-sm font-medium ring-1 transition ${
									used
										? "bg-slate-100 text-slate-400 ring-slate-200 opacity-45"
										: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
								}`}
							>
								{piece}
							</button>
						);
					})}
				</div>
			)}

			{audio && (
				<div className="mt-3">
					<AudioButton
						src={audio}
						text={expected || fullText}
						settings={settings}
						label="Nghe câu"
					/>
				</div>
			)}

			{checked === null ? (
				<ContinueButton
					onClick={() => {
						if (!ready) return;
						if (blankCount === 0 || insufficientTray) {
							onDone(true);
							return;
						}
						const correct = fullText.trim() === expected.trim();
						setChecked(correct);
						timerRef.current = setTimeout(
							() => {
								timerRef.current = null;
								onDone(correct);
							},
							correct ? 600 : 1400,
						);
					}}
				>
					{blankCount === 0 || insufficientTray
						? "Tiếp tục"
						: ready
							? "Kiểm tra"
							: "Điền hết chỗ trống"}
				</ContinueButton>
			) : (
				<p
					className={`mt-3 text-center text-sm font-semibold ${checked ? "text-emerald-600" : "text-rose-600"}`}
				>
					{checked ? "Chính xác!" : `Đáp án: ${expected}`}
				</p>
			)}
		</CardShell>
	);
}

export function BuildCard({ exercise, settings, onDone }: CardProps<BuildExercise>) {
	return (
		<AssembleCard
			segments={exercise.segments}
			tray={exercise.tray}
			translation={exercise.translation}
			audio={exercise.audio}
			video={exercise.video}
			thumb={exercise.thumb}
			settings={settings}
			title="Ghép câu"
			onDone={onDone}
		/>
	);
}

export function SpellCard({ exercise, settings, onDone }: CardProps<SpellExercise>) {
	return (
		<AssembleCard
			segments={exercise.segments}
			tray={exercise.letters}
			translation={exercise.translation}
			audio={exercise.audio}
			video={exercise.video}
			thumb={exercise.thumb}
			settings={settings}
			title="Điền chữ còn thiếu"
			onDone={onDone}
		/>
	);
}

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
