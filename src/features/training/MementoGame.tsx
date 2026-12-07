import { ArrowLeft, Loader2, Play, Repeat, Shuffle, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackHandler } from "../../lib/backStack";
import { loadMementoLevels, type MementoLevel } from "../../lib/extras";
import { readJson, STORAGE_KEYS, writeJson } from "../../lib/storage";
import { speakText, stopSpeaking } from "../../lib/tts";
import { shuffle } from "../../lib/wordBank";

interface MementoGameProps {
	onFinish: (moves: number) => void;
	onExit: () => void;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
}

const PAIRS_PER_BOARD = 4;
const BEST_KEY = STORAGE_KEYS.memento;

interface Tile {
	id: string;
	pairId: string;
	text: string;
	image: string | null;
	audio: string | null;
	word: boolean;
}

function readBest(): Record<string, number> {
	const parsed = readJson<unknown>(BEST_KEY, null);
	if (!parsed || typeof parsed !== "object") return {};
	const record: Record<string, number> = {};
	for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
		if (typeof value === "number" && Number.isFinite(value)) {
			record[key] = value;
		}
	}
	return record;
}

function saveBest(record: Record<string, number>): void {
	writeJson(BEST_KEY, record);
}

/** Dựng bàn chơi từ một màn EWA: mỗi cặp thành 1 thẻ từ + 1 thẻ nghĩa/ảnh (lọc trùng nghĩa). */
export function buildBoard(level: MementoLevel, seed: number): Tile[] {
	const seenWords = new Set<string>();
	const seenMatches = new Set<string>();
	const picks = [];
	for (const card of shuffle(level.cards)) {
		const wordKey = card.word.trim().toLowerCase();
		const matchKey =
			level.mode === "image"
				? (card.image ?? card.word).trim().toLowerCase()
				: card.translation.trim().toLowerCase();
		if (!wordKey || seenWords.has(wordKey) || (matchKey && seenMatches.has(matchKey))) {
			continue;
		}
		seenWords.add(wordKey);
		if (matchKey) seenMatches.add(matchKey);
		picks.push(card);
		if (picks.length === PAIRS_PER_BOARD) break;
	}
	const tiles: Tile[] = [];
	for (const [index, card] of picks.entries()) {
		const pairId = `${seed}-${index}-${card.word}`;
		tiles.push({
			id: `${pairId}-word`,
			pairId,
			text: card.word,
			image: null,
			audio: card.audio,
			word: true,
		});
		tiles.push({
			id: `${pairId}-match`,
			pairId,
			text: level.mode === "image" ? card.translation || card.word : card.translation,
			image: level.mode === "image" ? card.image : null,
			audio: null,
			word: false,
		});
	}
	return shuffle(tiles);
}

/** Memento lấy màn chơi thật của EWA (100 màn, 3 mức) thay vì bốc ngẫu nhiên từ vựng. */
export function MementoGame({
	onFinish,
	onExit,
	voiceLang,
	voiceUri,
	speechRate,
}: MementoGameProps) {
	const [levels, setLevels] = useState<MementoLevel[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [activeLevel, setActiveLevel] = useState<MementoLevel | null>(null);
	const [difficulty, setDifficulty] = useState<number | null>(null);
	const [best, setBest] = useState<Record<string, number>>(() => readBest());
	const [seed, setSeed] = useState(0);
	const [flipped, setFlipped] = useState<string[]>([]);
	const [matched, setMatched] = useState<Set<string>>(new Set());
	const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
	const [moves, setMoves] = useState(0);
	const [locked, setLocked] = useState(false);
	const flipBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const audioSeqRef = useRef(0);

	const stopCardAudio = useCallback(() => {
		audioSeqRef.current += 1;
		if (audioRef.current) {
			audioRef.current.pause();
			audioRef.current.currentTime = 0;
			audioRef.current = null;
		}
		void stopSpeaking();
	}, []);

	useBackHandler(activeLevel !== null, () => {
		clearFlipBackTimer();
		stopCardAudio();
		setActiveLevel(null);
	});

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void loadMementoLevels()
			.then((data) => {
				if (!cancelled) setLevels(data);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const clearFlipBackTimer = useCallback(() => {
		if (flipBackTimerRef.current !== null) {
			clearTimeout(flipBackTimerRef.current);
			flipBackTimerRef.current = null;
		}
	}, []);

	useEffect(() => {
		return () => {
			clearFlipBackTimer();
			stopCardAudio();
		};
	}, [clearFlipBackTimer, stopCardAudio]);

	const playWord = useCallback(
		(audio: string | null, word: string) => {
			stopCardAudio();
			const seq = audioSeqRef.current;
			if (audio) {
				const element = new Audio(audio);
				audioRef.current = element;
				void element.play().catch(() => {
					if (audioRef.current === element) {
						audioRef.current = null;
					}
					if (audioSeqRef.current !== seq) {
						return;
					}
					void speakText({ text: word, lang: voiceLang, rate: speechRate, voiceUri }).catch(
						(error: unknown) => console.warn("Không phát được âm thanh thẻ:", error),
					);
				});
				return;
			}
			void speakText({ text: word, lang: voiceLang, rate: speechRate, voiceUri }).catch(
				(error: unknown) => console.warn("Không phát được âm thanh thẻ:", error),
			);
		},
		[stopCardAudio, voiceLang, voiceUri, speechRate],
	);

	const tiles = useMemo(
		() => (activeLevel ? buildBoard(activeLevel, seed) : []),
		[activeLevel, seed],
	);
	const done = tiles.length > 0 && matched.size === tiles.length;
	const filtered = levels.filter((level) => difficulty === null || level.difficulty === difficulty);

	// Lưu kỷ lục ngay khi hoàn thành màn để bấm "Chơi lại" hay "Chọn màn khác" vẫn giữ kỷ lục.
	useEffect(() => {
		if (!done || !activeLevel || moves <= 0) {
			return;
		}
		setBest((previousBest) => {
			const existing = previousBest[activeLevel.id];
			if (existing !== undefined && moves >= existing) {
				return previousBest;
			}
			const next = { ...previousBest, [activeLevel.id]: moves };
			saveBest(next);
			return next;
		});
	}, [done, activeLevel, moves]);

	function openLevel(level: MementoLevel) {
		clearFlipBackTimer();
		setActiveLevel(level);
		setSeed((value) => value + 1);
		setFlipped([]);
		setMatched(new Set());
		setFailedImages(new Set());
		setMoves(0);
		setLocked(false);
	}

	function flip(tile: Tile) {
		if (locked || flipped.includes(tile.id) || matched.has(tile.id)) {
			return;
		}
		if (tile.word) {
			playWord(tile.audio, tile.text);
		}
		const next = [...flipped, tile.id];
		setFlipped(next);
		if (next.length < 2) {
			return;
		}
		setMoves((value) => value + 1);
		const [firstId, secondId] = next;
		const first = tiles.find((item) => item.id === firstId);
		const second = tiles.find((item) => item.id === secondId);
		if (first && second && first.pairId === second.pairId) {
			setMatched((previous) => new Set([...previous, first.id, second.id]));
			setFlipped([]);
			return;
		}
		setLocked(true);
		flipBackTimerRef.current = setTimeout(() => {
			setFlipped([]);
			setLocked(false);
		}, 700);
	}

	function finishBoard() {
		if (!activeLevel) return;
		const previous = best[activeLevel.id];
		if (previous === undefined || moves < previous) {
			const next = { ...best, [activeLevel.id]: moves };
			setBest(next);
			saveBest(next);
		}
		onFinish(moves);
	}

	if (activeLevel) {
		return (
			<div>
				<div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
					<button
						type="button"
						onClick={() => {
							clearFlipBackTimer();
							stopCardAudio();
							setActiveLevel(null);
						}}
						className="inline-flex items-center gap-1 font-medium hover:text-slate-700"
					>
						<ArrowLeft className="h-4 w-4" /> Chọn màn khác
					</button>
					<span className="inline-flex items-center gap-1">
						<Repeat className="h-4 w-4 text-brand" /> {moves} lượt
					</span>
					<span>
						{matched.size / 2}/{tiles.length / 2} cặp
					</span>
				</div>

				<p className="mb-2 text-sm font-bold text-slate-900">{activeLevel.title}</p>

				<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
					{tiles.map((tile) => {
						const isOpen = flipped.includes(tile.id) || matched.has(tile.id);
						const isMatched = matched.has(tile.id);
						return (
							<button
								key={tile.id}
								type="button"
								onClick={() => flip(tile)}
								className={`flex h-24 items-center justify-center overflow-hidden rounded-2xl px-2 text-center text-xs font-semibold ring-1 transition sm:h-28 ${
									isMatched
										? "bg-emerald-50 text-emerald-700 ring-emerald-300"
										: isOpen
											? "bg-white text-slate-800 ring-brand"
											: "bg-brand text-transparent ring-brand hover:bg-brand-strong"
								}`}
							>
								{isOpen ? (
									tile.image && !failedImages.has(tile.id) ? (
										<img
											src={tile.image}
											alt={tile.text}
											onError={() => setFailedImages((prev) => new Set([...prev, tile.id]))}
											className="h-full w-full object-cover"
										/>
									) : (
										<span>{tile.text}</span>
									)
								) : (
									"?"
								)}
							</button>
						);
					})}
				</div>

				<p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
					<Volume2 className="h-3.5 w-3.5" /> chạm thẻ từ để nghe phát âm
				</p>

				{done && (
					<div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-center ring-1 ring-emerald-200">
						<p className="text-sm font-semibold text-emerald-800">
							Ghép xong {tiles.length / 2} cặp sau {moves} lượt!
						</p>
						<div className="mt-3 flex gap-2">
							<button
								type="button"
								onClick={finishBoard}
								className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600"
							>
								Nhận thưởng
							</button>
							<button
								type="button"
								onClick={() => openLevel(activeLevel)}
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

	return (
		<div>
			<div className="mb-3 flex items-center justify-between">
				<div>
					<h1 className="text-lg font-bold text-slate-900">Memento</h1>
					<p className="text-[11px] text-slate-500">
						{levels.length} màn chơi của EWA · ghép từ với nghĩa hoặc ảnh
					</p>
				</div>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
				>
					Quay lại
				</button>
			</div>

			<div className="mb-3 flex flex-wrap gap-1.5">
				<button
					type="button"
					onClick={() => setDifficulty(null)}
					aria-pressed={difficulty === null}
					className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
						difficulty === null ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
					}`}
				>
					Tất cả
				</button>
				{[0, 1, 2].map((value) => (
					<button
						key={value}
						type="button"
						onClick={() => setDifficulty(value)}
						aria-pressed={difficulty === value}
						className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							difficulty === value ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
						}`}
					>
						{value === 0 ? "Dễ" : value === 1 ? "Vừa" : "Khó"}
					</button>
				))}
			</div>

			{loading && (
				<div className="flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải màn chơi...
				</div>
			)}

			{!loading && filtered.length === 0 && (
				<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>Chưa tải được màn Memento. Kiểm tra kết nối mạng rồi thử lại.</p>
					<button
						type="button"
						onClick={() => setReloadKey((value) => value + 1)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thử lại
					</button>
				</div>
			)}

			<div className="grid gap-2 sm:grid-cols-2">
				{filtered.map((level) => {
					const record = best[level.id];
					return (
						<button
							key={level.id}
							type="button"
							onClick={() => openLevel(level)}
							className="flex items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-sm"
						>
							<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft">
								<Play className="h-4 w-4 text-brand-strong" />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm font-semibold text-slate-900">
									{level.title}
								</span>
								<span className="block text-[11px] text-slate-500">
									{level.difficultyLabel} · {level.cards.length} thẻ
									{record !== undefined ? ` · kỷ lục ${record} lượt` : ""}
								</span>
							</span>
							<Shuffle className="h-4 w-4 shrink-0 text-slate-400" />
						</button>
					);
				})}
			</div>
		</div>
	);
}
