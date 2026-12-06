import { Heart, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { listContinueReading } from "../../lib/readingStats";
import type { Book, CefrLevel, ReadingProgress } from "../../types/models";
import { CreateStoryModal } from "./CreateStoryModal";

interface LibraryViewProps {
	/** Bản đại diện của mỗi tựa. */
	books: Book[];
	/** Mọi bản cấp độ của từng bản đại diện (để lọc/đếm theo cấp độ đúng). */
	variantsByDisplayId: Map<string, Book[]>;
	/** Tổng số bản (mỗi tựa có thể có nhiều bản cấp độ). */
	totalBooks: number;
	catalogLoading: boolean;
	progressMap: Record<string, ReadingProgress>;
	favorites: string[];
	geminiApiKey: string;
	/** Bộ lọc cấp độ do App giữ, để trang chủ mở thẳng thư viện theo trình độ người dùng. */
	levelFilter: "ALL" | CefrLevel;
	onLevelFilterChange: (level: "ALL" | CefrLevel) => void;
	onOpenBook: (book: Book) => void;
	onAddBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
	onToggleFavorite: (bookId: string) => void;
}

// Catalog hiện không có sách C1 nên không hiện bộ lọc này (sách tự tạo vẫn được đếm riêng).
const LEVEL_FILTERS: Array<"ALL" | CefrLevel> = ["ALL", "A1", "A2", "B1", "B2"];
const PAGE_SIZE = 24;

type ContentKind = "all" | "books" | "articles" | "favorites";

const CONTENT_TABS: Array<{ id: ContentKind; label: string }> = [
	{ id: "all", label: "Tất cả" },
	{ id: "books", label: "Sách" },
	{ id: "articles", label: "Bài viết" },
	{ id: "favorites", label: "Yêu thích" },
];

function contentKindOf(book: Book): "books" | "articles" {
	if (book.form === "article" || book.form === "topic") {
		return "articles";
	}
	return "books";
}

export function LibraryView({
	books,
	variantsByDisplayId,
	totalBooks,
	catalogLoading,
	progressMap,
	favorites,
	geminiApiKey,
	levelFilter,
	onLevelFilterChange,
	onOpenBook,
	onAddBook,
	onDeleteBook,
	onToggleFavorite,
}: LibraryViewProps) {
	const [contentKind, setContentKind] = useState<ContentKind>("all");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [showCreateModal, setShowCreateModal] = useState(false);
	const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
	const searchRef = useRef<HTMLInputElement>(null);

	const levelCounts = useMemo(() => {
		// Đếm theo "tựa có ít nhất một bản ở cấp đó" để lọc B2 ra đủ số tựa, không chỉ bản đại diện.
		const counts: Partial<Record<CefrLevel, number>> = {};
		for (const book of books) {
			const levels = new Set(
				(variantsByDisplayId.get(book.id) ?? [book]).map((variant) => variant.level),
			);
			for (const level of levels) {
				counts[level] = (counts[level] ?? 0) + 1;
			}
		}
		return counts;
	}, [books, variantsByDisplayId]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Map truyền từ App, chỉ thay khi dữ liệu đổi
	const filteredBooks = useMemo(() => {
		const needle = query.trim().toLowerCase();
		return books.filter((book) => {
			if (
				levelFilter !== "ALL" &&
				!(variantsByDisplayId.get(book.id) ?? [book]).some(
					(variant) => variant.level === levelFilter,
				)
			) {
				return false;
			}
			if (contentKind === "favorites" && !favoriteSet.has(book.id)) {
				return false;
			}
			if (
				contentKind !== "all" &&
				contentKind !== "favorites" &&
				contentKindOf(book) !== contentKind
			) {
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
	}, [books, levelFilter, contentKind, favoriteSet, query]);

	const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	const pageBooks = filteredBooks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	// EWA mở đầu thư viện bằng dải "Đọc tiếp" — giữ lại sau khi trang chủ gộp vào đây.
	const continueBooks = useMemo(() => {
		const byId = new Map(books.map((book) => [book.id, book]));
		const items: Array<{ book: Book; percent: number }> = [];
		for (const item of listContinueReading(books, progressMap, 12)) {
			const book = byId.get(item.id);
			if (!book) continue;
			items.push({ book, percent: item.percent });
			if (items.length >= 5) break;
		}
		return items;
	}, [books, progressMap]);

	function handleChangeLevel(level: "ALL" | CefrLevel) {
		onLevelFilterChange(level);
		setPage(1);
	}

	function handleChangeKind(kind: ContentKind) {
		setContentKind(kind);
		setPage(1);
	}

	function handleChangeQuery(nextQuery: string) {
		setQuery(nextQuery);
		setPage(1);
	}

	function loadMore() {
		setPage((current) => Math.min(totalPages, current + 1));
	}

	return (
		<div className="mx-auto max-w-2xl pt-5 pb-28">
			<header className="mb-4 flex items-start justify-between gap-3 px-4">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Thư viện</h1>
					<p className="mt-1 text-xs text-slate-500">
						{catalogLoading
							? "Đang tải thư viện song ngữ..."
							: `${books.length.toLocaleString("vi-VN")} tựa · ${totalBooks.toLocaleString("vi-VN")} bản song ngữ A1–C1 · chạm từ để tra nghĩa`}
					</p>
				</div>
				<button
					type="button"
					onClick={() => setShowCreateModal(true)}
					className="flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-strong"
				>
					<Plus className="h-4 w-4" />
					Tạo bài
				</button>
			</header>

			<div className="mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{[
					{ id: "search" as const, label: "Tìm kiếm", icon: "🔍" },
					{ id: "books" as const, label: "Sách", icon: "📖" },
					{ id: "favorites" as const, label: "Mục yêu thích", icon: "❤️" },
					{ id: "articles" as const, label: "Bài viết", icon: "📝" },
				].map((item) => {
					const active = item.id === "search" ? false : contentKind === item.id;
					return (
						<button
							key={item.id}
							type="button"
							onClick={() => {
								if (item.id === "search") {
									searchRef.current?.focus();
									return;
								}
								handleChangeKind(item.id);
							}}
							className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ring-1 transition ${
								active
									? "bg-slate-900 text-white ring-slate-900"
									: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							<span>{item.icon}</span>
							{item.label}
						</button>
					);
				})}
			</div>

			<div className="relative mx-4 mb-4 overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-purple-500 px-4 py-3 text-white">
				<p className="text-sm font-bold">Bứt phá lên nào!</p>
				<p className="text-[11px] text-white/90">Lấy sách ngay để có kết quả vượt trội</p>
				<span className="pointer-events-none absolute -top-2 right-2 text-5xl">🚀</span>
			</div>

			{continueBooks.length > 0 && (
				<section className="mb-4">
					<div className="mb-2 flex items-center justify-between px-4">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Đọc tiếp
						</p>
						<span className="text-[10px] text-slate-400">{continueBooks.length} sách</span>
					</div>
					<div className="flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						{continueBooks.map(({ book, percent }) => (
							<button
								key={book.id}
								type="button"
								onClick={() => onOpenBook(book)}
								className="w-24 shrink-0 text-left"
							>
								<BookCover book={book} className="h-36 w-24" />
								<p className="mt-1 line-clamp-2 text-[11px] font-semibold text-slate-700">
									{book.title}
								</p>
								<div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200">
									<div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
								</div>
								<p className="text-[10px] text-slate-500">{percent}%</p>
							</button>
						))}
					</div>
				</section>
			)}

			<div className="relative mx-4 mb-3">
				<Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
				<input
					ref={searchRef}
					type="search"
					value={query}
					onChange={(e) => handleChangeQuery(e.target.value)}
					placeholder="Tìm tên truyện, tác giả, chủ đề..."
					className="w-full rounded-full border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
				/>
			</div>

			<div className="mb-3 flex gap-2 px-4">
				{CONTENT_TABS.map((tab) => {
					const active = contentKind === tab.id;
					return (
						<button
							key={tab.id}
							type="button"
							onClick={() => handleChangeKind(tab.id)}
							className={`flex-1 rounded-full py-2 text-xs font-semibold transition ${
								active
									? "bg-slate-900 text-white shadow-sm"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{tab.label}
						</button>
					);
				})}
			</div>

			<div className="mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{LEVEL_FILTERS.map((lv) => {
					const active = levelFilter === lv;
					return (
						<button
							key={lv}
							type="button"
							onClick={() => handleChangeLevel(lv)}
							className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								active
									? "bg-brand text-white shadow-xs"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{lv === "ALL" ? `Tất cả (${books.length})` : `${lv} (${levelCounts[lv] ?? 0})`}
						</button>
					);
				})}
			</div>

			{filteredBooks.length === 0 ? (
				<div className="mx-4 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
					<Sparkles className="mx-auto mb-2 h-8 w-8 text-brand" />
					<p className="text-sm font-medium text-slate-700">
						Không tìm thấy truyện phù hợp với bộ lọc hiện tại
					</p>
					<button
						type="button"
						onClick={() => setShowCreateModal(true)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Tạo truyện mới bằng AI
					</button>
				</div>
			) : (
				<>
					<div className="mb-3 flex items-center justify-between px-4 text-[11px] text-slate-500">
						<span>
							{safePage * PAGE_SIZE - PAGE_SIZE + 1}–
							{Math.min(safePage * PAGE_SIZE, filteredBooks.length)} /{" "}
							{filteredBooks.length.toLocaleString("vi-VN")}
						</span>
						<span>
							Trang {safePage}/{totalPages}
						</span>
					</div>

					<div className="grid grid-cols-3 gap-x-3 gap-y-5 px-4 sm:grid-cols-4">
						{pageBooks.map((book) => {
							const percent = progressMap[book.id]?.percent ?? 0;
							return (
								<div key={book.id} className="relative">
									{/* Nút mở sách chỉ bọc bìa + tiêu đề; tim/xóa là phần tử anh em tuyệt đối
									    để không lồng <button> trong <button>. */}
									<button
										type="button"
										onClick={() => onOpenBook(book)}
										className="block w-full text-left transition active:scale-[0.97]"
									>
										<div className="relative">
											<BookCover book={book} className="w-full" />
											<span className="absolute top-1.5 left-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs">
												{book.level}
											</span>
											{percent > 0 && (
												<span className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
													<span
														className="block h-full bg-brand"
														style={{ width: `${percent}%` }}
													/>
												</span>
											)}
										</div>
										<p className="mt-1.5 line-clamp-2 h-8 text-[11px] leading-4 font-semibold text-slate-800">
											{book.title}
										</p>
										<p className="truncate text-[10px] text-slate-500">
											{book.author || "EWA Library"}
										</p>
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
										<button
											type="button"
											onClick={() => onDeleteBook(book.id)}
											aria-label={`Xóa sách ${book.title}`}
											className="absolute -top-1 -right-1 rounded-full bg-slate-900/80 p-1 text-white/90 transition hover:bg-rose-600"
										>
											<Trash2 className="h-3 w-3" />
										</button>
									)}
								</div>
							);
						})}
					</div>

					{safePage < totalPages && (
						<div className="mt-6 flex justify-center px-4">
							<button
								type="button"
								onClick={loadMore}
								className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
							>
								Xem thêm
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
