import { Timer, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface WordCornSessionProps {
	bank: WordEntry[];
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const SECONDS = 60;
const GRID = 9;

interface Round {
	prompt: string;
	answer: string;
	tiles: string[];
}

function buildRound(bank: WordEntry[]): Round | null {
	const pool = bank.filter((entry) => entry.word && entry.translation);
	if (pool.length < GRID) return null;
	const picks = shuffle(pool).slice(0, GRID);
	const target = picks[Math.floor(Math.random() * picks.length)];
	if (!target) return null;
	return {
		prompt: target.translation,
		answer: target.word,
		tiles: shuffle(picks.map((entry) => entry.word)).slice(0, GRID),
	};
}

/** Word Corn: 9 bắp ngô từ vựng, nghe nghĩa tiếng Việt và nhặt đúng bắp trong 60 giây. */
export function WordCornSession({ bank, onFinish, onExit }: WordCornSessionProps) {
	const [seconds, setSeconds] = useState(SECONDS);
	const [round, setRound] = useState<Round | null>(() => buildRound(bank));
	const [seed, setSeed] = useState(0);
	const [combo, setCombo] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [attempts, setAttempts] = useState(0);
	const [flash, setFlash] = useState<{ id: string; ok: boolean } | null>(null);
	const [finished, setFinished] = useState(false);
	const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (finished) return;
		const timer = window.setInterval(() => {
			setSeconds((value) => {
				if (value <= 1) {
					window.clearInterval(timer);
					setFinished(true);
					return 0;
				}
				return value - 1;
			});
		}, 1000);
		return () => window.clearInterval(timer);
	}, [finished]);

	useEffect(() => {
		return () => {
			if (flashTimerRef.current !== null) {
				clearTimeout(flashTimerRef.current);
			}
		};
	}, []);

	const points = useMemo(() => correct * 10 + combo * 2, [correct, combo]);

	function nextRound() {
		const nextSeed = seed + 1;
		setSeed(nextSeed);
		setRound(buildRound(bank));
	}

	function pick(tile: string) {
		if (!round || finished || flash !== null) return;
		setAttempts((value) => value + 1);
		const ok = tile === round.answer;
		setFlash({ id: tile, ok });
		if (ok) {
			setCorrect((value) => value + 1);
			setCombo((value) => value + 1);
		} else {
			setCombo(0);
			setSeconds((value) => Math.max(1, value - 3));
		}
		flashTimerRef.current = setTimeout(
			() => {
				setFlash(null);
				if (ok) {
					nextRound();
				}
			},
			ok ? 400 : 650,
		);
	}

	if (finished) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Zap className="mx-auto h-9 w-9 text-amber-500" />
				<p className="mt-2 text-base font-bold text-slate-900">Hết giờ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct} từ · {points} điểm
				</p>
				<div className="mt-4 flex gap-2">
					<button
						type="button"
						onClick={() => onFinish(correct, Math.max(1, attempts))}
						className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng
					</button>
					<button
						type="button"
						onClick={() => {
							setSeconds(SECONDS);
							setCorrect(0);
							setCombo(0);
							setAttempts(0);
							setFinished(false);
							nextRound();
						}}
						className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
					>
						Chơi lại
					</button>
				</div>
			</div>
		);
	}

	if (!round) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span className="inline-flex items-center gap-1">
					<Timer className="h-4 w-4 text-brand" /> {seconds}s
				</span>
				<span className="inline-flex items-center gap-1 text-amber-600">
					<Zap className="h-3.5 w-3.5" /> combo ×{combo}
				</span>
				<span>{points} điểm</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="rounded-3xl bg-white p-4 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
					Từ nào có nghĩa
				</p>
				<p className="mt-1 text-lg font-bold text-slate-900">{round.prompt}</p>
			</div>

			<div className="mt-3 grid grid-cols-3 gap-2">
				{round.tiles.map((tile) => {
					const state = flash?.id === tile ? (flash.ok ? "ok" : "bad") : "idle";
					return (
						<button
							key={tile}
							type="button"
							onClick={() => pick(tile)}
							className={`flex h-20 items-center justify-center rounded-2xl px-2 text-center text-sm font-semibold ring-1 transition ${
								state === "ok"
									? "bg-emerald-50 text-emerald-700 ring-emerald-300"
									: state === "bad"
										? "bg-rose-50 text-rose-700 ring-rose-300"
										: "bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100"
							}`}
						>
							{tile}
						</button>
					);
				})}
			</div>
		</div>
	);
}
