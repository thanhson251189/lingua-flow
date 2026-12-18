import { CheckCircle2 } from "lucide-react";
import type { TutorUsedWord } from "../../lib/ai";

interface TutorUsedWordsProps {
	words: readonly TutorUsedWord[];
	confirmed: ReadonlySet<string>;
	onConfirm?: (normalizedWord: string) => void;
}

/** Bằng chứng dùng từ do AI đề xuất, chỉ ghi SRS khi người học bấm xác nhận. */
export function TutorUsedWords({ words, confirmed, onConfirm }: TutorUsedWordsProps) {
	if (words.length === 0) return null;
	return (
		<div className="mt-2 space-y-1.5">
			{words.map((item) => {
				const done = confirmed.has(item.normalizedWord);
				return (
					<div
						key={item.normalizedWord}
						className="rounded-xl bg-white/80 px-2.5 py-2 text-[11px] text-slate-700 ring-1 ring-emerald-200"
					>
						<p>
							Bạn đã dùng đúng <span className="font-semibold text-emerald-700">{item.word}</span>{" "}
							<span className="text-slate-500">trong “{item.quote}”.</span>
						</p>
						{item.independent ? (
							<div className="mt-1.5 flex items-center gap-2">
								{onConfirm ? (
									<button
										type="button"
										disabled={done}
										onClick={() => onConfirm(item.normalizedWord)}
										className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:cursor-default disabled:bg-emerald-200 disabled:text-emerald-700"
									>
										<CheckCircle2 className="h-3.5 w-3.5" />
										{done ? "Đã ghi nhận vào SRS" : "Ghi nhận vào SRS"}
									</button>
								) : (
									<span className="text-emerald-700">Bạn có thể ghi nhận từ này vào lịch ôn.</span>
								)}
								{!done && <span className="text-slate-400">chỉ cộng khi bạn xác nhận</span>}
							</div>
						) : (
							<p className="mt-1 text-amber-700">
								Từ đã có trong câu hỏi/gợi ý nên chưa tính là tự dùng — không cộng SRS.
							</p>
						)}
					</div>
				);
			})}
		</div>
	);
}
