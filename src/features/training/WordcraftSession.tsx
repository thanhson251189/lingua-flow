import { Sparkles, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shuffle, type WordEntry } from "../../lib/wordBank";

interface WordcraftSessionProps {
	bank: WordEntry[];
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

const ROUNDS = 8;

interface Round {
	meaning: string;
	word: string;
	chunks: string[];
	tray: string[];
}

/** Cắt từ thành 2–3 mảnh âm tiết để người học ghép lại (mô phỏng wordcraft của EWA). */
function chunkWord(word: string): string[] {
	const letters = [...word.toLowerCase()];
	if (letters.length <= 4) {
		const middle = Math.ceil(letters.length / 2);
		return [letters.slice(0, middle).join(""), letters.slice(middle).join("")];
	}
	const size = Math.ceil(letters.length / 3);
	const chunks: string[] = [];
	for (let index = 0; index < letters.length; index += size) {
		chunks.push(letters.slice(index, index + size).join(""));
	}
	return chunks;
}

function buildRound(bank: WordEntry[], used: Set<string>): Round | null {
	const pool = bank.filter(
		(entry) => entry.word.length >= 4 && /^[a-z]+$/i.test(entry.word) && !used.has(entry.word),
	);
	if (pool.length === 0) return null;
	const target = pool[Math.floor(Math.random() * pool.length)];
	if (!target) return null;
	const chunks = chunkWord(target.word);
	const distractors = shuffle(
		pool.filter((entry) => entry.word !== target.word).flatMap((entry) => chunkWord(entry.word)),
	).slice(0, 2);
	return {
		meaning: target.translation,
		word: target.word,
		chunks,
		tray: shuffle([...chunks, ...distractors]),
	};
}

/** Wordcraft: ghép các mảnh chữ thành từ đúng nghĩa, tối đa 8 lượt. */
export function WordcraftSession({ bank, onFinish, onExit }: WordcraftSessionProps) {
	const [used] = useState(() => new Set<string>());
	const [roundIndex, setRoundIndex] = useState(0);
	const [round, setRound] = useState<Round | null>(() => buildRound(bank, used));
	const [picked, setPicked] = useState<Array<{ chunk: string; trayIndex: number }>>([]);
	const [correct, setCorrect] = useState(0);
	const [playedRounds, setPlayedRounds] = useState(0);
	const [checked, setChecked] = useState<boolean | null>(null);
	const [done, setDone] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	const built = useMemo(() => picked.map((item) => item.chunk).join(""), [picked]);
	const usedTrayIndices = useMemo(
		() => new Set(picked.map((item) => item.trayIndex)),
		[picked],
	);

	function place(chunk: string, trayIndex: number) {
		if (checked !== null || round === null || usedTrayIndices.has(trayIndex)) return;
		if (picked.length >= round.chunks.length) return;
		setPicked((value) => [...value, { chunk, trayIndex }]);
	}

	function reset() {
		if (checked !== null) return;
		setPicked([]);
	}

	function check() {
		if (!round || picked.length === 0 || checked !== null) return;
		const ok = built.toLowerCase() === round.word.toLowerCase();
		setChecked(ok);
		used.add(round.word);
		setPlayedRounds((value) => value + 1);
		if (ok) {
			setCorrect((value) => value + 1);
		}
		timerRef.current = setTimeout(
			() => {
				timerRef.current = null;
				setChecked(null);
				setPicked([]);
				if (roundIndex + 1 >= ROUNDS) {
					setDone(true);
					return;
				}
				const next = buildRound(bank, used);
				if (!next) {
					setDone(true);
					return;
				}
				setRoundIndex((value) => value + 1);
				setRound(next);
			},
			ok ? 500 : 1400,
		);
	}

	if (done) {
		const total = Math.max(1, playedRounds);
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto h-9 w-9 text-accent" />
				<p className="mt-2 text-base font-bold text-slate-900">Xong {total} từ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Ghép đúng {correct}/{total} từ
				</p>
				<button
					type="button"
					onClick={() => onFinish(correct, total)}
					className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
				>
					Nhận thưởng
				</button>
			</div>
		);
	}

	if (!round) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				<p>Chưa tải được bộ từ. Kiểm tra kết nối mạng rồi thử lại.</p>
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
					<Wand2 className="h-4 w-4 text-accent" /> Từ {roundIndex + 1}/{ROUNDS}
				</span>
				<span>đúng {correct}</span>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 font-medium hover:bg-slate-100"
				>
					Thoát
				</button>
			</div>

			<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
					Ghép thành từ có nghĩa
				</p>
				<p className="mt-1 text-lg font-bold text-slate-900">{round.meaning}</p>

				<div className="mt-3 flex min-h-14 flex-wrap items-center gap-1.5 rounded-2xl bg-slate-50 px-3 py-2">
					{picked.length === 0 && (
						<span className="text-sm text-slate-400">chọn các mảnh bên dưới…</span>
					)}
					{picked.map((item, index) => (
						<button
							key={`${item.trayIndex}-${item.chunk}`}
							type="button"
							onClick={() => {
								if (checked !== null) return;
								setPicked((value) => value.filter((_, position) => position !== index));
							}}
							className="rounded-lg bg-brand-soft px-2 py-1 text-sm font-bold text-brand-strong"
						>
							{item.chunk}
						</button>
					))}
					{checked !== null && (
						<span
							className={`ml-auto text-xs font-semibold ${checked ? "text-emerald-600" : "text-rose-600"}`}
						>
							{checked ? "Đúng!" : round.word}
						</span>
					)}
				</div>

				<div className="mt-3 flex flex-wrap gap-2">
					{round.tray.map((chunk, index) => {
						const usedPiece = usedTrayIndices.has(index);
						return (
							<button
								// biome-ignore lint/suspicious/noArrayIndexKey: khay có thể có mảnh trùng nhau
								key={`${chunk}-${index}`}
								type="button"
								onClick={() => place(chunk, index)}
								disabled={checked !== null || usedPiece}
								className={`rounded-xl px-3 py-2 text-sm font-semibold ring-1 transition ${
									usedPiece
										? "bg-slate-100 text-slate-400 ring-slate-200 opacity-45"
										: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
								}`}
							>
								{chunk}
							</button>
						);
					})}
				</div>

				<div className="mt-3 flex gap-2">
					<button
						type="button"
						onClick={reset}
						disabled={picked.length === 0 || checked !== null}
						className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"
					>
						Xoá hết
					</button>
					<button
						type="button"
						onClick={check}
						disabled={picked.length === 0 || checked !== null}
						className="flex-1 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-40"
					>
						Kiểm tra
					</button>
				</div>
			</div>
		</div>
	);
}
