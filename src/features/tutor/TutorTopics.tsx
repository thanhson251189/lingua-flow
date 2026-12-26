import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { useBackHandler } from "../../lib/backStack";
import { type CourseAiLesson, fetchAiLessons } from "../../lib/courseCatalog";
import { loadTutorCourses, type TutorCourse, type TutorDialogue } from "../../lib/extras";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import type { CefrLevel } from "../../types/models";
import { TutorDialogueSession } from "./TutorDialogueSession";
import { TutorFocusChips } from "./TutorFocusChips";

interface TutorTopicsProps {
	geminiApiKey: string;
	level: string;
	voiceLang?: string;
	onFinish: () => void;
	onCompleteAiLesson?: (lessonId: string) => void;
	onOpenSettings?: () => void;
	onBack: () => void;
	focusWords?: readonly TutorFocusWord[];
	onConfirmWord?: (normalizedWord: string) => void;
}

const LEVEL_ORDER: CefrLevel[] = ["A1", "A2", "B1", "B2"];

function toTutorDialogue(item: CourseAiLesson): TutorDialogue {
	return {
		id: item.id,
		title: `${item.unitTitle} — ${item.title}`,
		description: item.description,
		level: item.cefr,
		levelLabel: `${item.cefr} · ${item.levelLabel}`,
		avatar: item.avatar,
		image: item.image,
		minutes: item.estimatedChatDuration || 5,
		tasks: item.dialogueTasks.map((task) => task.task),
	};
}

/**
 * Danh sách 34 chủ đề hội thoại EWA + 66 bài `"Luyện tập với AI"` trích từ lộ trình khóa học.
 * Dùng chung `TutorDialogueSession` để chấm bài bằng Gemini (hoặc offline nếu chưa có key).
 */
export function TutorTopics({
	geminiApiKey,
	level,
	voiceLang = "en-US",
	onFinish,
	onCompleteAiLesson,
	onOpenSettings,
	onBack,
	focusWords = [],
	onConfirmWord,
}: TutorTopicsProps) {
	const [tab, setTab] = useState<"topics" | "roadmap">("topics");
	const [courses, setCourses] = useState<TutorCourse[]>([]);
	const [aiLessons, setAiLessons] = useState<CourseAiLesson[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [dialogue, setDialogue] = useState<TutorDialogue | null>(null);

	useBackHandler(dialogue !== null, () => setDialogue(null));

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void Promise.all([loadTutorCourses(), fetchAiLessons()])
			.then(([topicCourses, roadmapAi]) => {
				if (cancelled) return;
				setCourses(topicCourses);
				setAiLessons(roadmapAi);
			})
			.catch((error: unknown) => {
				console.warn("Không tải được danh sách chủ đề/bài AI:", error);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const groupedAiLessons = useMemo(() => {
		const groups = new Map<CefrLevel, CourseAiLesson[]>();
		for (const item of aiLessons) {
			const list = groups.get(item.cefr) ?? [];
			list.push(item);
			groups.set(item.cefr, list);
		}
		return LEVEL_ORDER.filter((cefr) => (groups.get(cefr)?.length ?? 0) > 0).map((cefr) => ({
			cefr,
			items: groups.get(cefr) ?? [],
		}));
	}, [aiLessons]);

	if (dialogue) {
		return (
			<TutorDialogueSession
				key={dialogue.id}
				dialogue={dialogue}
				geminiApiKey={geminiApiKey}
				level={level}
				voiceLang={voiceLang}
				onFinish={() => {
					const finishedId = dialogue.id;
					const isAiRoadmapLesson = aiLessons.some((item) => item.id === finishedId);
					setDialogue(null);
					if (isAiRoadmapLesson) {
						onCompleteAiLesson?.(finishedId);
					}
					onFinish();
				}}
				onOpenSettings={onOpenSettings}
				onBack={() => setDialogue(null)}
				focusWords={focusWords}
				onConfirmWord={onConfirmWord}
			/>
		);
	}

	const totalTopics = courses.reduce((sum, course) => sum + course.dialogues.length, 0);

	return (
		<div>
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Gia sư AI
			</button>

			<div className="flex items-center gap-1.5">
				<h1 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900">
					<Sparkles className="h-5 w-5 text-brand" /> Chủ đề EWA & Lộ trình AI
				</h1>
				<InfoTip
					label="Chủ đề EWA và Lộ trình AI"
					text="Chủ đề EWA là 34 kịch bản thảo luận thực tế; Lộ trình AI là 66 bài ôn cuối chặng từ khóa học. Bạn viết hoặc nói câu trả lời để nhận góp ý."
				/>
			</div>
			<p className="mt-1 text-[11px] text-slate-500">
				{totalTopics} chủ đề thảo luận · {aiLessons.length} bài ôn tập cuối chặng từ khóa học.
			</p>

			<div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
				<button
					type="button"
					onClick={() => setTab("topics")}
					aria-pressed={tab === "topics"}
					className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
						tab === "topics" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
					}`}
				>
					Chủ đề EWA ({totalTopics})
				</button>
				<button
					type="button"
					onClick={() => setTab("roadmap")}
					aria-pressed={tab === "roadmap"}
					className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
						tab === "roadmap" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
					}`}
				>
					Luyện tập lộ trình ({aiLessons.length})
				</button>
			</div>

			<TutorFocusChips words={focusWords} />

			{loading && (
				<div className="mt-3 flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải danh sách...
				</div>
			)}

			{!loading &&
				((tab === "topics" && courses.length === 0) ||
					(tab === "roadmap" && aiLessons.length === 0)) && (
					<div className="mt-3 rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
						<p>Chưa tải được dữ liệu. Kiểm tra kết nối mạng rồi thử lại.</p>
						<button
							type="button"
							onClick={() => setReloadKey((value) => value + 1)}
							className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
						>
							Thử lại
						</button>
					</div>
				)}

			{!loading && tab === "topics" && (
				<div className="mt-3 space-y-3">
					{courses.map((course) => (
						<div key={course.id}>
							<p className="mb-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
								{course.title}
							</p>
							<div className="grid gap-1.5">
								{course.dialogues.map((item) => (
									<button
										key={item.id}
										type="button"
										onClick={() => setDialogue(item)}
										className="flex items-start gap-2 rounded-2xl bg-white p-3 text-left ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-sm"
									>
										{item.avatar ? (
											<img
												src={item.avatar}
												alt=""
												className="h-9 w-9 shrink-0 rounded-full object-cover"
											/>
										) : (
											<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft">
												<Sparkles className="h-4 w-4 text-brand-strong" />
											</span>
										)}
										<span className="min-w-0 flex-1">
											<span className="block truncate text-sm font-semibold text-slate-900">
												{item.title}
											</span>
											<span className="block truncate text-[11px] text-slate-500">
												{item.levelLabel} · {item.tasks.length} nhiệm vụ · ~{item.minutes} phút
											</span>
										</span>
									</button>
								))}
							</div>
						</div>
					))}
				</div>
			)}

			{!loading && tab === "roadmap" && (
				<div className="mt-3 space-y-3">
					{groupedAiLessons.map((group) => (
						<div key={group.cefr}>
							<p className="mb-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
								Cấp {group.cefr} ({group.items.length} bài)
							</p>
							<div className="grid gap-1.5">
								{group.items.map((item) => (
									<button
										key={item.id}
										type="button"
										onClick={() => setDialogue(toTutorDialogue(item))}
										className="flex items-start gap-2 rounded-2xl bg-white p-3 text-left ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-sm"
									>
										{item.avatar ? (
											<img
												src={item.avatar}
												alt=""
												className="h-9 w-9 shrink-0 rounded-full object-cover"
											/>
										) : (
											<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100">
												<Sparkles className="h-4 w-4 text-violet-700" />
											</span>
										)}
										<span className="min-w-0 flex-1">
											<span className="block truncate text-sm font-semibold text-slate-900">
												{item.unitTitle}
											</span>
											<span className="block truncate text-[11px] text-slate-500">
												{item.sectionTitle} · {item.dialogueTasks.length} nhiệm vụ · ~
												{item.estimatedChatDuration || 5} phút
											</span>
										</span>
									</button>
								))}
							</div>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
