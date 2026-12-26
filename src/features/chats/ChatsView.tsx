import {
	ArrowLeft,
	Check,
	ChevronRight,
	Lightbulb,
	Loader2,
	MessageCircle,
	Volume2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackHandler } from "../../lib/backStack";
import {
	type ChatDialogue,
	type ChatMessage,
	groupChatsByLevel,
	loadChats,
} from "../../lib/extras";
import { speakText, stopSpeaking } from "../../lib/tts";
import { shuffle } from "../../lib/wordBank";

interface ChatsViewProps {
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onExit: () => void;
}

function shuffleAnswers(options: string[]): string[] {
	return shuffle([...new Set(options)]);
}

/**
 * Hội thoại theo nhân vật lấy từ EWA (105 câu chuyện, 3 độ khó): nghe câu hỏi của nhân vật,
 * chọn câu trả lời đúng, có gợi ý tiếng Việt từng lượt.
 */
export function ChatsView({ voiceLang, voiceUri, speechRate, onFinish, onExit }: ChatsViewProps) {
	const [chats, setChats] = useState<ChatDialogue[]>([]);
	const [loading, setLoading] = useState(true);
	const [reloadKey, setReloadKey] = useState(0);
	const [active, setActive] = useState<ChatDialogue | null>(null);
	const [levelFilter, setLevelFilter] = useState<string>("all");

	useBackHandler(active !== null, () => setActive(null));

	useEffect(() => {
		void reloadKey;
		let cancelled = false;
		setLoading(true);
		void loadChats()
			.then((data) => {
				if (!cancelled) setChats(data);
			})
			.catch((error: unknown) => {
				console.warn("Không tải được hội thoại:", error);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const groups = useMemo(() => groupChatsByLevel(chats), [chats]);
	const visibleGroups =
		levelFilter === "all" ? groups : groups.filter((group) => group.level === levelFilter);

	if (active) {
		return (
			<ChatSession
				dialogue={active}
				voiceLang={voiceLang}
				voiceUri={voiceUri}
				speechRate={speechRate}
				onFinish={onFinish}
				onBack={() => setActive(null)}
			/>
		);
	}

	return (
		<div>
			<div className="relative mb-4 flex items-center justify-center">
				<button
					type="button"
					onClick={onExit}
					aria-label="Đóng"
					className="absolute left-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
				>
					<X className="h-4 w-4" />
				</button>
				<div className="text-center">
					<h1 className="text-base font-bold text-slate-900">Trò chuyện</h1>
					<p className="text-[10px] text-slate-500">{chats.length} câu chuyện · chọn để bắt đầu</p>
				</div>
			</div>

			{loading && (
				<div className="flex items-center justify-center gap-2 rounded-3xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200/80">
					<Loader2 className="h-4 w-4 animate-spin text-brand" /> Đang tải hội thoại...
				</div>
			)}

			{!loading && chats.length === 0 && (
				<div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200/80">
					<p>Chưa tải được hội thoại. Kiểm tra kết nối mạng rồi thử lại.</p>
					<button
						type="button"
						onClick={() => setReloadKey((value) => value + 1)}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Thử lại
					</button>
				</div>
			)}

			{groups.length > 0 && (
				<div className="mb-3 flex flex-wrap gap-1.5">
					<button
						type="button"
						onClick={() => setLevelFilter("all")}
						aria-pressed={levelFilter === "all"}
						className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
							levelFilter === "all" ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
						}`}
					>
						Tất cả
					</button>
					{groups.map((group) => (
						<button
							key={group.level}
							type="button"
							onClick={() => setLevelFilter(group.level)}
							aria-pressed={levelFilter === group.level}
							className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
								levelFilter === group.level ? "bg-brand text-white" : "bg-slate-100 text-slate-600"
							}`}
						>
							{group.label} ({group.items.length})
						</button>
					))}
				</div>
			)}

			<div className="space-y-4">
				{visibleGroups.map((group) => (
					<div key={group.level}>
						<p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
							{group.label}
						</p>
						<div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70">
							{group.items.map((chat) => (
								<button
									key={chat.id}
									type="button"
									onClick={() => setActive(chat)}
									className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50"
								>
									<span className="relative shrink-0">
										{chat.characterImage ? (
											<img
												src={chat.characterImage}
												alt=""
												className="h-11 w-11 rounded-full object-cover"
											/>
										) : (
											<span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft">
												<MessageCircle className="h-5 w-5 text-brand-strong" />
											</span>
										)}
										<span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-rose-500" />
									</span>
									<span className="min-w-0 flex-1">
										<span className="block truncate text-sm font-semibold text-slate-900">
											{chat.title}
										</span>
										<span className="block truncate text-[11px] text-slate-500">{chat.body}</span>
									</span>
									<ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
								</button>
							))}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function ChatSession({
	dialogue,
	voiceLang,
	voiceUri,
	speechRate,
	onFinish,
	onBack,
}: {
	dialogue: ChatDialogue;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onFinish: (correct: number, total: number) => void;
	onBack: () => void;
}) {
	const [index, setIndex] = useState(0);
	const [selected, setSelected] = useState<string | null>(null);
	const [correctCount, setCorrectCount] = useState(0);
	const [showHint, setShowHint] = useState(false);
	const [done, setDone] = useState(false);
	const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const playSeqRef = useRef(0);
	const message: ChatMessage | undefined = dialogue.messages[index];
	const options = useMemo(() => (message ? shuffleAnswers(message.options) : []), [message]);

	const stopAudio = useCallback(() => {
		playSeqRef.current += 1;
		if (audioRef.current) {
			audioRef.current.pause();
			audioRef.current.src = "";
			audioRef.current = null;
		}
		void stopSpeaking();
	}, []);

	useEffect(() => {
		return () => {
			if (advanceTimerRef.current !== null) {
				clearTimeout(advanceTimerRef.current);
			}
			stopAudio();
		};
	}, [stopAudio]);

	if (done || !message) {
		return (
			<div>
				<BackRow onBack={onBack} label="Danh sách hội thoại" />
				<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
					<MessageCircle className="mx-auto h-9 w-9 text-brand" />
					<p className="mt-2 text-base font-bold text-slate-900">Hết hội thoại!</p>
					<p className="mt-1 text-sm text-slate-600">
						Đúng {correctCount}/{dialogue.messages.length} lượt
					</p>
					<button
						type="button"
						onClick={() => onFinish(correctCount, dialogue.messages.length)}
						className="mt-4 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong"
					>
						Nhận thưởng
					</button>
				</div>
			</div>
		);
	}

	// Giữ tham chiếu tường minh để callback hẹn giờ bên dưới không phải làm việc với kiểu union.
	const current: ChatMessage = message;

	function advanceNext() {
		if (advanceTimerRef.current !== null) {
			clearTimeout(advanceTimerRef.current);
			advanceTimerRef.current = null;
		}
		stopAudio();
		setSelected(null);
		setShowHint(false);
		if (index + 1 >= dialogue.messages.length) {
			setDone(true);
			return;
		}
		setIndex((value) => value + 1);
	}

	function choose(option: string) {
		if (selected !== null) return;
		setSelected(option);
		const correct = option === current.answer;
		if (correct) {
			setCorrectCount((value) => value + 1);
		}
		advanceTimerRef.current = setTimeout(
			() => {
				advanceNext();
			},
			correct ? 1200 : 2000,
		);
	}

	function play(src: string | null, text: string) {
		stopAudio();
		const seq = playSeqRef.current;
		const run = async () => {
			if (src) {
				const audio = new Audio(src);
				audioRef.current = audio;
				try {
					await audio.play();
					return;
				} catch (playError) {
					if (playError instanceof DOMException && playError.name === "AbortError") {
						return;
					}
					console.warn("Không phát được audio hội thoại, chuyển sang TTS:", playError);
					if (seq !== playSeqRef.current) return;
				}
			}
			if (seq !== playSeqRef.current) return;
			await speakText({ text, lang: voiceLang, rate: speechRate, voiceUri });
		};
		void run().catch((error: unknown) => console.warn("Không phát được audio:", error));
	}

	return (
		<div>
			<BackRow onBack={onBack} label="Danh sách hội thoại" />
			<div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
				<span className="truncate font-semibold text-slate-700">{dialogue.title}</span>
				<span>
					{index + 1}/{dialogue.messages.length}
				</span>
			</div>

			<div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-start gap-3">
					{dialogue.characterImage ? (
						<img
							src={dialogue.characterImage}
							alt=""
							className="h-11 w-11 shrink-0 rounded-full object-cover"
						/>
					) : (
						<span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft">
							<MessageCircle className="h-5 w-5 text-brand-strong" />
						</span>
					)}
					<div className="min-w-0 flex-1">
						<p className="text-[11px] font-semibold text-slate-500">{dialogue.character}</p>
						<p className="mt-1 text-sm font-medium text-slate-900">{current.question}</p>
						<button
							type="button"
							onClick={() => play(current.questionAudio, current.question)}
							className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-[11px] font-semibold text-brand-strong hover:bg-brand-soft/70"
						>
							<Volume2 className="h-3.5 w-3.5" /> Nghe nhân vật nói
						</button>
					</div>
				</div>

				{current.hint && (
					<div className="mt-3">
						<button
							type="button"
							onClick={() => setShowHint((value) => !value)}
							className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"
						>
							<Lightbulb className="h-3.5 w-3.5" />
							{showHint ? "Ẩn gợi ý" : "Xem gợi ý"}
						</button>
						{showHint && <p className="mt-1 text-xs text-slate-600">{current.hint}</p>}
					</div>
				)}

				<div className="mt-3 grid gap-2">
					{options.map((option) => {
						const chosen = option === selected;
						const isCorrect = option === current.answer;
						let style = "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50";
						if (selected !== null && isCorrect) {
							style = "bg-emerald-50 text-emerald-700 ring-emerald-300";
						} else if (selected !== null && chosen) {
							style = "bg-rose-50 text-rose-700 ring-rose-300";
						}
						return (
							<button
								key={option}
								type="button"
								disabled={selected !== null}
								onClick={() => choose(option)}
								className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left text-sm font-medium ring-1 transition ${style}`}
							>
								<span>{option}</span>
								{selected !== null && isCorrect && <Check className="h-4 w-4" />}
								{selected !== null && chosen && !isCorrect && <X className="h-4 w-4" />}
							</button>
						);
					})}
				</div>
			</div>

			{selected !== null && (
				<div className="mt-3 flex items-center justify-between gap-2">
					<button
						type="button"
						onClick={() => {
							// Hủy lịch tự chuyển câu để người học nghe trọn câu trả lời mẫu.
							if (advanceTimerRef.current !== null) {
								clearTimeout(advanceTimerRef.current);
								advanceTimerRef.current = null;
							}
							play(current.answerAudio, current.answer);
						}}
						className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
					>
						<Volume2 className="h-3.5 w-3.5" /> Nghe câu trả lời mẫu
					</button>
					<button
						type="button"
						onClick={advanceNext}
						className="rounded-full bg-brand px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-strong"
					>
						{index + 1 >= dialogue.messages.length ? "Xem kết quả" : "Câu tiếp →"}
					</button>
				</div>
			)}
		</div>
	);
}

function BackRow({ onBack, label }: { onBack: () => void; label: string }) {
	return (
		<button
			type="button"
			onClick={onBack}
			className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
		>
			<ArrowLeft className="h-4 w-4" /> {label}
		</button>
	);
}
