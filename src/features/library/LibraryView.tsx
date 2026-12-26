import {
	ArrowRight,
	ChevronDown,
	ChevronUp,
	FileUp,
	Heart,
	Plus,
	RefreshCw,
	Search,
	Sparkles,
	Trash2,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { InfoTip } from "../../components/InfoTip";
import { useBackHandler } from "../../lib/backStack";
import {
	coverageForLevel,
	i1Distance,
	isComfortableBook,
	studyBand,
	useBookStats,
} from "../../lib/bookStats";
import {
	type CatalogCompilation,
	type CatalogGenre,
	type CatalogShelf,
	fetchCatalogCompilations,
	fetchCatalogGenres,
	fetchCatalogShelves,
} from "../../lib/catalog";
import { listContinueReading } from "../../lib/readingStats";
import { foldSearchText } from "../../lib/text";
import type { Book, CefrLevel, ReadingProgress, SavedWord } from "../../types/models";
import { CreateStoryModal } from "./CreateStoryModal";
import { ImportWorkbenchModal } from "./ImportWorkbenchModal";

interface LibraryViewProps {
	/** Bản đại diện của mỗi tựa. */
	books: Book[];
	/** Mọi bản cấp độ của từng bản đại diện (để lọc/đếm theo cấp độ đúng). */
	variantsByDisplayId: Map<string, Book[]>;
	/** Tổng số bản (mỗi tựa có thể có nhiều bản cấp độ). */
	totalBooks: number;
	catalogLoading: boolean;
	catalogError?: string | null;
	onRetryCatalog?: () => void;
	progressMap: Record<string, ReadingProgress>;
	/** Trình độ hiện tại để gợi ý sách i+1 (mặc định A1 nếu chưa onboarding). */
	userLevel?: CefrLevel;
	favorites: string[];
	savedWords: SavedWord[];
	geminiApiKey: string;
	onOpenBook: (book: Book) => void;
	onAddBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
	onToggleFavorite: (bookId: string) => void;
	onOpenSettings?: () => void;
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
	catalogError,
	onRetryCatalog,
	progressMap,
	userLevel = "A1",
	favorites,
	savedWords,
	geminiApiKey,
	onOpenBook,
	onAddBook,
	onDeleteBook,
	onToggleFavorite,
	onOpenSettings,
}: LibraryViewProps) {
	const [levelFilter, setLevelFilter] = useState<"ALL" | CefrLevel>("ALL");
	const [contentKind, setContentKind] = useState<ContentKind>("all");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [showCreateModal, setShowCreateModal] = useState(false);
	const [showImportModal, setShowImportModal] = useState(false);
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
	const [fitOnly, setFitOnly] = useState(false);
	const [genres, setGenres] = useState<CatalogGenre[]>([]);
	const [compilations, setCompilations] = useState<CatalogCompilation[]>([]);
	const [shelves, setShelves] = useState<CatalogShelf[]>([]);
	const [genreId, setGenreId] = useState<string | null>(null);
	const [compilationId, setCompilationId] = useState<string | null>(null);
	const [shelfId, setShelfId] = useState<string | null>(null);
	const [showFilters, setShowFilters] = useState(false);
	const bookStatsData = useBookStats();
	const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

	useBackHandler(showCreateModal, () => setShowCreateModal(false));
	useBackHandler(showImportModal, () => setShowImportModal(false));

	useEffect(() => {
		let cancelled = false;
		void Promise.all([fetchCatalogGenres(), fetchCatalogCompilations(), fetchCatalogShelves()])
			.then(([genreList, compilationList, shelfList]) => {
				if (cancelled) return;
				setGenres(genreList.filter((item) => item.bookIds.length > 0));
				setCompilations(compilationList.filter((item) => item.bookIds.length > 0));
				setShelves(shelfList.filter((item) => item.bookIds.length > 0));
			})
			.catch((error: unknown) =>
				console.warn("Không tải được bộ lọc thể loại/tuyển tập/kệ sách:", error),
			);
		return () => {
			cancelled = true;
		};
	}, []);

	const activeGenre = useMemo(
		() => genres.find((item) => item.id === genreId) ?? null,
		[genres, genreId],
	);
	const activeCompilation = useMemo(
		() => compilations.find((item) => item.id === compilationId) ?? null,
		[compilations, compilationId],
	);
	const activeShelf = useMemo(
		() => shelves.find((item) => item.id === shelfId) ?? null,
		[shelves, shelfId],
	);
	const activeGenreIds = useMemo(
		() => (activeGenre ? new Set(activeGenre.bookIds) : null),
		[activeGenre],
	);
	const activeCompilationIds = useMemo(
		() => (activeCompilation ? new Set(activeCompilation.bookIds) : null),
		[activeCompilation],
	);
	const activeShelfIds = useMemo(
		() => (activeShelf ? new Set(activeShelf.bookIds) : null),
		[activeShelf],
	);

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

	const filteredBooks = useMemo(() => {
		const needle = foldSearchText(query.trim());
		const base = books.filter((book) => {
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
			if (
				activeGenreIds &&
				!(variantsByDisplayId.get(book.id) ?? [book]).some((variant) =>
					activeGenreIds.has(variant.id),
				)
			) {
				return false;
			}
			if (
				activeCompilationIds &&
				!(variantsByDisplayId.get(book.id) ?? [book]).some((variant) =>
					activeCompilationIds.has(variant.id),
				)
			) {
				return false;
			}
			if (
				activeShelfIds &&
				!(variantsByDisplayId.get(book.id) ?? [book]).some((variant) =>
					activeShelfIds.has(variant.id),
				)
			) {
				return false;
			}
			if (!needle) {
				return true;
			}
			return (
				foldSearchText(book.title).includes(needle) ||
				foldSearchText(book.author).includes(needle) ||
				foldSearchText(book.description).includes(needle)
			);
		});

		if (!fitOnly || !bookStatsData) {
			return base;
		}
		const targetLevel = levelFilter === "ALL" ? userLevel : levelFilter;
		return base
			.filter((book) => {
				const variants = variantsByDisplayId.get(book.id) ?? [book];
				const variant = variants.find((item) => item.level === targetLevel) ?? book;
				const entry = bookStatsData.entries[variant.id];
				return entry ? isComfortableBook(entry, targetLevel) : false;
			})
			.sort((a, b) => {
				const variantsA = variantsByDisplayId.get(a.id) ?? [a];
				const variantsB = variantsByDisplayId.get(b.id) ?? [b];
				const entryA =
					bookStatsData.entries[(variantsA.find((item) => item.level === targetLevel) ?? a).id];
				const entryB =
					bookStatsData.entries[(variantsB.find((item) => item.level === targetLevel) ?? b).id];
				const distA = entryA ? i1Distance(entryA, targetLevel) : Number.POSITIVE_INFINITY;
				const distB = entryB ? i1Distance(entryB, targetLevel) : Number.POSITIVE_INFINITY;
				return distA - distB;
			});
	}, [
		books,
		levelFilter,
		contentKind,
		favoriteSet,
		query,
		fitOnly,
		bookStatsData,
		userLevel,
		variantsByDisplayId,
		activeGenreIds,
		activeCompilationIds,
		activeShelfIds,
	]);

	const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	// "Xem thêm" nối tiếp danh sách thay vì thay thế trang cũ để người dùng không mất các cuốn đầu.
	const visibleBooks = filteredBooks.slice(0, safePage * PAGE_SIZE);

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
		setLevelFilter(level);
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

	const featuredBook = continueBooks[0]?.book ?? filteredBooks[0] ?? books[0] ?? null;

	return (
		<div className="mx-auto max-w-2xl pt-5 pb-28">
			<header className="mb-4 flex items-start justify-between gap-3 px-4">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Thư viện</h1>
					<p className="mt-1 text-xs text-slate-500">
						{catalogLoading
							? "Đang tải thư viện song ngữ..."
							: `${books.length.toLocaleString("vi-VN")} tựa · ${totalBooks.toLocaleString("vi-VN")} bản song ngữ A1–B2 · chạm từ để tra nghĩa`}
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-1.5">
					<button
						type="button"
						onClick={() => setShowImportModal(true)}
						className="flex items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
					>
						<FileUp className="h-4 w-4" />
						Nhập tệp
					</button>
					<button
						type="button"
						onClick={() => setShowCreateModal(true)}
						className="flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-strong"
					>
						<Plus className="h-4 w-4" />
						Tạo bài
					</button>
				</div>
			</header>

			{continueBooks.length === 0 && featuredBook && (
				<button
					type="button"
					onClick={() => onOpenBook(featuredBook)}
					className="relative mx-4 mb-4 flex w-[calc(100%-2rem)] items-center justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-purple-500 px-4 py-3 text-left text-white transition hover:opacity-95 active:scale-[0.99]"
				>
					<div className="min-w-0">
						<p className="text-sm font-bold">Bắt đầu đọc cuốn đầu tiên</p>
						<p className="truncate text-[11px] text-white/90">{featuredBook.title}</p>
					</div>
					<span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Mở <ArrowRight className="h-3.5 w-3.5" />
					</span>
				</button>
			)}

			{continueBooks.length > 0 && (
				<section className="mb-4">
					<div className="mb-2 flex items-center justify-between px-4">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Đọc tiếp
						</p>
						<span className="text-[10px] text-slate-400">{continueBooks.length} sách</span>
					</div>
					{/* items-start + flex-col để <button> không bị kéo giãn và căn giữa nội dung theo cột cao nhất. */}
					<div className="flex items-start gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						{continueBooks.map(({ book, percent }) => (
							<button
								key={book.id}
								type="button"
								onClick={() => onOpenBook(book)}
								className="flex w-24 shrink-0 flex-col text-left"
							>
								<BookCover book={book} className="h-36 w-24" />
								<p className="mt-1 line-clamp-2 h-8 text-[11px] leading-4 font-semibold text-slate-700">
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
				{bookStatsData && (
					<span className="inline-flex shrink-0 items-center gap-1">
						<button
							type="button"
							onClick={() => {
								setFitOnly((value) => !value);
								setPage(1);
							}}
							aria-pressed={fitOnly}
							className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								fitOnly
									? "bg-emerald-600 text-white shadow-xs"
									: "bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"
							}`}
						>
							{fitOnly ? "✓ " : ""}Vừa sức · {levelFilter === "ALL" ? userLevel : levelFilter}
						</button>
						<InfoTip
							label="Sách vừa sức i+1"
							text="Lọc những cuốn có khoảng 95–98% từ thuộc nhóm từ phổ biến phù hợp cấp độ của bạn (ước tính từ wordfreq) — đủ dễ để đọc trôi chảy và vẫn học được từ mới."
						/>
					</span>
				)}
			</div>

			{fitOnly && (
				<p className="mb-3 px-4 text-[11px] leading-relaxed text-emerald-700">
					Đang lọc sách i+1: 95–98% token thuộc top từ phổ biến của cấp{" "}
					{levelFilter === "ALL" ? userLevel : levelFilter} (ước tính theo wordfreq).
				</p>
			)}

			{(compilations.length > 0 || genres.length > 0 || shelves.length > 0) && (
				<div className="mb-3 px-4">
					<button
						type="button"
						aria-expanded={showFilters}
						onClick={() => setShowFilters((value) => !value)}
						className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							showFilters || activeGenre || activeCompilation || activeShelf
								? "bg-slate-900 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
						}`}
					>
						Kệ, Tuyển tập & Thể loại
						{(activeGenre ? 1 : 0) + (activeCompilation ? 1 : 0) + (activeShelf ? 1 : 0) > 0 && (
							<span className="rounded-full bg-white/20 px-1.5 text-[10px]">
								{(activeGenre ? 1 : 0) + (activeCompilation ? 1 : 0) + (activeShelf ? 1 : 0)}
							</span>
						)}
						{showFilters ? (
							<ChevronUp className="h-3.5 w-3.5" />
						) : (
							<ChevronDown className="h-3.5 w-3.5" />
						)}
					</button>
				</div>
			)}

			{showFilters && compilations.length > 0 && (
				<section className="mb-3">
					<div className="mb-1.5 flex items-center gap-1.5 px-4">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Tuyển tập
						</p>
						<InfoTip
							label="Tuyển tập"
							text="Các bộ sách chọn lọc theo chủ đề của EWA. Bấm vào để lọc nhanh danh sách sách thuộc tuyển tập đó."
						/>
					</div>
					<div className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						{compilations.map((comp) => {
							const active = compilationId === comp.id;
							return (
								<button
									key={comp.id}
									type="button"
									aria-pressed={active}
									onClick={() => {
										setCompilationId((curr) => (curr === comp.id ? null : comp.id));
										setPage(1);
									}}
									className={`flex shrink-0 items-center gap-2 rounded-2xl px-3 py-2 text-left ring-1 transition ${
										active
											? "bg-slate-900 text-white ring-slate-900"
											: "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									{comp.image && (
										<img
											src={comp.image}
											alt=""
											className="h-9 w-7 shrink-0 rounded-md object-cover"
										/>
									)}
									<span className="min-w-0">
										<span className="block max-w-[140px] truncate text-xs font-bold">
											{comp.title}
										</span>
										<span
											className={
												active ? "text-[10px] text-white/75" : "text-[10px] text-slate-500"
											}
										>
											{comp.bookIds.length} sách
										</span>
									</span>
								</button>
							);
						})}
					</div>
				</section>
			)}

			{showFilters && genres.length > 0 && (
				<section className="mb-3">
					<div className="mb-1.5 flex items-center gap-1.5 px-4">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Thể loại
						</p>
						<InfoTip
							label="Thể loại"
							text="Lọc sách và bài viết theo 29 thể loại từ EWA (ví dụ Văn học, Phiêu lưu, Công nghệ, Du lịch). Đã gom đủ các bản cấp độ cùng tựa."
						/>
					</div>
					<div className="flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						<button
							type="button"
							aria-pressed={genreId === null}
							onClick={() => {
								setGenreId(null);
								setPage(1);
							}}
							className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
								genreId === null
									? "bg-slate-900 text-white"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							Mọi thể loại
						</button>
						{genres.map((genre) => {
							const active = genreId === genre.id;
							return (
								<button
									key={genre.id}
									type="button"
									aria-pressed={active}
									onClick={() => {
										setGenreId((curr) => (curr === genre.id ? null : genre.id));
										setPage(1);
									}}
									className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
										active
											? "bg-violet-600 text-white"
											: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									{genre.label}
								</button>
							);
						})}
					</div>
				</section>
			)}

			{showFilters && shelves.length > 0 && (
				<section className="mb-3">
					<div className="mb-1.5 flex items-center gap-1.5 px-4">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Kệ sách chủ đề
						</p>
						<InfoTip
							label="Kệ sách chủ đề"
							text="Các kệ sách chủ đề từ EWA (ví dụ Câu lạc bộ đọc, Truyện ngắn, Trinh thám & Kinh dị). Bấm để lọc nhanh."
						/>
					</div>
					<div className="flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
						<button
							type="button"
							aria-pressed={shelfId === null}
							onClick={() => {
								setShelfId(null);
								setPage(1);
							}}
							className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
								shelfId === null
									? "bg-slate-900 text-white"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							Mọi kệ
						</button>
						{shelves.map((shelf) => {
							const active = shelfId === shelf.id;
							return (
								<button
									key={shelf.id}
									type="button"
									aria-pressed={active}
									onClick={() => {
										setShelfId((curr) => (curr === shelf.id ? null : shelf.id));
										setPage(1);
									}}
									className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
										active
											? "bg-brand text-white"
											: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
									}`}
								>
									{shelf.title}
								</button>
							);
						})}
					</div>
				</section>
			)}

			{(activeGenre || activeCompilation || activeShelf) && (
				<div className="mb-3 flex flex-wrap gap-1.5 px-4">
					{activeShelf && (
						<button
							type="button"
							onClick={() => {
								setShelfId(null);
								setPage(1);
							}}
							className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							{activeShelf.title}
							<X className="h-3 w-3" />
						</button>
					)}
					{activeCompilation && (
						<button
							type="button"
							onClick={() => {
								setCompilationId(null);
								setPage(1);
							}}
							className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							Tuyển tập: {activeCompilation.title} <X className="h-3 w-3" />
						</button>
					)}
					{activeGenre && (
						<button
							type="button"
							onClick={() => {
								setGenreId(null);
								setPage(1);
							}}
							className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							Thể loại: {activeGenre.label} <X className="h-3 w-3" />
						</button>
					)}
				</div>
			)}

			{catalogError && books.length === 0 ? (
				<div className="mx-4 rounded-3xl border border-rose-200 bg-rose-50/70 p-8 text-center">
					<p className="text-sm font-semibold text-rose-800">Không tải được thư viện sách</p>
					<p className="mt-1 text-xs text-rose-700">
						Kiểm tra kết nối mạng của bạn rồi thử tải lại.
					</p>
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
			) : filteredBooks.length === 0 ? (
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
						Tạo bài đọc mới
					</button>
				</div>
			) : (
				<>
					<div className="mb-3 flex items-center justify-between px-4 text-[11px] text-slate-500">
						<span>
							Đang hiện {visibleBooks.length.toLocaleString("vi-VN")} /{" "}
							{filteredBooks.length.toLocaleString("vi-VN")}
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
							const fitCoverage = fitEntry
								? coverageForLevel(fitEntry, matchedVariant.level)
								: null;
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

					{safePage < totalPages && (
						<div className="mt-6 flex justify-center px-4">
							<button
								type="button"
								onClick={loadMore}
								className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
							>
								Xem thêm ({Math.min(PAGE_SIZE, filteredBooks.length - visibleBooks.length)} tựa)
							</button>
						</div>
					)}
				</>
			)}

			{showImportModal && (
				<ImportWorkbenchModal
					defaultLevel={userLevel}
					onClose={() => setShowImportModal(false)}
					onCreated={(book) => {
						onAddBook(book);
						setShowImportModal(false);
						onOpenBook(book);
					}}
				/>
			)}

			{showCreateModal && (
				<CreateStoryModal
					geminiApiKey={geminiApiKey}
					savedWords={savedWords}
					onClose={() => setShowCreateModal(false)}
					onOpenSettings={
						onOpenSettings
							? () => {
									setShowCreateModal(false);
									onOpenSettings();
								}
							: undefined
					}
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
