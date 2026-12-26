import {
	AudioLines,
	ChevronLeft,
	ChevronRight,
	Loader2,
	NotebookPen,
	Pause,
	Play,
	SkipBack,
	SkipForward,
} from "lucide-react";
import type { ListeningPracticeSession } from "./listeningMode";
import { PracticeHud } from "./PracticeHud";
import type { PracticeRecordingState } from "./usePracticeRecorder";

export interface ReaderBottomBarTheme {
	barClassName: string;
	mutedClassName: string;
	isDark: boolean;
}

export interface ReaderBottomBarAudio {
	hasAudio: boolean;
	loading: boolean;
	isPlaying: boolean;
	spokenPosition: number;
	spokenCount: number;
	onPlay: () => void;
	onPause: () => void;
	onStepSentence: (delta: -1 | 1) => void;
}

export interface ReaderBottomBarTts {
	isPlaying: boolean;
	speechRate: number;
	canStepPrev: boolean;
	canStepNext: boolean;
	onToggle: () => void;
	onStepSentence: (delta: -1 | 1) => void;
	onCycleSpeed: () => void;
}

export interface ReaderBottomBarPractice {
	session: ListeningPracticeSession | null;
	recording: PracticeRecordingState;
	onTogglePause: () => void;
	onReplay: () => void;
	onAdvance: () => void;
	onStopRecording: () => void;
	onStop: () => void;
	onOpenSettings: () => void;
	onToggleAutoHideText?: () => void;
	onRestartFinished: () => void;
	onToggleRecordingPlayback: () => void;
	onClearRecording: () => void;
}

export interface ReaderBottomBarNavigation {
	chapterIndex: number;
	chapterCount: number;
	pageIndex: number;
	pageCount: number;
	onSwitchChapter: (nextChapterIndex: number) => void;
	onScrollToPage: (nextPageIndex: number) => void;
}

interface ReaderBottomBarProps {
	theme: ReaderBottomBarTheme;
	audio: ReaderBottomBarAudio;
	tts: ReaderBottomBarTts;
	practice: ReaderBottomBarPractice;
	navigation: ReaderBottomBarNavigation;
	onOpenDictation: () => void;
}

/**
 * Thanh điều khiển đáy của Trình đọc: tách riêng khỏi `ReaderView` và chia 2 hàng thoáng
 * khi ở chế độ nghỉ (hành động học ở trên, phân trang rộng ở dưới) để dễ bấm trên màn 360px.
 */
export function ReaderBottomBar({
	theme,
	audio,
	tts,
	practice,
	navigation,
	onOpenDictation,
}: ReaderBottomBarProps) {
	const { barClassName, mutedClassName, isDark } = theme;
	const {
		hasAudio,
		loading: audioLoading,
		isPlaying: isPlayingNow,
		spokenPosition: audioSpokenPosition,
		spokenCount,
		onPlay: onPlayCurrentAudio,
		onPause: onPauseAudio,
		onStepSentence: onStepAudioSentence,
	} = audio;
	const {
		isPlaying: isTtsPlaying,
		speechRate,
		canStepPrev: canStepTtsPrev,
		canStepNext: canStepTtsNext,
		onToggle: onToggleTtsPlayback,
		onStepSentence: onStepTtsSentence,
		onCycleSpeed,
	} = tts;
	const { chapterIndex, chapterCount, pageIndex, pageCount, onSwitchChapter, onScrollToPage } =
		navigation;
	const practiceLaunchButton = (
		<button
			type="button"
			onClick={practice.onOpenSettings}
			className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-violet-700"
		>
			<AudioLines className="h-3.5 w-3.5" /> Luyện câu
		</button>
	);

	const dictationLaunchButton = (
		<button
			type="button"
			onClick={onOpenDictation}
			disabled={spokenCount === 0}
			className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-40"
		>
			<NotebookPen className="h-3.5 w-3.5" /> Nghe chép
		</button>
	);

	return (
		<div className={`safe-bottom z-20 shrink-0 backdrop-blur-md ${barClassName}`}>
			<div className="mx-auto flex max-w-[544px] flex-col items-center gap-2 px-4 py-2">
				{practice.session ? (
					<PracticeHud
						session={practice.session}
						totalSpoken={spokenCount}
						isDark={isDark}
						onTogglePause={practice.onTogglePause}
						onReplay={practice.onReplay}
						onAdvanceNow={practice.onAdvance}
						onStopRecording={practice.onStopRecording}
						onStop={practice.onStop}
						onOpenSettings={practice.onOpenSettings}
						onToggleAutoHideText={practice.onToggleAutoHideText}
						onRestartFinished={practice.onRestartFinished}
						recording={practice.recording}
						onToggleRecordingPlayback={practice.onToggleRecordingPlayback}
						onClearRecording={practice.onClearRecording}
					/>
				) : (
					<>
						{hasAudio ? (
							isPlayingNow ? (
								<div className="flex flex-col items-center gap-2 pb-1">
									<div className="flex items-center justify-center gap-10">
										<button
											type="button"
											onClick={() => onStepAudioSentence(-1)}
											disabled={audioSpokenPosition <= 0}
											aria-label="Nghe lại câu trước"
											className="text-brand transition hover:opacity-70 disabled:opacity-30"
										>
											<SkipBack className="h-7 w-7" fill="currentColor" />
										</button>

										<button
											type="button"
											onClick={onPauseAudio}
											aria-label="Tạm dừng"
											className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-white shadow-md shadow-brand/30"
										>
											{audioLoading ? (
												<Loader2 className="h-6 w-6 animate-spin" />
											) : (
												<Pause className="h-6 w-6" fill="currentColor" />
											)}
										</button>

										<button
											type="button"
											onClick={() => onStepAudioSentence(1)}
											disabled={audioSpokenPosition >= spokenCount - 1}
											aria-label="Nghe câu tiếp theo"
											className="text-brand transition hover:opacity-70 disabled:opacity-30"
										>
											<SkipForward className="h-7 w-7" fill="currentColor" />
										</button>
									</div>

									<div className="flex flex-wrap items-center justify-center gap-2">
										{practiceLaunchButton}
										{dictationLaunchButton}
									</div>
								</div>
							) : null
						) : (
							<div className="flex flex-col items-center gap-2">
								<div
									className={`flex h-11 items-center gap-1 rounded-full px-1 shadow-lg ring-1 ${
										isDark
											? "bg-slate-800 text-slate-100 ring-white/10"
											: "bg-white text-slate-900 ring-black/5"
									}`}
								>
									<button
										type="button"
										onClick={onCycleSpeed}
										aria-label="Đổi tốc độ đọc"
										className={`min-w-[46px] rounded-full px-2 py-1 text-[13px] font-semibold ${
											isDark ? "text-slate-200 hover:bg-slate-700" : "text-ink-2 hover:bg-slate-100"
										}`}
									>
										{speechRate.toFixed(2).replace(/\.?0+$/, "")}x
									</button>

									<button
										type="button"
										disabled={!canStepTtsPrev}
										onClick={() => onStepTtsSentence(-1)}
										aria-label="Câu trước"
										className={`rounded-full p-1.5 disabled:opacity-30 ${
											isDark
												? "text-slate-200 hover:bg-slate-700"
												: "text-slate-600 hover:bg-slate-100"
										}`}
									>
										<ChevronLeft className="h-5 w-5" />
									</button>

									<button
										type="button"
										onClick={onToggleTtsPlayback}
										aria-label={isTtsPlaying ? "Tạm dừng đọc" : "Nghe đọc"}
										className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white"
									>
										{isTtsPlaying ? (
											<Pause className="h-4 w-4" />
										) : (
											<Play className="ml-0.5 h-4 w-4" fill="currentColor" />
										)}
									</button>

									<button
										type="button"
										disabled={!canStepTtsNext}
										onClick={() => onStepTtsSentence(1)}
										aria-label="Câu tiếp theo"
										className={`rounded-full p-1.5 disabled:opacity-30 ${
											isDark
												? "text-slate-200 hover:bg-slate-700"
												: "text-slate-600 hover:bg-slate-100"
										}`}
									>
										<ChevronRight className="h-5 w-5" />
									</button>

									{chapterCount > 1 && (
										<>
											<span
												className={`mx-0.5 h-6 w-px ${isDark ? "bg-slate-700" : "bg-slate-200"}`}
											/>
											<button
												type="button"
												onClick={() => onSwitchChapter(Math.max(0, chapterIndex - 1))}
												disabled={chapterIndex === 0}
												aria-label="Chương trước"
												className={`rounded-full p-1.5 disabled:opacity-30 ${
													isDark
														? "text-slate-300 hover:bg-slate-700"
														: "text-slate-500 hover:bg-slate-100"
												}`}
											>
												<ChevronLeft className="h-4 w-4" />
											</button>
											<button
												type="button"
												onClick={() =>
													onSwitchChapter(Math.min(chapterCount - 1, chapterIndex + 1))
												}
												disabled={chapterIndex >= chapterCount - 1}
												aria-label="Chương sau"
												className={`rounded-full p-1.5 disabled:opacity-30 ${
													isDark
														? "text-slate-300 hover:bg-slate-700"
														: "text-slate-500 hover:bg-slate-100"
												}`}
											>
												<ChevronRight className="h-4 w-4" />
											</button>
										</>
									)}
								</div>

								<div className="flex flex-wrap items-center justify-center gap-2">
									{practiceLaunchButton}
									{dictationLaunchButton}
								</div>
							</div>
						)}

						{hasAudio && !isPlayingNow && chapterCount > 1 && (
							<div className={`flex items-center justify-center gap-5 ${mutedClassName}`}>
								<button
									type="button"
									onClick={() => onSwitchChapter(Math.max(0, chapterIndex - 1))}
									disabled={chapterIndex === 0}
									aria-label="Chương trước"
									className="rounded-full p-1.5 transition hover:bg-black/5 disabled:opacity-30"
								>
									<ChevronLeft className="h-5 w-5" />
								</button>
								<span className="text-[13px] font-medium">
									Chương {chapterIndex + 1}/{chapterCount}
								</span>
								<button
									type="button"
									onClick={() => onSwitchChapter(Math.min(chapterCount - 1, chapterIndex + 1))}
									disabled={chapterIndex >= chapterCount - 1}
									aria-label="Chương sau"
									className="rounded-full p-1.5 transition hover:bg-black/5 disabled:opacity-30"
								>
									<ChevronRight className="h-5 w-5" />
								</button>
							</div>
						)}

						{!isPlayingNow && (
							<div className="flex w-full flex-col items-center gap-1.5">
								{hasAudio && (
									<div className="flex flex-wrap items-center justify-center gap-2">
										<button
											type="button"
											onClick={onPlayCurrentAudio}
											className="inline-flex items-center gap-1 rounded-full bg-brand px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-brand-strong"
										>
											<Play className="h-3.5 w-3.5" fill="currentColor" /> Nghe
										</button>
										{practiceLaunchButton}
										{dictationLaunchButton}
									</div>
								)}

								<div
									className={`grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 ${mutedClassName}`}
								>
									<button
										type="button"
										onClick={() => onScrollToPage(pageIndex - 1)}
										disabled={pageIndex === 0}
										aria-label="Trang trước"
										className="inline-flex items-center justify-self-start gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition hover:bg-black/5 disabled:opacity-30"
									>
										<ChevronLeft className="h-4 w-4" />
										Trước
									</button>

									<span className="text-xs font-medium whitespace-nowrap tabular-nums">
										{pageCount > 0 ? `${pageIndex + 1} / ${pageCount}` : ""}
									</span>

									<button
										type="button"
										onClick={() => onScrollToPage(pageIndex + 1)}
										disabled={pageIndex >= pageCount - 1}
										aria-label="Trang sau"
										className="inline-flex items-center justify-self-end gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition hover:bg-black/5 disabled:opacity-30"
									>
										Sau
										<ChevronRight className="h-4 w-4" />
									</button>
								</div>
							</div>
						)}
					</>
				)}
			</div>
		</div>
	);
}
