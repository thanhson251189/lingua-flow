import { Volume2, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { type GameDeck, pickGameDeckItems } from "../../lib/extras";
import { buildRhythmRound, playGameWordAudio, stopGameWordAudio } from "../../lib/newGames";
import type { CefrLevel } from "../../types/models";

interface RhythmWordsSessionProps {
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

/** Thời gian mỗi nhịp giảm dần theo chuỗi combo (tối đa 6s → tối thiểu 3.5s). */
function beatMsForCombo(combo: number): number {
	return Math.max(3500, 6000 - combo * 400);
}

/** Rhythm Words: chọn nghĩa nhanh theo thanh nhịp đếm ngược tăng tốc khi giữ combo. */
export function RhythmWordsSession({
	deck,
	initialLevel,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: RhythmWordsSessionProps) {
	const [level, setLevel] = useState<CefrLevel>(initialLevel);
	const items = useMemo(() => pickGameDeckItems(deck, level, { minCount: 20 }), [deck, level]);
	const [questions, setQuestions] = useState(() => buildRhythmRound(items, TOTAL_ROUNDS));
	const [index, setIndex] = useState(0);
	const [combo, setCombo] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [remainingPct, setRemainingPct] = useState(100);
	const [finished, setFinished] = useState(false);
	const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const question = questions[index];

	useEffect(() => {
		return () => {
			if (advanceTimerRef.current !== null) clearTimeout(advanceTimerRef.current);
			stopGameWordAudio();
		};
	}, []);

	// Tự phát âm từ mới mỗi vòng (nếu trình duyệt chặn autoplay thì người học vẫn bấm nút Nghe được).
	useEffect(() => {
		if (!question || finished) return;
		playGameWordAudio(
			question.item.audio,
			question.item.word,
			{ voiceLang, voiceUri, speechRate },
			false,
		);
	}, [question, finished, voiceLang, voiceUri, speechRate]);

	useEffect(() => {
		if (!question || finished || selected !== null) return;
		const duration = beatMsForCombo(combo);
		const startedAt = Date.now();
		setRemainingPct(100);
		const interval = window.setInterval(() => {
			const elapsed = Date.now() - startedAt;
			const pct = Math.max(0, Math.round(100 - (elapsed / duration) * 100));
			setRemainingPct(pct);
			if (elapsed >= duration) {
				window.clearInterval(interval);
				setSelected("__TIMEOUT__");
				setCombo(0);
				advanceTimerRef.current = setTimeout(() => {
					advanceTimerRef.current = null;
					setSelected(null);
					if (index + 1 >= questions.length) {
						setFinished(true);
					} else {
						setIndex((value) => value + 1);
					}
				}, 700);
			}
		}, 100);
		return () => window.clearInterval(interval);
	}, [question, finished, selected, combo, index, questions.length]);

	function restart(nextLevel: CefrLevel) {
		if (advanceTimerRef.current !== null) {
			clearTimeout(advanceTimerRef.current);
			advanceTimerRef.current = null;
		}
		setLevel(nextLevel);
		const nextItems = pickGameDeckItems(deck, nextLevel, { minCount: 20 });
		setQuestions(buildRhythmRound(nextItems, TOTAL_ROUNDS));
		setIndex(0);
		setCombo(0);
		setCorrect(0);
		setSelected(null);
		setRemainingPct(100);
		setFinished(false);
	}

	function answer(option: string) {
		if (!question || selected !== null || finished) return;
		const ok = option === question.answer;
		setSelected(option);
		if (ok) {
			setCorrect((value) => value + 1);
			setCombo((value) => value + 1);
		} else {
			setCombo(0);
		}
		advanceTimerRef.current = setTimeout(() => {
			advanceTimerRef.current = null;
			setSelected(null);
			if (index + 1 >= questions.length) {
				setFinished(true);
			} else {
				setIndex((value) => value + 1);
			}
		}, 650);
	}

	if (finished) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-lg font-bold text-slate-900">Xong 10 nhịp!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{questions.length} từ (cấp {level})
				</p>
				<div className="mt-4 flex gap-2">
					<button
						type="button"
						onClick={() => onFinish(correct, Math.max(1, questions.length))}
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

	if (!question) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Không đủ từ vựng để mở Rhythm Words.</p>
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
					<span className="font-bold text-slate-900">RHYTHM</span>
					<InfoTip
						label="Rhythm Words"
						text="Chọn nghĩa tiếng Việt trước khi thanh thời gian hết. Chuỗi đúng càng dài, nhịp càng nhanh."
					/>
				</div>
				<span className="inline-flex items-center gap-1 text-fuchsia-600">
					<Zap className="h-3.5 w-3.5" /> ×{combo} · {index + 1}/{questions.length}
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
								? "bg-fuchsia-600 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200"
						}`}
					>
						{lv}
					</button>
				))}
			</div>

			<div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
				<div
					className={`h-full rounded-full transition-all duration-100 ${
						remainingPct < 30 ? "bg-rose-500" : "bg-fuchsia-500"
					}`}
					style={{ width: `${remainingPct}%` }}
				/>
			</div>

			<div className="rounded-3xl bg-white p-5 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-3xl font-black text-slate-900">{question.item.word}</p>
				<button
					type="button"
					onClick={() =>
						playGameWordAudio(question.item.audio, question.item.word, {
							voiceLang,
							voiceUri,
							speechRate,
						})
					}
					className="mt-2 inline-flex items-center gap-1 rounded-full bg-fuchsia-50 px-3 py-1 text-xs font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200"
				>
					<Volume2 className="h-3.5 w-3.5" /> Nghe lại
				</button>
			</div>

			<div className="mt-3 grid gap-2">
				{question.options.map((option) => {
					const chosen = selected === option;
					const isAnswer = option === question.answer;
					let style = "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50";
					if (selected !== null && isAnswer) {
						style = "bg-emerald-50 text-emerald-800 ring-emerald-400";
					} else if (selected !== null && chosen && !isAnswer) {
						style = "bg-rose-50 text-rose-800 ring-rose-400";
					}
					return (
						<button
							key={option}
							type="button"
							disabled={selected !== null}
							onClick={() => answer(option)}
							className={`rounded-2xl px-4 py-3.5 text-center text-sm font-semibold ring-1 transition ${style}`}
						>
							{option}
						</button>
					);
				})}
			</div>
		</div>
	);
}
