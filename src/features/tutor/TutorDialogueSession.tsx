import { ArrowLeft, Check, Loader2, Mic, MicOff, PenLine } from "lucide-react";
import { useRef, useState } from "react";
import { reviewTutorAnswer, type TutorCorrection, type TutorUsedWord } from "../../lib/ai";
import type { TutorDialogue } from "../../lib/extras";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import { TutorCorrectionsList } from "./TutorCorrectionsList";
import { TutorFocusChips } from "./TutorFocusChips";
import { TutorUsedWords } from "./TutorUsedWords";
import { useSpeechDraft } from "./useSpeechDraft";
import { WritingCheck } from "./WritingCheck";

interface TutorDialogueSessionProps {
	dialogue: TutorDialogue;
	geminiApiKey: string;
	level: string;
	voiceLang?: string;
	backLabel?: string;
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
 * Phiên thảo luận 1 chủ đề/bài AI (dùng chung cho 34 chủ đề Gia sư EWA và 66 bài
 * `"Luyện tập với AI"` trong lộ trình khóa học).
 */
export function TutorDialogueSession({
	dialogue,
	geminiApiKey,
	level,
	voiceLang = "en-US",
	backLabel = "Chọn chủ đề khác",
	onFinish,
	onOpenSettings,
	onBack,
	focusWords = [],
	onConfirmWord,
}: TutorDialogueSessionProps) {
	const hasAiKey = geminiApiKey.trim().length > 0;
	const [taskIndex, setTaskIndex] = useState(0);
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);
	const [aiFallbackError, setAiFallbackError] = useState<string | null>(null);
	const [results, setResults] = useState<TaskFeedback[]>([]);
	const [confirmedWords, setConfirmedWords] = useState<Set<string>>(() => new Set());
	const submitTokenRef = useRef(0);
	const { speechSupported, listening, micError, toggleMic, stopMic } = useSpeechDraft(voiceLang);

	function handleBack() {
		submitTokenRef.current += 1;
		stopMic();
		setBusy(false);
		onBack();
	}

	const task = dialogue.tasks[taskIndex];
	const finished = dialogue.tasks.length > 0 && results.length >= dialogue.tasks.length;

	async function submit() {
		if (!task || !draft.trim() || busy) return;
		stopMic();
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
			if (submitTokenRef.current !== token) return;
			const review = outcome.review;
			if (outcome.error) setAiFallbackError(outcome.error);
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
			if (submitTokenRef.current === token) setBusy(false);
		}
	}

	return (
		<div>
			<button
				type="button"
				onClick={handleBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> {backLabel}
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
					<TutorCorrectionsList corrections={item.corrections} />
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
					<TutorCorrectionsList improved={item.improved} note={item.note} />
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
								onClick={() => void toggleMic(draft, setDraft)}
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
