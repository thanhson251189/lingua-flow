import { ListTree, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import type { ReaderOutlineEntry } from "./readingNavigation";

interface ReaderOutlineSheetProps {
	bookTitle: string;
	entries: ReaderOutlineEntry[];
	currentChapterIndex: number;
	currentSentenceIndex: number;
	onSelect: (entry: ReaderOutlineEntry) => void;
	onClose: () => void;
}

/** Mục lục / danh sách trang để nhảy nhanh tới đoạn muốn đọc, thay vì chỉ vuốt từng trang. */
export function ReaderOutlineSheet({
	bookTitle,
	entries,
	currentChapterIndex,
	currentSentenceIndex,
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
