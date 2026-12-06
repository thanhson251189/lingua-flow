import {
	BookOpen,
	CheckCircle2,
	ChevronDown,
	ChevronRight,
	Flame,
	Layers,
	Loader2,
	Lock,
	MessageCircle,
	PlayCircle,
	Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
	type CourseIndex,
	type CourseLesson,
	type CourseLessonContent,
	type CourseProgress,
	courseCefrForUser,
	courseStats,
	fetchCourseIndex,
	isLessonCompleted,
	isLessonUnlocked,
	loadCourseLesson,
	nextLesson,
	sectionStats,
} from "../../lib/course";
import type { CefrLevel } from "../../types/models";
import { LessonSession, type VoiceSettings } from "./lesson/LessonSession";

interface CourseViewProps {
	progress: CourseProgress;
	userLevel: CefrLevel;
	settings: VoiceSettings;
	/** Lưu kết quả bài học (App cộng XP/coin) và trả về thông báo thưởng. */
	onCompleteLesson: (lessonId: string, score: number) => string;
	/** Cộng phút học cho streak như các phiên luyện khác. */
	onReward: (minutes: number) => void;
	onExit: () => void;
}

const KIND_ICONS = {
	texts: BookOpen,
	words: Layers,
	chatTests: MessageCircle,
	aiLesson: Sparkles,
	common: PlayCircle,
} as const;

const LEVEL_TABS: CefrLevel[] = ["A1", "A2", "B1", "B2"];

function kindIcon(kind: string) {
	return KIND_ICONS[kind as keyof typeof KIND_ICONS] ?? PlayCircle;
}

/** Lộ trình khóa học EWA: section → unit → bài, mở dần theo tiến độ người học. */
export function CourseView({
	progress,
	userLevel,
	settings,
	onCompleteLesson,
	onReward,
	onExit,
}: CourseViewProps) {
	const [index, setIndex] = useState<CourseIndex | null>(null);
	const [loading, setLoading] = useState(true);
	const [selectedCefr, setSelectedCefr] = useState<CefrLevel>(courseCefrForUser(userLevel));
	const [expanded, setExpanded] = useState<string[]>([]);
	const [notice, setNotice] = useState<string | null>(null);
	const [activeLesson, setActiveLesson] = useState<{
		content: CourseLessonContent;
		meta: CourseLesson;
	} | null>(null);
	const [loadingLessonId, setLoadingLessonId] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void fetchCourseIndex()
			.then((data) => {
				if (cancelled) return;
				setIndex(data);
				if (!data) {
					setNotice("Chưa tải được lộ trình khóa học. Kiểm tra kết nối mạng rồi thử lại.");
					return;
				}
				const current = nextLesson(data, progress);
				if (current) {
					setExpanded([current.section.id]);
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [progress]);

	const sections = useMemo(
		() => (index ? index.sections.filter((section) => section.cefr === selectedCefr) : []),
		[index, selectedCefr],
	);

	const totals = useMemo(
		() => (index ? courseStats(index, progress) : { total: 0, completed: 0, percent: 0 }),
		[index, progress],
	);

	const next = useMemo(() => (index ? nextLesson(index, progress) : null), [index, progress]);

	async function openLesson(lesson: CourseLesson) {
		if (!index || !isLessonUnlocked(index, progress, lesson.id)) return;
		setNotice(null);
		setLoadingLessonId(lesson.id);
		try {
			const content = await loadCourseLesson(lesson.id);
			if (!content) {
				setNotice("Không tải được bài học này. Kiểm tra kết nối mạng rồi thử lại.");
				return;
			}
			setActiveLesson({ content, meta: lesson });
		} finally {
			setLoadingLessonId(null);
		}
	}

	function finishLesson(score: number) {
		if (!activeLesson) return;
		const message = onCompleteLesson(activeLesson.meta.id, score);
		onReward(1);
		setNotice(message);
		setActiveLesson(null);
	}

	if (activeLesson) {
		return (
			<div>
				{notice && (
					<p
						role="status"
						aria-live="polite"
						className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
					>
						{notice}
					</p>
				)}
				<LessonSession
					lesson={activeLesson.content}
					title={activeLesson.meta.title}
					passScore={Math.max(60, activeLesson.meta.passScore)}
					settings={settings}
					onFinish={finishLesson}
					onExit={() => setActiveLesson(null)}
				/>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-4 flex items-start justify-between gap-3">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Lộ trình khóa học</h1>
					<p className="mt-1 text-xs text-slate-500">
						{totals.total.toLocaleString("vi-VN")} bài học EWA · đã xong {totals.completed} ·{" "}
						{totals.percent.toLocaleString("vi-VN")}%
					</p>
				</div>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
				>
					Quay lại
				</button>
			</div>

			<div className="mb-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
				{LEVEL_TABS.map((level) => (
					<button
						key={level}
						type="button"
						onClick={() => setSelectedCefr(level)}
						aria-pressed={selectedCefr === level}
						className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${
							selectedCefr === level ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
						}`}
					>
						{level}
					</button>
				))}
			</div>

			{loading && (
				<div className="flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải lộ trình...
				</div>
			)}

			{notice && (
				<p
					role="status"
					aria-live="polite"
					className="mb-3 rounded-2xl bg-brand-soft px-4 py-3 text-xs font-medium text-brand-strong"
				>
					{notice}
				</p>
			)}

			{next && (
				<button
					type="button"
					onClick={() => {
						setSelectedCefr(next.section.cefr);
						void openLesson(next.lesson);
					}}
					className="mb-4 flex w-full items-center gap-3 rounded-3xl bg-gradient-to-br from-brand to-accent p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20">
						<PlayCircle className="h-6 w-6" />
					</div>
					<div className="min-w-0">
						<p className="text-[11px] font-semibold tracking-wide text-white/80 uppercase">
							Học tiếp
						</p>
						<p className="truncate text-sm font-bold">{next.lesson.title}</p>
						<p className="truncate text-[11px] text-white/80">
							{next.section.title} · {next.unit.lessons.length} bài
						</p>
					</div>
				</button>
			)}

			<div className="space-y-3">
				{sections.map((section) => {
					const stats = sectionStats(section, progress);
					const open = expanded.includes(section.id);
					return (
						<div
							key={section.id}
							className="overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80"
						>
							<button
								type="button"
								onClick={() =>
									setExpanded((value) =>
										value.includes(section.id)
											? value.filter((id) => id !== section.id)
											: [...value, section.id],
									)
								}
								className="flex w-full items-center gap-3 p-4 text-left"
							>
								{section.image ? (
									// Ảnh minh hoạ của EWA là PNG nền trong suốt nên phải đặt trên nền màu nhạt.
									<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-100 via-slate-50 to-brand-soft">
										<img
											src={section.image}
											alt=""
											className="h-10 w-10 object-contain"
											loading="lazy"
										/>
									</div>
								) : (
									<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft">
										<Flame className="h-5 w-5 text-brand-strong" />
									</div>
								)}
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-bold text-slate-900">{section.title}</p>
									<p className="text-[11px] text-slate-500">
										{section.levelLabel} · {section.units.length} chặng · {stats.total} bài
									</p>
									<div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
										<div
											className="h-full rounded-full bg-emerald-500"
											style={{ width: `${stats.percent}%` }}
										/>
									</div>
								</div>
								<span className="shrink-0 text-xs font-semibold text-slate-500">
									{stats.completed}/{stats.total}
								</span>
								{open ? (
									<ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
								) : (
									<ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
								)}
							</button>

							{open && (
								<div className="space-y-3 border-slate-100 border-t px-4 pt-3 pb-4">
									{section.description && (
										<p className="text-xs text-slate-500">{section.description}</p>
									)}
									{section.units.map((unit, unitIndex) => (
										<div key={unit.id}>
											<p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
												Chặng {unitIndex + 1}
											</p>
											<div className="space-y-1">
												{unit.lessons.map((lesson) => {
													const done = isLessonCompleted(progress, lesson.id);
													const score = progress.lessons[lesson.id];
													const unlocked = index
														? isLessonUnlocked(index, progress, lesson.id)
														: false;
													const Icon = kindIcon(lesson.kind);
													return (
														<button
															key={lesson.id}
															type="button"
															disabled={!unlocked || loadingLessonId === lesson.id}
															onClick={() => void openLesson(lesson)}
															className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
																done
																	? "bg-emerald-50 text-emerald-700"
																	: unlocked
																		? "bg-slate-50 text-slate-700 hover:bg-slate-100"
																		: "bg-slate-50 text-slate-400"
															}`}
														>
															{done ? (
																<CheckCircle2 className="h-4 w-4 shrink-0" />
															) : unlocked ? (
																<Icon className="h-4 w-4 shrink-0" />
															) : (
																<Lock className="h-3.5 w-3.5 shrink-0" />
															)}
															<span className="min-w-0 flex-1 truncate font-medium">
																{lesson.title}
															</span>
															{loadingLessonId === lesson.id && (
																<Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
															)}
															{done && score !== undefined && (
																<span className="shrink-0 font-semibold">{score}%</span>
															)}
														</button>
													);
												})}
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					);
				})}
			</div>

			{!loading && sections.length === 0 && (
				<p className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					Chưa có section nào ở cấp {selectedCefr}.
				</p>
			)}
		</div>
	);
}
