import type { TutorCorrection } from "../../lib/ai";

interface TutorCorrectionsListProps {
	corrections?: readonly TutorCorrection[];
	improved?: string;
	note?: string;
	variant?: "card" | "compact";
}

/** Hiển thị danh sách lỗi đã sửa, câu gợi ý và mẹo dùng từ (dùng chung trong Gia sư AI). */
export function TutorCorrectionsList({
	corrections,
	improved,
	note,
	variant = "compact",
}: TutorCorrectionsListProps) {
	const hasCorrections = Boolean(corrections && corrections.length > 0);
	if (!hasCorrections && !improved && !note) {
		return null;
	}

	return (
		<>
			{hasCorrections &&
				(variant === "card" ? (
					<div className="mt-2 space-y-1.5">
						{corrections?.map((item, idx) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: tối đa 1–3 lỗi, có thể trùng cụm
								key={`${item.original}-${idx}`}
								className="rounded-xl bg-white/70 px-2.5 py-2 text-[11px] text-slate-700 ring-1 ring-emerald-200"
							>
								<p>
									<span className="font-semibold text-rose-600 line-through">{item.original}</span>{" "}
									→ <span className="font-semibold text-emerald-700">{item.correction}</span>
								</p>
								{item.explanation && <p className="mt-0.5 text-slate-500">{item.explanation}</p>}
							</div>
						))}
					</div>
				) : (
					<div className="mt-1.5 space-y-1">
						{corrections?.map((item, idx) => (
							<p
								// biome-ignore lint/suspicious/noArrayIndexKey: tối đa 1–3 lỗi, có thể trùng cụm
								key={`${item.original}-${idx}`}
								className="text-[11px] text-slate-600"
							>
								<span className="font-semibold text-rose-600 line-through">{item.original}</span> →{" "}
								<span className="font-semibold text-emerald-700">{item.correction}</span>
								{item.explanation ? ` · ${item.explanation}` : ""}
							</p>
						))}
					</div>
				))}
			{improved &&
				(variant === "card" ? (
					<p className="mt-1 text-xs text-slate-600">
						<span className="font-semibold">Gợi ý: </span>
						{improved}
					</p>
				) : (
					<p className="mt-1 text-[11px] text-slate-500">Gợi ý: “{improved}”</p>
				))}
			{note && (
				<p
					className={
						variant === "card"
							? "mt-1 text-xs text-emerald-700"
							: "mt-1 text-[11px] text-emerald-700"
					}
				>
					Mẹo: {note}
				</p>
			)}
		</>
	);
}
