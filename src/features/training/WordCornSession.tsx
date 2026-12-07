import { Timer, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
	const pool = bank.filter((entry) => entry.word.trim() && entry.translation.trim());
	// Khử trùng lặp cả từ lẫn nghĩa để trên bàn 9 bắp ngô không có 2 bắp cùng 1 nghĩa gây chấm oan.
	const seenWords = new Set<string>();
	const seenTranslations = new Set<string>();
	const picks: WordEntry[] = [];
	for (const entry of shuffle(pool)) {
		const wKey = entry.word.toLowerCase();
		const tKey = entry.translation.toLowerCase();
		if (seenWords.has(wKey) || seenTranslations.has(tKey)) continue;
		seenWords.add(wKey);
		seenTranslations.add(tKey);
		picks.push(entry);
		if (picks.length === GRID) break;
	}
	if (picks.length < GRID) return null;
	const target = picks[Math.floor(Math.random() * picks.length)];
	if (!target) return null;
	return {
		prompt: target.translation,
		answer: target.word,
		tiles: shuffle(picks.map((entry) => entry.word)),
	};
}

/** Word Corn: 9 bắp ngô từ vựng, nghe nghĩa tiếng Việt và nhặt đúng bắp trong 60 giây. */
export function WordCornSession({ bank, onFinish, onExit }: WordCornSessionProps) {
	const [seconds, setSeconds] = useState(SECONDS);
	const [round, setRound] = useState<Round | null>(() => buildRound(bank));
	const [combo, setCombo] = useState(0);
	const [points, setPoints] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [attempts, setAttempts] = useState(0);
	const [flash, setFlash] = useState<{ id: string; ok: boolean } | null>(null);
	const [finished, setFinished] = useState(false);
	const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (finished || !round) return;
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
	}, [finished, round]);

	useEffect(() => {
		return () => {
			if (flashTimerRef.current !== null) {
				clearTimeout(flashTimerRef.current);
			}
		};
	}, []);

	function clearFlashTimer() {
		if (flashTimerRef.current !== null) {
			clearTimeout(flashTimerRef.current);
			flashTimerRef.current = null;
		}
	}

	function nextRound() {
		setRound(buildRound(bank));
	}

	function pick(tile: string) {
		if (!round || finished || flash !== null) return;
		setAttempts((value) => value + 1);
		const ok = tile === round.answer;
		setFlash({ id: tile, ok });
		if (ok) {
			const nextCombo = combo + 1;
			setCorrect((value) => value + 1);
			setCombo(nextCombo);
			// Cộng dồn điểm thưởng combo khi đúng để đứt chuỗi không làm tụt ngược điểm đã kiếm.
			setPoints((value) => value + 10 + nextCombo * 2);
		} else {
			setCombo(0);
			setSeconds((value) => Math.max(1, value - 3));
		}
		clearFlashTimer();
		flashTimerRef.current = setTimeout(
			() => {
				flashTimerRef.current = null;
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
							clearFlashTimer();
							setFlash(null);
							setSeconds(SECONDS);
							setPoints(0);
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
				<p>Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.</p>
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
