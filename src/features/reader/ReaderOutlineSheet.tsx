import { ListTree, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { InfoTip } from "../../components/InfoTip";
import { coverageDifficultyLabel, type WordCoverageStats } from "../../lib/wordCoverage";
import type { ReaderOutlineEntry } from "./readingNavigation";

interface ReaderOutlineSheetProps {
	bookTitle: string;
	entries: ReaderOutlineEntry[];
	currentChapterIndex: number;
	currentSentenceIndex: number;
	coverage?: WordCoverageStats;
	onMarkRemainingKnown?: () => void;
	onSelect: (entry: ReaderOutlineEntry) => void;
	onClose: () => void;
}

/** Mục lục / danh sách trang để nhảy nhanh tới đoạn muốn đọc, thay vì chỉ vuốt từng trang. */
export function ReaderOutlineSheet({
	bookTitle,
	entries,
	currentChapterIndex,
	currentSentenceIndex,
	coverage,
	onMarkRemainingKnown,
	onSelect,
	onClose,
}: ReaderOutlineSheetProps) {
	const listRef = useRef<HTMLDivElement | null>(null);
	const activeRef = useRef<HTMLButtonElement | null>(null);
	let activeId: string | null = null;
	for (const entry of entries) {
		if (
			entry.chapterIndex < currentChapterIndex ||
			(entry.chapterIndex === currentChapterIndex && entry.sentenceIndex <= currentSentenceIndex)
		) {
			activeId = entry.id;
		}
	}

	// Mở mục lục gần trang đang đọc thay vì luôn khởi đầu ở đầu sách.
	useEffect(() => {
		const list = listRef.current;
		const item = activeRef.current;
		if (!list || !item) {
			return;
		}
		list.scrollTop = Math.max(0, item.offsetTop - list.clientHeight / 3);
	}, []);

	return (
		<BottomSheet
			label="Mục lục"
			onClose={onClose}
			centerOnDesktop
			showHandle
			panelClassName="max-w-xl bg-white p-0 text-slate-900"
		>
			<div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white px-5 pt-1 pb-3">
				<div className="min-w-0">
					<h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
						<ListTree className="h-5 w-5 text-brand" /> Mục lục
					</h2>
					<p className="mt-0.5 truncate text-xs text-slate-500">{bookTitle}</p>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="Đóng mục lục"
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
				>
					<X className="h-4 w-4" />
				</button>
			</div>

			{coverage && coverage.totalTokens > 0 && (
				<div className="mx-4 mt-3 rounded-2xl bg-[#f5f8fa] p-3.5">
					<div className="flex items-start justify-between gap-2">
						<div>
							<div className="flex items-center gap-1.5">
								<p className="text-xs font-semibold text-slate-500">Từ vựng bạn đã biết</p>
								<InfoTip
									label="Từ vựng bạn đã biết"
									text="Đếm theo dạng gốc (lemma) của từ trong sách. Bạn có thể đánh dấu nhanh toàn bộ từ mới còn lại là đã biết nếu đã đọc hiểu hết (có nút Hoàn tác)."
								/>
							</div>
							<p className="mt-0.5 text-lg font-bold text-slate-900">
								{coverage.coverage}%{" "}
								<span className="text-xs font-medium text-slate-500">
									{coverage.knownWords}/{coverage.uniqueWords} từ
								</span>
							</p>
						</div>
						{coverage.knownWords > 0 && (
							<span className="rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-brand-strong ring-1 ring-brand/20">
								{coverageDifficultyLabel(coverage)}
							</span>
						)}
					</div>
					<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
						<div
							className="h-full rounded-full bg-brand"
							style={{ width: `${coverage.coverage}%` }}
						/>
					</div>
					<p className="mt-2 text-[11px] leading-relaxed text-slate-500">
						Còn {coverage.newWords} từ mới · {coverage.learningWords} từ đang học ·{" "}
						{coverage.ignoredWords} từ bỏ qua. Chạm từ trong lúc đọc và chọn “Đã biết” để tăng độ
						phủ.
					</p>
					{onMarkRemainingKnown && coverage.newWordKeys.length > 0 && (
						<button
							type="button"
							onClick={onMarkRemainingKnown}
							className="mt-2.5 w-full rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-strong"
						>
							Đánh dấu {coverage.newWordKeys.length} từ mới còn lại là đã biết
						</button>
					)}
				</div>
			)}

			<div
				ref={listRef}
				className="relative max-h-[64dvh] overflow-y-auto overscroll-contain px-3 pt-2 pb-4"
			>
				{entries.length === 0 ? (
					<p className="px-3 py-8 text-center text-sm text-slate-500">Sách này chưa có mục lục.</p>
				) : (
					<ul className="space-y-0.5">
						{entries.map((entry) => {
							const active = entry.id === activeId;
							const indentClass = entry.level <= 1 ? "" : entry.level === 2 ? "pl-3" : "pl-6";
							return (
								<li key={entry.id}>
									<button
										ref={active ? activeRef : undefined}
										type="button"
										onClick={() => onSelect(entry)}
										aria-current={active ? "location" : undefined}
										className={`flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left transition ${indentClass} ${
											active
												? "bg-brand-soft text-brand-strong"
												: "text-slate-700 hover:bg-slate-50"
										}`}
									>
										<span
											className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-brand" : "bg-slate-300"}`}
											aria-hidden="true"
										/>
										<span className="min-w-0 flex-1">
											<span
												className={`block text-[13px] leading-snug ${
													entry.level === 0 ? "font-bold" : "font-semibold"
												}`}
											>
												{entry.label}
											</span>
											{entry.hint && (
												<span className="mt-0.5 line-clamp-1 block text-[11px] text-slate-500">
													{entry.hint}
												</span>
											)}
										</span>
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</div>
		</BottomSheet>
	);
}
