import { Check, Timer, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface WordSnakeSessionProps {
	bank: WordEntry[];
	onFinish: (score: number) => void;
	onExit: () => void;
}

const GAME_SECONDS = 60;
const WORDS_PER_GAME = 8;

interface SnakeTile {
	id: number;
	letter: string;
}

function buildWordList(bank: WordEntry[]): WordEntry[] {
	const eligible = bank.filter((word) => /^[a-zA-Z]{4,8}$/.test(word.word));
	return shuffle(eligible).slice(0, WORDS_PER_GAME);
}

function buildTiles(word: string): SnakeTile[] {
	const letters = word.toLowerCase().split("");
	const extras = "abcdefghijklmnopqrstuvwxyz".split("");
	const all = [...letters, ...shuffle(extras).slice(0, 2)];
	return shuffle(all).map((letter, index) => ({ id: index, letter }));
}

/**
 * Rắn từ: nhìn nghĩa, ghép các chữ cái theo đúng thứ tự để "nuốt" từ.
 * Sai chữ bị trừ 3 giây; hết 60 giây hoặc hết từ thì kết thúc.
 */
export function WordSnakeSession({ bank, onFinish, onExit }: WordSnakeSessionProps) {
	const words = useMemo(() => buildWordList(bank), [bank]);
	const [wordIndex, setWordIndex] = useState(0);
	const [picked, setPicked] = useState<SnakeTile[]>([]);
	const [remaining, setRemaining] = useState<SnakeTile[]>([]);
	const [score, setScore] = useState(0);
	const [secondsLeft, setSecondsLeft] = useState(GAME_SECONDS);
	const [mistakes, setMistakes] = useState(0);
	const [finished, setFinished] = useState(false);
	const [endReason, setEndReason] = useState<"time" | "done">("time");
	const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
	const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const currentWord = words[wordIndex];
	const target = currentWord?.word.toLowerCase() ?? "";

	useEffect(() => {
		setRemaining(currentWord ? buildTiles(currentWord.word) : []);
		setPicked([]);
	}, [currentWord]);

	useEffect(() => {
		if (finished || !currentWord) {
			return;
		}
		const timer = setInterval(() => {
			setSecondsLeft((value) => Math.max(0, value - 1));
		}, 1000);
		return () => clearInterval(timer);
	}, [finished, currentWord]);

	useEffect(() => {
		if (!finished && secondsLeft <= 0) {
			setEndReason("time");
			setFinished(true);
		}
	}, [finished, secondsLeft]);

	useEffect(() => {
		return () => {
			if (flashTimerRef.current !== null) {
				clearTimeout(flashTimerRef.current);
			}
		};
	}, []);

	function showFlash(kind: "ok" | "bad") {
		setFlash(kind);
		if (flashTimerRef.current !== null) {
			clearTimeout(flashTimerRef.current);
		}
		flashTimerRef.current = setTimeout(() => setFlash(null), 450);
	}

	function nextWord() {
		if (wordIndex + 1 >= words.length) {
			setEndReason("done");
			setFinished(true);
			return;
		}
		setWordIndex((value) => value + 1);
	}

	function pick(tile: SnakeTile) {
		if (words.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm text-slate-600">Chưa có đủ từ phù hợp (4–8 chữ cái) để chơi Rắn từ.</p>
				<button
					type="button"
					onClick={onExit}
					className="mt-4 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
				>
					Quay lại
				</button>
			</div>
		);
	}

	if (finished || !currentWord) {
			return;
		}
		const expected = target[picked.length];
		if (tile.letter === expected) {
			const nextPicked = [...picked, tile];
			setPicked(nextPicked);
			setRemaining((items) => items.filter((item) => item.id !== tile.id));
			showFlash("ok");
			if (nextPicked.length === target.length) {
				setScore((value) => value + currentWord.word.length * 2);
				nextWord();
			}
			return;
		}
		// Sai chữ: trừ thời gian, không trừ điểm để người mới không bị nản.
		setMistakes((value) => value + 1);
		setSecondsLeft((value) => Math.max(0, value - 3));
		showFlash("bad");
	}

	if (words.length === 0) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm text-slate-600">Chưa có đủ từ phù hợp (4–8 chữ cái) để chơi Rắn từ.</p>
				<button
					type="button"
					onClick={onExit}
					className="mt-4 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
				>
					Quay lại
				</button>
			</div>
		);
	}

	if (finished || !currentWord) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Zap className="mx-auto h-10 w-10 text-amber-500" />
				<p className="mt-2 text-lg font-bold text-slate-900">
					{endReason === "done" ? "Ghép xong tất cả từ!" : "Hết giờ!"}
				</p>
				<p className="mt-1 text-sm text-slate-600">
					{score} điểm · ghép đúng{" "}
					{Math.min(words.length, wordIndex + (endReason === "done" ? 1 : 0))}/{words.length} từ
				</p>
				<p className="mt-1 text-xs text-slate-500">
					Mỗi từ đúng được điểm theo độ dài từ, sai chữ trừ 3 giây.
				</p>
				<button
					type="button"
					onClick={() => onFinish(score)}
					className="mt-4 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng & quay lại
				</button>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
				<span className="inline-flex items-center gap-1 font-semibold">
					<Timer className="h-4 w-4" /> {secondsLeft}s
				</span>
				<span>
					Từ {wordIndex + 1}/{words.length} · {score} điểm · sai {mistakes}
				</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div
				role="progressbar"
				aria-label="Thời gian còn lại"
				aria-valuemin={0}
				aria-valuemax={GAME_SECONDS}
				aria-valuenow={secondsLeft}
				className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
			>
				<div
					className="h-full rounded-full bg-brand transition-all"
					style={{ width: `${(secondsLeft / GAME_SECONDS) * 100}%` }}
				/>
			</div>

			<div className="rounded-3xl bg-white p-5 text-center shadow-xs ring-1 ring-slate-200/80">
				<p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
					Ghép đúng từ có nghĩa
				</p>
				<p className="mt-2 text-lg font-bold text-slate-900">{currentWord.translation}</p>
				<p className="mt-1 text-xs text-slate-500">
					{currentWord.word.length} chữ cái {currentWord.ipa ? `· ${currentWord.ipa}` : ""}
				</p>
				<div
					className={`mt-4 flex min-h-12 flex-wrap items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-3 py-2 transition ${
						flash === "bad"
							? "border-rose-300 bg-rose-50"
							: flash === "ok"
								? "border-emerald-300 bg-emerald-50"
								: "border-slate-200 bg-slate-50"
					}`}
				>
					{picked.length === 0 && (
						<span className="text-xs text-slate-500">Bấm các chữ bên dưới...</span>
					)}
					{picked.map((letter) => (
						<span
							key={letter.id}
							className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-sm font-bold text-brand-strong shadow-xs ring-1 ring-slate-200"
						>
							{letter.letter.toUpperCase()}
						</span>
					))}
				</div>
			</div>

			<div className="mt-4 grid grid-cols-5 gap-2">
				{remaining.map((tile) => (
					<button
						key={tile.id}
						type="button"
						onClick={() => pick(tile)}
						className="flex h-14 items-center justify-center rounded-2xl bg-white text-xl font-bold text-slate-800 shadow-xs ring-1 ring-slate-200 transition hover:bg-brand-soft"
					>
						{tile.letter.toUpperCase()}
					</button>
				))}
			</div>

			<p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
				<Check className="h-3.5 w-3.5" /> Ghép đúng từ để được điểm, sai chữ bị trừ 3 giây.
			</p>
		</div>
	);
}
