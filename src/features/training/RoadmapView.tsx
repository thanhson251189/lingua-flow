import {
	ArrowLeft,
	BookOpen,
	CheckCircle2,
	ChevronRight,
	Gift,
	Lock,
	PlayCircle,
	Sparkles,
} from "lucide-react";
import { useState } from "react";
import {
	completedLessonsInUnit,
	isLessonCompleted,
	isUnitComplete,
	isUnitUnlocked,
	type LessonCompletionResult,
	ROADMAP_LEVELS,
	ROADMAP_UNITS,
	type RoadmapLesson,
	type RoadmapLevel,
	type RoadmapProgress,
	type RoadmapUnit,
	roadmapLevelForUser,
} from "../../lib/roadmap";
import { loadWordBank, type QuizQuestion, shuffle, type WordEntry } from "../../lib/wordBank";
import type { CefrLevel } from "../../types/models";
import { QuizSession } from "./QuizSession";

interface RoadmapViewProps {
	userLevel: CefrLevel;
	progress: RoadmapProgress;
	/** Ghi nhận hoàn thành buổi học; trả phần thưởng đơn vị nếu vừa đủ 3 buổi. */
	onCompleteLesson: (unit: RoadmapUnit, lessonId: string) => LessonCompletionResult;
	onOpenLevelBooks: (level: CefrLevel) => void;
	/** Cộng phút học/streak cho buổi học (giống các phiên luyện khác). */
	onReward: (minutes: number) => void;
	/** Các cấp đã có ít nhất một sách được đọc dở/đọc xong. */
	readLevelsWithProgress: Set<CefrLevel>;
	hintTokens: number;
	onConsumeHint: () => void;
	onExit: () => void;
}

const LEVEL_LABELS: Record<RoadmapLevel, string> = {
	A1: "Mới bắt đầu",
	A2: "Cơ bản",
	B1: "Trung cấp",
	B2: "Khá tốt",
};

const LESSON_ICONS = {
	vocab: BookOpen,
	quiz: Sparkles,
	read: BookOpen,
} as const;

function wordLimitForLevel(level: RoadmapLevel): number {
	return level === "A1" ? 5 : level === "A2" ? 6 : level === "B1" ? 8 : 10;
}

/** FNV-1a: băm chuỗi thành số 32-bit để chọn từ ổn định nhưng khác nhau giữa các chủ đề. */
function hashKey(text: string): number {
	let hash = 2166136261;
	for (let index = 0; index < text.length; index += 1) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

/** Chọn từ ổn định theo đơn vị (cùng đơn vị luôn ra cùng bộ từ) và dài dần theo cấp. */
function wordsForUnit(bank: WordEntry[], unit: RoadmapUnit, count: number): WordEntry[] {
	const limit = wordLimitForLevel(unit.level);
	const eligible = bank.filter(
		(word) => word.word.length <= limit && word.word.length >= 3 && /^[a-z]+$/i.test(word.word),
	);
	const source = eligible.length >= count ? eligible : bank;
	return [...source]
		.map((word) => ({ word, key: hashKey(`${unit.id}:${word.word}`) }))
		.sort((a, b) => a.key - b.key)
		.slice(0, count)
		.map((entry) => entry.word);
}

function buildUnitQuestions(bank: WordEntry[], unit: RoadmapUnit, count: number): QuizQuestion[] {
	const words = wordsForUnit(bank, unit, count);
	const questions: QuizQuestion[] = [];
	for (const word of words) {
		const options = new Set<string>([word.translation]);
		for (let attempt = 0; attempt < 200 && options.size < 4; attempt += 1) {
			const candidate = bank[Math.floor(Math.random() * bank.length)];
			if (candidate?.translation) options.add(candidate.translation);
		}
		if (options.size < 4) continue;
		questions.push({
			word: word.word,
			ipa: word.ipa,
			correctTranslation: word.translation,
			options: shuffle([...options]),
		});
	}
	return questions;
}

/** Lộ trình khóa học tự biên soạn: 4 cấp × 4 chủ đề × 3 buổi, mở dần theo tiến độ. */
export function RoadmapView({
	userLevel,
	progress,
	onCompleteLesson,
	onOpenLevelBooks,
	onReward,
	readLevelsWithProgress,
	hintTokens,
	onConsumeHint,
	onExit,
}: RoadmapViewProps) {
	const [selectedLevel, setSelectedLevel] = useState<RoadmapLevel>(roadmapLevelForUser(userLevel));
	const [activeLesson, setActiveLesson] = useState<{
		unit: RoadmapUnit;
		lesson: RoadmapLesson;
	} | null>(null);
	const [bank, setBank] = useState<WordEntry[]>([]);
	const [loadingBank, setLoadingBank] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [questions, setQuestions] = useState<QuizQuestion[]>([]);
	const [retryToken, setRetryToken] = useState(0);

	async function ensureBank(): Promise<WordEntry[]> {
		if (bank.length > 0) {
			return bank;
		}
		setLoadingBank(true);
		try {
			const loaded = await loadWordBank();
			setBank(loaded);
			return loaded;
		} finally {
			setLoadingBank(false);
		}
	}

	async function startLesson(unit: RoadmapUnit, lesson: RoadmapLesson) {
		setNotice(null);
		const loaded = await ensureBank();
		if (loaded.length < 8) {
			setNotice("Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.");
			return;
		}
		if (lesson.kind === "quiz") {
			setQuestions(buildUnitQuestions(loaded, unit, 8));
		}
		setActiveLesson({ unit, lesson });
	}

	function finishLesson(unit: RoadmapUnit, lesson: RoadmapLesson) {
		onReward(1);
		const result = onCompleteLesson(unit, lesson.id);
		if (result.unitReward) {
			setNotice(
				`Hoàn thành chủ đề “${result.unitReward.title}” · +${result.unitReward.coins} coin, +${result.unitReward.xp} XP (nhân đôi nếu đang bật boost)`,
			);
		} else {
			setNotice("Đã hoàn thành buổi học · ghi nhận 1 phút học.");
		}
		setActiveLesson(null);
	}

	if (activeLesson) {
		const { unit, lesson } = activeLesson;
		const unitWords = wordsForUnit(bank, unit, 10);
		return (
			<div>
				<button
					type="button"
					onClick={() => setActiveLesson(null)}
					className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
				>
					<ArrowLeft className="h-4 w-4" /> Quay lại lộ trình
				</button>
				<p className="text-xs font-semibold text-slate-500 uppercase">
					{unit.level} · {unit.title}
				</p>
				<h2 className="mt-1 text-xl font-bold text-slate-900">{lesson.title}</h2>
				<p className="mt-1 text-xs text-slate-500">{lesson.description}</p>
				{notice && (
					<p
						role="status"
						aria-live="polite"
						className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
					>
						{notice}
					</p>
				)}

				{lesson.kind === "vocab" && (
					<div className="mt-4 space-y-2">
						{loadingBank ? (
							<p className="text-sm text-slate-500">Đang tải từ...</p>
						) : (
							unitWords.map((word) => (
								<div
									key={word.word}
									className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200/80"
								>
									<div>
										<p className="text-sm font-semibold text-slate-900">{word.word}</p>
										<p className="text-[11px] text-slate-500">
											{word.pos} {word.ipa ? `· ${word.ipa}` : ""}
										</p>
									</div>
									<p className="max-w-[55%] text-right text-sm text-slate-600">
										{word.translation}
									</p>
								</div>
							))
						)}
						<button
							type="button"
							disabled={unitWords.length === 0}
							onClick={() => finishLesson(unit, lesson)}
							className="mt-3 w-full rounded-2xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
						>
							Đã hiểu {unitWords.length} từ
						</button>
					</div>
				)}

				{lesson.kind === "quiz" && questions.length > 0 && (
					<div className="mt-4">
						<QuizSession
							key={`${unit.id}-${lesson.id}-${retryToken}`}
							questions={questions}
							hintTokens={hintTokens}
							onUseHint={onConsumeHint}
							onFinish={(correct, total) => {
								if (correct >= Math.ceil(total * 0.6)) {
									finishLesson(unit, lesson);
								} else {
									setNotice(`Cần đúng ít nhất ${Math.ceil(total * 0.6)}/${total} câu để qua buổi.`);
									setRetryToken((value) => value + 1);
									setQuestions(buildUnitQuestions(bank, unit, 8));
								}
							}}
							onExit={() => setActiveLesson(null)}
						/>
					</div>
				)}

				{lesson.kind === "read" && (
					<div className="mt-4 rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
						<BookOpen className="h-8 w-8 text-brand" />
						<p className="mt-2 text-sm font-semibold text-slate-800">
							Chọn một truyện/bài ở cấp {unit.level}
						</p>
						<p className="mt-1 text-xs text-slate-500">
							Thư viện sẽ lọc sẵn cấp {unit.level}. Đọc ít nhất một truyện rồi quay lại lộ trình để
							tiếp tục.
						</p>
						{readLevelsWithProgress.has(unit.level) ? (
							<button
								type="button"
								onClick={() => finishLesson(unit, lesson)}
								className="mt-4 rounded-2xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
							>
								Hoàn thành buổi đọc
							</button>
						) : (
							<>
								<button
									type="button"
									onClick={() => onOpenLevelBooks(unit.level)}
									className="mt-4 rounded-2xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
								>
									Mở thư viện cấp {unit.level}
								</button>
								<p className="mt-2 text-xs text-amber-600">
									Đọc ít nhất một sách cấp {unit.level} rồi quay lại để hoàn thành buổi.
								</p>
							</>
						)}
					</div>
				)}
			</div>
		);
	}

	return (
		<div>
			<div className="mb-4 flex items-center justify-between">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Lộ trình khóa học</h1>
					<p className="mt-1 text-xs text-slate-500">
						4 cấp × 4 chủ đề, mỗi chủ đề 3 buổi: học từ, kiểm tra, đọc sách. Hoàn thành chủ đề nhận
						coin + XP.
					</p>
				</div>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
				>
					Quay lại
				</button>
			</div>

			<div className="mb-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">
				{ROADMAP_LEVELS.map((level) => (
					<button
						key={level}
						type="button"
						onClick={() => setSelectedLevel(level)}
						aria-pressed={selectedLevel === level}
						className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${
							selectedLevel === level ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
						}`}
					>
						{level}
						<span className="mt-0.5 block text-[9px] font-normal text-slate-500">
							{LEVEL_LABELS[level]}
						</span>
					</button>
				))}
			</div>

			{notice && (
				<p className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
					{notice}
				</p>
			)}

			{selectedLevel === roadmapLevelForUser(userLevel) && (
				<div className="mb-3 rounded-2xl bg-brand-soft px-4 py-3 text-xs text-brand-strong">
					<Sparkles className="mr-1 inline h-3.5 w-3.5" />
					Đây là cấp phù hợp với trình độ hiện tại của bạn ({userLevel}).
				</div>
			)}

			<div className="space-y-3">
				{ROADMAP_UNITS.filter((unit) => unit.level === selectedLevel).map((unit) => {
					const unlocked = isUnitUnlocked(unit, progress);
					const complete = isUnitComplete(unit, progress);
					const doneCount = completedLessonsInUnit(unit, progress);
					return (
						<div
							key={unit.id}
							className={`rounded-3xl bg-white p-4 shadow-xs ring-1 ${
								complete ? "ring-emerald-200" : unlocked ? "ring-slate-200/80" : "ring-slate-100"
							} ${unlocked ? "" : "opacity-70"}`}
						>
							<div className="flex items-center justify-between gap-2">
								<div className="flex items-center gap-2">
									{complete ? (
										<CheckCircle2 className="h-5 w-5 text-emerald-500" />
									) : unlocked ? (
										<PlayCircle className="h-5 w-5 text-brand" />
									) : (
										<Lock className="h-4 w-4 text-slate-500" />
									)}
									<div>
										<p className="text-sm font-bold text-slate-900">
											Chủ đề {unit.index + 1}: {unit.title}
										</p>
										<p className="text-[11px] text-slate-500">
											{doneCount}/3 buổi · thưởng {unit.rewardCoins} coin, {unit.rewardXp} XP
										</p>
									</div>
								</div>
								<Gift className={`h-5 w-5 ${complete ? "text-emerald-400" : "text-amber-400"}`} />
							</div>
							<div className="mt-3 space-y-1.5">
								{unit.lessons.map((lesson) => {
									const done = isLessonCompleted(progress, lesson.id);
									const LessonIcon = LESSON_ICONS[lesson.kind];
									return (
										<button
											key={lesson.id}
											type="button"
											disabled={!unlocked || done || loadingBank}
											onClick={() => void startLesson(unit, lesson)}
											className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
												done
													? "bg-emerald-50 text-emerald-700"
													: unlocked
														? "bg-slate-50 text-slate-700 hover:bg-slate-100"
														: "bg-slate-50 text-slate-500"
											}`}
										>
											<span className="flex min-w-0 items-center gap-2">
												<LessonIcon className="h-4 w-4 shrink-0" />
												<span className="truncate font-medium">{lesson.title}</span>
											</span>
											{done ? (
												<CheckCircle2 className="h-4 w-4 shrink-0" />
											) : (
												<ChevronRight className="h-4 w-4 shrink-0" />
											)}
										</button>
									);
								})}
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}
