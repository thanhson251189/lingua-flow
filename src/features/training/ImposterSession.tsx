import { Check, Volume2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { type GameDeck, pickGameDeckItems } from "../../lib/extras";
import {
	buildImposterRound,
	gameCategoryLabel,
	playGameWordAudio,
	stopGameWordAudio,
} from "../../lib/newGames";
import type { CefrLevel } from "../../types/models";

interface ImposterSessionProps {
	deck: GameDeck;
	initialLevel: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];
const TOTAL_ROUNDS = 10;

/** Imposter: 4 thẻ từ (3 thẻ cùng chủ đề + 1 thẻ lạc chủ đề) — tìm kẻ mạo danh. */
export function ImposterSession({
	deck,
	initialLevel,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: ImposterSessionProps) {
	const [level, setLevel] = useState<CefrLevel>(initialLevel);
	const items = useMemo(() => pickGameDeckItems(deck, level, { minCount: 24 }), [deck, level]);
	const [roundIndex, setRoundIndex] = useState(0);
	const [round, setRound] = useState(() => buildImposterRound(items));
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [correct, setCorrect] = useState(0);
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
		setRoundIndex(0);
		setCorrect(0);
		setSelectedId(null);
		setFinished(false);
		setRound(buildImposterRound(nextItems));
	}

	function choose(cardId: string, audio: string | null, word: string) {
		if (!round || selectedId !== null || finished) return;
		playGameWordAudio(audio, word, { voiceLang, voiceUri, speechRate });
		const ok = cardId === round.intruderId;
		setSelectedId(cardId);
		if (ok) setCorrect((value) => value + 1);
		timerRef.current = setTimeout(() => {
			timerRef.current = null;
			if (roundIndex + 1 >= TOTAL_ROUNDS) {
				setFinished(true);
				return;
			}
			setRoundIndex((value) => value + 1);
			setSelectedId(null);
			setRound(buildImposterRound(items));
		}, 1200);
	}

	if (finished) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-lg font-bold text-slate-900">Hoàn thành Imposter!</p>
				<p className="mt-1 text-sm text-slate-600">
					Tìm đúng {correct}/{TOTAL_ROUNDS} từ lạc chủ đề (cấp {level})
				</p>
				<div className="mt-4 flex gap-2">
					<button
						type="button"
						onClick={() => onFinish(correct, TOTAL_ROUNDS)}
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

	if (!round) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Không đủ thẻ có chủ đề để chơi Imposter.</p>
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

	const answered = selectedId !== null;

	return (
		<div>
			<div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
				<div className="flex items-center gap-1.5">
					<span className="font-bold text-slate-900">IMPOSTER</span>
					<InfoTip
						label="Imposter"
						text="Trong 4 thẻ có 3 từ cùng một chủ đề và 1 từ khác chủ đề. Chạm vào từ lạc chủ đề."
					/>
				</div>
				<span>
					Vòng {roundIndex + 1}/{TOTAL_ROUNDS} · đúng {correct}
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

			<div className="rounded-3xl bg-white p-4 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm font-bold text-slate-900">Từ nào KHÔNG cùng chủ đề?</p>
				{answered && (
					<p className="mt-1 text-xs font-medium text-emerald-700">
						3 từ còn lại thuộc chủ đề “{round.mainCategoryLabel}”.
					</p>
				)}
			</div>

			<div className="mt-3 grid grid-cols-2 gap-2.5">
				{round.cards.map((card) => {
					const isIntruder = card.id === round.intruderId;
					const chosen = card.id === selectedId;
					let style = "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50";
					if (answered && isIntruder) {
						style = "bg-emerald-50 text-emerald-800 ring-emerald-400";
					} else if (answered && chosen && !isIntruder) {
						style = "bg-rose-50 text-rose-800 ring-rose-400";
					}
					return (
						<div key={card.id} className="relative">
							<button
								type="button"
								disabled={answered}
								onClick={() => choose(card.id, card.audio, card.word)}
								className={`flex w-full flex-col items-center rounded-2xl p-3 text-center ring-1 transition ${style}`}
							>
								{card.image && (
									<img
										src={card.image}
										alt=""
										className="mb-2 h-24 w-full rounded-xl object-cover"
									/>
								)}
								<span className="text-base font-bold">{card.word}</span>
								{answered && (
									<>
										<span className="mt-0.5 text-xs text-slate-600">{card.translation}</span>
										<span className="mt-1 rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-semibold">
											{gameCategoryLabel(card.category)}
										</span>
									</>
								)}
								{answered && isIntruder && <Check className="mt-1 h-4 w-4 text-emerald-600" />}
								{answered && chosen && !isIntruder && <X className="mt-1 h-4 w-4 text-rose-600" />}
							</button>
							<button
								type="button"
								aria-label={`Nghe phát âm ${card.word}`}
								onClick={() =>
									playGameWordAudio(card.audio, card.word, { voiceLang, voiceUri, speechRate })
								}
								className="absolute top-2 right-2 rounded-full bg-white/90 p-1.5 text-slate-700 shadow-xs hover:bg-white"
							>
								<Volume2 className="h-3.5 w-3.5" />
							</button>
						</div>
					);
				})}
			</div>
		</div>
	);
}
