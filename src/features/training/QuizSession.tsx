import { Check, Lightbulb, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { QuizQuestion } from "../../lib/wordBank";

interface QuizSessionProps {
	questions: QuizQuestion[];
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
	/** Số lượt gợi ý còn lại; >0 thì hiện nút loại 2 đáp án sai. */
	hintTokens?: number;
	/** Gọi khi người dùng dùng một lượt gợi ý (App trừ kho đồ). */
	onUseHint?: () => void;
}

/** Trắc nghiệm nghĩa từ kiểu EWA: 4 đáp án, phản hồi đúng/sai tức thì. */
export function QuizSession({
	questions,
	onFinish,
	onExit,
	hintTokens = 0,
	onUseHint,
}: QuizSessionProps) {
	const [index, setIndex] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [correctCount, setCorrectCount] = useState(0);
	const [hiddenOptions, setHiddenOptions] = useState<string[]>([]);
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
	const wrongOptions = activeQuestion.options.filter(
		(option) => option !== activeQuestion.correctTranslation && !hiddenOptions.includes(option),
	);
	const canUseHint = !answered && hintTokens > 0 && wrongOptions.length >= 2;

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
			setHiddenOptions([]);
			setIndex((value) => value + 1);
		}, 900);
	}

	function applyHint() {
		if (!canUseHint || !onUseHint) {
			return;
		}
		const toHide = wrongOptions.slice(0, 2);
		setHiddenOptions((value) => [...value, ...toHide]);
		onUseHint();
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
				<span>
					Câu {index + 1}/{questions.length}
				</span>
				<div className="flex items-center gap-2">
					{hintTokens > 0 && onUseHint && (
						<button
							type="button"
							disabled={!canUseHint}
							onClick={applyHint}
							className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 font-medium text-amber-700 hover:bg-amber-100 disabled:opacity-40"
						>
							<Lightbulb className="h-3.5 w-3.5" /> Gợi ý ({hintTokens})
						</button>
					)}
					<button
						type="button"
						onClick={onExit}
						className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
					>
						Thoát
					</button>
				</div>
			</div>

			<div
				role="progressbar"
				aria-label="Tiến độ trắc nghiệm"
				aria-valuemin={1}
				aria-valuemax={questions.length}
				aria-valuenow={index + 1}
				className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
			>
				<div
					className="h-full rounded-full bg-brand transition-all"
					style={{ width: `${((index + 1) / questions.length) * 100}%` }}
				/>
			</div>

			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
					Nghĩa của từ này là gì?
				</p>
				<p className="mt-2 text-3xl font-bold text-slate-900">{activeQuestion.word}</p>
				{activeQuestion.ipa && <p className="mt-1 text-sm text-slate-500">{activeQuestion.ipa}</p>}
			</div>

			<div className="mt-4 grid gap-2.5">
				{activeQuestion.options.map((option) => {
					const isCorrect = option === activeQuestion.correctTranslation;
					const isChosen = option === selected;
					const hidden = hiddenOptions.includes(option);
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
							disabled={answered || hidden}
							onClick={() => choose(option)}
							className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm font-medium ring-1 transition ${
								hidden ? "bg-slate-50 text-slate-300 ring-slate-100 line-through" : style
							}`}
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
