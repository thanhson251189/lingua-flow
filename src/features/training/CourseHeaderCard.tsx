import { ListOrdered, Lock, Map as MapIcon, MessageCircle } from "lucide-react";
import type { CourseIndex, CourseSection, CourseUnit } from "../../lib/courseCatalog";
import {
	type CourseProgress,
	isUnitUnlocked,
	saveCourseViewMode,
	sectionStats,
	unitStats,
} from "../../lib/courseProgress";
import type { CefrLevel } from "../../types/models";

const LEVEL_TABS: CefrLevel[] = ["A1", "A2", "B1", "B2"];

interface CourseLevelTabsProps {
	selectedCefr: CefrLevel;
	onSelectCefr: (level: CefrLevel) => void;
}

export function CourseLevelTabs({ selectedCefr, onSelectCefr }: CourseLevelTabsProps) {
	return (
		<div className="mb-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
			{LEVEL_TABS.map((level) => (
				<button
					key={level}
					type="button"
					onClick={() => onSelectCefr(level)}
					aria-pressed={selectedCefr === level}
					className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${
						selectedCefr === level ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
					}`}
				>
					{level}
				</button>
			))}
		</div>
	);
}

interface CourseHeaderCardProps {
	index: CourseIndex | null;
	sections: CourseSection[];
	section: CourseSection;
	unit: CourseUnit;
	progress: CourseProgress;
	view: "path" | "list";
	onChangeView: (next: "path" | "list") => void;
	onSelectSection: (section: CourseSection) => void;
	onSelectUnit: (unitId: string) => void;
	onLockedUnitNotice: (message: string) => void;
	onOpenChats: () => void;
}

export function CourseHeaderCard({
	index,
	sections,
	section,
	unit,
	progress,
	view,
	onChangeView,
	onSelectSection,
	onSelectUnit,
	onLockedUnitNotice,
	onOpenChats,
}: CourseHeaderCardProps) {
	const currentUnitStats = unitStats(unit, progress);

	return (
		<>
			<div className="overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-500 to-violet-500 p-4 text-white shadow-sm">
				<div className="flex items-start justify-between gap-2">
					<div className="min-w-0 flex-1">
						<p className="truncate text-base font-bold">{section.title}</p>
						<p className="truncate text-[11px] text-white/80">{section.description}</p>
					</div>
					<div className="flex shrink-0 gap-1.5">
						<button
							type="button"
							onClick={() => {
								const nextView = view === "path" ? "list" : "path";
								onChangeView(nextView);
								saveCourseViewMode(nextView);
							}}
							aria-label={view === "path" ? "Xem danh sách bài" : "Xem lộ trình"}
							className="inline-flex items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/40 transition hover:bg-white/30"
						>
							{view === "path" ? (
								<>
									<ListOrdered className="h-3.5 w-3.5" />
									<span>Danh sách</span>
								</>
							) : (
								<>
									<MapIcon className="h-3.5 w-3.5" />
									<span>Lộ trình</span>
								</>
							)}
						</button>
						<button
							type="button"
							onClick={onOpenChats}
							aria-label="Hội thoại nhân vật"
							className="inline-flex items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/40 transition hover:bg-white/30"
						>
							<MessageCircle className="h-3.5 w-3.5" />
							<span>Hội thoại</span>
						</button>
					</div>
				</div>

				<div className="mt-3 flex items-center justify-between gap-2">
					<p className="truncate text-[11px] font-semibold text-white/90">{unit.title}</p>
					<p className="shrink-0 text-[11px] font-semibold text-white/90">
						{currentUnitStats.completed} trong số {unit.lessons.length}
					</p>
				</div>
				<div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
					<div
						className="h-full rounded-full bg-amber-400 transition-all"
						style={{ width: `${currentUnitStats.percent}%` }}
					/>
				</div>
			</div>

			<div className="mt-2">
				<p className="mb-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
					Chủ đề
				</p>
				<div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
					{sections.map((item) => {
						const stats = sectionStats(item, progress);
						const active = item.id === section.id;
						return (
							<button
								key={item.id}
								type="button"
								onClick={() => onSelectSection(item)}
								className={`shrink-0 rounded-xl px-3 py-2 text-left text-[11px] font-semibold ring-1 transition ${
									active
										? "bg-slate-900 text-white ring-slate-900"
										: "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
								}`}
							>
								<span className="block max-w-[160px] truncate">{item.title}</span>
								<span className={active ? "text-white/70" : "text-slate-400"}>
									{stats.completed}/{stats.total}
								</span>
							</button>
						);
					})}
				</div>
			</div>

			{section.units.length > 1 && (
				<div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
					{section.units.map((item, unitIndex) => {
						const unlocked = index ? isUnitUnlocked(index, progress, item.id) : false;
						const active = item.id === unit.id;
						const stats = unitStats(item, progress);
						return (
							<button
								key={item.id}
								type="button"
								aria-disabled={!unlocked}
								onClick={() => {
									if (!unlocked) {
										onLockedUnitNotice(
											`Hoàn thành hết các bài ở Chặng ${unitIndex} để mở khóa Chặng ${unitIndex + 1}.`,
										);
										return;
									}
									onSelectUnit(item.id);
								}}
								className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
									active
										? "bg-brand text-white"
										: unlocked
											? "bg-slate-100 text-slate-600 hover:bg-slate-200"
											: "bg-slate-100 text-slate-400"
								}`}
							>
								{!unlocked && <Lock className="mr-1 inline h-3 w-3" />}
								Chặng {unitIndex + 1}
								<span className={active ? "text-white/70" : "text-slate-400"}>
									{" "}
									· {stats.completed}/{stats.total}
								</span>
							</button>
						);
					})}
				</div>
			)}
		</>
	);
}
