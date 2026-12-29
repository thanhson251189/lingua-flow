import { Heart, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { BookCover } from "../../components/BookCover";
import { type BookStatsData, coverageForLevel, studyBand } from "../../lib/bookStats";
import type { Book, CefrLevel, ReadingProgress } from "../../types/models";

interface LibraryBookGridProps {
	totalBooksCount: number;
	filteredBooksCount: number;
	visibleBooks: Book[];
	variantsByDisplayId: Map<string, Book[]>;
	levelFilter: "ALL" | CefrLevel;
	progressMap: Record<string, ReadingProgress>;
	favoriteSet: ReadonlySet<string>;
	bookStatsData: BookStatsData | null;
	catalogError?: string | null;
	onRetryCatalog?: () => void;
	canLoadMore: boolean;
	remainingCount: number;
	onLoadMore: () => void;
	onOpenBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
	onToggleFavorite: (bookId: string) => void;
	onOpenCreateModal: () => void;
}

export function LibraryBookGrid({
	totalBooksCount,
	filteredBooksCount,
	visibleBooks,
	variantsByDisplayId,
	levelFilter,
	progressMap,
	favoriteSet,
	bookStatsData,
	catalogError,
	onRetryCatalog,
	canLoadMore,
	remainingCount,
	onLoadMore,
	onOpenBook,
	onDeleteBook,
	onToggleFavorite,
	onOpenCreateModal,
}: LibraryBookGridProps) {
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

	if (catalogError && totalBooksCount === 0) {
		return (
			<div className="mx-4 rounded-3xl border border-rose-200 bg-rose-50/70 p-8 text-center">
				<p className="text-sm font-semibold text-rose-800">Không tải được thư viện sách</p>
				<p className="mt-1 text-xs text-rose-700">Kiểm tra kết nối mạng của bạn rồi thử tải lại.</p>
				{onRetryCatalog && (
					<button
						type="button"
						onClick={onRetryCatalog}
						className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
					>
						<RefreshCw className="h-3.5 w-3.5" /> Thử lại
					</button>
				)}
			</div>
		);
	}

	if (filteredBooksCount === 0) {
		return (
			<div className="mx-4 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
				<Sparkles className="mx-auto mb-2 h-8 w-8 text-brand" />
				<p className="text-sm font-medium text-slate-700">
					Không tìm thấy truyện phù hợp với bộ lọc hiện tại
				</p>
				<button
					type="button"
					onClick={onOpenCreateModal}
					className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
				>
					Tạo bài đọc mới
				</button>
			</div>
		);
	}

	return (
		<>
			<div className="mb-3 flex items-center justify-between px-4 text-[11px] text-slate-500">
				<span>
					Đang hiện {visibleBooks.length.toLocaleString("vi-VN")} /{" "}
					{filteredBooksCount.toLocaleString("vi-VN")}
				</span>
			</div>

			<div className="grid grid-cols-3 gap-x-3 gap-y-5 px-4 sm:grid-cols-4">
				{visibleBooks.map((book) => {
					// Khi đang lọc theo cấp độ cụ thể (VD: B2), hiện đúng nhãn và mở thẳng bản B2 đó.
					const matchedVariant =
						levelFilter !== "ALL"
							? ((variantsByDisplayId.get(book.id) ?? [book]).find(
									(variant) => variant.level === levelFilter,
								) ?? book)
							: book;
					const percent = progressMap[book.id]?.percent ?? 0;
					const confirmingDelete = confirmDeleteId === book.id;
					const fitEntry = bookStatsData?.entries[matchedVariant.id];
					const fitCoverage = fitEntry ? coverageForLevel(fitEntry, matchedVariant.level) : null;
					const fitBand = fitCoverage !== null ? studyBand(fitCoverage) : null;
					return (
						<div key={book.id} className="relative">
							{/* Nút mở sách chỉ bọc bìa + tiêu đề; tim/xóa là phần tử anh em tuyệt đối
							    để không lồng <button> trong <button>. */}
							<button
								type="button"
								onClick={() => onOpenBook(matchedVariant)}
								className="block w-full text-left transition active:scale-[0.97]"
							>
								<div className="relative">
									<BookCover book={matchedVariant} className="w-full" />
									<span className="absolute top-1.5 left-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs">
										{matchedVariant.level}
									</span>
									{percent > 0 && (
										<span className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
											<span className="block h-full bg-brand" style={{ width: `${percent}%` }} />
										</span>
									)}
								</div>
								<p className="mt-1.5 line-clamp-2 h-8 text-[11px] leading-4 font-semibold text-slate-800">
									{book.title}
								</p>
								<p className="truncate text-[10px] text-slate-500">
									{book.author || "EWA Library"}
								</p>
								{fitBand === "Vừa sức" && (
									<p className="mt-0.5 text-[10px] font-semibold text-emerald-700">
										Vừa sức · {Math.round(fitCoverage ?? 0)}%
									</p>
								)}
							</button>

							<button
								type="button"
								onClick={() => onToggleFavorite(book.id)}
								aria-label={
									favoriteSet.has(book.id)
										? `Bỏ yêu thích ${book.title}`
										: `Yêu thích ${book.title}`
								}
								className={`absolute top-1 right-1 rounded-full p-1 backdrop-blur-xs transition ${
									favoriteSet.has(book.id)
										? "bg-rose-500 text-white"
										: "bg-black/35 text-white/90 hover:bg-rose-500"
								}`}
							>
								<Heart
									className="h-3 w-3"
									fill={favoriteSet.has(book.id) ? "currentColor" : "none"}
								/>
							</button>

							{!book.isAppewa && (
								<div className="mt-1 flex items-center gap-1">
									{confirmingDelete ? (
										<>
											<button
												type="button"
												onClick={() => {
													setConfirmDeleteId(null);
													onDeleteBook(book.id);
												}}
												className="flex-1 rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
											>
												Xóa thật
											</button>
											<button
												type="button"
												onClick={() => setConfirmDeleteId(null)}
												className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
											>
												Hủy
											</button>
										</>
									) : (
										<button
											type="button"
											onClick={() => setConfirmDeleteId(book.id)}
											aria-label={`Xóa sách ${book.title}`}
											className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600"
										>
											<Trash2 className="h-3 w-3" /> Xóa
										</button>
									)}
								</div>
							)}
						</div>
					);
				})}
			</div>

			{canLoadMore && (
				<div className="mt-6 flex justify-center px-4">
					<button
						type="button"
						onClick={onLoadMore}
						className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
					>
						Xem thêm ({remainingCount} tựa)
					</button>
				</div>
			)}
		</>
	);
}
