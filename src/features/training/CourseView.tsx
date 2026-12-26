import {
	BookOpen,
	Check,
	CheckCircle2,
	ChevronLeft,
	ChevronRight,
	Flame,
	Layers,
	ListOrdered,
	Loader2,
	Lock,
	Map as MapIcon,
	MessageCircle,
	PlayCircle,
	Sparkles,
	Star,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChunkErrorBoundary } from "../../components/ChunkErrorBoundary";
import { InfoTip } from "../../components/InfoTip";
import { useBackHandler } from "../../lib/backStack";
import {
	type CourseAiLesson,
	type CourseIndex,
	type CourseLesson,
	type CourseLessonContent,
	type CourseSection,
	fetchAiLessons,
	fetchCourseIndex,
	loadCourseLesson,
} from "../../lib/courseCatalog";
import {
	type CourseProgress,
	courseCefrForUser,
	courseStats,
	flattenLessons,
	isLessonCompleted,
	isLessonUnlocked,
	isUnitUnlocked,
	lessonStars,
	loadCourseViewMode,
	nextLesson,
	saveCourseViewMode,
	sectionStats,
	unitStats,
} from "../../lib/courseProgress";
import type { TutorDialogue } from "../../lib/extras";
import {
	loadMistakes,
	type MistakeMap,
	recordMistakes,
	resolveReviewedMistakes,
	totalMistakes,
} from "../../lib/mistakes";
import type { CefrLevel, SavedWord } from "../../types/models";
import type { VoiceSettings } from "./lesson/LessonSession";

const TutorDialogueSession = lazy(() =>
	import("../tutor/TutorDialogueSession").then((m) => ({ default: m.TutorDialogueSession })),
);
const LessonSession = lazy(() =>
	import("./lesson/LessonSession").then((m) => ({ default: m.LessonSession })),
);

function SessionLoadingFallback() {
	return (
		<div className="flex min-h-[30vh] items-center justify-center p-6">
			<Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Đang tải bài học" />
		</div>
	);
}

interface CourseViewProps {
	progress: CourseProgress;
	userLevel: CefrLevel;
	settings: VoiceSettings;
	geminiApiKey?: string;
	savedWords?: SavedWord[];
	onSaveWord?: (word: SavedWord) => void;
	onRemoveWord?: (normalizedWord: string) => void;
	onOpenSettings?: () => void;
	/** Đồng bộ danh mục vừa tải lên App để lưu tiến độ/thưởng luôn chạy được sau khi mạng phục hồi. */
	onIndexLoaded?: (index: CourseIndex) => void;
	/** Lưu kết quả bài học (App cộng XP/coin) và trả về thông báo thưởng. */
	onCompleteLesson: (lessonId: string, score: number) => string;
	/** Cộng phút học cho streak như các phiên luyện khác. */
	onReward: (minutes: number) => void;
	onOpenChats: () => void;
}

const LEVEL_TABS: CefrLevel[] = ["A1", "A2", "B1", "B2"];
const NODE_GAP = 128;
/** Vị trí ngang của từng bong bóng, lặp lại thành đường zíc zắc như EWA. */
const PATH_POSITIONS = [24, 72, 46, 82, 20, 58];

const KIND_ICONS = {
	texts: BookOpen,
	words: Layers,
	chatTests: MessageCircle,
	aiLesson: Sparkles,
	common: PlayCircle,
} as const;

function kindIcon(kind: string) {
	return KIND_ICONS[kind as keyof typeof KIND_ICONS] ?? PlayCircle;
}

function Stars({ count, size = 14 }: { count: number; size?: number }) {
	return (
		<span className="flex items-center gap-0.5">
			{[0, 1, 2].map((index) => (
				<Star
					key={index}
					width={size}
					height={size}
					className={index < count ? "text-amber-400" : "text-slate-300"}
					fill={index < count ? "currentColor" : "none"}
					strokeWidth={2}
				/>
			))}
		</span>
	);
}

interface NodeProps {
	lesson: CourseLesson;
	index: number;
	position: number;
	progress: CourseProgress;
	unlocked: boolean;
	current: boolean;
	loading: boolean;
	onOpen: () => void;
}

function PathNode({
	lesson,
	index,
	position,
	progress,
	unlocked,
	current,
	loading,
	onOpen,
}: NodeProps) {
	const score = progress.lessons[lesson.id];
	const done = isLessonCompleted(progress, lesson.id);
	const stars = lessonStars(score);
	const nodeRef = useRef<HTMLButtonElement>(null);
	const Icon = kindIcon(lesson.kind);

	// Bài đang học tự cuộn vào giữa màn hình khi mở lộ trình hoặc đổi chặng.
	useEffect(() => {
		if (!current || !nodeRef.current) return;
		nodeRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
	}, [current]);

	return (
		<div
			className="absolute flex w-[118px] -translate-x-1/2 flex-col items-center"
			style={{ top: index * NODE_GAP, left: `${position}%` }}
		>
			<button
				ref={nodeRef}
				type="button"
				onClick={onOpen}
				disabled={loading}
				aria-disabled={!unlocked}
				aria-label={`${lesson.title}${done ? `, ${score}%` : !unlocked ? " (chưa mở khóa)" : ""}`}
				className={`relative flex h-[84px] w-[84px] items-center justify-center rounded-full border-[5px] bg-white shadow-md transition active:scale-95 ${
					done
						? "border-amber-400"
						: current
							? "border-brand"
							: unlocked
								? "border-slate-200"
								: "border-slate-100"
				} ${current ? "ring-4 ring-brand/20" : ""} ${!unlocked ? "opacity-70" : "hover:-translate-y-0.5"}`}
			>
				{lesson.image ? (
					// Dùng background-image thay vì <img>: ảnh tròn trong node tuyệt đối vẽ ổn định
					// hơn trên WebView/Android khi trang co giãn.
					<span
						className={`block h-full w-full rounded-full bg-cover bg-center ${unlocked ? "" : "grayscale"}`}
						style={{ backgroundImage: `url("${lesson.image}")` }}
						aria-hidden="true"
					/>
				) : (
					<span className="flex h-full w-full items-center justify-center rounded-full bg-brand-soft">
						<Icon className="h-6 w-6 text-brand-strong" />
					</span>
				)}

				{done && (
					<span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
						<Check className="h-3.5 w-3.5" />
					</span>
				)}
				{!unlocked && (
					<span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/35">
						<Lock className="h-6 w-6 text-white" />
					</span>
				)}
				{loading && (
					<span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/80">
						<Loader2 className="h-5 w-5 animate-spin text-brand" />
					</span>
				)}
				{current && !done && (
					<span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-brand px-2 py-0.5 text-[9px] font-bold text-white shadow">
						HỌC TIẾP
					</span>
				)}
			</button>

			<div className="mt-1.5">
				<Stars count={stars} />
			</div>
			<p className="mt-0.5 line-clamp-2 text-center text-[10px] font-semibold text-slate-600">
				{lesson.title}
			</p>
		</div>
	);
}

/** Lộ trình khóa học EWA: đường zíc zắc với bong bóng nhân vật, sao và tiến độ từng chặng. */
export function CourseView({
	progress,
	userLevel,
	settings,
	geminiApiKey = "",
	savedWords,
	onSaveWord,
	onRemoveWord,
	onOpenSettings,
	onIndexLoaded,
	onCompleteLesson,
	onReward,
	onOpenChats,
}: CourseViewProps) {
	const [index, setIndex] = useState<CourseIndex | null>(null);
	const [aiLessons, setAiLessons] = useState<CourseAiLesson[]>([]);
	const [activeAiLesson, setActiveAiLesson] = useState<CourseAiLesson | null>(null);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [selectedCefr, setSelectedCefr] = useState<CefrLevel>(courseCefrForUser(userLevel));
	const [sectionId, setSectionId] = useState<string | null>(null);
	const [unitId, setUnitId] = useState<string | null>(null);
	const [view, setView] = useState<"path" | "list">(() => loadCourseViewMode());
	const [notice, setNotice] = useState<string | null>(null);
	const [activeLesson, setActiveLesson] = useState<{
		content: CourseLessonContent;
		meta: CourseLesson;
	} | null>(null);
	const [loadingLessonId, setLoadingLessonId] = useState<string | null>(null);
	const [loadingReview, setLoadingReview] = useState(false);
	const [mistakes, setMistakes] = useState<MistakeMap>(() => loadMistakes());
	const [review, setReview] = useState<{
		content: CourseLessonContent;
		sources: Array<{ lessonId: string; exerciseIndex: number }>;
	} | null>(null);
	const progressRef = useRef(progress);
	progressRef.current = progress;
	const onIndexLoadedRef = useRef(onIndexLoaded);
	onIndexLoadedRef.current = onIndexLoaded;
	const openRequestSeqRef = useRef(0);
	const userCefr = courseCefrForUser(userLevel);
	const busyOpening = loadingLessonId !== null || loadingReview;
	const savedWordSet = useMemo(
		() => new Set((savedWords ?? []).map((item) => item.normalizedWord)),
		[savedWords],
	);

	useBackHandler(review !== null, () => setReview(null));
	useBackHandler(activeLesson !== null, () => setActiveLesson(null));
	useBackHandler(activeAiLesson !== null, () => setActiveAiLesson(null));

	// Tải danh mục khóa học một lần và mở đúng cấp độ người dùng đã chọn, không nhảy về A1 mỗi khi progress đổi.
	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void Promise.all([fetchCourseIndex(), fetchAiLessons()])
			.then(([data, aiData]) => {
				if (cancelled) return;
				setAiLessons(aiData);
				setIndex(data);
				if (!data) {
					// Thẻ trống bên dưới đã hiển thị thông báo lỗi kèm nút "Thử lại", tránh lặp 2 lần.
					setNotice(null);
					return;
				}
				setNotice(null);
				onIndexLoadedRef.current?.(data);
				const current = nextLesson(data, progressRef.current, userCefr);
				if (current) {
					setSelectedCefr(current.section.cefr);
					setSectionId(current.section.id);
					setUnitId(current.unit.id);
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [userCefr, reloadKey]);

	const aiLessonsByUnit = useMemo(() => {
		const map = new Map<string, CourseAiLesson[]>();
		for (const item of aiLessons) {
			const list = map.get(item.unitId) ?? [];
			list.push(item);
			map.set(item.unitId, list);
		}
		return map;
	}, [aiLessons]);

	const sections = useMemo(
		() => (index ? index.sections.filter((section) => section.cefr === selectedCefr) : []),
		[index, selectedCefr],
	);
	const section = useMemo(
		() => sections.find((item) => item.id === sectionId) ?? sections[0] ?? null,
		[sections, sectionId],
	);
	const unit = useMemo(() => {
		if (!section) return null;
		return section.units.find((item) => item.id === unitId) ?? section.units[0] ?? null;
	}, [section, unitId]);

	const totals = useMemo(
		() => (index ? courseStats(index, progress) : { total: 0, completed: 0, percent: 0 }),
		[index, progress],
	);
	const next = useMemo(
		() => (index ? nextLesson(index, progress, selectedCefr) : null),
		[index, progress, selectedCefr],
	);
	const currentLessonId = next?.lesson.id ?? null;

	async function openLesson(lesson: CourseLesson) {
		if (!index || busyOpening) return;
		if (!isLessonUnlocked(index, progress, lesson.id)) {
			setNotice("Hoàn thành hết các bài ở chặng trước để mở khóa bài học này.");
			return;
		}
		const seq = ++openRequestSeqRef.current;
		setNotice(null);
		setLoadingLessonId(lesson.id);
		try {
			const content = await loadCourseLesson(lesson.id);
			if (seq !== openRequestSeqRef.current) return;
			if (!content) {
				setNotice("Không tải được bài học này. Kiểm tra kết nối mạng rồi thử lại.");
				return;
			}
			setActiveLesson({ content, meta: lesson });
		} finally {
			if (seq === openRequestSeqRef.current) {
				setLoadingLessonId(null);
			}
		}
	}

	function finishLesson(score: number, wrongIndexes: number[]) {
		if (!activeLesson) return;
		const hadCompleted = progress.lessons[activeLesson.meta.id] !== undefined;
		setMistakes(recordMistakes(activeLesson.meta.id, wrongIndexes));
		setNotice(onCompleteLesson(activeLesson.meta.id, score));
		// Chỉ cộng phút hoạt động khi đạt >= 60% và chưa nhận thưởng bài này trước đó (tránh farm vô hạn).
		if (score >= 60 && !hadCompleted) {
			onReward(1);
		}
		setActiveLesson(null);
	}

	/** Gom tối đa 20 câu sai để ôn; theo dõi chính xác nguồn từng câu để không xóa nhầm bài chưa ôn. */
	async function startReview() {
		if (busyOpening) return;
		setNotice(null);
		const entries = Object.entries(mistakes).slice(0, 6);
		if (entries.length === 0) {
			setNotice("Chưa có câu sai nào — làm một bài rồi quay lại nhé.");
			return;
		}
		const seq = ++openRequestSeqRef.current;
		setLoadingReview(true);
		try {
			const exercises: CourseLessonContent["exercises"] = [];
			const sources: Array<{ lessonId: string; exerciseIndex: number }> = [];
			for (const [lessonId, wrongIndexes] of entries) {
				if (exercises.length >= 20) break;
				const content = await loadCourseLesson(lessonId);
				if (seq !== openRequestSeqRef.current) return;
				if (!content) continue;
				for (const wrongIndex of wrongIndexes) {
					if (exercises.length >= 20) break;
					const exercise = content.exercises[wrongIndex];
					if (exercise) {
						exercises.push(exercise);
						sources.push({ lessonId, exerciseIndex: wrongIndex });
					}
				}
			}
			if (exercises.length === 0) {
				setNotice("Không tải được câu sai (mạng lỗi hoặc dữ liệu bài đã đổi).");
				return;
			}
			setReview({
				content: {
					id: "mistakes",
					title: "Ôn câu sai",
					kind: "review",
					number: 0,
					unitId: null,
					image: null,
					passScore: 0,
					phrases: [],
					exercises,
				},
				sources,
			});
		} finally {
			if (seq === openRequestSeqRef.current) {
				setLoadingReview(false);
			}
		}
	}

	/** Làm mới: mở lại một bài đã học (đổi thứ tự câu hỏi do dữ liệu bài giữ nguyên) để ôn. */
	async function refreshLesson() {
		if (!index) return;
		const done = flattenLessons(index).filter(
			(lesson) => progress.lessons[lesson.id] !== undefined,
		);
		if (done.length === 0) {
			setNotice("Chưa có bài nào đã học để làm mới.");
			return;
		}
		const pick = done[Math.floor(Math.random() * done.length)];
		if (pick) await openLesson(pick);
	}

	function selectSection(target: CourseSection) {
		setSectionId(target.id);
		const nextHere = nextLesson(index as CourseIndex, progress, target.cefr);
		setUnitId(
			nextHere && nextHere.section.id === target.id
				? nextHere.unit.id
				: (target.units[0]?.id ?? null),
		);
	}

	if (review) {
		return (
			<ChunkErrorBoundary fallbackLabel="Không tải được phiên ôn câu sai">
				<Suspense fallback={<SessionLoadingFallback />}>
					<LessonSession
						lesson={review.content}
						title="Ôn câu sai"
						passScore={0}
						settings={settings}
						savedWords={savedWordSet}
						onSaveWord={onSaveWord}
						onRemoveWord={onRemoveWord}
						onFinish={(score, stillWrong) => {
							setMistakes(resolveReviewedMistakes(review.sources, stillWrong));
							const clearedCount = review.sources.length - stillWrong.length;
							if (clearedCount > 0) {
								onReward(1);
								setNotice(
									`Ôn xong ${review.sources.length} câu sai · sửa đúng ${clearedCount} câu (${score}%).`,
								);
							} else {
								setNotice(
									"Chưa sửa đúng câu nào — các câu sai vẫn được giữ lại để bạn ôn tiếp nhé.",
								);
							}
							setReview(null);
						}}
						onExit={() => setReview(null)}
					/>
				</Suspense>
			</ChunkErrorBoundary>
		);
	}

	if (activeAiLesson) {
		const dialogue: TutorDialogue = {
			id: activeAiLesson.id,
			title: `${activeAiLesson.unitTitle} — ${activeAiLesson.title}`,
			description: activeAiLesson.description,
			level: activeAiLesson.cefr,
			levelLabel: `${activeAiLesson.cefr} · ${activeAiLesson.levelLabel}`,
			avatar: activeAiLesson.avatar,
			image: activeAiLesson.image,
			minutes: activeAiLesson.estimatedChatDuration || 5,
			tasks: activeAiLesson.dialogueTasks.map((task) => task.task),
		};
		return (
			<ChunkErrorBoundary fallbackLabel="Không tải được bài luyện với AI">
				<Suspense fallback={<SessionLoadingFallback />}>
					<TutorDialogueSession
						key={activeAiLesson.id}
						dialogue={dialogue}
						geminiApiKey={geminiApiKey}
						level={activeAiLesson.cefr}
						voiceLang={settings.voiceLang}
						backLabel="Quay lại lộ trình"
						onOpenSettings={onOpenSettings}
						onFinish={() => {
							const message = onCompleteLesson(activeAiLesson.id, 100);
							if (progress.lessons[activeAiLesson.id] === undefined) {
								onReward(1);
							}
							setNotice(message || "Đã hoàn thành bài Luyện tập với AI!");
							setActiveAiLesson(null);
						}}
						onBack={() => setActiveAiLesson(null)}
					/>
				</Suspense>
			</ChunkErrorBoundary>
		);
	}

	if (activeLesson) {
		return (
			<ChunkErrorBoundary fallbackLabel="Không tải được bài học">
				<Suspense fallback={<SessionLoadingFallback />}>
					<LessonSession
						lesson={activeLesson.content}
						title={activeLesson.meta.title}
						passScore={Math.max(60, activeLesson.meta.passScore)}
						settings={settings}
						savedWords={savedWordSet}
						onSaveWord={onSaveWord}
						onRemoveWord={onRemoveWord}
						onRecordMistakes={(wrongIndexes) => {
							setMistakes(recordMistakes(activeLesson.meta.id, wrongIndexes));
						}}
						onFinish={finishLesson}
						onExit={() => setActiveLesson(null)}
					/>
				</Suspense>
			</ChunkErrorBoundary>
		);
	}

	return (
		<div>
			<div className="mb-3">
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Lộ trình khóa học</h1>
				<p className="mt-1 text-xs text-slate-500">
					{totals.total.toLocaleString("vi-VN")} bài học · đã xong {totals.completed} ·{" "}
					{totals.percent.toLocaleString("vi-VN")}%
				</p>
			</div>

			{(totalMistakes(mistakes) > 0 || Object.keys(progress.lessons).length > 0) && (
				<div className="mb-3 flex flex-wrap gap-2">
					{totalMistakes(mistakes) > 0 && (
						<button
							type="button"
							disabled={busyOpening}
							onClick={() => void startReview()}
							className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 disabled:opacity-50"
						>
							{loadingReview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
							Ôn câu sai ({totalMistakes(mistakes)})
						</button>
					)}
					{Object.keys(progress.lessons).length > 0 && (
						<button
							type="button"
							disabled={busyOpening}
							onClick={() => void refreshLesson()}
							className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 disabled:opacity-50"
						>
							Làm mới bài đã học
						</button>
					)}
				</div>
			)}

			<div className="mb-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
				{LEVEL_TABS.map((level) => (
					<button
						key={level}
						type="button"
						onClick={() => {
							setSelectedCefr(level);
							const first = index?.sections.find((item) => item.cefr === level);
							setSectionId(first?.id ?? null);
							setUnitId(first?.units[0]?.id ?? null);
						}}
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

			{section && unit && (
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
										setView(nextView);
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
								{unitStats(unit, progress).completed} trong số {unit.lessons.length}
							</p>
						</div>
						<div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
							<div
								className="h-full rounded-full bg-amber-400 transition-all"
								style={{ width: `${unitStats(unit, progress).percent}%` }}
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
										onClick={() => selectSection(item)}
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
												setNotice(
													`Hoàn thành hết các bài ở Chặng ${unitIndex} để mở khóa Chặng ${unitIndex + 1}.`,
												);
												return;
											}
											setNotice(null);
											setUnitId(item.id);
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

					{view === "path" ? (
						<div className="relative mt-2" style={{ height: unit.lessons.length * NODE_GAP + 60 }}>
							{unit.lessons.map((lesson, lessonIndex) => {
								const position = PATH_POSITIONS[lessonIndex % PATH_POSITIONS.length] ?? 50;
								return (
									<div key={lesson.id}>
										{lessonIndex > 0 && (
											<svg
												className="pointer-events-none absolute left-0 w-full"
												viewBox="0 0 100 100"
												preserveAspectRatio="none"
												style={{ top: (lessonIndex - 1) * NODE_GAP + 96, height: NODE_GAP - 96 }}
												aria-hidden="true"
											>
												<path
													d={`M ${PATH_POSITIONS[(lessonIndex - 1) % PATH_POSITIONS.length]} 0 C ${PATH_POSITIONS[(lessonIndex - 1) % PATH_POSITIONS.length]} 55, ${position} 45, ${position} 100`}
													fill="none"
													stroke="#b7a4f7"
													strokeWidth={2.2}
													strokeDasharray="1.2 2.2"
													strokeLinecap="round"
												/>
											</svg>
										)}
										<PathNode
											lesson={lesson}
											index={lessonIndex}
											position={position}
											progress={progress}
											unlocked={index ? isLessonUnlocked(index, progress, lesson.id) : false}
											current={lesson.id === currentLessonId}
											loading={loadingLessonId === lesson.id}
											onOpen={() => void openLesson(lesson)}
										/>
									</div>
								);
							})}
						</div>
					) : (
						<div className="mt-3 space-y-1">
							{unit.lessons.map((lesson) => {
								const done = isLessonCompleted(progress, lesson.id);
								const score = progress.lessons[lesson.id];
								const unlocked = index ? isLessonUnlocked(index, progress, lesson.id) : false;
								const Icon = kindIcon(lesson.kind);
								return (
									<button
										key={lesson.id}
										type="button"
										disabled={loadingLessonId === lesson.id}
										aria-disabled={!unlocked}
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
										<span className="min-w-0 flex-1 truncate font-medium">{lesson.title}</span>
										{done && score !== undefined && (
											<span className="shrink-0 font-semibold">{score}%</span>
										)}
										{loadingLessonId === lesson.id && (
											<Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
										)}
									</button>
								);
							})}
						</div>
					)}

					{(aiLessonsByUnit.get(unit.id) ?? []).length > 0 && (
						<div className="mt-3 space-y-2">
							{(aiLessonsByUnit.get(unit.id) ?? []).map((item) => {
								const done = isLessonCompleted(progress, item.id);
								return (
									<div
										key={item.id}
										className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 p-3 ring-1 ring-violet-200"
									>
										<button
											type="button"
											onClick={() => setActiveAiLesson(item)}
											className="flex min-w-0 flex-1 items-center gap-3 text-left"
										>
											<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-xs">
												{done ? <Check className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
											</span>
											<span className="min-w-0 flex-1">
												<span className="block truncate text-sm font-bold text-violet-950">
													{item.title}
												</span>
												<span className="block truncate text-[11px] text-violet-700">
													{done ? "Đã hoàn thành · " : ""}
													{item.dialogueTasks.length} nhiệm vụ nói/viết · ~
													{item.estimatedChatDuration || 5} phút
												</span>
											</span>
										</button>
										<InfoTip
											label="Luyện tập với AI"
											text="Bài ôn cuối chặng lấy từ EWA: bạn viết hoặc nói tiếng Anh theo 3 nhiệm vụ để củng cố kiến thức chặng này (chấm bằng Gemini nếu có key, hoặc offline)."
										/>
									</div>
								);
							})}
						</div>
					)}

					{next && next.section.id !== section.id && (
						<button
							type="button"
							onClick={() => selectSection(next.section)}
							className="mt-2 flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3 text-left text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80"
						>
							<span className="inline-flex items-center gap-1.5">
								<ChevronLeft className="h-4 w-4 text-brand" /> Sang chủ đề tiếp theo:{" "}
								{next.section.title}
							</span>
							<ChevronRight className="h-4 w-4 text-slate-400" />
						</button>
					)}
				</>
			)}

			{!loading && !section && (
				<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>
						{index === null
							? "Chưa tải được lộ trình khóa học. Kiểm tra kết nối mạng rồi thử lại."
							: `Chưa có chủ đề nào ở cấp ${selectedCefr}.`}
					</p>
					{index === null && (
						<button
							type="button"
							onClick={() => setReloadKey((value) => value + 1)}
							className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
						>
							Thử lại
						</button>
					)}
				</div>
			)}

			{section?.goal && (
				<div className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-[11px] text-amber-800 ring-1 ring-amber-200">
					<Flame className="mt-0.5 h-3.5 w-3.5 shrink-0" />
					<span>{section.goal}</span>
				</div>
			)}

			{next && (
				<button
					type="button"
					disabled={busyOpening}
					onClick={() => void openLesson(next.lesson)}
					className="fixed bottom-24 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-brand-strong disabled:opacity-60 lg:bottom-8 lg:left-[calc(50%+7.5rem)]"
				>
					<PlayCircle className="h-4 w-4" /> {totals.completed === 0 ? "Bắt đầu học" : "Học tiếp"}
				</button>
			)}
		</div>
	);
}
