import { CalendarCheck, Flame, Sparkles, Timer, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { challengeReward, claimedToday } from "../../lib/challenge";
import { speakText, stopSpeaking } from "../../lib/tts";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface ChallengeSessionProps {
	bank: WordEntry[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const TOTAL = 10;
const PASS_RATIO = 0.7;

interface Question {
	prompt: string;
	answer: string;
	options: string[];
	listen: boolean;
}

function buildQuestions(bank: WordEntry[]): Question[] {
	const pool = bank.filter((entry) => entry.word.trim() && entry.translation.trim());
	if (pool.length < 4) return [];
	return shuffle(pool)
		.slice(0, TOTAL)
		.map((target, index): Question | null => {
			const listen = index % 3 === 2;
			const seen = new Set<string>([target.translation.toLowerCase()]);
			const distractors: string[] = [];
			for (const entry of shuffle(pool.filter((item) => item.word !== target.word))) {
				const key = entry.translation.toLowerCase();
				if (seen.has(key)) continue;
				seen.add(key);
				distractors.push(entry.translation);
				if (distractors.length === 3) break;
			}
			if (distractors.length < 3) return null;
			return {
				prompt: target.word,
				answer: target.translation,
				options: shuffle([target.translation, ...distractors]),
				listen,
			};
		})
		.filter((item): item is Question => item !== null);
}

/** Thách đấu hằng ngày: 10 câu trộn nghĩa/nghe, đạt 7 câu là nhận thưởng (một lần/ngày). */
export function ChallengeSession({
	bank,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onExit,
}: ChallengeSessionProps) {
	const [started, setStarted] = useState(false);
	const [index, setIndex] = useState(0);
	const [correct, setCorrect] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [done, setDone] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const alreadyClaimed = useMemo(() => claimedToday(TOTAL), []);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
			void stopSpeaking();
		};
	}, []);

	const questions = useMemo(() => buildQuestions(bank), [bank]);
	const question = questions[index];

	// Câu dạng nghe: tự phát âm ngay khi sang câu mới để người học không phải bấm thủ công.
	useEffect(() => {
		if (!started || done || !question?.listen) {
			return;
		}
		void speakText({
			text: question.prompt,
			lang: voiceLang,
			rate: speechRate,
			voiceUri,
		}).catch((error: unknown) => console.warn("Không đọc được từ:", error));
		return () => {
			void stopSpeaking();
		};
	}, [started, done, question, voiceLang, speechRate, voiceUri]);

	function handleExit() {
		void stopSpeaking();
		onExit();
	}

	function start() {
		setStarted(true);
		setIndex(0);
		setCorrect(0);
		setSelected(null);
		setDone(false);
	}

	function choose(option: string) {
		if (!question || selected !== null) return;
		setSelected(option);
		const ok = option === question.answer;
		if (ok) setCorrect((value) => value + 1);
		timerRef.current = setTimeout(
			() => {
				timerRef.current = null;
				setSelected(null);
				if (index + 1 >= questions.length) {
					setDone(true);
					return;
				}
				setIndex((value) => value + 1);
			},
			ok ? 600 : 1100,
		);
	}

	if (done) {
		const passed = correct / questions.length >= PASS_RATIO;
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<CalendarCheck className="mx-auto h-9 w-9 text-brand" />
				<p className="mt-2 text-base font-bold text-slate-900">
					{passed ? "Đạt thách đấu hôm nay!" : "Chưa đạt thách đấu"}
				</p>
				<p className="mt-1 text-sm text-slate-600">
					Đúng {correct}/{questions.length} câu {passed ? "" : "· cần 7 câu"}
				</p>
				<button
					type="button"
					onClick={() => onFinish(correct, questions.length)}
					className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					{passed ? "Nhận thưởng" : "Đóng"}
				</button>
			</div>
		);
	}

	if (!started) {
		return (
			<div className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-center gap-2">
					<Flame className="h-6 w-6 text-orange-500" />
					<div>
						<p className="text-base font-bold text-slate-900">Thách đấu hằng ngày</p>
						<p className="text-[11px] text-slate-500">
							10 câu trộn nghĩa và nghe · đạt 7 câu nhận thưởng
						</p>
					</div>
				</div>
				<div className="mt-3 rounded-2xl bg-slate-50 p-3 text-[11px] text-slate-600">
					<p className="flex items-center gap-1.5">
						<Timer className="h-3.5 w-3.5" /> Mỗi ngày một lượt tính thưởng (điểm cao nhất trong
						ngày).
					</p>
					<p className="mt-1 flex items-center gap-1.5">
						<Sparkles className="h-3.5 w-3.5" /> Thưởng: {challengeReward(TOTAL, TOTAL).xp} XP +{" "}
						{challengeReward(TOTAL, TOTAL).coins} coin khi đúng cả 10.
					</p>
					{alreadyClaimed && (
						<p className="mt-1 font-semibold text-emerald-700">
							Hôm nay bạn đã nhận thưởng — chơi thêm chỉ để luyện.
						</p>
					)}
				</div>
				<div className="mt-3 flex gap-2">
					<button
						type="button"
						onClick={start}
						className="flex-1 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Bắt đầu
					</button>
					<button
						type="button"
						onClick={handleExit}
						className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700"
					>
						Thoát
					</button>
				</div>
			</div>
		);
	}

	if (!question) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Chưa tải được bộ từ. Kiểm tra kết nối mạng rồi thử lại.</p>
				<button
					type="button"
					onClick={handleExit}
					className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
				>
					Quay lại
				</button>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
				<span>
					Câu {index + 1}/{questions.length} ·{" "}
					<span className="text-emerald-600">đúng {correct}</span>
				</span>
				<button
					type="button"
					onClick={handleExit}
					className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>
			<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				{question.listen ? (
					<button
						type="button"
						onClick={() =>
							void speakText({
								text: question.prompt,
								lang: voiceLang,
								rate: speechRate,
								voiceUri,
							}).catch((error: unknown) => console.warn("Không đọc được từ:", error))
						}
						className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-strong"
					>
						<Volume2 className="h-4 w-4" /> Nghe lại
					</button>
				) : (
					<p className="text-2xl font-bold text-slate-900">{question.prompt}</p>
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
		</div>
	);
}
