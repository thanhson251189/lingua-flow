import { ArrowLeft, Lightbulb, Loader2, MessageCircle, Send, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { reviewTutorAnswer } from "../../lib/ai";
import {
	reviewAnswerOffline,
	TUTOR_SCENARIOS,
	type TutorScenario,
	type TutorStep,
} from "../../lib/tutor";
import type { CefrLevel } from "../../types/models";

interface TutorViewProps {
	geminiApiKey: string;
	level: CefrLevel;
	onFinish: () => void;
	onExit: () => void;
}

interface ChatMessage {
	id: string;
	role: "tutor" | "user" | "feedback";
	text: string;
	score?: number;
	improved?: string;
}

function messageId(): string {
	return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Gia sư hội thoại: chọn kịch bản, trả lời từng câu, nhận xét tức thì. */
export function TutorView({ geminiApiKey, level, onFinish, onExit }: TutorViewProps) {
	const [scenario, setScenario] = useState<TutorScenario | null>(null);
	const [stepIndex, setStepIndex] = useState(0);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [input, setInput] = useState("");
	const [busy, setBusy] = useState(false);
	const [showHint, setShowHint] = useState(false);
	const [done, setDone] = useState(false);
	const listRef = useRef<HTMLDivElement>(null);

	const step: TutorStep | undefined = scenario?.steps[stepIndex];

	function start(nextScenario: TutorScenario) {
		setScenario(nextScenario);
		setStepIndex(0);
		setDone(false);
		setShowHint(false);
		setInput("");
		const first = nextScenario.steps[0];
		setMessages(first ? [{ id: messageId(), role: "tutor", text: first.tutor }] : []);
	}

	async function send() {
		const answer = input.trim();
		if (!answer || !scenario || !step || busy) {
			return;
		}
		const currentStep = step;
		setInput("");
		setShowHint(false);
		setBusy(true);
		setMessages((prev) => [...prev, { id: messageId(), role: "user", text: answer }]);

		try {
			const review = await reviewTutorAnswer({
				question: currentStep.tutor,
				answer,
				level,
				geminiApiKey,
			});
			const feedback = review?.feedback ?? reviewAnswerOffline(answer, currentStep);
			setMessages((prev) => [
				...prev,
				{
					id: messageId(),
					role: "feedback",
					text: feedback,
					score: review?.score,
					improved: review?.improved,
				},
			]);

			const nextIndex = stepIndex + 1;
			const nextStep = scenario.steps[nextIndex];
			if (nextStep) {
				setStepIndex(nextIndex);
				setMessages((prev) => [...prev, { id: messageId(), role: "tutor", text: nextStep.tutor }]);
			} else {
				setDone(true);
			}
		} finally {
			setBusy(false);
			setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
		}
	}

	if (!scenario) {
		return (
			<div>
				<div className="mb-4 flex items-center justify-between">
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Gia sư AI</h1>
					<button
						type="button"
						onClick={onExit}
						className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
					>
						Quay lại
					</button>
				</div>
				<p className="mb-4 text-xs text-slate-500">
					Chọn một tình huống, trả lời bằng tiếng Anh và nhận nhận xét ngay. Có Gemini key thì nhận
					xét sâu hơn; không có vẫn chạy offline.
				</p>
				<div className="grid gap-3 sm:grid-cols-2">
					{TUTOR_SCENARIOS.map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => start(item)}
							className="rounded-3xl bg-white p-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
						>
							<MessageCircle className="h-6 w-6 text-brand" />
							<p className="mt-2 text-sm font-bold text-slate-900">{item.title}</p>
							<p className="mt-1 text-xs text-slate-500">{item.description}</p>
							<span className="mt-2 inline-block rounded-lg bg-brand-soft px-2 py-1 text-[10px] font-semibold text-brand-strong">
								{item.level} · {item.steps.length} lượt
							</span>
						</button>
					))}
				</div>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between">
				<button
					type="button"
					onClick={() => setScenario(null)}
					className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Chọn tình huống khác
				</button>
				<span className="text-xs font-semibold text-slate-500">
					{scenario.title} · {Math.min(stepIndex + 1, scenario.steps.length)}/
					{scenario.steps.length}
				</span>
			</div>

			<div
				ref={listRef}
				className="max-h-[52vh] space-y-2.5 overflow-y-auto rounded-3xl bg-slate-50 p-3"
			>
				{messages.map((message) => {
					if (message.role === "tutor") {
						return (
							<div key={message.id} className="flex gap-2">
								<div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
									AI
								</div>
								<p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-800 shadow-xs ring-1 ring-slate-200/70">
									{message.text}
								</p>
							</div>
						);
					}
					if (message.role === "user") {
						return (
							<p
								key={message.id}
								className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-3 py-2 text-sm text-white"
							>
								{message.text}
							</p>
						);
					}
					return (
						<div
							key={message.id}
							className="rounded-2xl bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200"
						>
							<p className="text-xs font-semibold text-emerald-700">
								<Sparkles className="mr-1 inline h-3.5 w-3.5" />
								Nhận xét {typeof message.score === "number" ? `· ${message.score}/10` : ""}
							</p>
							<p className="mt-1 text-xs leading-relaxed text-emerald-800">{message.text}</p>
							{message.improved && (
								<p className="mt-1 text-xs text-slate-600">
									<span className="font-semibold">Gợi ý: </span>
									{message.improved}
								</p>
							)}
						</div>
					);
				})}
				{busy && (
					<p className="flex items-center gap-1.5 text-xs text-slate-400">
						<Loader2 className="h-3.5 w-3.5 animate-spin" /> Gia sư đang nhận xét...
					</p>
				)}
			</div>

			{done ? (
				<div className="mt-4 rounded-2xl bg-brand-soft p-4 text-center ring-1 ring-brand-soft">
					<p className="text-sm font-semibold text-blue-800">Hoàn thành tình huống!</p>
					<p className="mt-1 text-xs text-brand-strong">
						Bạn đã luyện {scenario.steps.length} lượt hội thoại.
					</p>
					<button
						type="button"
						onClick={onFinish}
						className="mt-3 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng & quay lại
					</button>
				</div>
			) : (
				<div className="mt-3">
					{showHint && step && (
						<p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
							<Lightbulb className="mr-1 inline h-3.5 w-3.5" />
							{step.hint}
						</p>
					)}
					<div className="flex gap-2">
						<input
							value={input}
							onChange={(event) => setInput(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									void send();
								}
							}}
							placeholder="Trả lời bằng tiếng Anh..."
							className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
						/>
						<button
							type="button"
							onClick={() => setShowHint((value) => !value)}
							aria-label="Xem gợi ý"
							className="rounded-2xl bg-amber-50 px-3 text-amber-600 ring-1 ring-amber-200 hover:bg-amber-100"
						>
							<Lightbulb className="h-4 w-4" />
						</button>
						<button
							type="button"
							disabled={busy || input.trim().length === 0}
							onClick={() => void send()}
							aria-label="Gửi câu trả lời"
							className="rounded-2xl bg-brand px-4 text-white transition hover:bg-brand-strong disabled:opacity-50"
						>
							<Send className="h-4 w-4" />
						</button>
					</div>
				</div>
			)}
		</div>
	);
}
