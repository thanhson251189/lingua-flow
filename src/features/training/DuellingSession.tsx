import { Bot, Check, Flame, Swords, User, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildQuizQuestion, type QuizQuestion, type WordEntry } from "../../lib/wordBank";

interface DuellingSessionProps {
	bank: WordEntry[];
	onFinish: (result: { win: boolean; tie: boolean; playerScore: number; botScore: number }) => void;
	onExit: () => void;
}

const TOTAL_ROUNDS = 8;
const BOT_CORRECT_CHANCE = 0.5;
const ROUND_KEYS = Array.from({ length: TOTAL_ROUNDS }, (_, index) => `round-${index + 1}`);

/**
 * Đấu từ vựng với "đối thủ máy": mỗi câu đúng được 1 điểm, bot trả lời theo xác suất,
 * ai nhiều điểm hơn sau 8 câu thì thắng. Không cần server hay người chơi thật.
 */
export function DuellingSession({ bank, onFinish, onExit }: DuellingSessionProps) {
	const [question, setQuestion] = useState<QuizQuestion | null>(() => buildQuizQuestion(bank));
	const [round, setRound] = useState(1);
	const [selected, setSelected] = useState<string | null>(null);
	const [playerScore, setPlayerScore] = useState(0);
	const [botScore, setBotScore] = useState(0);
	const [lastResult, setLastResult] = useState<"both" | "player" | "bot" | "none" | null>(null);
	const [finished, setFinished] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	const current = question;
	if (!current) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm text-slate-600">Chưa tải được bộ từ để đấu. Thử lại sau nhé.</p>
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

	function choose(option: string) {
		if (selected !== null) {
			return;
		}
		const isCorrect = option === current?.correctTranslation;
		setSelected(option);
		const playerGain = isCorrect ? 1 : 0;
		const botGain = Math.random() < BOT_CORRECT_CHANCE ? 1 : 0;
		const nextPlayer = playerScore + playerGain;
		const nextBot = botScore + botGain;
		setPlayerScore(nextPlayer);
		setBotScore(nextBot);
		setLastResult(
			playerGain > 0 && botGain > 0
				? "both"
				: playerGain > 0
					? "player"
					: botGain > 0
						? "bot"
						: "none",
		);

		timerRef.current = setTimeout(() => {
			if (round >= TOTAL_ROUNDS) {
				setFinished(true);
				return;
			}
			setRound((value) => value + 1);
			setQuestion(buildQuizQuestion(bank));
			setSelected(null);
			setLastResult(null);
		}, 1100);
	}

	if (finished) {
		const win = playerScore > botScore;
		const tie = playerScore === botScore;
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Swords className="mx-auto h-10 w-10 text-brand" />
				<p className="mt-2 text-lg font-bold text-slate-900">
					{tie ? "Hoà!" : win ? "Bạn thắng!" : "Bot thắng trận này"}
				</p>
				<p className="mt-1 text-sm text-slate-600">
					Bạn {playerScore} — {botScore} Bot
				</p>
				<p className="mt-1 text-xs text-slate-500">
					{win ? "Đúng nhiều hơn bot, nhận thưởng lớn hơn." : "Thử lại để đòi lại điểm."}
				</p>
				<button
					type="button"
					onClick={() => onFinish({ win, tie, playerScore, botScore })}
					className="mt-4 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng & quay lại
				</button>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
				<span className="inline-flex items-center gap-1 font-semibold">
					<Swords className="h-4 w-4" /> Vòng {round}/{TOTAL_ROUNDS}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="mb-4 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-center justify-between text-xs font-semibold">
					<span className="inline-flex items-center gap-1 text-brand-strong">
						<User className="h-4 w-4" /> Bạn {playerScore}
					</span>
					<span className="inline-flex items-center gap-1 text-rose-500">
						<Bot className="h-4 w-4" /> Bot {botScore}
					</span>
				</div>
				<div className="mt-2 space-y-1">
					<div className="flex gap-1">
						{ROUND_KEYS.map((roundKey, index) => (
							<div
								key={`p-${roundKey}`}
								className={`h-2 flex-1 rounded-full ${
									index < playerScore ? "bg-brand" : "bg-slate-100"
								}`}
							/>
						))}
					</div>
					<div className="flex gap-1">
						{ROUND_KEYS.map((roundKey, index) => (
							<div
								key={`b-${roundKey}`}
								className={`h-2 flex-1 rounded-full ${
									index < botScore ? "bg-rose-400" : "bg-slate-100"
								}`}
							/>
						))}
					</div>
				</div>
				<div className="mt-2 text-[11px] text-slate-500">
					{lastResult === "both"
						? "Cả bạn và Bot đều ghi điểm ở vòng này!"
						: lastResult === "player"
							? "Bạn ghi điểm, Bot trả lời sai!"
							: lastResult === "bot"
								? "Bot ghi điểm, cố lên!"
								: lastResult === "none"
									? "Cả hai cùng chưa ghi điểm vòng này."
									: "Chọn nghĩa đúng để ghi điểm."}
				</div>
			</div>

			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
					Nghĩa của từ này?
				</p>
				<p className="mt-2 text-3xl font-bold text-slate-900">{current.word}</p>
				{current.ipa && <p className="mt-1 text-sm text-slate-500">{current.ipa}</p>}
			</div>

			<div className="mt-4 grid gap-2.5">
				{current.options.map((option) => {
					const isCorrect = option === current.correctTranslation;
					const isChosen = option === selected;
					let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
					if (selected !== null && isCorrect) {
						style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
					} else if (selected !== null && isChosen) {
						style = "bg-rose-50 text-rose-700 ring-rose-300";
					}
					return (
						<button
							key={option}
							type="button"
							disabled={selected !== null}
							onClick={() => choose(option)}
							className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm font-medium ring-1 transition ${style}`}
						>
							<span>{option}</span>
							{selected !== null && isCorrect && <Check className="h-4 w-4" />}
							{selected !== null && isChosen && !isCorrect && <X className="h-4 w-4" />}
						</button>
					);
				})}
			</div>

			<p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
				<Flame className="h-3.5 w-3.5 text-orange-400" /> Bot trả lời đúng khoảng 50% số câu.
			</p>
		</div>
	);
}
