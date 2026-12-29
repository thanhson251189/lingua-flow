import { ChevronLeft, ChevronRight, Flame, Loader2, PlayCircle } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChunkErrorBoundary } from "../../components/ChunkErrorBoundary";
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
	isLessonUnlocked,
	loadCourseViewMode,
	nextLesson,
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
import { CourseHeaderCard, CourseLevelTabs } from "./CourseHeaderCard";
import { CoursePathContent } from "./CoursePathContent";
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
		() => (index ? index.sections.filter((item) => item.cefr === selectedCefr) : []),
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

			{(totalMistakes(mistakes) > 0 || totals.completed > 0) && (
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
					{totals.completed > 0 && (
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

			<CourseLevelTabs
				selectedCefr={selectedCefr}
				onSelectCefr={(level) => {
					setSelectedCefr(level);
					const first = index?.sections.find((item) => item.cefr === level);
					setSectionId(first?.id ?? null);
					setUnitId(first?.units[0]?.id ?? null);
				}}
			/>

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
					<CourseHeaderCard
						index={index}
						sections={sections}
						section={section}
						unit={unit}
						progress={progress}
						view={view}
						onChangeView={setView}
						onSelectSection={selectSection}
						onSelectUnit={(nextUnitId) => {
							setNotice(null);
							setUnitId(nextUnitId);
						}}
						onLockedUnitNotice={setNotice}
						onOpenChats={onOpenChats}
					/>

					<CoursePathContent
						index={index}
						unit={unit}
						progress={progress}
						view={view}
						currentLessonId={currentLessonId}
						loadingLessonId={loadingLessonId}
						aiLessons={aiLessonsByUnit.get(unit.id) ?? []}
						onOpenLesson={(lesson) => void openLesson(lesson)}
						onOpenAiLesson={setActiveAiLesson}
					/>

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
