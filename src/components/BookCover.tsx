import { useState } from "react";
import type { Book, CoverAccent } from "../types/models";

interface BookCoverProps {
	book: Book;
	className?: string;
	/** Trang chi tiết dùng bìa độ phân giải cao hơn (504×800) cho nét trên màn hình retina. */
	large?: boolean;
}

const FALLBACK_GRADIENTS: Record<CoverAccent, string> = {
	amber: "from-amber-400 via-orange-500 to-rose-500",
	emerald: "from-emerald-400 via-teal-500 to-cyan-600",
	indigo: "from-indigo-500 via-accent to-purple-700",
	rose: "from-rose-400 via-pink-500 to-fuchsia-600",
};

/**
 * Bìa sách dùng ảnh thật của thư viện EWA; sách kinh điển không có ảnh thì
 * vẽ bìa dự phòng bằng gradient + tiêu đề.
 *
 * Tỉ lệ 2:3 được giữ bằng padding-bottom thay vì CSS aspect-ratio để không bị
 * lệch trên WebView Android cũ (nơi aspect-ratio chưa được hỗ trợ).
 */
export function BookCover({ book, className = "", large = false }: BookCoverProps) {
	const coverSrc = large ? (book.coverUrlLarge ?? book.coverUrl) : book.coverUrl;
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const showImage = Boolean(coverSrc) && failedUrl !== coverSrc;
	return (
		<div
			className={`relative overflow-hidden rounded-lg bg-slate-200 shadow-[0_2px_8px_rgba(15,23,42,0.18)] ring-1 ring-black/5 ${className}`}
		>
			<div className="relative w-full" style={{ paddingBottom: "150%" }}>
				<div className="absolute inset-0">
					{showImage ? (
						<img
							src={coverSrc ?? undefined}
							alt={`Bìa sách ${book.title}`}
							loading="lazy"
							className="h-full w-full object-cover"
							onError={() => setFailedUrl(coverSrc ?? null)}
						/>
					) : (
						<div
							className={`flex h-full w-full flex-col justify-between bg-gradient-to-br p-2.5 text-white ${FALLBACK_GRADIENTS[book.coverAccent]}`}
						>
							<span className="text-[10px] font-bold opacity-90">{book.level}</span>
							<p className="font-reader line-clamp-4 text-xs leading-snug font-semibold">
								{book.title}
							</p>
							<span className="truncate text-[9px] opacity-80">{book.author}</span>
						</div>
					)}
				</div>
			</div>
			<span className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-black/10" />
		</div>
	);
}
