import { Check, Volume2, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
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

function shuffle<T>(items: T[]): T[] {
	const copy = [...items];
	for (let index = copy.length - 1; index > 0; index -= 1) {
		const swap = Math.floor(Math.random() * (index + 1));
		const value = copy[index];
		const other = copy[swap];
		if (value !== undefined && other !== undefined) {
			copy[index] = other;
			copy[swap] = value;
		}
	}
	return copy;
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

/** Thẻ từ vựng: nghĩa, phiên âm, ví dụ — giống màn "học từ" của EWA. */
export function WordCard({ exercise, settings, onDone }: CardProps<WordCardExercise>) {
	return (
		<CardShell>
			<p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Từ mới</p>
			<div className="mt-3 space-y-3">
				{exercise.words.map((word) => (
					<div key={word.word} className="rounded-2xl bg-slate-50 px-4 py-3">
						<div className="flex items-center justify-between gap-2">
							<p className="text-lg font-bold text-slate-900">{word.word}</p>
							<AudioButton src={word.audio} text={word.word} settings={settings} label="" />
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
				))}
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
	const options = useMemo(() => shuffle([...new Set(exercise.options)]), [exercise.options]);
	const answered = selected !== null;
	const promptSide = exercise.prompt;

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
								window.setTimeout(() => onDone(option === exercise.answer), 700);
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
	const blankCount = segments.filter((segment) => segment.blank).length;
	const [filled, setFilled] = useState<string[]>(() => Array(blankCount).fill(""));
	const [checked, setChecked] = useState<boolean | null>(null);
	const shuffled = useMemo(() => shuffle(tray), [tray]);

	let blankCursor = 0;
	const fullText = segments
		.map((segment) => (segment.blank ? (filled[blankCursor++] ?? "") : segment.text))
		.join("");
	const expected = segments.map((segment) => segment.text).join("");

	function place(piece: string) {
		if (checked !== null) return;
		const next = [...filled];
		const index = next.indexOf("");
		if (index === -1) return;
		next[index] = piece;
		setFilled(next);
	}

	function remove(index: number) {
		if (checked !== null) return;
		const next = [...filled];
		next[index] = "";
		setFilled(next);
	}

	const ready = filled.every((value) => value !== "");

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
					return segments.map((segment) => {
						// Khoá theo vị trí ký tự trong câu: ổn định và không phụ thuộc chỉ số mảng.
						const key = `${offset}:${segment.text}`;
						offset += segment.text.length;
						if (!segment.blank) {
							return <span key={key}>{segment.text}</span>;
						}
						const current = blankIndex;
						blankIndex += 1;
						const value = filled[current] ?? "";
						const correct = checked !== null && value === segment.text;
						return (
							<button
								key={key}
								type="button"
								onClick={() => remove(current)}
								className={`mx-0.5 inline-flex min-w-14 justify-center rounded-lg px-2 py-0.5 font-semibold ${
									checked === null
										? value
											? "bg-brand-soft text-brand-strong"
											: "bg-white ring-1 ring-dashed ring-slate-300"
										: correct
											? "bg-emerald-100 text-emerald-700"
											: "bg-rose-100 text-rose-700"
								}`}
							>
								{value || "…"}
							</button>
						);
					});
				})()}
			</div>

			{checked === null && (
				<div className="mt-3 flex flex-wrap gap-2">
					{shuffled.map((piece, index) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: khay có thể có mảnh trùng nhau
							key={`${piece}-${index}`}
							type="button"
							onClick={() => place(piece)}
							className="rounded-xl bg-white px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
						>
							{piece}
						</button>
					))}
				</div>
			)}

			{audio && (
				<div className="mt-3">
					<AudioButton src={audio} text={fullText} settings={settings} label="Nghe câu" />
				</div>
			)}

			{checked === null ? (
				<ContinueButton
					onClick={() => {
						if (!ready) return;
						const correct = fullText.trim() === expected.trim();
						setChecked(correct);
						window.setTimeout(() => onDone(correct), correct ? 600 : 1400);
					}}
				>
					{ready ? "Kiểm tra" : "Điền hết chỗ trống"}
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

/** Luyện nói: nghe câu mẫu rồi tự nói lại. Không chấm bằng micro nên người dùng tự xác nhận. */
export function SpeakCard({ exercise, settings, onDone }: CardProps<SpeakExercise>) {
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
			<div className="mt-3 flex items-center gap-2">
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
			<ContinueButton onClick={() => onDone(true)}>Tôi đã nói xong</ContinueButton>
		</CardShell>
	);
}

/** Hội thoại ngắn: từng lượt chọn câu trả lời đúng. */
export function DialogCard({ exercise, settings, onDone }: CardProps<DialogExercise>) {
	const [lineIndex, setLineIndex] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [hadMistake, setHadMistake] = useState(false);
	const line = exercise.lines[lineIndex];
	const options = useMemo(() => (line ? shuffle([...new Set(line.options)]) : []), [line]);

	if (!line) {
		return null;
	}

	function choose(option: string) {
		if (!line || selected !== null) return;
		setSelected(option);
		const correct = option === line.answer;
		if (!correct) {
			setHadMistake(true);
		}
		window.setTimeout(() => {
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
