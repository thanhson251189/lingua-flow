import { ArrowLeft, CheckCircle2, Sparkles, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import type { CourseExercise, CourseLessonContent } from "../../../lib/courseCatalog";
import type { SavedWord } from "../../../types/models";
import { BuildCard, JudgeCard, PickCard, SpellCard } from "./ChoiceExerciseCards";
import type { VoiceSettings } from "./cardPrimitives";
import { ExplainCard, PassageCard, WordCard } from "./InfoExerciseCards";
import { DialogCard, SpeakCard, WriteCard } from "./InteractiveExerciseCards";

export type { VoiceSettings };

interface LessonSessionProps {
	lesson: CourseLessonContent;
	settings: VoiceSettings;
	/** Điểm tối thiểu để qua bài (EWA trả về passScore, mặc định 60%). */
	passScore?: number;
	savedWords?: Set<string>;
	onSaveWord?: (word: SavedWord) => void;
	onRemoveWord?: (normalizedWord: string) => void;
	/** Trả về điểm 0–100 và danh sách chỉ số câu làm sai để App lưu tiến độ + ôn lỗi. */
	onFinish: (score: number, mistakes: number[]) => void;
	/** Ghi nhận câu sai cả khi trượt bài (< passScore) để vẫn có trong "Ôn câu sai". */
	onRecordMistakes?: (mistakes: number[]) => void;
	onExit: () => void;
	/** Tiêu đề bài (lấy từ danh mục khóa học để hiển thị khi bài chưa tải xong). */
	title: string;
}

const SCORED_KINDS = new Set(["pick", "build", "spell", "speak", "dialog", "judge", "write"]);

/**
 * Trình chơi một bài học EWA: đi lần lượt qua các exercise, chấm điểm theo số câu
 * làm đúng ngay lần đầu (thẻ giảng giải không tính vào điểm).
 */
export function LessonSession({
	lesson,
	settings,
	passScore = 60,
	savedWords,
	onSaveWord,
	onRemoveWord,
	onFinish,
	onRecordMistakes,
	onExit,
	title,
}: LessonSessionProps) {
	const exercises = lesson.exercises;
	const [index, setIndex] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [scoredTotal, setScoredTotal] = useState(0);
	const [finished, setFinished] = useState(false);
	/** Chỉ số các câu trả lời sai ngay lần đầu. */
	const [mistakes, setMistakes] = useState<number[]>([]);

	const current = exercises[index];
	const progressPercent = exercises.length === 0 ? 0 : Math.round((index / exercises.length) * 100);

	const score = useMemo(() => {
		if (scoredTotal === 0) return 100;
		return Math.round((correct / scoredTotal) * 100);
	}, [correct, scoredTotal]);

	function handleDone(isCorrect: boolean) {
		const kind = current?.kind;
		const counts = kind !== undefined && SCORED_KINDS.has(kind);
		let nextMistakes = mistakes;
		if (counts) {
			setScoredTotal((value) => value + 1);
			if (isCorrect) {
				setCorrect((value) => value + 1);
			} else {
				nextMistakes = [...mistakes, index];
				setMistakes(nextMistakes);
			}
		}

		if (index + 1 >= exercises.length) {
			if (nextMistakes.length > 0) {
				onRecordMistakes?.(nextMistakes);
			}
			setFinished(true);
			return;
		}
		setIndex((value) => value + 1);
	}

	if (exercises.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm text-slate-600">Bài học này chưa có nội dung tải được.</p>
				<button
					type="button"
					onClick={onExit}
					className="mt-4 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Quay lại
				</button>
			</div>
		);
	}

	if (finished) {
		const passed = score >= passScore;
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				{passed ? (
					<Trophy className="mx-auto h-10 w-10 text-amber-500" />
				) : (
					<Sparkles className="mx-auto h-10 w-10 text-slate-400" />
				)}
				<p className="mt-2 text-lg font-bold text-slate-900">
					{passed ? "Hoàn thành bài học!" : "Chưa đạt điểm qua bài"}
				</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{scoredTotal || 0} câu · điểm {score}% (cần {passScore}%)
				</p>
				{passed ? (
					<button
						type="button"
						onClick={() => onFinish(score, mistakes)}
						className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng & tiếp tục
					</button>
				) : (
					<>
						<button
							type="button"
							onClick={() => {
								setIndex(0);
								setCorrect(0);
								setScoredTotal(0);
								setFinished(false);
								setMistakes([]);
							}}
							className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
						>
							Làm lại bài
						</button>
						<button
							type="button"
							onClick={onExit}
							className="mt-2 w-full rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
						>
							Quay lại lộ trình
						</button>
					</>
				)}
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between gap-2">
				<button
					type="button"
					onClick={onExit}
					className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Lộ trình
				</button>
				<span className="text-xs text-slate-500">
					{index + 1}/{exercises.length}
				</span>
			</div>

			<div className="mb-3">
				<h2 className="text-base font-bold text-slate-900">{title}</h2>
				<div
					role="progressbar"
					aria-label="Tiến độ bài học"
					aria-valuemin={0}
					aria-valuemax={exercises.length}
					aria-valuenow={index}
					className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
				>
					<div
						className="h-full rounded-full bg-brand transition-all"
						style={{ width: `${progressPercent}%` }}
					/>
				</div>
			</div>

			{/* Key theo số thứ tự: hai câu cùng dạng (ví dụ 2 câu trắc nghiệm liền nhau) phải là
			    component mới, nếu không React giữ lại trạng thái "đã chọn" của câu trước. */}
			{current && (
				<ExerciseView
					key={`${index}-${current.kind}`}
					exercise={current}
					settings={settings}
					savedWords={savedWords}
					onSaveWord={onSaveWord}
					onRemoveWord={onRemoveWord}
					onDone={handleDone}
				/>
			)}

			{scoredTotal > 0 && (
				<p className="mt-3 flex items-center justify-center gap-1 text-xs text-slate-500">
					<CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
					Đúng ngay lần đầu {correct}/{scoredTotal}
				</p>
			)}
		</div>
	);
}

function ExerciseView({
	exercise,
	settings,
	savedWords,
	onSaveWord,
	onRemoveWord,
	onDone,
}: {
	exercise: CourseExercise;
	settings: VoiceSettings;
	savedWords?: Set<string>;
	onSaveWord?: (word: SavedWord) => void;
	onRemoveWord?: (normalizedWord: string) => void;
	onDone: (correct: boolean) => void;
}) {
	switch (exercise.kind) {
		case "explain":
			return <ExplainCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "word":
			return (
				<WordCard
					exercise={exercise}
					settings={settings}
					savedWords={savedWords}
					onSaveWord={onSaveWord}
					onRemoveWord={onRemoveWord}
					onDone={onDone}
				/>
			);
		case "passage":
			return <PassageCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "pick":
			return <PickCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "build":
			return <BuildCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "spell":
			return <SpellCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "speak":
			return <SpeakCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "dialog":
			return <DialogCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "judge":
			return <JudgeCard exercise={exercise} settings={settings} onDone={onDone} />;
		case "write":
			return <WriteCard exercise={exercise} settings={settings} onDone={onDone} />;
		default:
			return (
				<div className="rounded-3xl bg-white p-5 text-sm text-slate-600">
					Bài tập này chưa hỗ trợ.{" "}
					<button type="button" onClick={() => onDone(true)} className="font-semibold text-brand">
						Bỏ qua
					</button>
				</div>
			);
	}
}
