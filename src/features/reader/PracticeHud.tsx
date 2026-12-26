import {
	Eye,
	EyeOff,
	Mic,
	Pause,
	Play,
	RotateCcw,
	SkipForward,
	SlidersHorizontal,
	Square,
	Trash2,
	Volume2,
} from "lucide-react";
import type { ListeningPracticeSession } from "./listeningMode";
import { formatRecordingDuration } from "./practiceRecorder";
import type { PracticeRecordingState } from "./usePracticeRecorder";

interface PracticeHudProps {
	session: ListeningPracticeSession;
	totalSpoken: number;
	isDark: boolean;
	recording: PracticeRecordingState;
	onTogglePause: () => void;
	onReplay: () => void;
	onAdvanceNow: () => void;
	onStopRecording: () => void;
	onStop: () => void;
	onOpenSettings: () => void;
	onToggleAutoHideText?: () => void;
	onRestartFinished: () => void;
	onToggleRecordingPlayback: () => void;
	onClearRecording: () => void;
}

/**
 * Thanh điều khiển phiên luyện câu. Thay hẳn thanh phát thường để người học luôn biết
 * đang ở câu nào, vòng mấy, đang nghe hay đang đến lượt mình nói.
 */
export function PracticeHud({
	session,
	totalSpoken,
	isDark,
	recording,
	onTogglePause,
	onReplay,
	onAdvanceNow,
	onStopRecording,
	onStop,
	onOpenSettings,
	onToggleAutoHideText,
	onRestartFinished,
	onToggleRecordingPlayback,
	onClearRecording,
}: PracticeHudProps) {
	const isRepeat = session.config.mode === "repeat";
	const isInfinite = isRepeat && session.config.repeatCount === "infinite";
	const isFinished = session.phase === "finished";
	const isPaused = session.phase === "paused";
	const isGap = session.phase === "gap";
	const gapActive = isGap || (isPaused && session.pausedPhase === "gap");
	const isAutoGap = gapActive && session.gapDurationMs > 0;
	const isRest = session.phase === "rest";
	const restActive = isRest || (isPaused && session.pausedPhase === "rest");
	const isTimedRest = restActive && session.gapDurationMs >= 1000;
	const countdownSeconds = Math.ceil(Math.max(0, session.gapRemainingMs) / 1000);
	const gapRatio =
		session.gapDurationMs > 0
			? Math.max(0, Math.min(1, session.gapRemainingMs / session.gapDurationMs))
			: 0;
	const captureBusy = recording.phase === "recording" || recording.phase === "paused";
	const take = recording.lastTake && !captureBusy ? recording.lastTake : null;
	const takeLabel = take
		? take.spokenPosition === session.spokenPosition
			? "Bản ghi của bạn"
			: `Bản ghi câu ${take.spokenPosition + 1}`
		: null;
	const hasRecordingRow = take !== null || captureBusy;
	const recordingNote =
		recording.phase === "recording"
			? " Đang ghi âm."
			: take !== null
				? " Có bản ghi để nghe lại."
				: "";

	const modeLabel = isRepeat ? "Lặp câu" : "Shadowing";
	const passLabel = isRepeat
		? `Lần ${session.pass}${isInfinite ? "" : `/${session.config.repeatCount}`}`
		: `Vòng ${session.pass}/${session.config.shadowRounds}`;

	let statusText = "";
	if (isFinished) {
		statusText = `Đã luyện hết ${totalSpoken} câu của phần này.`;
	} else if (isPaused) {
		statusText = "Đã tạm dừng";
	} else if (isGap) {
		statusText = "Tới lượt bạn nhại";
	} else if (session.phase === "rest") {
		statusText = isTimedRest ? "Nghỉ giữa lần lặp" : "Chuẩn bị lặp lại...";
	} else {
		statusText = isRepeat ? "Đang phát câu mẫu..." : "Đang nghe mẫu...";
	}

	const mutedClass = isDark ? "text-slate-400" : "text-slate-500";
	const secondaryButtonClass = `inline-flex min-h-9 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-semibold transition disabled:opacity-40 ${
		isDark
			? "bg-slate-800 text-slate-200 hover:bg-slate-700"
			: "bg-slate-100 text-slate-600 hover:bg-slate-200"
	}`;
	const recordingButtonClass = `inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
		isDark
			? "bg-slate-700 text-slate-100 hover:bg-slate-600"
			: "bg-white text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
	}`;

	return (
		<div className="w-full">
			<p className="sr-only" role="status">
				{`${modeLabel}, câu ${session.spokenPosition + 1} trên ${totalSpoken}, ${passLabel}. ${statusText}${recordingNote}`}
			</p>

			<div className="flex items-center justify-between gap-2">
				<div className="flex min-w-0 flex-wrap items-center gap-1.5">
					<span
						className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
							isRepeat ? "bg-brand" : "bg-violet-600"
						}`}
					>
						{modeLabel}
					</span>
					<span className={`text-xs font-semibold ${isDark ? "text-slate-200" : "text-slate-700"}`}>
						Câu {session.spokenPosition + 1}/{totalSpoken}
					</span>
					<span className={`text-xs ${mutedClass}`}>· {passLabel}</span>
				</div>
				<div className="flex shrink-0 items-center gap-1">
					{!isFinished && onToggleAutoHideText && (
						<button
							type="button"
							onClick={onToggleAutoHideText}
							aria-pressed={session.config.autoHideText}
							aria-label={
								session.config.autoHideText ? "Tắt tự ẩn chữ khi nghe" : "Bật tự ẩn chữ khi nghe"
							}
							className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
								session.config.autoHideText
									? isDark
										? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
										: "bg-amber-100 text-amber-800 hover:bg-amber-200/80"
									: isDark
										? "text-slate-300 hover:bg-slate-800"
										: "text-slate-500 hover:bg-slate-100"
							}`}
						>
							{session.config.autoHideText ? (
								<EyeOff className="h-3.5 w-3.5" />
							) : (
								<Eye className="h-3.5 w-3.5" />
							)}
							Ẩn chữ
						</button>
					)}
					<button
						type="button"
						onClick={onOpenSettings}
						aria-label="Đổi chế độ luyện"
						className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
							isDark ? "text-slate-300 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100"
						}`}
					>
						<SlidersHorizontal className="h-3.5 w-3.5" /> Đổi
					</button>
				</div>
			</div>

			{isFinished ? (
				<div className="mt-2 flex flex-col items-center gap-2 pb-0.5">
					<p className={`text-sm font-semibold ${isDark ? "text-slate-100" : "text-slate-900"}`}>
						{statusText}
					</p>
					<div className="flex w-full gap-2">
						<button
							type="button"
							onClick={onRestartFinished}
							className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white transition ${
								isRepeat ? "bg-brand hover:bg-brand-strong" : "bg-violet-600 hover:bg-violet-700"
							}`}
						>
							<RotateCcw className="h-3.5 w-3.5" /> Luyện lại từ đầu
						</button>
						<button type="button" onClick={onStop} className={secondaryButtonClass}>
							Đóng
						</button>
					</div>
				</div>
			) : (
				<>
					<div className="mt-2 flex items-center justify-center gap-2">
						{gapActive && !isAutoGap ? (
							<span
								className={`text-sm font-semibold ${isDark ? "text-amber-200" : "text-amber-800"}`}
							>
								{isPaused
									? "Đang tạm dừng — bấm Tiếp tục để nhại tiếp"
									: captureBusy
										? "Nhại xong thì bấm Dừng thu âm để nghe lại"
										: take
											? "Nghe lại bản ghi rồi bấm Tiếp ngay"
											: "Bạn nhại xong thì bấm Tiếp ngay"}
							</span>
						) : isAutoGap ? (
							<>
								<span
									className={`text-sm font-semibold ${isDark ? "text-amber-200" : "text-amber-800"}`}
								>
									{isPaused ? "Đã tạm dừng" : statusText}
								</span>
								<span
									className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${
										isDark ? "bg-amber-500/20 text-amber-200" : "bg-amber-100 text-amber-800"
									}`}
								>
									{countdownSeconds}s
								</span>
							</>
						) : isTimedRest ? (
							<>
								<span
									className={`text-sm font-semibold ${isDark ? "text-sky-200" : "text-brand-strong"}`}
								>
									{isPaused ? "Đã tạm dừng" : statusText}
								</span>
								<span
									className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${
										isDark ? "bg-sky-500/20 text-sky-200" : "bg-brand-soft text-brand-strong"
									}`}
								>
									{countdownSeconds}s
								</span>
							</>
						) : (
							<span
								className={`text-sm font-semibold ${isDark ? "text-slate-100" : "text-slate-900"}`}
							>
								{statusText}
							</span>
						)}
					</div>

					{(isAutoGap || isTimedRest) && (
						<div
							className={`mx-auto mt-1.5 mb-1 h-1.5 w-40 overflow-hidden rounded-full ${
								isAutoGap ? "bg-amber-100" : "bg-brand-soft"
							}`}
							aria-hidden="true"
						>
							<div
								className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
									isAutoGap ? "bg-amber-500" : "bg-brand"
								}`}
								style={{ width: `${gapRatio * 100}%` }}
							/>
						</div>
					)}

					{hasRecordingRow && (
						<div
							className={`mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs ring-1 ${
								isDark
									? "bg-slate-800/70 text-slate-200 ring-white/10"
									: "bg-violet-50/80 text-slate-700 ring-violet-100"
							}`}
						>
							{recording.phase === "recording" ? (
								<span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold">
									<span
										className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500"
										aria-hidden="true"
									/>
									Đang ghi âm…
								</span>
							) : recording.phase === "paused" ? (
								<span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold">
									<Mic className="h-3.5 w-3.5 shrink-0" /> Bản ghi tạm dừng
								</span>
							) : take ? (
								<>
									<span className="min-w-0 flex-1 truncate font-semibold">
										{takeLabel} · {formatRecordingDuration(take.durationMs)}
									</span>
									<button
										type="button"
										onClick={onToggleRecordingPlayback}
										className={recordingButtonClass}
									>
										{recording.playingTake ? (
											<>
												<Square className="h-3 w-3" fill="currentColor" /> Dừng phát
											</>
										) : (
											<>
												<Volume2 className="h-3.5 w-3.5" /> Nghe bản ghi
											</>
										)}
									</button>
									<button
										type="button"
										onClick={onClearRecording}
										aria-label="Xoá bản ghi"
										className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
											isDark
												? "text-slate-400 hover:bg-slate-700 hover:text-slate-200"
												: "text-slate-400 hover:bg-violet-100 hover:text-violet-700"
										}`}
									>
										<Trash2 className="h-3.5 w-3.5" />
									</button>
								</>
							) : null}
						</div>
					)}

					{recording.error && (
						<p
							role="alert"
							className={`mx-auto mt-1.5 max-w-md text-center text-[11px] leading-snug ${
								isDark ? "text-rose-300" : "text-rose-600"
							}`}
						>
							{recording.error}
						</p>
					)}

					{isGap && !isPaused && (
						<div className="mt-2 flex items-stretch gap-1.5">
							{captureBusy && (
								<button
									type="button"
									onClick={onStopRecording}
									className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
										isDark
											? "bg-slate-800 text-violet-200 ring-1 ring-violet-500/40 hover:bg-slate-700"
											: "bg-white text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
									}`}
								>
									<Mic className="h-4 w-4" /> Dừng thu âm
								</button>
							)}
							<button
								type="button"
								onClick={onAdvanceNow}
								className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600"
							>
								<SkipForward className="h-4 w-4" /> Tiếp ngay
							</button>
						</div>
					)}

					{isRest && !isPaused && isTimedRest && (
						<div className="mt-2 flex items-stretch gap-1.5">
							<button
								type="button"
								onClick={onAdvanceNow}
								className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-brand-strong"
							>
								<SkipForward className="h-4 w-4 shrink-0" /> Lặp ngay
							</button>
						</div>
					)}

					<div className="mt-2.5 flex items-stretch gap-1.5">
						<button
							type="button"
							onClick={onReplay}
							aria-label="Nghe lại câu"
							className={secondaryButtonClass}
						>
							<RotateCcw className="h-3.5 w-3.5 shrink-0" /> Nghe lại
						</button>
						<button type="button" onClick={onTogglePause} className={secondaryButtonClass}>
							{isPaused ? (
								<>
									<Play className="h-3.5 w-3.5 shrink-0" fill="currentColor" /> Tiếp tục
								</>
							) : (
								<>
									<Pause className="h-3.5 w-3.5 shrink-0" fill="currentColor" /> Tạm dừng
								</>
							)}
						</button>
						<button type="button" onClick={onStop} className={secondaryButtonClass}>
							Dừng luyện
						</button>
					</div>
				</>
			)}
		</div>
	);
}
