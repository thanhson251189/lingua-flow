import { Check, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
	BuildExercise,
	JudgeExercise,
	PickExercise,
	SpellExercise,
} from "../../../lib/courseCatalog";
import { shuffle } from "../../../lib/wordBank";
import { type CardProps, CardShell, ContinueButton, type VoiceSettings } from "./cardPrimitives";
import { AudioButton, LessonVideo } from "./MediaBlock";
import { RichText } from "./RichText";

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

/** Đọc hiểu Đúng/Sai theo đoạn văn (`judgeFromPassage`). */
export function JudgeCard({ exercise, settings, onDone }: CardProps<JudgeExercise>) {
	const [choice, setChoice] = useState<boolean | null>(null);
	const [expanded, setExpanded] = useState(exercise.passageContent.length <= 420);
	const answered = choice !== null;
	const isRight = choice === exercise.isCorrect;

	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
				Đúng hay sai theo bài đọc
			</p>
			{exercise.passageContent && (
				<div className="mt-3 rounded-2xl bg-slate-50 px-4 py-3">
					{exercise.passageTitle && (
						<p className="mb-1 text-xs font-bold text-slate-700">{exercise.passageTitle}</p>
					)}
					<p
						className={`whitespace-pre-line text-xs leading-relaxed text-slate-700 ${
							expanded ? "" : "line-clamp-5"
						}`}
					>
						{exercise.passageContent}
					</p>
					{exercise.passageContent.length > 420 && (
						<button
							type="button"
							onClick={() => setExpanded((value) => !value)}
							className="mt-1.5 text-[11px] font-semibold text-brand-strong hover:underline"
						>
							{expanded ? "Thu gọn đoạn đọc" : "Xem toàn bộ đoạn đọc"}
						</button>
					)}
				</div>
			)}

			<p className="mt-3 text-base font-bold text-slate-900">
				<RichText text={exercise.statement} />
			</p>
			{answered && exercise.translation && (
				<p className="mt-1 text-xs text-slate-600">{exercise.translation}</p>
			)}
			<div className="mt-2">
				<AudioButton src={exercise.audio} text={exercise.statement} settings={settings} />
			</div>

			<div className="mt-3 grid grid-cols-2 gap-2">
				{[
					{ value: true, label: "Đúng" },
					{ value: false, label: "Sai" },
				].map((option) => {
					const chosen = choice === option.value;
					const correct = option.value === exercise.isCorrect;
					let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
					if (answered && correct) {
						style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
					} else if (answered && chosen) {
						style = "bg-rose-50 text-rose-700 ring-rose-300";
					}
					return (
						<button
							key={String(option.value)}
							type="button"
							disabled={answered}
							onClick={() => setChoice(option.value)}
							className={`flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-sm font-bold ring-1 transition ${style}`}
						>
							{answered && correct && <Check className="h-4 w-4" />}
							{answered && chosen && !correct && <X className="h-4 w-4" />}
							{option.label}
						</button>
					);
				})}
			</div>

			{answered && (
				<>
					<p
						className={`mt-3 text-xs font-semibold ${
							isRight ? "text-emerald-700" : "text-rose-700"
						}`}
					>
						{isRight
							? "Chính xác!"
							: `Chưa đúng — đáp án là "${exercise.isCorrect ? "Đúng" : "Sai"}".`}
					</p>
					<ContinueButton onClick={() => onDone(isRight)}>Tiếp tục</ContinueButton>
				</>
			)}
		</CardShell>
	);
}
