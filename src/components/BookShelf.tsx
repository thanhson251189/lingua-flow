import type { Book } from "../types/models";
import { BookCover } from "./BookCover";

interface BookShelfProps {
	title: string;
	books: Book[];
	onOpenBook: (book: Book) => void;
	subtitle?: string;
	onSeeAll?: () => void;
}

/** Kệ sách cuộn ngang kiểu EWA: bìa 2:3, tiêu đề và tác giả dưới bìa. */
export function BookShelf({ title, books, onOpenBook, subtitle, onSeeAll }: BookShelfProps) {
	if (books.length === 0) {
		return null;
	}

	return (
		<section className="mb-6">
			<div className="mb-2.5 flex items-baseline justify-between gap-2 px-4">
				<h2 className="text-base font-bold text-slate-900">{title}</h2>
				{onSeeAll ? (
					<button
						type="button"
						onClick={onSeeAll}
						className="text-xs font-semibold text-brand-strong hover:text-brand-strong"
					>
						Xem tất cả
					</button>
				) : (
					subtitle && <span className="text-xs text-slate-400">{subtitle}</span>
				)}
			</div>
			<div className="flex gap-3 overflow-x-auto px-4 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{books.map((book) => (
					<button
						key={book.id}
						type="button"
						onClick={() => onOpenBook(book)}
						className="flex w-[104px] shrink-0 flex-col text-left transition active:scale-[0.97]"
					>
						<BookCover book={book} className="w-full" />
						<p className="mt-1.5 line-clamp-2 h-8 text-xs leading-4 font-semibold text-slate-800">
							{book.title}
						</p>
						<p className="truncate text-[10px] text-slate-400">{book.author || "EWA Library"}</p>
					</button>
				))}
			</div>
		</section>
	);
}
