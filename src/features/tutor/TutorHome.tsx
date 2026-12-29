import { KeyRound, Volume2 } from "lucide-react";
import type { AiDailyPhrase } from "../../lib/extras";
import { playGameWordAudio } from "../../lib/newGames";
import type { TutorScenario } from "../../lib/tutor";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import { TutorFocusChips } from "./TutorFocusChips";

const HERO_ART = "https://storage.appewa.com/api/v1/files/7037cbe2-9272-4498-adad-3cfb6310a99d";

const SCENARIO_ICONS: Record<string, string> = {
	cafe: "☕",
	airport: "✈️",
	hotel: "🏨",
	interview: "💼",
	doctor: "🩺",
	hobbies: "🎸",
};

interface TutorHomeProps {
	scenarios: TutorScenario[];
	greetingPhrase: AiDailyPhrase | null;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	notice: string | null;
	hasAiKey: boolean;
	focusWords: readonly TutorFocusWord[];
	onOpenTopics: () => void;
	onStartScenario: (scenario: TutorScenario) => void;
	onOpenSettings?: () => void;
}

export function TutorHome({
	scenarios,
	greetingPhrase,
	voiceLang,
	voiceUri,
	speechRate,
	notice,
	hasAiKey,
	focusWords,
	onOpenTopics,
	onStartScenario,
	onOpenSettings,
}: TutorHomeProps) {
	return (
		<div>
			<section className="relative mb-4 overflow-hidden rounded-b-3xl bg-gradient-to-br from-violet-200 via-purple-100 to-white px-4 pt-5 pb-4">
				<div className="relative z-10 max-w-[70%]">
					<h1 className="text-xl font-bold text-slate-900">Gia sư AI</h1>
					<p className="text-[11px] text-slate-600">Kế hoạch hôm nay của bạn</p>
					<div className="mt-2 rounded-xl border border-violet-300 bg-white/70 px-3 py-2 text-[11px] text-slate-700">
						{greetingPhrase ? (
							<>
								<p className="font-semibold text-slate-900">{greetingPhrase.text}</p>
								{greetingPhrase.translation && (
									<p className="mt-0.5 text-slate-600">{greetingPhrase.translation}</p>
								)}
								<button
									type="button"
									onClick={() =>
										playGameWordAudio(greetingPhrase.audio, greetingPhrase.text, {
											voiceLang,
											voiceUri,
											speechRate,
										})
									}
									className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline"
								>
									<Volume2 className="h-3 w-3" /> Nghe lời chào
								</button>
							</>
						) : (
							"Bài học hàng ngày của bạn đã sẵn sàng! Bắt đầu ngay thôi ✨"
						)}
					</div>
					<button
						type="button"
						onClick={() => {
							const first = scenarios[0];
							if (first) onStartScenario(first);
						}}
						className="mt-3 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-strong"
					>
						Bắt đầu buổi học
					</button>
				</div>
				<img
					src={HERO_ART}
					alt=""
					className="pointer-events-none absolute right-0 bottom-0 h-32 w-32 object-contain"
				/>
			</section>

			<button
				type="button"
				onClick={onOpenTopics}
				className="mb-3 flex w-full items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-3 text-left text-white shadow-sm"
			>
				<span className="min-w-0">
					<span className="block text-sm font-bold">Chủ đề EWA & Lộ trình AI (34 + 66)</span>
					<span className="block text-[11px] text-white/80">
						Nhiệm vụ thảo luận & bài ôn cuối chặng của EWA · viết hoặc nói để nhận nhận xét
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
						Đang ở chế độ offline (so sánh câu mẫu). Thêm Gemini API Key để AI chấm ngữ pháp và sửa
						câu chi tiết.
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
					const icon = SCENARIO_ICONS[item.id] ?? "🎧";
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
							onClick={() => onStartScenario(item)}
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
