import { Repeat } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface MementoSessionProps {
	bank: WordEntry[];
	onFinish: (moves: number) => void;
	onExit: () => void;
}

const PAIRS_PER_BOARD = 4;

interface Card {
	id: string;
	pairId: string;
	text: string;
	kind: "word" | "definition";
}

/**
 * Memento (ghép cặp) kiểu EWA: lật 2 thẻ, ghép từ với đúng nghĩa.
 * Tối ưu theo số lượt mở thẻ.
 */
export function MementoSession({ bank, onFinish, onExit }: MementoSessionProps) {
	const [boardSeed, setBoardSeed] = useState(0);
	const [flipped, setFlipped] = useState<string[]>([]);
	const [matched, setMatched] = useState<Set<string>>(new Set());
	const [moves, setMoves] = useState(0);
	const [locked, setLocked] = useState(false);
	/** Hẹn giờ úp lại hai thẻ sai; phải dọn khi rời phiên. */
	const flipBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (flipBackTimerRef.current !== null) {
				clearTimeout(flipBackTimerRef.current);
			}
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: boardSeed cố ý dùng để xáo lại bàn khi chơi lại
	const cards = useMemo(() => {
		const picks = shuffle(bank).slice(0, PAIRS_PER_BOARD);
		const list: Card[] = [];
		picks.forEach((entry, index) => {
			const pairId = `${index}-${entry.word}`;
			list.push({ id: `${pairId}-word`, pairId, text: entry.word, kind: "word" });
			list.push({ id: `${pairId}-def`, pairId, text: entry.translation, kind: "definition" });
		});
		return shuffle(list);
	}, [bank, boardSeed]);

	const done = matched.size === cards.length;

	function flip(card: Card) {
		if (locked || flipped.includes(card.id) || matched.has(card.id)) {
			return;
		}
		const next = [...flipped, card.id];
		setFlipped(next);

		if (next.length === 2) {
			setMoves((value) => value + 1);
			const [firstId, secondId] = next;
			const first = cards.find((item) => item.id === firstId);
			const second = cards.find((item) => item.id === secondId);
			if (first && second && first.pairId === second.pairId) {
				setMatched((prev) => new Set([...prev, first.id, second.id]));
				setFlipped([]);
				return;
			}
			setLocked(true);
			flipBackTimerRef.current = setTimeout(() => {
				setFlipped([]);
				setLocked(false);
			}, 700);
		}
	}

	function resetBoard() {
		setBoardSeed((value) => value + 1);
		setFlipped([]);
		setMatched(new Set());
		setMoves(0);
		setLocked(false);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span className="inline-flex items-center gap-1">
					<Repeat className="h-4 w-4 text-brand" /> {moves} lượt
				</span>
				<span>
					Ghép {matched.size / 2}/{cards.length / 2} cặp
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
				{cards.map((card) => {
					const isOpen = flipped.includes(card.id) || matched.has(card.id);
					const isMatched = matched.has(card.id);
					return (
						<button
							key={card.id}
							type="button"
							onClick={() => flip(card)}
							className={`flex h-24 items-center justify-center rounded-2xl px-2 text-center text-xs font-semibold ring-1 transition sm:h-28 ${
								isMatched
									? "bg-emerald-50 text-emerald-700 ring-emerald-300"
									: isOpen
										? "bg-white text-slate-800 ring-brand"
										: "bg-brand text-transparent ring-brand hover:bg-brand-strong"
							}`}
						>
							{isOpen ? card.text : "?"}
						</button>
					);
				})}
			</div>

			{done && (
				<div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-center ring-1 ring-emerald-200">
					<p className="text-sm font-semibold text-emerald-800">
						Ghép xong {cards.length / 2} cặp sau {moves} lượt!
					</p>
					<div className="mt-3 flex gap-2">
						<button
							type="button"
							onClick={() => onFinish(moves)}
							className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600"
						>
							Nhận thưởng
						</button>
						<button
							type="button"
							onClick={resetBoard}
							className="flex-1 rounded-xl bg-white py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-300 hover:bg-emerald-50"
						>
							Chơi lại
						</button>
					</div>
				</div>
			)}
		</div>
	);
}
