import { Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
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

/** Wordcraft: ghép các mảnh chữ thành từ đúng nghĩa, 8 lượt. */
export function WordcraftSession({ bank, onFinish, onExit }: WordcraftSessionProps) {
	const [used] = useState(() => new Set<string>());
	const [roundIndex, setRoundIndex] = useState(0);
	const [round, setRound] = useState<Round | null>(() => buildRound(bank, used));
	const [picked, setPicked] = useState<string[]>([]);
	const [correct, setCorrect] = useState(0);
	const [checked, setChecked] = useState<boolean | null>(null);
	const [done, setDone] = useState(false);

	const built = useMemo(() => picked.join(""), [picked]);

	function place(chunk: string) {
		if (checked !== null || round === null) return;
		if (picked.length >= round.chunks.length) return;
		setPicked((value) => [...value, chunk]);
	}

	function reset() {
		setPicked([]);
		setChecked(null);
	}

	function check() {
		if (!round || picked.length === 0) return;
		const ok = built.toLowerCase() === round.word.toLowerCase();
		setChecked(ok);
		if (ok) {
			used.add(round.word);
			setCorrect((value) => value + 1);
		}
		window.setTimeout(
			() => {
				setChecked(null);
				setPicked([]);
				if (roundIndex + 1 >= ROUNDS) {
					setDone(true);
					return;
				}
				setRoundIndex((value) => value + 1);
				setRound(buildRound(bank, used));
			},
			ok ? 500 : 1400,
		);
	}

	if (done) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				<Sparkles className="mx-auto h-9 w-9 text-accent" />
				<p className="mt-2 text-base font-bold text-slate-900">Xong 8 từ!</p>
				<p className="mt-1 text-sm text-slate-600">
					Ghép đúng {correct}/{ROUNDS} từ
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

	if (!round) {
		return (
			<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200/80">
				Chưa tải được bộ từ. Kiểm tra kết nối mạng rồi thử lại.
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
					{picked.map((chunk, index) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: các mảnh có thể trùng chữ, cần vị trí
							key={`${chunk}-${index}`}
							type="button"
							onClick={() => {
								if (checked !== null) return;
								setPicked((value) => value.filter((_, position) => position !== index));
							}}
							className="rounded-lg bg-brand-soft px-2 py-1 text-sm font-bold text-brand-strong"
						>
							{chunk}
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
					{round.tray.map((chunk, index) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: khay có thể có mảnh trùng nhau
							key={`${chunk}-${index}`}
							type="button"
							onClick={() => place(chunk)}
							disabled={checked !== null}
							className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
						>
							{chunk}
						</button>
					))}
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
