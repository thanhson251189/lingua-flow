import { Timer, Volume2, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { type GameDeck, pickGameDeckItems } from "../../lib/extras";
import {
	buildBubblesRound,
	gameCategoryLabel,
	playGameWordAudio,
	stopGameWordAudio,
} from "../../lib/newGames";
import type { CefrLevel } from "../../types/models";

interface BubblesSessionProps {
	deck: GameDeck;
	initialLevel: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];
const SECONDS = 60;

/** Bubbles: chọn đúng bong bóng tiếng Anh theo nghĩa tiếng Việt hoặc âm thanh trong 60 giây. */
export function BubblesSession({
	deck,
	initialLevel,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: BubblesSessionProps) {
	const [level, setLevel] = useState<CefrLevel>(initialLevel);
	const [category, setCategory] = useState<string | null>(null);
	const items = useMemo(
		() => pickGameDeckItems(deck, level, { category, minCount: 12 }),
		[deck, level, category],
	);
	const [round, setRound] = useState(() => buildBubblesRound(items, 6));
	const [seconds, setSeconds] = useState(SECONDS);
	const [combo, setCombo] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [attempts, setAttempts] = useState(0);
	const [flash, setFlash] = useState<{ id: string; ok: boolean } | null>(null);
	const [finished, setFinished] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const hasRound = round !== null;

	useEffect(() => {
		if (finished || !hasRound) return;
		const interval = window.setInterval(() => {
			setSeconds((value) => {
				if (value <= 1) {
					window.clearInterval(interval);
					setFinished(true);
					return 0;
				}
				return value - 1;
			});
		}, 1000);
		return () => window.clearInterval(interval);
	}, [finished, hasRound]);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) clearTimeout(timerRef.current);
			stopGameWordAudio();
		};
	}, []);

	function restart(nextLevel: CefrLevel, nextCategory: string | null) {
		if (timerRef.current !== null) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		setLevel(nextLevel);
		setCategory(nextCategory);
		const nextItems = pickGameDeckItems(deck, nextLevel, { category: nextCategory, minCount: 12 });
		setRound(buildBubblesRound(nextItems, 6));
		setSeconds(SECONDS);
		setCombo(0);
		setCorrect(0);
		setAttempts(0);
		setFlash(null);
		setFinished(false);
	}

	function pop(bubbleId: string, audio: string | null, word: string) {
		if (!round || finished || flash !== null) return;
		setAttempts((value) => value + 1);
		const ok = bubbleId === round.target.id;
		setFlash({ id: bubbleId, ok });
		playGameWordAudio(audio, word, { voiceLang, voiceUri, speechRate });
		if (ok) {
			setCorrect((value) => value + 1);
			setCombo((value) => value + 1);
		} else {
			setCombo(0);
		}
		timerRef.current = setTimeout(() => {
			timerRef.current = null;
			setFlash(null);
			if (ok) setRound(buildBubblesRound(items, 6));
		}, 450);
	}

	if (finished) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-lg font-bold text-slate-900">Hết giờ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Bắn trúng {correct} bong bóng / {attempts} lượt chạm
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
						onClick={() => restart(level, category)}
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
				<p>Không đủ từ vựng để mở Bubbles.</p>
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
					<span className="font-bold text-slate-900">BUBBLES</span>
					<InfoTip
						label="Bubbles"
						text="Xem nghĩa tiếng Việt (hoặc bấm Nghe) rồi chạm đúng bong bóng tiếng Anh trong 60 giây. Có thể lọc theo cấp và chủ đề."
					/>
				</div>
				<span className="inline-flex items-center gap-1">
					<Timer className="h-4 w-4 text-sky-600" /> {seconds}s ·{" "}
					<Zap className="h-3.5 w-3.5 text-amber-500" /> ×{combo}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
				{LEVELS.map((lv) => (
					<button
						key={lv}
						type="button"
						onClick={() => restart(lv, category)}
						className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
							lv === level
								? "bg-sky-600 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200"
						}`}
					>
						{lv}
					</button>
				))}
			</div>

			{deck.categories.length > 0 && (
				<div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
					<button
						type="button"
						onClick={() => restart(level, null)}
						className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
							category === null
								? "bg-slate-900 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200"
						}`}
					>
						Mọi chủ đề
					</button>
					{deck.categories.map((cat) => (
						<button
							key={cat}
							type="button"
							onClick={() => restart(level, cat)}
							className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
								category === cat
									? "bg-slate-900 text-white"
									: "bg-white text-slate-600 ring-1 ring-slate-200"
							}`}
						>
							{gameCategoryLabel(cat)}
						</button>
					))}
				</div>
			)}

			<div className="rounded-3xl bg-gradient-to-br from-sky-50 to-cyan-50 p-4 text-center ring-1 ring-sky-200">
				<p className="text-[11px] font-semibold tracking-wide text-sky-700 uppercase">
					Chạm bong bóng có nghĩa
				</p>
				<p className="mt-1 text-xl font-black text-slate-900">{round.target.translation}</p>
				<button
					type="button"
					onClick={() =>
						playGameWordAudio(round.target.audio, round.target.word, {
							voiceLang,
							voiceUri,
							speechRate,
						})
					}
					className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200"
				>
					<Volume2 className="h-3.5 w-3.5" /> Nghe gợi ý
				</button>
			</div>

			<div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
				{round.bubbles.map((bubble) => {
					const isFlashed = flash?.id === bubble.id;
					const style = isFlashed
						? flash.ok
							? "scale-95 bg-emerald-100 text-emerald-800 ring-emerald-400"
							: "bg-rose-100 text-rose-800 ring-rose-400"
						: "bg-white text-sky-900 ring-sky-200 hover:-translate-y-0.5 hover:bg-sky-50";
					return (
						<button
							key={bubble.id}
							type="button"
							onClick={() => pop(bubble.id, bubble.audio, bubble.word)}
							className={`flex h-24 items-center justify-center rounded-full px-3 text-center text-sm font-bold shadow-sm ring-2 transition ${style}`}
						>
							{bubble.word}
						</button>
					);
				})}
			</div>
		</div>
	);
}
