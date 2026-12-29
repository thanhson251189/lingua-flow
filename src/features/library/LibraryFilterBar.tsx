import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { InfoTip } from "../../components/InfoTip";
import type { CatalogCompilation, CatalogGenre, CatalogShelf } from "../../lib/catalog";
import type { CefrLevel } from "../../types/models";

export type ContentKind = "all" | "books" | "articles" | "favorites";

// Catalog hiện không có sách C1 nên không hiện bộ lọc này (sách tự tạo vẫn được đếm riêng).
const LEVEL_FILTERS: Array<"ALL" | CefrLevel> = ["ALL", "A1", "A2", "B1", "B2"];

const CONTENT_TABS: Array<{ id: ContentKind; label: string }> = [
	{ id: "all", label: "Tất cả" },
	{ id: "books", label: "Sách" },
	{ id: "articles", label: "Bài viết" },
	{ id: "favorites", label: "Yêu thích" },
];

interface LibraryFilterBarProps {
	query: string;
	onQueryChange: (query: string) => void;
	contentKind: ContentKind;
	onContentKindChange: (kind: ContentKind) => void;
	levelFilter: "ALL" | CefrLevel;
	onLevelFilterChange: (level: "ALL" | CefrLevel) => void;
	totalDisplayBooks: number;
	levelCounts: Partial<Record<CefrLevel, number>>;
	userLevel: CefrLevel;
	hasBookStats: boolean;
	fitOnly: boolean;
	onToggleFitOnly: () => void;
	genres: CatalogGenre[];
	compilations: CatalogCompilation[];
	shelves: CatalogShelf[];
	activeGenre: CatalogGenre | null;
	activeCompilation: CatalogCompilation | null;
	activeShelf: CatalogShelf | null;
	showFilters: boolean;
	onToggleShowFilters: () => void;
	onSelectGenre: (id: string | null) => void;
	onSelectCompilation: (id: string | null) => void;
	onSelectShelf: (id: string | null) => void;
}

export function LibraryFilterBar({
	query,
	onQueryChange,
	contentKind,
	onContentKindChange,
	levelFilter,
	onLevelFilterChange,
	totalDisplayBooks,
	levelCounts,
	userLevel,
	hasBookStats,
	fitOnly,
	onToggleFitOnly,
	genres,
	compilations,
	shelves,
	activeGenre,
	activeCompilation,
	activeShelf,
	showFilters,
	onToggleShowFilters,
	onSelectGenre,
	onSelectCompilation,
	onSelectShelf,
}: LibraryFilterBarProps) {
	const activeFilterCount =
		(activeGenre ? 1 : 0) + (activeCompilation ? 1 : 0) + (activeShelf ? 1 : 0);

	return (
		<>
			<div className="relative mx-4 mb-3">
				<Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
				<input
					type="search"
					value={query}
					onChange={(e) => onQueryChange(e.target.value)}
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
							onClick={() => onContentKindChange(tab.id)}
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
							onClick={() => onLevelFilterChange(lv)}
							className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
								active
									? "bg-brand text-white shadow-xs"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							{lv === "ALL" ? `Tất cả (${totalDisplayBooks})` : `${lv} (${levelCounts[lv] ?? 0})`}
						</button>
					);
				})}
				{hasBookStats && (
					<span className="inline-flex shrink-0 items-center gap-1">
						<button
							type="button"
							onClick={onToggleFitOnly}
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
						onClick={onToggleShowFilters}
						className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							showFilters || activeFilterCount > 0
								? "bg-slate-900 text-white"
								: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
						}`}
					>
						Kệ, Tuyển tập & Thể loại
						{activeFilterCount > 0 && (
							<span className="rounded-full bg-white/20 px-1.5 text-[10px]">
								{activeFilterCount}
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
							const active = activeCompilation?.id === comp.id;
							return (
								<button
									key={comp.id}
									type="button"
									aria-pressed={active}
									onClick={() => onSelectCompilation(active ? null : comp.id)}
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
							aria-pressed={activeGenre === null}
							onClick={() => onSelectGenre(null)}
							className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
								activeGenre === null
									? "bg-slate-900 text-white"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							Mọi thể loại
						</button>
						{genres.map((genre) => {
							const active = activeGenre?.id === genre.id;
							return (
								<button
									key={genre.id}
									type="button"
									aria-pressed={active}
									onClick={() => onSelectGenre(active ? null : genre.id)}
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
							aria-pressed={activeShelf === null}
							onClick={() => onSelectShelf(null)}
							className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
								activeShelf === null
									? "bg-slate-900 text-white"
									: "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
							}`}
						>
							Mọi kệ
						</button>
						{shelves.map((shelf) => {
							const active = activeShelf?.id === shelf.id;
							return (
								<button
									key={shelf.id}
									type="button"
									aria-pressed={active}
									onClick={() => onSelectShelf(active ? null : shelf.id)}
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

			{activeFilterCount > 0 && (
				<div className="mb-3 flex flex-wrap gap-1.5 px-4">
					{activeShelf && (
						<button
							type="button"
							onClick={() => onSelectShelf(null)}
							className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							{activeShelf.title}
							<X className="h-3 w-3" />
						</button>
					)}
					{activeCompilation && (
						<button
							type="button"
							onClick={() => onSelectCompilation(null)}
							className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							Tuyển tập: {activeCompilation.title} <X className="h-3 w-3" />
						</button>
					)}
					{activeGenre && (
						<button
							type="button"
							onClick={() => onSelectGenre(null)}
							className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white"
						>
							Thể loại: {activeGenre.label} <X className="h-3 w-3" />
						</button>
					)}
				</div>
			)}
		</>
	);
}
