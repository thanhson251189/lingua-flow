import { ArrowRight, FileUp, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { useBackHandler } from "../../lib/backStack";
import { i1Distance, isComfortableBook, useBookStats } from "../../lib/bookStats";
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
import { LibraryBookGrid } from "./LibraryBookGrid";
import { type ContentKind, LibraryFilterBar } from "./LibraryFilterBar";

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

const PAGE_SIZE = 24;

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

			<LibraryFilterBar
				query={query}
				onQueryChange={(nextQuery) => {
					setQuery(nextQuery);
					setPage(1);
				}}
				contentKind={contentKind}
				onContentKindChange={(kind) => {
					setContentKind(kind);
					setPage(1);
				}}
				levelFilter={levelFilter}
				onLevelFilterChange={(level) => {
					setLevelFilter(level);
					setPage(1);
				}}
				totalDisplayBooks={books.length}
				levelCounts={levelCounts}
				userLevel={userLevel}
				hasBookStats={Boolean(bookStatsData)}
				fitOnly={fitOnly}
				onToggleFitOnly={() => {
					setFitOnly((value) => !value);
					setPage(1);
				}}
				genres={genres}
				compilations={compilations}
				shelves={shelves}
				activeGenre={activeGenre}
				activeCompilation={activeCompilation}
				activeShelf={activeShelf}
				showFilters={showFilters}
				onToggleShowFilters={() => setShowFilters((value) => !value)}
				onSelectGenre={(id) => {
					setGenreId(id);
					setPage(1);
				}}
				onSelectCompilation={(id) => {
					setCompilationId(id);
					setPage(1);
				}}
				onSelectShelf={(id) => {
					setShelfId(id);
					setPage(1);
				}}
			/>

			<LibraryBookGrid
				totalBooksCount={books.length}
				filteredBooksCount={filteredBooks.length}
				visibleBooks={visibleBooks}
				variantsByDisplayId={variantsByDisplayId}
				levelFilter={levelFilter}
				progressMap={progressMap}
				favoriteSet={favoriteSet}
				bookStatsData={bookStatsData}
				catalogError={catalogError}
				onRetryCatalog={onRetryCatalog}
				canLoadMore={safePage < totalPages}
				remainingCount={Math.min(PAGE_SIZE, filteredBooks.length - visibleBooks.length)}
				onLoadMore={() => setPage((current) => Math.min(totalPages, current + 1))}
				onOpenBook={onOpenBook}
				onDeleteBook={onDeleteBook}
				onToggleFavorite={onToggleFavorite}
				onOpenCreateModal={() => setShowCreateModal(true)}
			/>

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
