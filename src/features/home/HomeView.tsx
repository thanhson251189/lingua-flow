import { Coins, Flame, Library, Sparkles, Trophy, Zap } from "lucide-react";
import { useMemo } from "react";
import { BookCover } from "../../components/BookCover";
import { BookShelf } from "../../components/BookShelf";
import type { AppewaShelf } from "../../lib/catalog";
import { listContinueReading } from "../../lib/readingStats";
import { dailyGoalPercent, levelForXp, type UserStats } from "../../lib/userStats";
import type { Book, CefrLevel, ReadingProgress } from "../../types/models";

interface HomeViewProps {
	/** Bản đại diện của mỗi tựa (dùng cho thẻ/kệ sách). */
	books: Book[];
	/** Toàn bộ bản cấp độ (để tính "đọc tiếp" và tra kệ sách theo đúng id). */
	allBooks: Book[];
	/** Mọi id bản cấp độ -> bản đại diện của cùng bộ. */
	displayBookByAnyId: Map<string, Book>;
	/** Tổng số bản sách (mỗi tựa có nhiều bản cấp độ), dùng cho nhãn nút thư viện. */
	totalBooks: number;
	shelves: AppewaShelf[];
	progressMap: Record<string, ReadingProgress>;
	wordCount: number;
	dueWordCount: number;
	userLevel: CefrLevel;
	stats: UserStats;
	favorites: string[];
	onOpenBook: (book: Book) => void;
	/** Vào thẳng trình đọc từ thẻ "Đọc tiếp", bỏ qua trang chi tiết. */
	onContinueReading: (book: Book) => void;
	/** Mở tab Thư viện, kèm bộ lọc cấp độ nếu có. */
	onOpenLibrary: (level?: CefrLevel) => void;
	/** Mở tab Luyện tập, vào thẳng chế độ flashcard/quiz/lộ trình nếu có. */
	onOpenTraining: (start?: "flashcard" | "quiz" | "roadmap") => void;
}

export function HomeView({
	books,
	allBooks,
	displayBookByAnyId,
	totalBooks,
	shelves,
	progressMap,
	wordCount,
	dueWordCount,
	userLevel,
	stats,
	favorites,
	onOpenBook,
	onContinueReading,
	onOpenLibrary,
	onOpenTraining,
}: HomeViewProps) {
	const bookById = useMemo(() => new Map(allBooks.map((book) => [book.id, book])), [allBooks]);
	const streak = stats.streak;
	const level = levelForXp(stats.xp);
	const goalPercent = dailyGoalPercent(stats);
	const favoriteBooks = useMemo(
		() => favorites.map((id) => bookById.get(id)).filter((book): book is Book => Boolean(book)),
		[favorites, bookById],
	);
	// "Đọc tiếp" tra trên TOÀN BỘ bản cấp độ (tiến độ lưu theo bản đang đọc), rồi gộp
	// các bản cùng bộ thành một thẻ nhưng mở đúng bản người dùng đọc dở.
	const continueBooks = useMemo(() => {
		const seen = new Set<string>();
		const items: Array<{ book: Book; percent: number }> = [];
		for (const item of listContinueReading(allBooks, progressMap, 24)) {
			const book = bookById.get(item.id);
			if (!book) continue;
			const display = displayBookByAnyId.get(book.id) ?? book;
			if (seen.has(display.id)) continue;
			seen.add(display.id);
			items.push({ book, percent: item.percent });
			if (items.length >= 6) break;
		}
		return items;
	}, [allBooks, bookById, displayBookByAnyId, progressMap]);
	const continueLead = continueBooks[0];

	// Sách mới thêm: ưu tiên EWA (có thời điểm crawl) và mới nhất trước.
	const newestBooks = useMemo(
		() =>
			[...books]
				.filter((book) => book.isAppewa)
				.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
				.slice(0, 14),
		[books],
	);

	const shelfRows = useMemo(
		() =>
			shelves.slice(0, 3).map((shelf) => {
				const seen = new Set<string>();
				const shelfBooks: Book[] = [];
				for (const id of shelf.bookIds) {
					const book = bookById.get(id);
					if (!book) continue;
					const display = displayBookByAnyId.get(book.id) ?? book;
					if (seen.has(display.id)) continue;
					seen.add(display.id);
					shelfBooks.push(display);
					if (shelfBooks.length >= 14) break;
				}
				return { shelf, books: shelfBooks };
			}),
		[shelves, bookById, displayBookByAnyId],
	);

	return (
		<div className="mx-auto max-w-2xl pt-4 pb-28">
			<header className="flex items-center justify-between px-4">
				<div>
					<p className="text-xs font-medium text-slate-500">LinguaFlow</p>
					<h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
						Hôm nay đọc gì?
					</h1>
				</div>
				<div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand to-accent text-base font-bold text-white shadow-sm">
					L
				</div>
			</header>

			<div className="mt-4 flex gap-2 px-4">
				<div className="flex flex-1 flex-col items-center rounded-2xl bg-white px-2 py-2.5 shadow-xs ring-1 ring-slate-200/70">
					<Trophy className="h-4 w-4 text-brand" />
					<p className="mt-1 text-sm leading-none font-bold text-slate-900">Cấp {level.level}</p>
					<p className="mt-0.5 text-[10px] text-slate-500">{stats.xp} XP</p>
				</div>
				<div className="flex flex-1 flex-col items-center rounded-2xl bg-white px-2 py-2.5 shadow-xs ring-1 ring-slate-200/70">
					<Flame className="h-4 w-4 text-orange-500" />
					<p className="mt-1 text-sm leading-none font-bold text-slate-900">{streak} ngày</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Chuỗi đọc</p>
				</div>
				<div className="flex flex-1 flex-col items-center rounded-2xl bg-white px-2 py-2.5 shadow-xs ring-1 ring-slate-200/70">
					<Coins className="h-4 w-4 text-amber-500" />
					<p className="mt-1 text-sm leading-none font-bold text-slate-900">{stats.coins}</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Coins</p>
				</div>
				<div className="flex flex-1 flex-col items-center rounded-2xl bg-white px-2 py-2.5 shadow-xs ring-1 ring-slate-200/70">
					<Sparkles className="h-4 w-4 text-accent" />
					<p className="mt-1 text-sm leading-none font-bold text-slate-900">{wordCount}</p>
					<p className="mt-0.5 text-[10px] text-slate-500">Từ đã lưu</p>
				</div>
			</div>

			<div className="mx-4 mt-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/70">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-1.5">
						<Zap className="h-4 w-4 text-brand" />
						<p className="text-xs font-semibold text-slate-800">Mục tiêu hôm nay</p>
					</div>
					<span className="text-[11px] font-semibold text-brand-strong">{goalPercent}%</span>
				</div>
				<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
					<div className="h-full rounded-full bg-brand" style={{ width: `${goalPercent}%` }} />
				</div>
				<div className="mt-2 flex items-center justify-between">
					<p className="text-[10px] text-slate-500">
						{stats.todayMinutes}/{stats.dailyGoalMinutes} phút hôm nay
					</p>
					<button
						type="button"
						onClick={() => onOpenTraining()}
						className="rounded-lg bg-brand-soft px-2.5 py-1 text-[10px] font-semibold text-brand-strong hover:bg-brand-soft"
					>
						Luyện tập ngay
					</button>
				</div>
			</div>

			<div className="mx-4 mt-3 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/70">
				<p className="text-sm font-bold text-slate-900">Lộ trình hôm nay</p>
				<div className="mt-2.5 space-y-2">
					<button
						type="button"
						onClick={() => onOpenTraining("flashcard")}
						className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100"
					>
						<span className="text-xs font-semibold text-slate-800">
							Ôn {dueWordCount} thẻ từ theo lịch SRS
						</span>
						<span className="text-[10px] font-semibold text-brand-strong">
							{dueWordCount > 0 ? "Bắt đầu" : "Đã xong"}
						</span>
					</button>
					<button
						type="button"
						onClick={() => onOpenTraining("quiz")}
						className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100"
					>
						<span className="text-xs font-semibold text-slate-800">Trắc nghiệm 10 câu</span>
						<span className="text-[10px] font-semibold text-brand-strong">Bắt đầu</span>
					</button>
					<button
						type="button"
						onClick={() => onOpenLibrary(userLevel)}
						className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100"
					>
						<span className="text-xs font-semibold text-slate-800">
							Đọc sách trình độ {userLevel}
						</span>
						<span className="text-[10px] font-semibold text-brand-strong">Khám phá</span>
					</button>
					<button
						type="button"
						onClick={() => onOpenTraining("roadmap")}
						className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100"
					>
						<span className="text-xs font-semibold text-slate-800">Lộ trình khóa học theo cấp</span>
						<span className="text-[10px] font-semibold text-brand-strong">Vào học</span>
					</button>
				</div>
			</div>

			{continueLead && (
				<div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200/70">
					<BookCover book={continueLead.book} className="h-[72px] w-12 shrink-0" />
					<div className="min-w-0 flex-1">
						<p className="text-[10px] font-semibold tracking-wide text-brand-strong uppercase">
							Đọc tiếp
						</p>
						<p className="mt-0.5 line-clamp-1 text-sm font-bold text-slate-900">
							{continueLead.book.title}
						</p>
						<div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
							<div
								className="h-full rounded-full bg-brand"
								style={{ width: `${continueLead.percent}%` }}
							/>
						</div>
						<p className="mt-1 text-[10px] text-slate-500">
							{continueLead.percent}% · {continueLead.book.author || "EWA Library"}
						</p>
					</div>
					<button
						type="button"
						onClick={() => onContinueReading(continueLead.book)}
						className="shrink-0 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-strong"
					>
						Đọc
					</button>
				</div>
			)}

			<div className="mt-6">
				{favoriteBooks.length > 0 && (
					<BookShelf title="Yêu thích" books={favoriteBooks} onOpenBook={onOpenBook} />
				)}
				<BookShelf
					title="Mới thêm"
					books={newestBooks}
					onOpenBook={onOpenBook}
					onSeeAll={() => onOpenLibrary()}
				/>
				{shelfRows.map(({ shelf, books: shelfBooks }) => (
					<BookShelf
						key={shelf.id}
						title={shelf.title}
						books={shelfBooks}
						onOpenBook={onOpenBook}
						onSeeAll={() => onOpenLibrary()}
					/>
				))}
			</div>

			<div className="px-4">
				<button
					type="button"
					onClick={() => onOpenLibrary()}
					className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
				>
					<Library className="h-4 w-4" />
					Khám phá toàn bộ thư viện ({totalBooks.toLocaleString("vi-VN")} bản)
				</button>
			</div>
		</div>
	);
}
