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
 * Trang chi tiết sách theo đúng số đo EWA: cột 520px, bìa 116×160, tiêu đề 20/700,
 * phụ đề 17/400 màu #98A3B1, mô tả 17/400, hai nút Đọc/Nghe cao 44 bo 22.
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
			<header className="mx-auto flex max-w-[680px] items-center px-4 pt-3">
				<button
					type="button"
					onClick={onBack}
					aria-label="Quay lại"
					className="rounded-full p-1.5 text-slate-700 transition hover:bg-slate-100"
				>
					<ArrowLeft className="h-5 w-5" />
				</button>
			</header>

			<main className="mx-auto max-w-[520px] px-4 pt-2">
				<div className="flex gap-5">
					<BookCover book={book} className="h-[160px] w-[116px] shrink-0 rounded-lg" />

					<div className="min-w-0 flex-1 pt-1">
						<h1 className="text-[20px] leading-[24px] font-bold text-black">{book.title}</h1>
						<p className="mt-1 truncate text-[17px] leading-[20px] text-ink-3">
							{book.author || kindLabel(book)}
						</p>

						<div className="mt-2 flex items-center gap-1.5 text-emerald-500">
							<BarChart3 className="h-4 w-4" />
							<span className="text-[13px] leading-[16px] text-ink-3">
								{LEVEL_LABELS[book.level]}
							</span>
						</div>

						<button
							type="button"
							onClick={onToggleFavorite}
							aria-label={isFavorite ? "Bỏ khỏi mục yêu thích" : "Thêm vào mục yêu thích"}
							aria-pressed={isFavorite}
							className={`mt-3 flex h-11 w-11 items-center justify-center rounded-xl border transition ${
								isFavorite
									? "border-brand/40 bg-brand-soft text-brand-strong"
									: "border-[#e5eaf0] bg-white text-brand hover:bg-brand-soft/40"
							}`}
						>
							<Bookmark className="h-[22px] w-[22px]" fill={isFavorite ? "currentColor" : "none"} />
						</button>
					</div>
				</div>

				{progress && percent > 0 && (
					<div className="mt-6">
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eff3f6]">
							<div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
						</div>
						<p className="mt-1.5 text-[13px] text-ink-3">Đã đọc {percent}%</p>
					</div>
				)}

				<p className="mt-8 text-[13px] leading-[16px] text-ink-2">Về cuốn sách</p>
				<p className="mt-2 text-[17px] leading-[22px] text-black">
					{book.description?.trim() || "Chưa có mô tả cho cuốn sách này."}
				</p>

				<div className="mt-10">
					<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
						<Mic className="h-6 w-6 shrink-0 text-[#c6cfda]" />
						<div className="min-w-0">
							<p className="text-[17px] leading-[20px] font-semibold text-black">Giọng đọc</p>
							<p className="text-[15px] leading-[18px] text-ink-3">Giọng máy trên thiết bị</p>
						</div>
					</div>

					<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
						<Sparkles className="h-6 w-6 shrink-0 text-[#c6cfda]" />
						<div className="min-w-0">
							<p className="text-[17px] leading-[20px] font-semibold text-black">Từ mới</p>
							<p className="text-[15px] leading-[18px] text-ink-3">
								{stats.newWords !== null
									? stats.newWords.toLocaleString("vi-VN")
									: loadingChapters
										? "Đang đếm..."
										: "Đang cập nhật"}
							</p>
						</div>
					</div>

					<div className="flex items-center gap-4 border-b border-[#eff3f6] py-3">
						<Clock className="h-6 w-6 shrink-0 text-[#c6cfda]" />
						<div className="min-w-0">
							<p className="text-[17px] leading-[20px] font-semibold text-black">Thời gian đọc</p>
							<p className="text-[15px] leading-[18px] text-ink-3">
								{stats.minutes !== null ? `${stats.minutes} phút` : "Đang cập nhật"}
							</p>
						</div>
					</div>
				</div>
			</main>

			<div className="safe-bottom fixed inset-x-0 bottom-0 bg-white/95 backdrop-blur-md">
				<div className="mx-auto flex max-w-[680px] gap-2 px-4 py-3">
					<button
						type="button"
						onClick={onRead}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong"
					>
						<BookOpen className="h-5 w-5" />
						{percent > 0 ? "Đọc tiếp" : "Đọc"}
					</button>
					<button
						type="button"
						onClick={onListen}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong"
					>
						<Headphones className="h-5 w-5" />
						Nghe
					</button>
				</div>
			</div>
		</div>
	);
}
