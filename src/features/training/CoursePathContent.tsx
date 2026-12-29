import {
	BookOpen,
	Check,
	CheckCircle2,
	Layers,
	Loader2,
	Lock,
	MessageCircle,
	PlayCircle,
	Sparkles,
	Star,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { InfoTip } from "../../components/InfoTip";
import type {
	CourseAiLesson,
	CourseIndex,
	CourseLesson,
	CourseUnit,
} from "../../lib/courseCatalog";
import {
	type CourseProgress,
	isLessonCompleted,
	isLessonUnlocked,
	lessonStars,
} from "../../lib/courseProgress";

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

interface CoursePathContentProps {
	index: CourseIndex | null;
	unit: CourseUnit;
	progress: CourseProgress;
	view: "path" | "list";
	currentLessonId: string | null;
	loadingLessonId: string | null;
	aiLessons: CourseAiLesson[];
	onOpenLesson: (lesson: CourseLesson) => void;
	onOpenAiLesson: (lesson: CourseAiLesson) => void;
}

export function CoursePathContent({
	index,
	unit,
	progress,
	view,
	currentLessonId,
	loadingLessonId,
	aiLessons,
	onOpenLesson,
	onOpenAiLesson,
}: CoursePathContentProps) {
	return (
		<>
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
									onOpen={() => onOpenLesson(lesson)}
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
								onClick={() => onOpenLesson(lesson)}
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

			{aiLessons.length > 0 && (
				<div className="mt-3 space-y-2">
					{aiLessons.map((item) => {
						const done = isLessonCompleted(progress, item.id);
						return (
							<div
								key={item.id}
								className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 p-3 ring-1 ring-violet-200"
							>
								<button
									type="button"
									onClick={() => onOpenAiLesson(item)}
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
		</>
	);
}
