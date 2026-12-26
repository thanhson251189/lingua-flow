import { Volume2, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { type GameDeck, pickGameDeckItems } from "../../lib/extras";
import { buildSorterRound, playGameWordAudio, stopGameWordAudio } from "../../lib/newGames";
import type { CefrLevel } from "../../types/models";

interface SorterSessionProps {
	deck: GameDeck;
	initialLevel: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];
const CARD_COUNT = 10;

/** Sorter: phân loại nhanh 10 thẻ từ vào đúng 1 trong 2 giỏ chủ đề. */
export function SorterSession({
	deck,
	initialLevel,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: SorterSessionProps) {
	const [level, setLevel] = useState<CefrLevel>(initialLevel);
	const items = useMemo(() => pickGameDeckItems(deck, level, { minCount: 24 }), [deck, level]);
	const [round, setRound] = useState(() => buildSorterRound(items, CARD_COUNT));
	const [index, setIndex] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [combo, setCombo] = useState(0);
	const [feedback, setFeedback] = useState<{ side: "left" | "right"; ok: boolean } | null>(null);
	const [finished, setFinished] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) clearTimeout(timerRef.current);
			stopGameWordAudio();
		};
	}, []);

	function restart(nextLevel: CefrLevel) {
		if (timerRef.current !== null) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		setLevel(nextLevel);
		const nextItems = pickGameDeckItems(deck, nextLevel, { minCount: 24 });
		setRound(buildSorterRound(nextItems, CARD_COUNT));
		setIndex(0);
		setCorrect(0);
		setCombo(0);
		setFeedback(null);
		setFinished(false);
	}

	const current = round?.queue[index];

	function sortInto(side: "left" | "right") {
		if (!round || !current || feedback !== null || finished) return;
		const ok = side === current.side;
		setFeedback({ side, ok });
		playGameWordAudio(current.item.audio, current.item.word, { voiceLang, voiceUri, speechRate });
		if (ok) {
			setCorrect((value) => value + 1);
			setCombo((value) => value + 1);
		} else {
			setCombo(0);
		}
		timerRef.current = setTimeout(() => {
			timerRef.current = null;
			setFeedback(null);
			if (index + 1 >= round.queue.length) {
				setFinished(true);
				return;
			}
			setIndex((value) => value + 1);
		}, 650);
	}

	if (finished && round) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-lg font-bold text-slate-900">Phân loại xong!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{round.queue.length} thẻ (cấp {level})
				</p>
				<div className="mt-4 flex gap-2">
					<button
						type="button"
						onClick={() => onFinish(correct, round.queue.length)}
						className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng
					</button>
					<button
						type="button"
						onClick={() => restart(level)}
						className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
					>
						Chơi lại
					</button>
				</div>
			</div>
		);
	}

	if (!round || !current) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Chưa đủ từ theo chủ đề để mở Sorter.</p>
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
			<div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
				<div className="flex items-center gap-1.5">
					<span className="font-bold text-slate-900">SORTER</span>
					<InfoTip
						label="Sorter"
						text="Mỗi thẻ từ thuộc một trong hai chủ đề bên dưới. Bấm đúng giỏ chủ đề để ghi điểm và giữ chuỗi combo."
					/>
				</div>
				<span className="inline-flex items-center gap-1 text-amber-600">
					<Zap className="h-3.5 w-3.5" /> ×{combo} · {index + 1}/{round.queue.length}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
				{LEVELS.map((lv) => (
					<button
						key={lv}
						type="button"
						onClick={() => restart(lv)}
						className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
							lv === level
								? "bg-slate-900 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200"
						}`}
					>
						{lv}
					</button>
				))}
			</div>

			<div className="rounded-3xl bg-white p-5 text-center shadow-xs ring-1 ring-slate-200/80">
				{current.item.image && (
					<img
						src={current.item.image}
						alt=""
						className="mx-auto mb-3 h-36 w-full max-w-[260px] rounded-2xl object-cover"
					/>
				)}
				<p className="text-2xl font-black text-slate-900">{current.item.word}</p>
				<button
					type="button"
					onClick={() =>
						playGameWordAudio(current.item.audio, current.item.word, {
							voiceLang,
							voiceUri,
							speechRate,
						})
					}
					className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
				>
					<Volume2 className="h-3.5 w-3.5" /> Nghe
				</button>
				{feedback && (
					<p
						className={`mt-2 text-xs font-semibold ${
							feedback.ok ? "text-emerald-700" : "text-rose-700"
						}`}
					>
						{feedback.ok ? "Đúng!" : "Sai giỏ!"} · {current.item.translation}
					</p>
				)}
			</div>

			<div className="mt-3 grid grid-cols-2 gap-3">
				{(["left", "right"] as const).map((side) => {
					const target = side === "left" ? round.left : round.right;
					const chosen = feedback?.side === side;
					let style =
						side === "left"
							? "bg-indigo-50 text-indigo-900 ring-indigo-200 hover:bg-indigo-100"
							: "bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100";
					if (chosen && feedback.ok) {
						style = "bg-emerald-100 text-emerald-900 ring-emerald-400";
					} else if (chosen && !feedback.ok) {
						style = "bg-rose-100 text-rose-900 ring-rose-400";
					}
					return (
						<button
							key={side}
							type="button"
							disabled={feedback !== null}
							onClick={() => sortInto(side)}
							className={`rounded-2xl px-4 py-5 text-center text-sm font-bold ring-1 transition ${style}`}
						>
							{target.label}
						</button>
					);
				})}
			</div>
		</div>
	);
}
