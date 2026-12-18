import { ArrowLeft, Check, Loader2, Mic, MicOff, PenLine, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { reviewTutorAnswer, type TutorCorrection, type TutorUsedWord } from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import { loadTutorCourses, type TutorCourse, type TutorDialogue } from "../../lib/extras";
import {
	isSpeechRecognitionSupported,
	type SpeechRecognitionHandle,
	startSpeechRecognition,
} from "../../lib/stt";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import { TutorFocusChips } from "./TutorFocusChips";
import { TutorUsedWords } from "./TutorUsedWords";
import { WritingCheck } from "./WritingCheck";

interface TutorTopicsProps {
	geminiApiKey: string;
	level: string;
	voiceLang?: string;
	onFinish: () => void;
	onOpenSettings?: () => void;
	onBack: () => void;
	focusWords?: readonly TutorFocusWord[];
	onConfirmWord?: (normalizedWord: string) => void;
}

interface TaskFeedback {
	task: string;
	answer: string;
	score: number;
	text: string;
	improved: string;
	corrections?: TutorCorrection[];
	note?: string;
	usedWords?: TutorUsedWord[];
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
export function TutorTopics({
	geminiApiKey,
	level,
	voiceLang = "en-US",
	onFinish,
	onOpenSettings,
	onBack,
	focusWords = [],
	onConfirmWord,
}: TutorTopicsProps) {
	const hasAiKey = geminiApiKey.trim().length > 0;
	const [courses, setCourses] = useState<TutorCourse[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [dialogue, setDialogue] = useState<TutorDialogue | null>(null);
	const [taskIndex, setTaskIndex] = useState(0);
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);
	const [aiFallbackError, setAiFallbackError] = useState<string | null>(null);
	const [results, setResults] = useState<TaskFeedback[]>([]);
	const [confirmedWords, setConfirmedWords] = useState<Set<string>>(() => new Set());
	const submitTokenRef = useRef(0);
	const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
	const [listening, setListening] = useState(false);
	const [micError, setMicError] = useState<string | null>(null);
	const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
		};
	}, []);

	useBackHandler(dialogue !== null, () => {
		submitTokenRef.current += 1;
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setMicError(null);
		setBusy(false);
		setAiFallbackError(null);
		setDialogue(null);
		setResults([]);
		setTaskIndex(0);
		setDraft("");
		setConfirmedWords(new Set());
	});

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void loadTutorCourses()
			.then((data) => {
				if (!cancelled) setCourses(data);
			})
			.catch((error: unknown) => {
				console.warn("Không tải được chủ đề gia sư:", error);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const task = dialogue?.tasks[taskIndex];

	async function toggleMic() {
		if (listening) {
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
			setListening(false);
			return;
		}
		setMicError(null);
		setListening(true);
		const baseDraft = draft.trim();
		const handle = startSpeechRecognition({
			lang: voiceLang || "en-US",
			onPartial: (text) => {
				if (mountedRef.current) {
					setDraft(baseDraft ? `${baseDraft} ${text}` : text);
				}
			},
		});
		speechHandleRef.current = handle;
		try {
			const spoken = await handle.promise;
			if (mountedRef.current) {
				setDraft(baseDraft ? `${baseDraft} ${spoken}` : spoken);
			}
		} catch (error) {
			if (!mountedRef.current) {
				return;
			}
			const msg = error instanceof Error ? error.message : "Không nhận diện được giọng nói.";
			if (!/Đã dừng thu âm|Đã hủy thu âm/i.test(msg)) {
				setMicError(msg);
			}
		} finally {
			if (mountedRef.current) {
				setListening(false);
			}
			if (speechHandleRef.current === handle) {
				speechHandleRef.current = null;
			}
		}
	}

	async function submit() {
		if (!task || !draft.trim() || busy || !dialogue) return;
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setMicError(null);
		const token = ++submitTokenRef.current;
		const submittedDraft = draft.trim();
		const submittedTask = task;
		const taskCount = dialogue.tasks.length;
		const currentTaskIdx = taskIndex;
		setBusy(true);
		setAiFallbackError(null);
		try {
			const outcome = await reviewTutorAnswer({
				question: submittedTask,
				answer: submittedDraft,
				level,
				geminiApiKey,
				focusWords,
				assistedText: submittedTask,
			});
			// Người dùng đã rời hoặc đổi sang chủ đề khác lúc đang chờ AI chấm → bỏ kết quả cũ.
			if (submitTokenRef.current !== token) {
				return;
			}
			const review = outcome.review;
			if (outcome.error) {
				setAiFallbackError(outcome.error);
			}
			const offline = offlineFeedback(submittedDraft);
			setResults((prev) => [
				...prev,
				{
					task: submittedTask,
					answer: submittedDraft,
					score: review?.score ?? offline.score,
					text: review?.feedback ?? offline.text,
					improved: review?.improved ?? "",
					corrections: review?.corrections,
					note: review?.note,
					usedWords: review?.usedWords,
				},
			]);
			setDraft("");
			if (currentTaskIdx + 1 < taskCount) {
				setTaskIndex((value) => value + 1);
			}
		} finally {
			if (submitTokenRef.current === token) {
				setBusy(false);
			}
		}
	}

	if (dialogue) {
		const finished = dialogue.tasks.length > 0 && results.length >= dialogue.tasks.length;
		return (
			<div>
				<button
					type="button"
					onClick={() => {
						submitTokenRef.current += 1;
						speechHandleRef.current?.stop();
						speechHandleRef.current = null;
						setListening(false);
						setMicError(null);
						setBusy(false);
						setAiFallbackError(null);
						setDialogue(null);
						setResults([]);
						setTaskIndex(0);
						setDraft("");
						setConfirmedWords(new Set());
					}}
					className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Chọn chủ đề khác
				</button>

				{aiFallbackError && (
					<div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700 ring-1 ring-rose-200">
						<span>{aiFallbackError}</span>
						{onOpenSettings && (
							<button
								type="button"
								onClick={onOpenSettings}
								className="shrink-0 font-semibold text-rose-700 underline"
							>
								Cài đặt
							</button>
						)}
					</div>
				)}

				{!hasAiKey && (
					<div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900 ring-1 ring-amber-200">
						<span>Chế độ offline: chỉ đánh giá theo độ dài câu.</span>
						{onOpenSettings && (
							<button
								type="button"
								onClick={onOpenSettings}
								className="shrink-0 font-semibold text-amber-700 underline"
							>
								Thêm API key
							</button>
						)}
					</div>
				)}

				<TutorFocusChips words={focusWords} />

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
						{item.corrections && item.corrections.length > 0 && (
							<div className="mt-1.5 space-y-1">
								{item.corrections.map((correction, idx) => (
									<p
										// biome-ignore lint/suspicious/noArrayIndexKey: tối đa 1–3 lỗi, có thể trùng cụm
										key={`${correction.original}-${idx}`}
										className="text-[11px] text-slate-600"
									>
										<span className="font-semibold text-rose-600 line-through">
											{correction.original}
										</span>{" "}
										→{" "}
										<span className="font-semibold text-emerald-700">{correction.correction}</span>
										{correction.explanation ? ` · ${correction.explanation}` : ""}
									</p>
								))}
							</div>
						)}
						{item.usedWords && item.usedWords.length > 0 && (
							<TutorUsedWords
								words={item.usedWords}
								confirmed={confirmedWords}
								onConfirm={
									onConfirmWord
										? (wordKey) => {
												setConfirmedWords((prev) => new Set(prev).add(wordKey));
												onConfirmWord(wordKey);
											}
										: undefined
								}
							/>
						)}
						{item.improved && (
							<p className="mt-1 text-[11px] text-slate-500">Gợi ý: “{item.improved}”</p>
						)}
						{item.note && <p className="mt-1 text-[11px] text-emerald-700">Mẹo: {item.note}</p>}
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
							placeholder={
								listening ? "Đang nghe tiếng Anh…" : "Viết hoặc nói câu trả lời bằng tiếng Anh…"
							}
							className="mt-2 w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-brand"
						/>
						{micError && (
							<p className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700 ring-1 ring-rose-200">
								{micError}
							</p>
						)}
						<div className="mt-2 flex gap-2">
							{speechSupported && (
								<button
									type="button"
									disabled={busy}
									onClick={() => void toggleMic()}
									aria-label={listening ? "Dừng ghi âm" : "Nói bằng micro"}
									className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
										listening
											? "animate-pulse bg-rose-600 text-white"
											: "bg-slate-100 text-slate-700 hover:bg-slate-200"
									}`}
								>
									{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
									{listening ? "Dừng" : "Nói"}
								</button>
							)}
							<button
								type="button"
								onClick={() => void submit()}
								disabled={busy || draft.trim().length === 0}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
							>
								{busy ? (
									<Loader2 className="h-4 w-4 animate-spin" />
								) : (
									<PenLine className="h-4 w-4" />
								)}
								Gửi câu trả lời
							</button>
						</div>
						<WritingCheck
							key={draft}
							text={draft}
							onApply={setDraft}
							dialectKey={voiceLang}
							disabled={busy || listening}
						/>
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

			<TutorFocusChips words={focusWords} />

			{loading && (
				<div className="mt-3 flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải chủ đề...
				</div>
			)}

			{!loading && courses.length === 0 && (
				<div className="mt-3 rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>Chưa tải được danh sách chủ đề. Kiểm tra kết nối mạng rồi thử lại.</p>
					<button
						type="button"
						onClick={() => setReloadKey((value) => value + 1)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thử lại
					</button>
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
										speechHandleRef.current?.stop();
										speechHandleRef.current = null;
										setListening(false);
										setMicError(null);
										setAiFallbackError(null);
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
