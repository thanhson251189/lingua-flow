import { Target } from "lucide-react";
import type { TutorFocusWord } from "../../lib/tutorEvidence";

/** Gợi ý nhẹ các từ FSRS đang đến hạn; người học vẫn tự chọn có dùng hay không. */
export function TutorFocusChips({ words }: { words: readonly TutorFocusWord[] }) {
	if (words.length === 0) return null;
	return (
		<div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-2xl bg-violet-50 px-3 py-2 text-[11px] text-violet-800 ring-1 ring-violet-200">
			<span className="inline-flex items-center gap-1 font-semibold">
				<Target className="h-3.5 w-3.5" /> Từ nên dùng hôm nay
			</span>
			{words.map((item) => (
				<span
					key={item.normalizedWord}
					title={item.translation}
					className="rounded-full bg-white px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-violet-200"
				>
					{item.word}
				</span>
			))}
			<span className="text-violet-600/80">— chỉ khi hợp với câu chuyện của bạn.</span>
		</div>
	);
}
