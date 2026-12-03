import { BookOpen, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Book, CefrLevel, CoverAccent, ReadingProgress } from "../../types/models";
import { CreateStoryModal } from "./CreateStoryModal";

interface LibraryViewProps {
	books: Book[];
	progressMap: Record<string, ReadingProgress>;
	geminiApiKey: string;
	onOpenBook: (book: Book) => void;
	onAddBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
}

const LEVEL_FILTERS: Array<"ALL" | CefrLevel> = ["ALL", "A1", "A2", "B1", "B2", "C1"];

const COVER_STYLES: Record<CoverAccent, string> = {
	amber: "from-amber-500 to-orange-600",
	emerald: "from-emerald-500 to-teal-600",
	indigo: "from-indigo-500 to-violet-600",
	rose: "from-rose-500 to-pink-600",
};

export function LibraryView({
	books,
	progressMap,
	geminiApiKey,
	onOpenBook,
	onAddBook,
	onDeleteBook,
}: LibraryViewProps) {
	const [selectedLevel, setSelectedLevel] = useState<"ALL" | CefrLevel>("ALL");
	const [showCreateModal, setShowCreateModal] = useState(false);

	const filteredBooks =
		selectedLevel === "ALL" ? books : books.filter((b) => b.level === selectedLevel);

	return (
		<div className="mx-auto max-w-2xl px-4 pt-6 pb-28">
			<header className="mb-6 flex items-start justify-between gap-3">
				<div>
					<p className="text-xs font-semibold tracking-wider text-amber-600 uppercase">
						LinguaFlow
					</p>
					<h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
						Thư viện song ngữ
					</h1>
					<p className="mt-1 text-sm text-slate-500">
						Chạm từ để tra nghĩa theo ngữ cảnh và nghe giọng đọc bản xứ.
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

			<div className="mb-5 flex gap-2 overflow-x-auto pb-1">
				{LEVEL_FILTERS.map((lv) => {
					const active = selectedLevel === lv;
					return (
						<button
							key={lv}
							type="button"
							onClick={() => setSelectedLevel(lv)}
							className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								active
									? "bg-amber-500 text-white shadow-xs"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{lv === "ALL" ? "Tất cả" : `Trình độ ${lv}`}
						</button>
					);
				})}
			</div>

			{filteredBooks.length === 0 ? (
				<div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
					<Sparkles className="mx-auto mb-2 h-8 w-8 text-amber-500" />
					<p className="text-sm font-medium text-slate-700">
						Chưa có sách ở trình độ {selectedLevel}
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
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					{filteredBooks.map((book) => {
						const progress = progressMap[book.id];
						const percent = progress?.percent ?? 0;
						const sentenceCount = book.chapters.reduce((sum, ch) => sum + ch.sentences.length, 0);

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
											<span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-xs">
												{book.level}
											</span>
											<span className="text-[11px] font-medium text-white/90">
												{book.chapters.length} chương · {sentenceCount} câu
											</span>
										</div>
										<div>
											<h2 className="font-reader line-clamp-2 text-xl leading-snug font-semibold">
												{book.title}
											</h2>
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

								{!book.isSample && (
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
