import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { reviewTutorAnswer } from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import { type AiDailyPhrase, loadAiDailyPhrases, pickAiDailyPhrase } from "../../lib/extras";
import { stopSpeaking } from "../../lib/tts";
import {
	reviewAnswerOffline,
	scenariosForLevel,
	type TutorScenario,
	type TutorStep,
} from "../../lib/tutor";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import type { CefrLevel } from "../../types/models";
import { type ChatMessage, TutorChatThread } from "./TutorChatThread";
import { TutorFocusChips } from "./TutorFocusChips";
import { TutorHome } from "./TutorHome";
import { TutorTopics } from "./TutorTopics";
import { useSpeechDraft } from "./useSpeechDraft";

interface TutorViewProps {
	geminiApiKey: string;
	level: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	xpMultiplier?: number;
	onFinish: () => void;
	onCompleteAiLesson?: (lessonId: string) => void;
	onOpenSettings?: () => void;
	/** Từ FSRS đang đến hạn, chỉ gợi ý nhẹ trong prompt và chip đầu màn. */
	focusWords?: readonly TutorFocusWord[];
	/** Ghi nhận người học xác nhận đã dùng đúng một từ mục tiêu. */
	onConfirmWord?: (normalizedWord: string) => void;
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
	onCompleteAiLesson,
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
	const [greetingPhrase, setGreetingPhrase] = useState<AiDailyPhrase | null>(null);
	const [farewellPhrase, setFarewellPhrase] = useState<AiDailyPhrase | null>(null);
	const { speechSupported, listening, micError, toggleMic, stopMic } = useSpeechDraft(voiceLang);
	const mountedRef = useRef(true);
	const hasAiKey = geminiApiKey.trim().length > 0;

	function closeScenario() {
		requestRef.current += 1;
		stopMic();
		setBusy(false);
		setAiFallbackError(null);
		void stopSpeaking();
		setScenario(null);
	}

	useBackHandler(topicsOpen, () => setTopicsOpen(false));
	useBackHandler(scenario !== null, closeScenario);

	// Dừng giọng đọc khi rời màn gia sư (đổi tab/back).
	useEffect(() => {
		mountedRef.current = true;
		void loadAiDailyPhrases()
			.then((phrases) => {
				if (!mountedRef.current) return;
				setGreetingPhrase(pickAiDailyPhrase(phrases, "greeting"));
				setFarewellPhrase(pickAiDailyPhrase(phrases, "farewell"));
			})
			.catch((error: unknown) => console.warn("Không tải được câu thoại hằng ngày AI:", error));
		return () => {
			mountedRef.current = false;
			void stopSpeaking();
		};
	}, []);

	const step: TutorStep | undefined = scenario?.steps[stepIndex];

	function start(nextScenario: TutorScenario) {
		requestRef.current += 1;
		stopMic();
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

	async function send() {
		const answer = input.trim();
		if (!answer || !scenario || !step || busy) return;
		stopMic();
		const currentStep = step;
		const requestId = requestRef.current + 1;
		requestRef.current = requestId;
		const scenarioId = scenario.id;
		const assistedText = [
			...messages.filter((message) => message.role === "tutor").map((message) => message.text),
			showHint ? `${currentStep.hint} ${currentStep.sampleAnswer}` : "",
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
			if (requestRef.current !== requestId || scenarioId !== scenario.id) return;
			const review = outcome.review;
			if (outcome.error) setAiFallbackError(outcome.error);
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
					onCompleteAiLesson={onCompleteAiLesson}
					onOpenSettings={onOpenSettings}
					focusWords={focusWords}
					onConfirmWord={onConfirmWord}
					onBack={() => setTopicsOpen(false)}
				/>
			</div>
		);
	}

	if (!scenario) {
		return (
			<TutorHome
				scenarios={scenarios}
				greetingPhrase={greetingPhrase}
				voiceLang={voiceLang}
				voiceUri={voiceUri}
				speechRate={speechRate}
				notice={notice}
				hasAiKey={hasAiKey}
				focusWords={focusWords}
				onOpenTopics={() => setTopicsOpen(true)}
				onStartScenario={start}
				onOpenSettings={onOpenSettings}
			/>
		);
	}

	return (
		<div>
			<div className="mb-3 flex items-center justify-between">
				<button
					type="button"
					onClick={closeScenario}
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

			<TutorChatThread
				listRef={listRef}
				scenario={scenario}
				messages={messages}
				busy={busy}
				done={done}
				scores={scores}
				farewellPhrase={farewellPhrase}
				voiceLang={voiceLang}
				voiceUri={voiceUri}
				speechRate={speechRate}
				confirmedWords={confirmedWords}
				onConfirmWord={
					onConfirmWord
						? (wordKey) => {
								setConfirmedWords((prev) => new Set(prev).add(wordKey));
								onConfirmWord(wordKey);
							}
						: undefined
				}
				onClaimFinish={() => {
					onFinish();
					setScenario(null);
					setDone(false);
					setNotice(
						`Hoàn thành buổi luyện · +${30 * xpMultiplier} XP, +3 coin!${
							xpMultiplier > 1 ? " (XP ×2)" : ""
						}`,
					);
				}}
				showHint={showHint}
				onToggleHint={() => setShowHint((value) => !value)}
				step={step}
				micError={micError}
				input={input}
				onInputChange={setInput}
				onSend={() => void send()}
				speechSupported={speechSupported}
				listening={listening}
				onToggleMic={() => void toggleMic(input, setInput)}
			/>
		</div>
	);
}
