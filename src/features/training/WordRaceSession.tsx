import { Flame, Timer, Trophy } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildQuizQuestion, shuffle, type WordEntry } from "../../lib/wordBank";

interface WordRaceSessionProps {
	bank: WordEntry[];
	onFinish: (score: number) => void;
	onExit: () => void;
}

const DURATION_SECONDS = 60;

/**
 * Word Race kiểu EWA: 60 giây chọn nghĩa đúng nhanh nhất có thể.
 * Trả lời đúng liên tiếp tăng combo (hệ số điểm).
 */
export function WordRaceSession({ bank, onFinish, onExit }: WordRaceSessionProps) {
	const [timeLeft, setTimeLeft] = useState(DURATION_SECONDS);
	const [score, setScore] = useState(0);
	const [combo, setCombo] = useState(0);
	const [round, setRound] = useState(0);
	const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
	const [answered, setAnswered] = useState<string | null>(null);
	/** Điểm mới nhất để vòng đếm giờ đọc lúc hết giờ mà không cần score trong deps. */
	const scoreRef = useRef(0);
	const onFinishRef = useRef(onFinish);
	/** Hẹn giờ sang câu mới sau khi chọn đáp án; phải dọn khi rời phiên. */
	const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const finishedRef = useRef(false);
	scoreRef.current = score;
	onFinishRef.current = onFinish;

	useEffect(() => {
		return () => {
			if (advanceTimerRef.current !== null) {
				clearTimeout(advanceTimerRef.current);
			}
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: round cố ý dùng để sang câu hỏi mới
	const question = useMemo(() => buildQuizQuestion(bank), [bank, round]);
	const options = useMemo(() => shuffle(question?.options ?? []), [question]);

	// Chỉ phụ thuộc timeLeft. Nếu để score/onFinish trong deps thì mỗi lần trả lời đúng
	// setTimeout bị dựng lại và cộng thêm thời gian, ván không còn đúng 60 giây.
	useEffect(() => {
		if (timeLeft <= 0) {
			if (!finishedRef.current) {
				finishedRef.current = true;
				onFinishRef.current(scoreRef.current);
			}
			return;
		}
		const timer = setTimeout(() => setTimeLeft((value) => value - 1), 1000);
		return () => clearTimeout(timer);
	}, [timeLeft]);

	const choose = useCallback(
		(option: string) => {
			if (!question || answered) {
				return;
			}
			setAnswered(option);
			const correct = option === question.correctTranslation;
			setFeedback(correct ? "correct" : "wrong");
			if (correct) {
				const nextCombo = combo + 1;
				setScore((value) => value + 1 + Math.floor(nextCombo / 3));
				setCombo(nextCombo);
			} else {
				setCombo(0);
			}
			advanceTimerRef.current = setTimeout(() => {
				setAnswered(null);
				setFeedback(null);
				setRound((value) => value + 1);
			}, 260);
		},
		[question, answered, combo],
	);

	if (!question) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200/80">
				<p className="text-sm text-slate-600">Chưa tải được bộ từ vựng.</p>
				<button
					type="button"
					onClick={onExit}
					className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
				>
					Quay lại
				</button>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span className="inline-flex items-center gap-1">
					<Timer className="h-4 w-4 text-brand" /> {timeLeft}s
				</span>
				<span className="inline-flex items-center gap-1">
					<Trophy className="h-4 w-4 text-amber-500" /> {score} điểm
				</span>
				<span className="inline-flex items-center gap-1">
					<Flame className="h-4 w-4 text-orange-500" /> combo x{1 + Math.floor(combo / 3)}
				</span>
			</div>

			<div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-200">
				<div
					className="h-full rounded-full bg-brand transition-all duration-1000"
					style={{ width: `${(timeLeft / DURATION_SECONDS) * 100}%` }}
				/>
			</div>

			<div
				className={`rounded-3xl p-6 text-center shadow-xs ring-1 transition ${
					feedback === "correct"
						? "bg-emerald-50 ring-emerald-300"
						: feedback === "wrong"
							? "bg-rose-50 ring-rose-300"
							: "bg-white ring-slate-200/80"
				}`}
			>
				<p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Nghĩa của</p>
				<p className="mt-1 text-3xl font-bold text-slate-900">{question.word}</p>
				{question.ipa && <p className="mt-1 text-sm text-slate-500">{question.ipa}</p>}
			</div>

			<div className="mt-4 grid gap-2.5">
				{options.map((option) => {
					const isCorrect = option === question.correctTranslation;
					const isChosen = option === answered;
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
							onClick={() => choose(option)}
							className={`rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
						>
							{option}
						</button>
					);
				})}
			</div>

			<button
				type="button"
				onClick={onExit}
				className="mx-auto mt-4 block text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				Thoát game
			</button>
		</div>
	);
}
