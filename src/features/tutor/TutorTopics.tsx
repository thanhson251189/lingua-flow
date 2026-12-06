import { ArrowLeft, Check, Loader2, PenLine, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { reviewTutorAnswer } from "../../lib/ai";
import { loadTutorCourses, type TutorCourse, type TutorDialogue } from "../../lib/extras";

interface TutorTopicsProps {
	geminiApiKey: string;
	level: string;
	onFinish: () => void;
	onBack: () => void;
}

interface TaskFeedback {
	task: string;
	answer: string;
	score: number;
	text: string;
	improved: string;
}

/** Nhận xét offline khi chưa có Gemini key: dựa trên độ dài và cấu trúc câu. */
function offlineFeedback(answer: string): { score: number; text: string } {
	const words = answer.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) {
		return { score: 0, text: "Bạn chưa viết câu nào." };
	}
	if (words.length < 4) {
		return { score: 4, text: `Câu hơi ngắn (${words.length} từ). Thử viết thành câu đầy đủ.` };
	}
	if (words.length < 8) {
		return { score: 6, text: `Ổn (${words.length} từ). Thêm lý do hoặc ví dụ sẽ tự nhiên hơn.` };
	}
	return { score: 8, text: `Tốt (${words.length} từ). Câu đã đủ ý, chú ý thì và giới từ.` };
}

/**
 * Chủ đề hội thoại AI lấy từ EWA (34 chủ đề): mỗi chủ đề có 2–3 nhiệm vụ thảo luận,
 * người học viết câu trả lời tiếng Anh và nhận nhận xét (Gemini nếu có key, không thì offline).
 */
export function TutorTopics({ geminiApiKey, level, onFinish, onBack }: TutorTopicsProps) {
	const [courses, setCourses] = useState<TutorCourse[]>([]);
	const [loading, setLoading] = useState(true);
	const [dialogue, setDialogue] = useState<TutorDialogue | null>(null);
	const [taskIndex, setTaskIndex] = useState(0);
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);
	const [results, setResults] = useState<TaskFeedback[]>([]);

	useEffect(() => {
		let cancelled = false;
		void loadTutorCourses()
			.then((data) => {
				if (!cancelled) setCourses(data);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const task = dialogue?.tasks[taskIndex];

	async function submit() {
		if (!task || !draft.trim() || busy) return;
		setBusy(true);
		const review = await reviewTutorAnswer({
			question: task,
			answer: draft.trim(),
			level,
			geminiApiKey,
		});
		const offline = offlineFeedback(draft);
		setResults((prev) => [
			...prev,
			{
				task,
				answer: draft.trim(),
				score: review?.score ?? offline.score,
				text: review?.feedback ?? offline.text,
				improved: review?.improved ?? "",
			},
		]);
		setDraft("");
		setBusy(false);
		if (dialogue && taskIndex + 1 < dialogue.tasks.length) {
			setTaskIndex((value) => value + 1);
		}
	}

	if (dialogue) {
		const finished = results.length >= dialogue.tasks.length;
		return (
			<div>
				<button
					type="button"
					onClick={() => {
						setDialogue(null);
						setResults([]);
						setTaskIndex(0);
						setDraft("");
					}}
					className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Chọn chủ đề khác
				</button>

				<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="text-sm font-bold text-slate-900">{dialogue.title}</p>
							<p className="text-[11px] text-slate-500">
								{dialogue.levelLabel} · {dialogue.tasks.length} nhiệm vụ
							</p>
						</div>
						<span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand-strong">
							{results.length}/{dialogue.tasks.length}
						</span>
					</div>
					<p className="mt-2 text-xs text-slate-600">{dialogue.description}</p>
				</div>

				{results.map((item) => (
					<div
						key={`${item.task}-${item.answer}`}
						className="mt-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200/80"
					>
						<p className="text-[11px] font-semibold text-slate-500">{item.task}</p>
						<p className="mt-1 text-sm text-slate-800">{item.answer}</p>
						<p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
							<Check className="h-3 w-3" /> {item.score}/10 · {item.text}
						</p>
						{item.improved && (
							<p className="mt-1 text-[11px] text-slate-500">Gợi ý: “{item.improved}”</p>
						)}
					</div>
				))}

				{!finished && task && (
					<div className="mt-3 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
						<p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							Nhiệm vụ {taskIndex + 1}/{dialogue.tasks.length}
						</p>
						<p className="mt-1 text-sm font-medium text-slate-900">{task}</p>
						<textarea
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							rows={3}
							placeholder="Viết câu trả lời bằng tiếng Anh…"
							className="mt-2 w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-brand"
						/>
						<button
							type="button"
							onClick={() => void submit()}
							disabled={busy || draft.trim().length === 0}
							className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
						>
							{busy ? (
								<Loader2 className="h-4 w-4 animate-spin" />
							) : (
								<PenLine className="h-4 w-4" />
							)}
							Gửi câu trả lời
						</button>
					</div>
				)}

				{finished && (
					<button
						type="button"
						onClick={onFinish}
						className="mt-3 w-full rounded-2xl bg-emerald-500 py-3 text-sm font-semibold text-white hover:bg-emerald-600"
					>
						Hoàn thành chủ đề · nhận thưởng
					</button>
				)}
			</div>
		);
	}

	const total = courses.reduce((sum, course) => sum + course.dialogues.length, 0);

	return (
		<div>
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Gia sư AI
			</button>

			<h1 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900">
				<Sparkles className="h-5 w-5 text-brand" /> Chủ đề EWA
			</h1>
			<p className="mt-1 text-[11px] text-slate-500">
				{total} chủ đề thật của EWA · viết câu trả lời tiếng Anh cho từng nhiệm vụ và nhận nhận xét.
			</p>

			{loading && (
				<div className="mt-3 flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải chủ đề...
				</div>
			)}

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
									onClick={() => {
										setDialogue(item);
										setTaskIndex(0);
										setResults([]);
										setDraft("");
									}}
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
		</div>
	);
}
