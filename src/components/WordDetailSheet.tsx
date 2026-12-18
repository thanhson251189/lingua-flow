import { CheckCircle2, Trash2, Volume2, X } from "lucide-react";
import { isMasteredWord } from "../lib/fsrs";
import { buildWordFamily } from "../lib/wordFamily";
import { getWordFrequency, useWordFrequency, zipfBand } from "../lib/wordFrequency";
import type { SavedWord } from "../types/models";
import { BottomSheet } from "./BottomSheet";

interface WordDetailSheetProps {
	word: SavedWord;
	onSpeak: (text: string) => void;
	onToggleMastered: () => void;
	onDelete: () => void;
	onClose: () => void;
}

function formatDueDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) {
		return "—";
	}
	return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Bottom sheet chi tiết một từ đã lưu: nghĩa, phát âm, ngữ cảnh và lịch ôn SRS. */
export function WordDetailSheet({
	word,
	onSpeak,
	onToggleMastered,
	onDelete,
	onClose,
}: WordDetailSheetProps) {
	const mastered = isMasteredWord(word);
	const intervalDays = word.srs?.scheduledDays ?? word.intervalDays;
	const dueIso = word.srs?.due ?? word.nextReviewAt;
	const frequencyData = useWordFrequency();
	const frequency = frequencyData ? getWordFrequency(frequencyData, word.word) : null;
	const family = frequencyData ? buildWordFamily(word.word, frequencyData) : [];

	return (
		<BottomSheet label={`Chi tiết từ ${word.word}`} onClose={onClose} showHandle>
			<div className="flex items-start justify-between gap-3">
				<div>
					<div className="flex flex-wrap items-center gap-2">
						<h3 className="text-2xl font-bold text-slate-900">{word.word}</h3>
						{word.ipa && <span className="text-sm text-slate-500">{word.ipa}</span>}
						{word.partOfSpeech && (
							<span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
								{word.partOfSpeech}
							</span>
						)}
						{mastered && (
							<span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
								Đã thuộc
							</span>
						)}
					</div>
					<p className="mt-2 text-lg font-semibold text-brand-strong">{word.translation}</p>
					{frequency && (
						<p className="mt-1 text-[11px] text-slate-500">
							Tần suất: Zipf {frequency.zipf.toFixed(1)} · {zipfBand(frequency.zipf)} (top{" "}
							{frequency.rank.toLocaleString("vi-VN")})
						</p>
					)}
				</div>
				<div className="flex items-center gap-1.5">
					<button
						type="button"
						onClick={() => onSpeak(word.word)}
						aria-label={`Phát âm ${word.word}`}
						className="rounded-full bg-brand-soft p-2.5 text-brand-strong hover:bg-brand-soft"
					>
						<Volume2 className="h-5 w-5" />
					</button>
					<button
						type="button"
						onClick={onClose}
						aria-label="Đóng"
						className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-5 w-5" />
					</button>
				</div>
			</div>

			{word.contextSentence && (
				<p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm italic text-slate-600">
					“{word.contextSentence}”
				</p>
			)}

			{family.length > 0 && (
				<div className="mt-3">
					<p className="text-[11px] font-semibold text-slate-500">Từ cùng họ</p>
					<div className="mt-1 flex flex-wrap gap-1.5">
						{family.map((form) => (
							<button
								key={form}
								type="button"
								onClick={() => onSpeak(form)}
								className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-brand-soft hover:text-brand-strong"
							>
								{form}
							</button>
						))}
					</div>
				</div>
			)}

			<div className="mt-4 grid grid-cols-3 gap-2 text-center">
				<div className="rounded-xl bg-slate-50 px-2 py-2.5">
					<p className="text-sm font-bold text-slate-900">
						{Number.isFinite(intervalDays) ? intervalDays : 1} ngày
					</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Khoảng ôn</p>
				</div>
				<div className="rounded-xl bg-slate-50 px-2 py-2.5">
					<p className="text-sm font-bold text-slate-900">
						{word.srs ? word.srs.difficulty.toFixed(1) : "—"}
					</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Độ khó</p>
				</div>
				<div className="rounded-xl bg-slate-50 px-2 py-2.5">
					<p className="text-sm font-bold text-slate-900">{formatDueDate(dueIso)}</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Ôn lại</p>
				</div>
			</div>
			{word.srs && (
				<p className="mt-2 text-center text-[10px] text-slate-400">
					FSRS-6 · {word.srs.reps} lần ôn · {word.srs.lapses} lần quên
				</p>
			)}

			<div className="mt-5 flex gap-2">
				<button
					type="button"
					onClick={onToggleMastered}
					className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold transition ${
						mastered
							? "bg-slate-100 text-slate-700 hover:bg-slate-200"
							: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
					}`}
				>
					<CheckCircle2 className="h-4 w-4" />
					{mastered ? "Bỏ đánh dấu thuộc" : "Đánh dấu đã thuộc"}
				</button>
				<button
					type="button"
					onClick={onDelete}
					aria-label="Xóa từ"
					className="rounded-2xl bg-rose-50 px-4 text-rose-600 ring-1 ring-rose-200 hover:bg-rose-100"
				>
					<Trash2 className="h-4 w-4" />
				</button>
			</div>
		</BottomSheet>
	);
}
