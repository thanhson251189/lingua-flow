import { CheckCircle2, Trash2, Volume2, X } from "lucide-react";
import type { SavedWord } from "../types/models";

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
	const mastered = word.masteryLevel >= 3;

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label={`Chi tiết từ ${word.word}`}
			className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 backdrop-blur-[1px]"
		>
			<button
				type="button"
				aria-label="Đóng"
				onClick={onClose}
				className="absolute inset-0 cursor-default"
			/>

			<div className="relative z-10 w-full max-w-2xl rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl">
				<div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" />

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

				<div className="mt-4 grid grid-cols-3 gap-2 text-center">
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-sm font-bold text-slate-900">
							{(Number.isFinite(word.intervalDays) ? word.intervalDays : 1)} ngày
						</p>
						<p className="mt-0.5 text-[10px] text-slate-500">Khoảng ôn</p>
					</div>
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-sm font-bold text-slate-900">
							{(Number.isFinite(word.easeFactor) ? word.easeFactor : 2.5).toFixed(1)}
						</p>
						<p className="mt-0.5 text-[10px] text-slate-500">Độ dễ</p>
					</div>
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-sm font-bold text-slate-900">{formatDueDate(word.nextReviewAt)}</p>
						<p className="mt-0.5 text-[10px] text-slate-500">Ôn lại</p>
					</div>
				</div>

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
			</div>
		</div>
	);
}
