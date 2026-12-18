import {
	ArrowLeft,
	KeyRound,
	Lightbulb,
	Loader2,
	Mic,
	MicOff,
	Send,
	Sparkles,
	Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { reviewTutorAnswer, type TutorCorrection, type TutorUsedWord } from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import {
	isSpeechRecognitionSupported,
	type SpeechRecognitionHandle,
	startSpeechRecognition,
} from "../../lib/stt";
import { speakWithSettings, stopSpeaking } from "../../lib/tts";
import {
	reviewAnswerOffline,
	scenariosForLevel,
	type TutorScenario,
	type TutorStep,
} from "../../lib/tutor";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import type { CefrLevel } from "../../types/models";
import { TutorFocusChips } from "./TutorFocusChips";
import { TutorTopics } from "./TutorTopics";
import { TutorUsedWords } from "./TutorUsedWords";
import { WritingCheck } from "./WritingCheck";

interface TutorViewProps {
	geminiApiKey: string;
	level: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	xpMultiplier?: number;
	onFinish: () => void;
	onOpenSettings?: () => void;
	/** Từ FSRS đang đến hạn, chỉ gợi ý nhẹ trong prompt và chip đầu màn. */
	focusWords?: readonly TutorFocusWord[];
	/** Ghi nhận người học xác nhận đã dùng đúng một từ mục tiêu. */
	onConfirmWord?: (normalizedWord: string) => void;
}

interface ChatMessage {
	id: string;
	role: "tutor" | "user" | "feedback";
	text: string;
	score?: number;
	improved?: string;
	corrections?: TutorCorrection[];
	note?: string;
	usedWords?: TutorUsedWord[];
}

function messageId(): string {
	return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Gia sư hội thoại: chọn kịch bản, trả lời từng câu, nhận xét tức thì. */
export function TutorView({
	geminiApiKey,
	level,
	voiceLang,
	voiceUri,
	speechRate,
	xpMultiplier = 1,
	onFinish,
	onOpenSettings,
	focusWords = [],
	onConfirmWord,
}: TutorViewProps) {
	const scenarios = useMemo(() => scenariosForLevel(level), [level]);
	const [scenario, setScenario] = useState<TutorScenario | null>(null);
	const [stepIndex, setStepIndex] = useState(0);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [input, setInput] = useState("");
	const [busy, setBusy] = useState(false);
	const [aiFallbackError, setAiFallbackError] = useState<string | null>(null);
	const [showHint, setShowHint] = useState(false);
	const [done, setDone] = useState(false);
	const [scores, setScores] = useState<number[]>([]);
	const [notice, setNotice] = useState<string | null>(null);
	const [confirmedWords, setConfirmedWords] = useState<Set<string>>(() => new Set());
	const listRef = useRef<HTMLDivElement>(null);
	const requestRef = useRef(0);
	const [topicsOpen, setTopicsOpen] = useState(false);
	const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
	const [listening, setListening] = useState(false);
	const [micError, setMicError] = useState<string | null>(null);
	const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);
	const mountedRef = useRef(true);
	const hasAiKey = geminiApiKey.trim().length > 0;

	useBackHandler(topicsOpen, () => setTopicsOpen(false));
	useBackHandler(scenario !== null, () => {
		requestRef.current += 1;
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setMicError(null);
		setBusy(false);
		setAiFallbackError(null);
		stopSpeaking();
		setScenario(null);
	});

	// Dừng giọng đọc và micro khi rời màn gia sư (đổi tab/back).
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
			void stopSpeaking();
		};
	}, []);

	const step: TutorStep | undefined = scenario?.steps[stepIndex];

	function start(nextScenario: TutorScenario) {
		requestRef.current += 1;
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setMicError(null);
		setNotice(null);
		setScenario(nextScenario);
		setStepIndex(0);
		setDone(false);
		setShowHint(false);
		setScores([]);
		setInput("");
		setConfirmedWords(new Set());
		setAiFallbackError(null);
		const first = nextScenario.steps[0];
		setMessages(first ? [{ id: messageId(), role: "tutor", text: first.tutor }] : []);
	}

	async function toggleMic() {
		if (listening) {
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
			setListening(false);
			return;
		}
		setMicError(null);
		setListening(true);
		const baseDraft = input.trim();
		const handle = startSpeechRecognition({
			lang: voiceLang || "en-US",
			onPartial: (text) => {
				if (mountedRef.current) {
					setInput(baseDraft ? `${baseDraft} ${text}` : text);
				}
			},
		});
		speechHandleRef.current = handle;
		try {
			const spoken = await handle.promise;
			if (mountedRef.current) {
				setInput(baseDraft ? `${baseDraft} ${spoken}` : spoken);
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

	async function send() {
		const answer = input.trim();
		if (!answer || !scenario || !step || busy) {
			return;
		}
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		setListening(false);
		setMicError(null);
		const currentStep = step;
		const requestId = requestRef.current + 1;
		requestRef.current = requestId;
		const scenarioId = scenario.id;
		const hintWasShown = showHint;
		const assistedText = [
			...messages.filter((message) => message.role === "tutor").map((message) => message.text),
			hintWasShown ? `${currentStep.hint} ${currentStep.sampleAnswer}` : "",
		].join(" ");
		setInput("");
		setShowHint(false);
		setAiFallbackError(null);
		setBusy(true);
		setMessages((prev) => [...prev, { id: messageId(), role: "user", text: answer }]);

		try {
			const outcome = await reviewTutorAnswer({
				question: currentStep.tutor,
				answer,
				level,
				geminiApiKey,
				focusWords,
				assistedText,
			});
			// Người dùng đã đổi tình huống trong lúc chờ: bỏ kết quả cũ, không chèn nhầm hội thoại.
			if (requestRef.current !== requestId || scenarioId !== scenario.id) {
				return;
			}
			const review = outcome.review;
			if (outcome.error) {
				setAiFallbackError(outcome.error);
			}
			const feedback = review?.feedback ?? reviewAnswerOffline(answer, currentStep);
			if (typeof review?.score === "number") {
				setScores((prev) => [...prev, review.score]);
			}
			setMessages((prev) => [
				...prev,
				{
					id: messageId(),
					role: "feedback",
					text: feedback,
					score: review?.score,
					improved: review?.improved,
					corrections: review?.corrections,
					note: review?.note,
					usedWords: review?.usedWords,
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
			if (requestRef.current === requestId) {
				setBusy(false);
				setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
			}
		}
	}

	if (topicsOpen) {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<TutorTopics
					geminiApiKey={geminiApiKey}
					level={level}
					voiceLang={voiceLang}
					onFinish={() => {
						setTopicsOpen(false);
						setNotice("Hoàn thành chủ đề thảo luận · đã cộng thưởng!");
						onFinish();
					}}
					onOpenSettings={onOpenSettings}
					focusWords={focusWords}
					onConfirmWord={onConfirmWord}
					onBack={() => setTopicsOpen(false)}
				/>
			</div>
		);
	}

	const heroArt = "https://storage.appewa.com/api/v1/files/7037cbe2-9272-4498-adad-3cfb6310a99d";

	if (!scenario) {
		return (
			<div>
				<section className="relative mb-4 overflow-hidden rounded-b-3xl bg-gradient-to-br from-violet-200 via-purple-100 to-white px-4 pt-5 pb-4">
					<div className="relative z-10 max-w-[70%]">
						<h1 className="text-xl font-bold text-slate-900">Gia sư AI</h1>
						<p className="text-[11px] text-slate-600">Kế hoạch hôm nay của bạn</p>
						<div className="mt-2 rounded-xl border border-violet-300 bg-white/70 px-3 py-2 text-[11px] text-slate-700">
							Bài học hàng ngày của bạn đã sẵn sàng! Bắt đầu ngay thôi ✨
						</div>
						<button
							type="button"
							onClick={() => {
								const first = scenarios[0];
								if (first) start(first);
							}}
							className="mt-3 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-strong"
						>
							Bắt đầu buổi học
						</button>
					</div>
					<img
						src={heroArt}
						alt=""
						className="pointer-events-none absolute right-0 bottom-0 h-32 w-32 object-contain"
					/>
				</section>

				<button
					type="button"
					onClick={() => setTopicsOpen(true)}
					className="mb-3 flex w-full items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-3 text-left text-white shadow-sm"
				>
					<span className="min-w-0">
						<span className="block text-sm font-bold">Chủ đề EWA (34)</span>
						<span className="block text-[11px] text-white/80">
							Nhiệm vụ thảo luận thật của EWA · viết câu trả lời và nhận nhận xét
						</span>
					</span>
					<span className="rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">Mở</span>
				</button>

				{notice && (
					<p
						role="status"
						aria-live="polite"
						className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
					>
						{notice}
					</p>
				)}

				{!hasAiKey && (
					<div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
						<span>
							Đang ở chế độ offline (so sánh câu mẫu). Thêm Gemini API Key để AI chấm ngữ pháp và
							sửa câu chi tiết.
						</span>
						{onOpenSettings && (
							<button
								type="button"
								onClick={onOpenSettings}
								className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
							>
								<KeyRound className="h-3 w-3" /> Cài đặt
							</button>
						)}
					</div>
				)}

				<TutorFocusChips words={focusWords} />

				<p className="mb-2 text-xs text-slate-500">
					Chọn một tình huống, trả lời bằng tiếng Anh và nhận nhận xét ngay.
				</p>

				<div className="space-y-2">
					{scenarios.map((item) => {
						const iconById: Record<string, string> = {
							cafe: "☕",
							airport: "✈️",
							hotel: "🏨",
							interview: "💼",
							doctor: "🩺",
							hobbies: "🎸",
						};
						const icon = iconById[item.id] ?? "🎧";
						const difficultyBars = item.level.includes("B2")
							? 4
							: item.level.includes("B1")
								? 3
								: item.level.includes("A2")
									? 2
									: 1;
						return (
							<button
								key={item.id}
								type="button"
								onClick={() => start(item)}
								className="flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-3 text-left ring-1 ring-slate-200/80 transition hover:bg-slate-50"
							>
								<span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xl">
									{icon}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block truncate text-sm font-bold text-slate-900">
										{item.title}
									</span>
									<span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
										<span className="inline-flex gap-0.5">
											{[0, 1, 2, 3].map((bar) => (
												<span
													key={bar}
													className={
														bar < difficultyBars
															? "h-2 w-1 rounded-sm bg-emerald-400"
															: "h-2 w-1 rounded-sm bg-slate-200"
													}
												/>
											))}
										</span>
										{item.level} · ~{item.steps.length} phút
									</span>
								</span>
								<span className="text-slate-300">›</span>
							</button>
						);
					})}
				</div>
			</div>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between">
				<button
					type="button"
					onClick={() => {
						requestRef.current += 1;
						speechHandleRef.current?.stop();
						speechHandleRef.current = null;
						setListening(false);
						setMicError(null);
						setBusy(false);
						setAiFallbackError(null);
						stopSpeaking();
						setScenario(null);
					}}
					className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Chọn tình huống khác
				</button>
				<span className="text-xs font-semibold text-slate-500">
					{scenario.title} · {Math.min(stepIndex + 1, scenario.steps.length)}/
					{scenario.steps.length}
				</span>
			</div>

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

			<TutorFocusChips words={focusWords} />

			{!hasAiKey && (
				<div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900 ring-1 ring-amber-200">
					<span>Chế độ offline: gợi ý theo câu mẫu, chưa chấm ngữ pháp bằng AI.</span>
					{onOpenSettings && (
						<button
							type="button"
							onClick={onOpenSettings}
							className="shrink-0 font-semibold text-amber-700 underline"
						>
							Nhập API key
						</button>
					)}
				</div>
			)}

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
								<div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-800 shadow-xs ring-1 ring-slate-200/70">
									<p>{message.text}</p>
									<button
										type="button"
										onClick={() =>
											void speakWithSettings(message.text, { voiceLang, voiceUri, speechRate })
										}
										aria-label="Nghe câu của gia sư"
										className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand-strong hover:underline"
									>
										<Volume2 className="h-3 w-3" /> Nghe
									</button>
								</div>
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
							{message.corrections && message.corrections.length > 0 && (
								<div className="mt-2 space-y-1.5">
									{message.corrections.map((item, idx) => (
										<div
											// biome-ignore lint/suspicious/noArrayIndexKey: tối đa 1–3 lỗi, có thể trùng cụm
											key={`${item.original}-${idx}`}
											className="rounded-xl bg-white/70 px-2.5 py-2 text-[11px] text-slate-700 ring-1 ring-emerald-200"
										>
											<p>
												<span className="font-semibold text-rose-600 line-through">
													{item.original}
												</span>{" "}
												→ <span className="font-semibold text-emerald-700">{item.correction}</span>
											</p>
											{item.explanation && (
												<p className="mt-0.5 text-slate-500">{item.explanation}</p>
											)}
										</div>
									))}
								</div>
							)}
							{message.usedWords && message.usedWords.length > 0 && (
								<TutorUsedWords
									words={message.usedWords}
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
							{message.improved && (
								<p className="mt-1 text-xs text-slate-600">
									<span className="font-semibold">Gợi ý: </span>
									{message.improved}
								</p>
							)}
							{message.note && <p className="mt-1 text-xs text-emerald-700">Mẹo: {message.note}</p>}
						</div>
					);
				})}
				{busy && (
					<p className="flex items-center gap-1.5 text-xs text-slate-500">
						<Loader2 className="h-3.5 w-3.5 animate-spin" /> Gia sư đang nhận xét...
					</p>
				)}
			</div>

			{done ? (
				<div className="mt-4 rounded-2xl bg-brand-soft p-4 text-center ring-1 ring-brand-soft">
					<p className="text-sm font-semibold text-blue-800">Hoàn thành tình huống!</p>
					<p className="mt-1 text-xs text-brand-strong">
						Bạn đã luyện {scenario.steps.length} lượt hội thoại
						{scores.length > 0
							? ` · điểm trung bình ${(scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)}/10`
							: ""}
						.
					</p>
					<p className="mt-1 text-[11px] text-brand-strong/80">
						Mẹo: bấm “Nghe” ở từng câu để luyện phát âm theo, rồi trả lời to lên trước khi gõ.
					</p>
					<button
						type="button"
						onClick={() => {
							onFinish();
							setScenario(null);
							setDone(false);
							setNotice(
								`Hoàn thành buổi luyện · +${30 * xpMultiplier} XP, +3 coin!${
									xpMultiplier > 1 ? " (XP ×2)" : ""
								}`,
							);
						}}
						className="mt-3 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng & quay lại
					</button>
				</div>
			) : (
				<div className="mt-3">
					{showHint && step && (
						<div className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
							<p>
								<Lightbulb className="mr-1 inline h-3.5 w-3.5" />
								{step.hint}
							</p>
							<button
								type="button"
								onClick={() =>
									void speakWithSettings(step.sampleAnswer, { voiceLang, voiceUri, speechRate })
								}
								className="mt-1 inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"
							>
								<Volume2 className="h-3 w-3" /> Nghe câu mẫu: “{step.sampleAnswer}”
							</button>
						</div>
					)}
					{micError && (
						<p className="mb-2 rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700 ring-1 ring-rose-200">
							{micError}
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
							placeholder={listening ? "Đang nghe tiếng Anh..." : "Trả lời bằng tiếng Anh..."}
							aria-label="Câu trả lời của bạn bằng tiếng Anh"
							className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
						/>
						{speechSupported && (
							<button
								type="button"
								disabled={busy}
								onClick={() => void toggleMic()}
								aria-label={listening ? "Dừng ghi âm" : "Nói bằng micro"}
								className={`rounded-2xl px-3 transition disabled:opacity-50 ${
									listening
										? "animate-pulse bg-rose-600 text-white"
										: "bg-slate-100 text-slate-700 hover:bg-slate-200"
								}`}
							>
								{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
							</button>
						)}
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
					<WritingCheck
						key={input}
						text={input}
						onApply={setInput}
						dialectKey={voiceLang}
						disabled={busy || listening}
					/>
				</div>
			)}
		</div>
	);
}
