import { Check, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { QuizQuestion } from "../../lib/wordBank";

interface QuizSessionProps {
	questions: QuizQuestion[];
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

/** Trắc nghiệm nghĩa từ kiểu EWA: 4 đáp án, phản hồi đúng/sai tức thì. */
export function QuizSession({ questions, onFinish, onExit }: QuizSessionProps) {
	const [index, setIndex] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [correctCount, setCorrectCount] = useState(0);
	/** Hẹn giờ chuyển câu; phải dọn khi rời phiên để không setState sau unmount. */
	const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (advanceTimerRef.current !== null) {
				clearTimeout(advanceTimerRef.current);
			}
		};
	}, []);

	const current = questions[index];

	if (!current) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto mb-2 h-8 w-8 text-brand" />
				<p className="text-sm font-semibold text-slate-800">Kết thúc trắc nghiệm!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correctCount}/{questions.length} câu
				</p>
				<button
					type="button"
					onClick={() => onFinish(correctCount, questions.length)}
					className="mt-4 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng & đóng
				</button>
			</div>
		);
	}

	const answered = selected !== null;
	const activeQuestion: QuizQuestion = current;

	function choose(option: string) {
		if (answered) {
			return;
		}
		setSelected(option);
		const isCorrect = option === activeQuestion.correctTranslation;
		if (isCorrect) {
			setCorrectCount((value) => value + 1);
		}
		advanceTimerRef.current = setTimeout(() => {
			setSelected(null);
			setIndex((value) => value + 1);
		}, 900);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
				<span>
					Câu {index + 1}/{questions.length}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
				<div
					className="h-full rounded-full bg-brand transition-all"
					style={{ width: `${((index + 1) / questions.length) * 100}%` }}
				/>
			</div>

			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-xs font-medium tracking-wide text-slate-400 uppercase">
					Nghĩa của từ này là gì?
				</p>
				<p className="mt-2 text-3xl font-bold text-slate-900">{activeQuestion.word}</p>
				{activeQuestion.ipa && <p className="mt-1 text-sm text-slate-400">{activeQuestion.ipa}</p>}
			</div>

			<div className="mt-4 grid gap-2.5">
				{activeQuestion.options.map((option) => {
					const isCorrect = option === activeQuestion.correctTranslation;
					const isChosen = option === selected;
					let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
					if (answered && isCorrect) {
						style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
					} else if (answered && isChosen) {
						style = "bg-rose-50 text-rose-700 ring-rose-300";
					}
					return (
						<button
							key={option}
							type="button"
							disabled={answered}
							onClick={() => choose(option)}
							className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm font-medium ring-1 transition ${style}`}
						>
							<span>{option}</span>
							{answered && isCorrect && <Check className="h-4 w-4" />}
							{answered && isChosen && !isCorrect && <X className="h-4 w-4" />}
						</button>
					);
				})}
			</div>
		</div>
	);
}
