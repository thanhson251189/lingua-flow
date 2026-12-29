import { Lightbulb, Loader2, Mic, MicOff, Send, Sparkles, Volume2 } from "lucide-react";
import type { RefObject } from "react";
import type { TutorCorrection, TutorUsedWord } from "../../lib/ai";
import type { AiDailyPhrase } from "../../lib/extras";
import { playGameWordAudio } from "../../lib/newGames";
import { speakWithSettings } from "../../lib/tts";
import type { TutorScenario, TutorStep } from "../../lib/tutor";
import { TutorCorrectionsList } from "./TutorCorrectionsList";
import { TutorUsedWords } from "./TutorUsedWords";
import { WritingCheck } from "./WritingCheck";

export interface ChatMessage {
	id: string;
	role: "tutor" | "user" | "feedback";
	text: string;
	score?: number;
	improved?: string;
	corrections?: TutorCorrection[];
	note?: string;
	usedWords?: TutorUsedWord[];
}

interface TutorChatThreadProps {
	listRef: RefObject<HTMLDivElement | null>;
	scenario: TutorScenario;
	messages: ChatMessage[];
	busy: boolean;
	done: boolean;
	scores: number[];
	farewellPhrase: AiDailyPhrase | null;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	confirmedWords: ReadonlySet<string>;
	onConfirmWord?: (wordKey: string) => void;
	onClaimFinish: () => void;
	showHint: boolean;
	onToggleHint: () => void;
	step?: TutorStep;
	micError: string | null;
	input: string;
	onInputChange: (value: string) => void;
	onSend: () => void;
	speechSupported: boolean;
	listening: boolean;
	onToggleMic: () => void;
}

export function TutorChatThread({
	listRef,
	scenario,
	messages,
	busy,
	done,
	scores,
	farewellPhrase,
	voiceLang,
	voiceUri,
	speechRate,
	confirmedWords,
	onConfirmWord,
	onClaimFinish,
	showHint,
	onToggleHint,
	step,
	micError,
	input,
	onInputChange,
	onSend,
	speechSupported,
	listening,
	onToggleMic,
}: TutorChatThreadProps) {
	return (
		<>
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
							<TutorCorrectionsList corrections={message.corrections} variant="card" />
							{message.usedWords && message.usedWords.length > 0 && (
								<TutorUsedWords
									words={message.usedWords}
									confirmed={confirmedWords}
									onConfirm={onConfirmWord}
								/>
							)}
							<TutorCorrectionsList
								improved={message.improved}
								note={message.note}
								variant="card"
							/>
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
					{farewellPhrase && (
						<div className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-[11px] text-slate-700">
							<p className="font-medium text-slate-900">{farewellPhrase.text}</p>
							{farewellPhrase.translation && (
								<p className="text-slate-600">{farewellPhrase.translation}</p>
							)}
							<button
								type="button"
								onClick={() =>
									playGameWordAudio(farewellPhrase.audio, farewellPhrase.text, {
										voiceLang,
										voiceUri,
										speechRate,
									})
								}
								className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline"
							>
								<Volume2 className="h-3 w-3" /> Nghe lời tạm biệt
							</button>
						</div>
					)}
					<button
						type="button"
						onClick={onClaimFinish}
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
							onChange={(event) => onInputChange(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") onSend();
							}}
							placeholder={listening ? "Đang nghe tiếng Anh..." : "Trả lời bằng tiếng Anh..."}
							aria-label="Câu trả lời của bạn bằng tiếng Anh"
							className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
						/>
						{speechSupported && (
							<button
								type="button"
								disabled={busy}
								onClick={onToggleMic}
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
							onClick={onToggleHint}
							aria-label="Xem gợi ý"
							className="rounded-2xl bg-amber-50 px-3 text-amber-600 ring-1 ring-amber-200 hover:bg-amber-100"
						>
							<Lightbulb className="h-4 w-4" />
						</button>
						<button
							type="button"
							disabled={busy || input.trim().length === 0}
							onClick={onSend}
							aria-label="Gửi câu trả lời"
							className="rounded-2xl bg-brand px-4 text-white transition hover:bg-brand-strong disabled:opacity-50"
						>
							<Send className="h-4 w-4" />
						</button>
					</div>
					<WritingCheck
						key={input}
						text={input}
						onApply={onInputChange}
						dialectKey={voiceLang}
						disabled={busy || listening}
					/>
				</div>
			)}
		</>
	);
}
