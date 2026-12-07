import { ArrowLeft, Check, Loader2, Plus, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { loadMementoLevels, type MementoLevel } from "../../lib/extras";
import { normalizeWord } from "../../lib/text";
import type { SavedWord } from "../../types/models";

interface AddWordsViewProps {
	savedWords: SavedWord[];
	onAddWords: (words: SavedWord[]) => void;
	onBack: () => void;
}

/** Bộ từ theo chủ đề của EWA (Memento): thêm nhanh cả bộ vào sổ từ để luyện. */
export function AddWordsView({ savedWords, onAddWords, onBack }: AddWordsViewProps) {
	const [levels, setLevels] = useState<MementoLevel[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [difficulty, setDifficulty] = useState<number | null>(null);
	const savedSet = useMemo(
		() => new Set(savedWords.map((word) => word.normalizedWord)),
		[savedWords],
	);

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void loadMementoLevels()
			.then((data) => {
				if (!cancelled) setLevels(data);
			})
			.catch((error: unknown) => {
				console.warn("Không tải được bộ từ theo chủ đề:", error);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	function missingOf(level: MementoLevel) {
		const seen = new Set(savedSet);
		return level.cards.filter((card) => {
			const normalized = normalizeWord(card.word);
			if (!normalized || seen.has(normalized)) {
				return false;
			}
			seen.add(normalized);
			return true;
		});
	}

	function addLevel(level: MementoLevel) {
		const now = new Date().toISOString();
		const words = missingOf(level).map((card) => ({
			id: `word-${crypto.randomUUID()}`,
			word: card.word,
			normalizedWord: normalizeWord(card.word),
			translation: card.translation,
			ipa: card.ipa,
			partOfSpeech: "",
			contextSentence: "",
			masteryLevel: 0,
			nextReviewAt: now,
			intervalDays: 1,
			easeFactor: 2.5,
			createdAt: now,
		}));
		if (words.length > 0) {
			onAddWords(words);
		}
	}

	const filtered = levels.filter((level) => difficulty === null || level.difficulty === difficulty);

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Sổ từ
			</button>

			<h1 className="inline-flex items-center gap-2 text-xl font-bold text-slate-900">
				<Sparkles className="h-5 w-5 text-brand" /> Bộ từ theo chủ đề
			</h1>
			<p className="mt-1 text-[11px] text-slate-500">
				Lấy bộ từ của EWA (theo màn Memento) để thêm nhanh vào sổ từ rồi luyện tập.
			</p>

			<div className="mt-3 flex flex-wrap gap-1.5">
				{[null, 0, 1, 2].map((value) => (
					<button
						key={String(value)}
						type="button"
						onClick={() => setDifficulty(value)}
						aria-pressed={difficulty === value}
						className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							difficulty === value ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
						}`}
					>
						{value === null ? "Tất cả" : value === 0 ? "Dễ" : value === 1 ? "Vừa" : "Khó"}
					</button>
				))}
			</div>

			{loading && (
				<div className="mt-3 flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải bộ từ...
				</div>
			)}

			{!loading && levels.length === 0 && (
				<div className="mt-3 rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>Chưa tải được bộ từ theo chủ đề. Kiểm tra kết nối mạng rồi thử lại.</p>
					<button
						type="button"
						onClick={() => setReloadKey((value) => value + 1)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thử lại
					</button>
				</div>
			)}

			<div className="mt-3 space-y-2">
				{filtered.map((level) => {
					const missing = missingOf(level);
					const allSaved = missing.length === 0;
					return (
						<div
							key={level.id}
							className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200/80"
						>
							<div className="flex items-start justify-between gap-2">
								<div className="min-w-0">
									<p className="truncate text-sm font-semibold text-slate-900">{level.title}</p>
									<p className="text-[11px] text-slate-500">
										{level.difficultyLabel} · {level.cards.length} từ
									</p>
								</div>
								<button
									type="button"
									onClick={() => addLevel(level)}
									disabled={allSaved}
									className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold ${
										allSaved
											? "bg-emerald-50 text-emerald-700"
											: "bg-brand text-white hover:bg-brand-strong"
									}`}
								>
									{allSaved ? (
										<>
											<Check className="h-3.5 w-3.5" /> Đã có
										</>
									) : (
										<>
											<Plus className="h-3.5 w-3.5" /> Thêm {missing.length}
										</>
									)}
								</button>
							</div>
							<p className="mt-1.5 line-clamp-2 text-[11px] text-slate-500">
								{level.cards
									.slice(0, 6)
									.map((card) => card.word)
									.join(" · ")}
							</p>
						</div>
					);
				})}
			</div>
		</div>
	);
}
