import {
	ArrowLeft,
	BarChart3,
	Bookmark,
	BookOpen,
	Clock,
	Headphones,
	Mic,
	Sparkles,
} from "lucide-react";
import { useMemo } from "react";
import { BookCover } from "../../components/BookCover";
import type { Book, CefrLevel, ReadingProgress } from "../../types/models";

interface BookDetailViewProps {
	book: Book;
	isFavorite: boolean;
	progress?: ReadingProgress;
	/** Nội dung chương đang được tải nền để đếm từ mới và vào đọc ngay. */
	loadingChapters: boolean;
	onToggleFavorite: () => void;
	onRead: () => void;
	onListen: () => void;
	onBack: () => void;
}

const LEVEL_LABELS: Record<CefrLevel, string> = {
	A1: "Mới bắt đầu",
	A2: "Mới bắt đầu",
	B1: "Trung cấp",
	B2: "Trung cấp",
	C1: "Nâng cao",
};

function kindLabel(book: Book): string {
	if (book.form === "article" || book.form === "topic") {
		return "Bài viết";
	}
	if (book.isAppewa) {
		return "Sách song ngữ";
	}
	return "Truyện";
}

/**
 * Trang chi tiết sách kiểu EWA: bìa + tiêu đề + trình độ, phần giới thiệu,
 * các dòng thông tin (giọng đọc, từ mới, thời gian đọc) và 2 nút Đọc/Nghe.
 */
export function BookDetailView({
	book,
	isFavorite,
	progress,
	loadingChapters,
	onToggleFavorite,
	onRead,
	onListen,
	onBack,
}: BookDetailViewProps) {
	const stats = useMemo(() => {
		const sentences = book.chapters.flatMap((chapter) => chapter.sentences);
		if (sentences.length === 0) {
			const estimatedMinutes = book.sentenceCount
				? Math.max(1, Math.round((book.sentenceCount * 11) / 150))
				: null;
			return { newWords: null, minutes: estimatedMinutes };
		}

		const uniqueWords = new Set<string>();
		let totalWords = 0;
		for (const sentence of sentences) {
			for (const word of sentence.words ?? []) {
				uniqueWords.add(word.word.toLowerCase());
			}
			totalWords += sentence.original.split(/\s+/).filter(Boolean).length;
		}

		return {
			newWords: uniqueWords.size,
			minutes: Math.max(1, Math.round(totalWords / 150)),
		};
	}, [book]);

	const percent = progress?.percent ?? 0;

	return (
		<div className="min-h-screen bg-white pb-28">
			<header className="mx-auto flex max-w-xl items-center px-3 pt-3">
				<button
					type="button"
					onClick={onBack}
					aria-label="Quay lại"
					className="rounded-full p-2 text-slate-700 transition hover:bg-slate-100"
				>
					<ArrowLeft className="h-5 w-5" />
				</button>
			</header>

			<main className="mx-auto max-w-xl px-5 pt-4">
				<div className="flex gap-5">
					<BookCover book={book} className="h-[150px] w-[110px] shrink-0 rounded-xl" />

					<div className="min-w-0 flex-1">
						<h1 className="text-xl leading-snug font-bold text-slate-900">{book.title}</h1>
						<p className="mt-1 truncate text-sm text-slate-500">{book.author || kindLabel(book)}</p>

						<div className="mt-2.5 flex items-center gap-1.5 text-emerald-500">
							<BarChart3 className="h-4 w-4" />
							<span className="text-sm font-medium text-slate-600">{LEVEL_LABELS[book.level]}</span>
						</div>

						<div className="mt-3 flex items-center gap-2">
							<button
								type="button"
								onClick={onToggleFavorite}
								aria-label={isFavorite ? "Bỏ khỏi mục yêu thích" : "Thêm vào mục yêu thích"}
								aria-pressed={isFavorite}
								className={`rounded-xl p-2.5 ring-1 transition ${
									isFavorite
										? "bg-brand-soft text-brand-strong ring-brand/40"
										: "text-brand ring-brand/50 hover:bg-brand-soft"
								}`}
							>
								<Bookmark className="h-5 w-5" fill={isFavorite ? "currentColor" : "none"} />
							</button>
						</div>
					</div>
				</div>

				{progress && percent > 0 && (
					<div className="mt-5">
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
							<div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
						</div>
						<p className="mt-1.5 text-[11px] text-slate-500">Đã đọc {percent}%</p>
					</div>
				)}

				<p className="mt-6 text-xs font-medium text-slate-400">Về cuốn sách</p>
				<p className="mt-2 text-[15px] leading-relaxed text-slate-700">
					{book.description?.trim() || "Chưa có mô tả cho cuốn sách này."}
				</p>

				<div className="mt-7 divide-y divide-slate-100">
					<div className="flex items-center gap-3.5 py-3">
						<Mic className="h-5 w-5 shrink-0 text-brand" />
						<div className="min-w-0">
							<p className="text-sm font-semibold text-slate-800">Giọng đọc</p>
							<p className="text-xs text-slate-500">Giọng máy trên thiết bị</p>
						</div>
					</div>

					<div className="flex items-center gap-3.5 py-3">
						<Sparkles className="h-5 w-5 shrink-0 text-brand" />
						<div className="min-w-0">
							<p className="text-sm font-semibold text-slate-800">Từ mới</p>
							<p className="text-xs text-slate-500">
								{stats.newWords !== null
									? stats.newWords.toLocaleString("vi-VN")
									: loadingChapters
										? "Đang đếm..."
										: "Đang cập nhật"}
							</p>
						</div>
					</div>

					<div className="flex items-center gap-3.5 py-3">
						<Clock className="h-5 w-5 shrink-0 text-brand" />
						<div className="min-w-0">
							<p className="text-sm font-semibold text-slate-800">Thời gian đọc</p>
							<p className="text-xs text-slate-500">
								{stats.minutes !== null ? `${stats.minutes} phút` : "Đang cập nhật"}
							</p>
						</div>
					</div>
				</div>
			</main>

			<div className="safe-bottom fixed inset-x-0 bottom-0 border-t border-slate-100 bg-white/95 backdrop-blur-md">
				<div className="mx-auto flex max-w-xl gap-3 px-4 py-3">
					<button
						type="button"
						onClick={onRead}
						className="flex flex-1 items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-sm font-semibold text-white shadow-md shadow-brand/25 transition hover:bg-brand-strong"
					>
						<BookOpen className="h-4.5 w-4.5" />
						{percent > 0 ? "Đọc tiếp" : "Đọc"}
					</button>
					<button
						type="button"
						onClick={onListen}
						className="flex flex-1 items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-sm font-semibold text-white shadow-md shadow-brand/25 transition hover:bg-brand-strong"
					>
						<Headphones className="h-4.5 w-4.5" />
						Nghe
					</button>
				</div>
			</div>
		</div>
	);
}
