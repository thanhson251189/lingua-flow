import { ArrowLeft, BookOpen, Loader2, Plus, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useBackHandler } from "../../lib/backStack";
import { createSavedWord, normalizeWord } from "../../lib/text";
import { sortWordsByFrequency, useWordFrequency } from "../../lib/wordFrequency";
import { loadWordPacks, type WordPack } from "../../lib/wordPacks";
import type { SavedWord } from "../../types/models";
import { VocabTrainingSession } from "../vocabulary/VocabTrainingSession";

interface DictionaryLearningViewProps {
	savedWords: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	xpMultiplier?: number;
	onAddWords: (words: SavedWord[]) => void;
	onReward: (minutes: number) => void;
	onBack: () => void;
}

function toSavedWord(entry: { word: string; ipa: string; translation: string }): SavedWord {
	return createSavedWord({
		word: entry.word,
		translation: entry.translation,
		ipa: entry.ipa,
	});
}

/** Học từ điển theo cấp: bộ từ lấy từ kho EWA, thêm vào sổ hoặc luyện ngay. */
export function DictionaryLearningView({
	savedWords,
	voiceLang,
	voiceUri,
	speechRate,
	xpMultiplier = 1,
	onAddWords,
	onReward,
	onBack,
}: DictionaryLearningViewProps) {
	const [packs, setPacks] = useState<WordPack[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [cefr, setCefr] = useState<string | null>(null);
	const [training, setTraining] = useState<SavedWord[] | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const frequencyData = useWordFrequency();
	const savedSet = useMemo(
		() => new Set(savedWords.map((word) => word.normalizedWord)),
		[savedWords],
	);

	useBackHandler(training !== null, () => setTraining(null));

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void loadWordPacks()
			.then((data) => {
				if (cancelled) return;
				setPacks(data);
				setCefr(data[0]?.cefr ?? null);
			})
			.catch((error: unknown) => {
				console.warn("Không tải được bộ từ điển:", error);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const pack = packs.find((item) => item.cefr === cefr) ?? null;
	const orderedWords = useMemo(() => {
		const words = pack?.words ?? [];
		return frequencyData
			? sortWordsByFrequency(words, (entry) => entry.word, frequencyData)
			: words;
	}, [pack, frequencyData]);
	const missing = orderedWords.filter((entry) => !savedSet.has(normalizeWord(entry.word)));

	if (training) {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<button
					type="button"
					onClick={() => setTraining(null)}
					className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					← Học từ điển
				</button>
				<VocabTrainingSession
					words={training}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={(correct, total) => {
						if (correct <= 0) {
							setNotice(
								`Luyện bộ ${pack?.cefr ?? ""}: đúng 0/${total} · Hãy thử lại để nhận XP nhé!`,
							);
							setTraining(null);
							return;
						}
						const minutes = Math.max(1, Math.round((correct / Math.max(1, total)) * 3));
						onReward(minutes);
						const xp = minutes * 10 * xpMultiplier;
						setNotice(
							`Luyện bộ ${pack?.cefr ?? ""}: đúng ${correct}/${total} · +${xp} XP${
								xpMultiplier > 1 ? " (XP ×2)" : ""
							}`,
						);
						setTraining(null);
					}}
					onExit={() => setTraining(null)}
				/>
			</div>
		);
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Hồ sơ
			</button>

			<h1 className="inline-flex items-center gap-2 text-xl font-bold text-slate-900">
				<BookOpen className="h-5 w-5 text-brand" /> Học từ điển
			</h1>
			<p className="mt-1 text-[11px] text-slate-500">
				Bộ từ theo cấp, lấy từ kho từ vựng của khóa học EWA. Thêm vào sổ từ hoặc luyện ngay.
			</p>

			<div className="mt-3 flex flex-wrap gap-1.5">
				{packs.map((item) => (
					<button
						key={item.cefr}
						type="button"
						onClick={() => setCefr(item.cefr)}
						aria-pressed={cefr === item.cefr}
						className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							cefr === item.cefr ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
						}`}
					>
						{item.cefr} · {item.label} ({item.words.length})
					</button>
				))}
			</div>

			{notice && (
				<p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
					{notice}
				</p>
			)}

			{loading && (
				<div className="mt-3 flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải bộ từ...
				</div>
			)}

			{!loading && packs.length === 0 && (
				<div className="mt-3 rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.</p>
					<button
						type="button"
						onClick={() => setReloadKey((value) => value + 1)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thử lại
					</button>
				</div>
			)}

			{pack && (
				<>
					<div className="mt-3 flex gap-2">
						<button
							type="button"
							onClick={() => {
								if (missing.length === 0) {
									setNotice("Bạn đã có đủ bộ từ này trong sổ từ.");
									return;
								}
								onAddWords(missing.map((entry) => toSavedWord(entry)));
								setNotice(`Đã thêm ${missing.length} từ vào sổ từ.`);
							}}
							className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
						>
							<Plus className="h-4 w-4" /> Thêm {missing.length} từ
						</button>
						<button
							type="button"
							onClick={() => {
								const pool = orderedWords.slice(0, 40).map((entry) => toSavedWord(entry));
								if (pool.length < 4) {
									setNotice("Bộ từ chưa đủ để luyện.");
									return;
								}
								setTraining(pool);
							}}
							className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200"
						>
							<Sparkles className="h-4 w-4" /> Luyện ngay
						</button>
					</div>

					<div className="mt-3 grid gap-1.5 sm:grid-cols-2">
						{orderedWords.slice(0, 60).map((entry) => {
							const saved = savedSet.has(normalizeWord(entry.word));
							return (
								<div
									key={entry.word}
									className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ring-1 ${
										saved ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200/80"
									}`}
								>
									<div className="min-w-0">
										<p className="truncate text-sm font-semibold text-slate-900">{entry.word}</p>
										<p className="truncate text-[11px] text-slate-500">
											{entry.ipa ? `/${entry.ipa}/ · ` : ""}
											{entry.translation}
										</p>
									</div>
									{saved && (
										<span className="shrink-0 text-[10px] font-bold text-emerald-700">Đã lưu</span>
									)}
								</div>
							);
						})}
					</div>
					{orderedWords.length > 60 && (
						<p className="mt-2 text-center text-[11px] text-slate-400">
							Hiện 60/{orderedWords.length} từ · bấm "Thêm" để lấy cả bộ
						</p>
					)}
					{frequencyData && orderedWords.length > 1 && (
						<p className="mt-2 text-center text-[11px] text-slate-400">
							Đang xếp từ theo tần suất (wordfreq) — từ phổ biến trước.
						</p>
					)}
				</>
			)}
		</div>
	);
}
