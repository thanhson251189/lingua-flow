import { RotateCw, Sparkles, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { speakText, stopSpeaking } from "../../lib/tts";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface SpinItSessionProps {
	bank: WordEntry[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

type Mode = "meaning" | "word" | "listen";

const SEGMENTS: Array<{ mode: Mode; label: string; color: string }> = [
	{ mode: "meaning", label: "Nghĩa", color: "#009FF5" },
	{ mode: "word", label: "Từ", color: "#A45CFF" },
	{ mode: "listen", label: "Nghe", color: "#F57200" },
	{ mode: "meaning", label: "Nghĩa", color: "#009FF5" },
];

const ROUNDS = 6;

interface Question {
	mode: Mode;
	prompt: string;
	answer: string;
	options: string[];
	word: string;
}

function buildQuestion(bank: WordEntry[], mode: Mode): Question | null {
	const pool = bank.filter((entry) => entry.word.trim() && entry.translation.trim());
	if (pool.length < 4) return null;
	const target = pool[Math.floor(Math.random() * pool.length)];
	if (!target) return null;

	const answer = mode === "word" ? target.word : target.translation;
	const seen = new Set<string>([answer.toLowerCase()]);
	const distractors: string[] = [];
	for (const entry of shuffle(pool.filter((item) => item.word !== target.word))) {
		const option = mode === "word" ? entry.word : entry.translation;
		const key = option.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		distractors.push(option);
		if (distractors.length === 3) break;
	}
	if (distractors.length < 3) return null;

	return {
		mode,
		prompt: mode === "word" ? target.translation : target.word,
		answer,
		options: shuffle([answer, ...distractors]),
		word: target.word,
	};
}

/** Spin It: quay vòng chọn kiểu câu hỏi (nghĩa / từ / nghe) rồi trả lời như EWA. */
export function SpinItSession({
	bank,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: SpinItSessionProps) {
	const [angle, setAngle] = useState(0);
	const [mode, setMode] = useState<Mode | null>(null);
	const [question, setQuestion] = useState<Question | null>(null);
	const [selected, setSelected] = useState<string | null>(null);
	const [round, setRound] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [done, setDone] = useState(false);
	const [spinning, setSpinning] = useState(false);
	const [spinError, setSpinError] = useState<string | null>(null);
	const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (spinTimerRef.current !== null) clearTimeout(spinTimerRef.current);
			if (nextTimerRef.current !== null) clearTimeout(nextTimerRef.current);
			void stopSpeaking();
		};
	}, []);

	const wheelStyle = useMemo(
		() => ({
			background: `conic-gradient(${SEGMENTS.map((segment, index) => {
				const start = (index / SEGMENTS.length) * 360;
				const end = ((index + 1) / SEGMENTS.length) * 360;
				return `${segment.color} ${start}deg ${end}deg`;
			}).join(", ")})`,
		}),
		[],
	);

	function spin() {
		if (spinning || done) return;
		setSpinning(true);
		setSpinError(null);
		const picked = Math.floor(Math.random() * SEGMENTS.length);
		// Tính góc tuyệt đối để mũi tên 0° luôn dừng đúng TÂM của ô `picked` (kể cả từ lượt 2 trở đi).
		const segmentSize = 360 / SEGMENTS.length;
		const desiredMod = (360 - (picked * segmentSize + segmentSize / 2) + 360) % 360;
		const currentMod = ((angle % 360) + 360) % 360;
		const delta = (desiredMod - currentMod + 360) % 360;
		const nextAngle = angle + 720 + delta;
		setAngle(nextAngle);
		setSelected(null);
		setQuestion(null);
		spinTimerRef.current = setTimeout(() => {
			spinTimerRef.current = null;
			const segment = SEGMENTS[picked];
			const nextMode = segment ? segment.mode : "meaning";
			setMode(nextMode);
			const built = buildQuestion(bank, nextMode);
			setSpinning(false);
			if (!built) {
				setSpinError("Bộ từ chưa đủ để tạo câu hỏi. Hãy quay lại và thử lại.");
				return;
			}
			setQuestion(built);
			if (nextMode === "listen") {
				void speakText({
					text: built.word,
					lang: voiceLang,
					rate: speechRate,
					voiceUri,
				}).catch((error: unknown) => console.warn("Không đọc được từ:", error));
			}
		}, 1700);
	}

	function choose(option: string) {
		if (!question || selected !== null) return;
		setSelected(option);
		const isCorrect = option === question.answer;
		if (isCorrect) setCorrect((value) => value + 1);
		nextTimerRef.current = setTimeout(() => {
			nextTimerRef.current = null;
			if (round + 1 >= ROUNDS) {
				setDone(true);
				return;
			}
			setRound((value) => value + 1);
			setQuestion(null);
			setMode(null);
			setSelected(null);
		}, 900);
	}

	if (done) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto h-9 w-9 text-accent" />
				<p className="mt-2 text-base font-bold text-slate-900">Hết lượt quay!</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{ROUNDS} câu
				</p>
				<button
					type="button"
					onClick={() => onFinish(correct, ROUNDS)}
					className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng
				</button>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>
					Lượt {round + 1}/{ROUNDS} · đúng {correct}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="flex flex-col items-center">
				<div className="relative h-44 w-44">
					<div
						className="absolute inset-0 rounded-full shadow-inner transition-transform duration-[1600ms] ease-out"
						style={{ transform: `rotate(${angle}deg)`, ...wheelStyle }}
					/>
					<div className="absolute inset-6 flex items-center justify-center rounded-full bg-white text-xs font-bold text-slate-600">
						{mode ? (mode === "meaning" ? "NGHĨA" : mode === "word" ? "TỪ" : "NGHE") : "QUAY"}
					</div>
					<div className="absolute -top-1 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 rounded-sm bg-slate-900" />
				</div>

				<button
					type="button"
					onClick={spin}
					disabled={question !== null || spinning}
					className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
				>
					<RotateCw className="h-4 w-4" /> Quay
				</button>
				{spinError && <p className="mt-2 text-xs text-rose-600">{spinError}</p>}
			</div>

			{question && (
				<div className="mt-4 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
					{question.mode === "listen" ? (
						<button
							type="button"
							onClick={() =>
								void speakText({
									text: question.word,
									lang: voiceLang,
									rate: speechRate,
									voiceUri,
								}).catch((error: unknown) => console.warn("Không đọc được từ:", error))
							}
							className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-strong"
						>
							<Volume2 className="h-4 w-4" /> Nghe lại
						</button>
					) : (
						<p className="text-lg font-bold text-slate-900">{question.prompt}</p>
					)}
					<div className="mt-3 grid gap-2">
						{question.options.map((option) => {
							const chosen = option === selected;
							const isCorrect = option === question.answer;
							let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
							if (selected !== null && isCorrect) {
								style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
							} else if (selected !== null && chosen) {
								style = "bg-rose-50 text-rose-700 ring-rose-300";
							}
							return (
								<button
									key={option}
									type="button"
									disabled={selected !== null}
									onClick={() => choose(option)}
									className={`rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
								>
									{option}
								</button>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);
}
