import { Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface PairfectSessionProps {
	bank: WordEntry[];
	onFinish: (matched: number, total: number) => void;
	onExit: () => void;
}

const PAIRS = 6;
const SECONDS = 60;

interface Card {
	id: string;
	pairId: string;
	text: string;
	kind: "word" | "meaning";
}

function buildCards(bank: WordEntry[], seed: number): Card[] {
	const seenWords = new Set<string>();
	const seenTranslations = new Set<string>();
	const picks: WordEntry[] = [];
	for (const entry of shuffle(bank.filter((item) => item.word.trim() && item.translation.trim()))) {
		const wKey = entry.word.toLowerCase();
		const tKey = entry.translation.toLowerCase();
		if (seenWords.has(wKey) || seenTranslations.has(tKey)) continue;
		seenWords.add(wKey);
		seenTranslations.add(tKey);
		picks.push(entry);
		if (picks.length === PAIRS) break;
	}
	const cards: Card[] = [];
	for (const [index, entry] of picks.entries()) {
		const pairId = `${seed}-${index}`;
		cards.push({ id: `${pairId}-w`, pairId, text: entry.word, kind: "word" });
		cards.push({ id: `${pairId}-m`, pairId, text: entry.translation, kind: "meaning" });
	}
	return shuffle(cards);
}

/** Pairfect: ghép cặp từ ↔ nghĩa nhanh nhất trong 60 giây, mỗi lần chơi một bộ thẻ mới. */
export function PairfectSession({ bank, onFinish, onExit }: PairfectSessionProps) {
	const [seed, setSeed] = useState(0);
	const [cards, setCards] = useState<Card[]>(() => buildCards(bank, 0));
	const [selected, setSelected] = useState<string | null>(null);
	const [matched, setMatched] = useState<Set<string>>(new Set());
	const [wrongPair, setWrongPair] = useState<string[]>([]);
	const [seconds, setSeconds] = useState(SECONDS);
	const [finished, setFinished] = useState(false);
	const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (finished || cards.length === 0) return;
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
	}, [finished, cards.length]);

	const clearWrongTimer = useCallback(() => {
		if (wrongTimerRef.current !== null) {
			clearTimeout(wrongTimerRef.current);
			wrongTimerRef.current = null;
		}
	}, []);

	useEffect(() => {
		return () => {
			clearWrongTimer();
		};
	}, [clearWrongTimer]);

	const totalPairs = cards.length / 2;
	const matchedPairs = matched.size / 2;

	function pick(card: Card) {
		if (finished || matched.has(card.id) || wrongPair.length > 0) return;
		if (!selected) {
			setSelected(card.id);
			return;
		}
		if (selected === card.id) {
			setSelected(null);
			return;
		}
		const first = cards.find((item) => item.id === selected);
		if (!first) {
			setSelected(card.id);
			return;
		}
		if (first.pairId === card.pairId) {
			const next = new Set([...matched, first.id, card.id]);
			setMatched(next);
			setSelected(null);
			if (next.size === cards.length) {
				setFinished(true);
			}
			return;
		}
		setWrongPair([first.id, card.id]);
		wrongTimerRef.current = setTimeout(() => {
			setWrongPair([]);
			setSelected(null);
		}, 500);
	}

	function restart() {
		clearWrongTimer();
		const nextSeed = seed + 1;
		setSeed(nextSeed);
		setCards(buildCards(bank, nextSeed));
		setMatched(new Set());
		setSelected(null);
		setWrongPair([]);
		setSeconds(SECONDS);
		setFinished(false);
	}

	if (cards.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Chưa có đủ từ vựng để chơi Pairfect.</p>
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

	if (finished) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Timer className="mx-auto h-9 w-9 text-brand" />
				<p className="mt-2 text-base font-bold text-slate-900">
					{matchedPairs === totalPairs ? "Ghép hết rồi!" : "Hết giờ!"}
				</p>
				<p className="mt-1 text-sm text-slate-600">
					{matchedPairs}/{totalPairs} cặp
				</p>
				<div className="mt-4 flex gap-2">
					<button
						type="button"
						onClick={() => onFinish(matchedPairs, totalPairs)}
						className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng
					</button>
					<button
						type="button"
						onClick={restart}
						className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
					>
						Chơi lại
					</button>
				</div>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span className="inline-flex items-center gap-1">
					<Timer className="h-4 w-4 text-brand" /> {seconds}s
				</span>
				<span>
					{matchedPairs}/{totalPairs} cặp
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
				{cards.map((card) => {
					const isMatched = matched.has(card.id);
					const isSelected = selected === card.id;
					const isWrong = wrongPair.includes(card.id);
					return (
						<button
							key={card.id}
							type="button"
							onClick={() => pick(card)}
							className={`flex h-24 items-center justify-center rounded-2xl px-2 text-center text-xs font-semibold ring-1 transition sm:h-28 ${
								isMatched
									? "bg-emerald-50 text-emerald-700 ring-emerald-300"
									: isWrong
										? "bg-rose-50 text-rose-700 ring-rose-300"
										: isSelected
											? "bg-brand-soft text-brand-strong ring-brand"
											: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{card.text}
						</button>
					);
				})}
			</div>
		</div>
	);
}
