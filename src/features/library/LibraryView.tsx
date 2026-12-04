import { BookOpen, ChevronLeft, ChevronRight, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { AppewaShelf } from "../../lib/catalog";
import type { Book, CefrLevel, CoverAccent, ReadingProgress } from "../../types/models";
import { CreateStoryModal } from "./CreateStoryModal";

interface LibraryViewProps {
	books: Book[];
	shelves: AppewaShelf[];
	catalogLoading: boolean;
	progressMap: Record<string, ReadingProgress>;
	geminiApiKey: string;
	onOpenBook: (book: Book) => void;
	onAddBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
}

const LEVEL_FILTERS: Array<"ALL" | CefrLevel> = ["ALL", "A1", "A2", "B1", "B2", "C1"];
const PAGE_SIZE = 24;

const COVER_STYLES: Record<CoverAccent, string> = {
	amber: "from-amber-500 to-orange-600",
	emerald: "from-emerald-500 to-teal-600",
	indigo: "from-indigo-500 to-violet-600",
	rose: "from-rose-500 to-pink-600",
};

export function LibraryView({
	books,
	shelves,
	catalogLoading,
	progressMap,
	geminiApiKey,
	onOpenBook,
	onAddBook,
	onDeleteBook,
}: LibraryViewProps) {
	const [selectedLevel, setSelectedLevel] = useState<"ALL" | CefrLevel>("ALL");
	const [selectedShelfId, setSelectedShelfId] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [showCreateModal, setShowCreateModal] = useState(false);

	const levelCounts = useMemo(() => {
		const counts: Record<"ALL" | CefrLevel, number> = {
			ALL: books.length,
			A1: 0,
			A2: 0,
			B1: 0,
			B2: 0,
			C1: 0,
		};
		for (const book of books) {
			counts[book.level] += 1;
		}
		return counts;
	}, [books]);

	const filteredBooks = useMemo(() => {
		const needle = query.trim().toLowerCase();
		const shelfBookIds = selectedShelfId
			? new Set(shelves.find((shelf) => shelf.id === selectedShelfId)?.bookIds ?? [])
			: null;
		return books.filter((book) => {
			if (selectedLevel !== "ALL" && book.level !== selectedLevel) {
				return false;
			}
			if (shelfBookIds && !shelfBookIds.has(book.id)) {
				return false;
			}
			if (!needle) {
				return true;
			}
			return (
				book.title.toLowerCase().includes(needle) ||
				book.author.toLowerCase().includes(needle) ||
				book.description.toLowerCase().includes(needle)
			);
		});
	}, [books, selectedLevel, selectedShelfId, shelves, query]);

	/** Sách đang đọc dở (1–99%) để gợi ý đọc tiếp như trang chủ EWA. */
	const continueReading = useMemo(() => {
		const items: Array<{ book: Book; percent: number }> = [];
		for (const book of books) {
			const progress = progressMap[book.id];
			if (!progress || progress.percent <= 0 || progress.percent >= 100) {
				continue;
			}
			items.push({ book, percent: progress.percent });
		}
		return items.slice(0, 6);
	}, [books, progressMap]);

	const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	const pageBooks = filteredBooks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	function handleChangeLevel(level: "ALL" | CefrLevel) {
		setSelectedLevel(level);
		setPage(1);
	}

	function handleChangeShelf(shelfId: string | null) {
		setSelectedShelfId(shelfId);
		setPage(1);
	}

	function handleChangeQuery(nextQuery: string) {
		setQuery(nextQuery);
		setPage(1);
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-6 pb-28">
			<header className="mb-5 flex items-start justify-between gap-3">
				<div>
					<p className="text-xs font-semibold tracking-wider text-amber-600 uppercase">
						LinguaFlow
					</p>
					<h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
						Thư viện song ngữ
					</h1>
					<p className="mt-1 text-sm text-slate-500">
						{catalogLoading
							? "Đang tải thư viện song ngữ..."
							: `${books.length} truyện/bài song ngữ A1–C1 · Chạm từ để tra nghĩa & nghe đọc.`}
					</p>
				</div>

				<button
					type="button"
					onClick={() => setShowCreateModal(true)}
					className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
				>
					<Plus className="h-4 w-4" />
					Tạo bài
				</button>
			</header>

			<div className="relative mb-4">
				<Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
				<input
					type="search"
					value={query}
					onChange={(e) => handleChangeQuery(e.target.value)}
					placeholder="Tìm tên truyện hoặc tác giả (Aesop, Grimm, Sherlock, Chekhov...)"
					className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
				/>
			</div>

			{continueReading.length > 0 && (
				<section className="mb-5">
					<div className="mb-2 flex items-center justify-between">
						<h2 className="text-sm font-semibold text-slate-800">Đang đọc</h2>
						<span className="text-[11px] text-slate-500">
							{continueReading.length} sách dở dang
						</span>
					</div>
					<div className="flex gap-3 overflow-x-auto pb-1">
						{continueReading.map(({ book, percent }) => (
							<button
								key={book.id}
								type="button"
								onClick={() => onOpenBook(book)}
								className="w-44 shrink-0 rounded-2xl bg-white p-3 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
							>
								<p className="text-[10px] font-bold text-amber-600">{book.level}</p>
								<p className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-900">
									{book.title}
								</p>
								<div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
									<div
										className="h-full rounded-full bg-amber-500"
										style={{ width: `${percent}%` }}
									/>
								</div>
								<p className="mt-1 text-[10px] text-slate-500">{percent}% · Đọc tiếp</p>
							</button>
						))}
					</div>
				</section>
			)}

			{shelves.length > 0 && (
				<div className="mb-3">
					<p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
						Kệ sách chủ đề
					</p>
					<div className="flex gap-2 overflow-x-auto pb-1">
						<button
							type="button"
							onClick={() => handleChangeShelf(null)}
							className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								selectedShelfId === null
									? "bg-indigo-600 text-white shadow-xs"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							Tất cả kệ
						</button>
						{shelves.map((shelf) => {
							const active = selectedShelfId === shelf.id;
							return (
								<button
									key={shelf.id}
									type="button"
									onClick={() => handleChangeShelf(shelf.id)}
									className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
										active
											? "bg-indigo-600 text-white shadow-xs"
											: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									{shelf.title} ({shelf.bookIds.length})
								</button>
							);
						})}
					</div>
				</div>
			)}

			<div className="mb-4 flex gap-2 overflow-x-auto pb-1">
				{LEVEL_FILTERS.map((lv) => {
					const active = selectedLevel === lv;
					return (
						<button
							key={lv}
							type="button"
							onClick={() => handleChangeLevel(lv)}
							className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								active
									? "bg-amber-500 text-white shadow-xs"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{lv === "ALL" ? `Tất cả (${levelCounts.ALL})` : `${lv} (${levelCounts[lv]})`}
						</button>
					);
				})}
			</div>

			{filteredBooks.length === 0 ? (
				<div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
					<Sparkles className="mx-auto mb-2 h-8 w-8 text-amber-500" />
					<p className="text-sm font-medium text-slate-700">
						Không tìm thấy truyện phù hợp với bộ lọc hiện tại
					</p>
					<button
						type="button"
						onClick={() => setShowCreateModal(true)}
						className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600"
					>
						Tạo truyện mới bằng AI
					</button>
				</div>
			) : (
				<>
					<div className="mb-3 flex items-center justify-between text-xs text-slate-500">
						<span>
							Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
							{Math.min(safePage * PAGE_SIZE, filteredBooks.length)} / {filteredBooks.length} truyện
						</span>
						{totalPages > 1 && (
							<span>
								Trang {safePage}/{totalPages}
							</span>
						)}
					</div>

					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						{pageBooks.map((book) => {
							const progress = progressMap[book.id];
							const percent = progress?.percent ?? 0;
							const chapterCount = book.chapterCount ?? book.chapters.length;
							const sentenceCount =
								book.sentenceCount ??
								book.chapters.reduce((sum, ch) => sum + ch.sentences.length, 0);

							return (
								<article
									key={book.id}
									className="group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
								>
									<button
										type="button"
										onClick={() => onOpenBook(book)}
										className="flex flex-1 flex-col text-left"
									>
										<div
											className={`relative flex h-32 flex-col justify-between bg-gradient-to-br p-4 text-white ${COVER_STYLES[book.coverAccent]}`}
										>
											<div className="flex items-center justify-between">
												<div className="flex items-center gap-1.5">
													<span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-xs">
														{book.level}
													</span>
													{book.isAppewa && (
														<span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold tracking-wide">
															EWA
														</span>
													)}
												</div>
												<span className="text-[11px] font-medium text-white/90">
													{chapterCount} phần · {sentenceCount} câu
												</span>
											</div>
											<div>
												<h2 className="font-reader line-clamp-2 text-xl leading-snug font-semibold">
													{book.title}
												</h2>
												<p className="mt-0.5 truncate text-[11px] text-white/85">{book.author}</p>
											</div>
										</div>

										<div className="flex flex-1 flex-col justify-between p-4">
											<p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
												{book.description}
											</p>

											<div className="mt-4">
												<div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
													<span className="inline-flex items-center gap-1 font-medium text-slate-700">
														<BookOpen className="h-3.5 w-3.5 text-amber-500" />
														{percent > 0 ? "Đọc tiếp" : "Bắt đầu đọc"}
													</span>
													<span>{percent}%</span>
												</div>
												<div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
													<div
														className="h-full rounded-full bg-amber-500 transition-all"
														style={{ width: `${percent}%` }}
													/>
												</div>
											</div>
										</div>
									</button>

									{!book.isSample && !book.isCatalog && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												onDeleteBook(book.id);
											}}
											aria-label={`Xóa sách ${book.title}`}
											className="absolute top-3 right-3 rounded-full bg-black/25 p-1.5 text-white/90 backdrop-blur-xs transition hover:bg-rose-600"
										>
											<Trash2 className="h-3.5 w-3.5" />
										</button>
									)}
								</article>
							);
						})}
					</div>

					{totalPages > 1 && (
						<div className="mt-6 flex items-center justify-center gap-3">
							<button
								type="button"
								disabled={safePage <= 1}
								onClick={() => {
									setPage((p) => Math.max(1, p - 1));
									window.scrollTo({ top: 0, behavior: "smooth" });
								}}
								className="inline-flex items-center gap-1 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-40"
							>
								<ChevronLeft className="h-4 w-4" />
								Trang trước
							</button>
							<span className="text-xs font-semibold text-slate-600">
								{safePage} / {totalPages}
							</span>
							<button
								type="button"
								disabled={safePage >= totalPages}
								onClick={() => {
									setPage((p) => Math.min(totalPages, p + 1));
									window.scrollTo({ top: 0, behavior: "smooth" });
								}}
								className="inline-flex items-center gap-1 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-40"
							>
								Trang sau
								<ChevronRight className="h-4 w-4" />
							</button>
						</div>
					)}
				</>
			)}

			{showCreateModal && (
				<CreateStoryModal
					geminiApiKey={geminiApiKey}
					onClose={() => setShowCreateModal(false)}
					onCreated={(book) => {
						onAddBook(book);
						setShowCreateModal(false);
						onOpenBook(book);
					}}
				/>
			)}
		</div>
	);
}
