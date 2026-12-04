import { BookOpenCheck, Flame, Layers, Sparkles, Target, Trophy, Zap } from "lucide-react";
import { useState } from "react";
import { selectDueWords } from "../../lib/spacedRepetition";
import { dailyGoalPercent, levelForXp, type UserStats } from "../../lib/userStats";
import { buildQuizQuestion, loadWordBank, type QuizQuestion } from "../../lib/wordBank";
import type { SavedWord } from "../../types/models";
import { FlashcardSession } from "./FlashcardSession";
import { QuizSession } from "./QuizSession";

interface TrainingViewProps {
	words: SavedWord[];
	stats: UserStats;
	voiceLang: string;
	speechRate: number;
	onReviewWord: (word: SavedWord, remembered: boolean) => void;
	onReward: (minutes: number) => void;
}

type Mode = "hub" | "flashcard" | "quiz";

const QUIZ_LENGTH = 10;

export function TrainingView({
	words,
	stats,
	voiceLang,
	speechRate,
	onReviewWord,
	onReward,
}: TrainingViewProps) {
	const [mode, setMode] = useState<Mode>("hub");
	const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
	const [notice, setNotice] = useState<string | null>(null);

	const level = levelForXp(stats.xp);
	const dueWords = selectDueWords(words);
	const goalPercent = dailyGoalPercent(stats);

	async function startQuiz() {
		setNotice(null);
		const bank = await loadWordBank();
		const questions: QuizQuestion[] = [];
		for (let i = 0; i < QUIZ_LENGTH; i += 1) {
			const question = buildQuizQuestion(bank);
			if (!question) {
				break;
			}
			questions.push(question);
		}
		if (questions.length === 0) {
			setNotice("Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.");
			return;
		}
		setQuizQuestions(questions);
		setMode("quiz");
	}

	function handleFlashcardFinish(rememberedCount: number) {
		const minutes = Math.max(1, Math.round(rememberedCount / 5));
		onReward(minutes);
		setMode("hub");
		setNotice(`Ôn thẻ xong: nhớ ${rememberedCount} từ · +${minutes * 10} XP`);
	}

	function handleQuizFinish(correct: number, total: number) {
		const minutes = Math.max(1, Math.round(correct / 3));
		onReward(minutes);
		setMode("hub");
		setNotice(`Trắc nghiệm: đúng ${correct}/${total} · +${minutes * 10} XP`);
	}

	if (mode === "flashcard") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<FlashcardSession
					words={dueWords}
					voiceLang={voiceLang}
					speechRate={speechRate}
					onReview={onReviewWord}
					onFinish={handleFlashcardFinish}
					onExit={() => setMode("hub")}
				/>
			</div>
		);
	}

	if (mode === "quiz") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<QuizSession
					questions={quizQuestions}
					onFinish={handleQuizFinish}
					onExit={() => setMode("hub")}
				/>
			</div>
		);
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<header className="mb-4">
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Luyện tập</h1>
				<p className="mt-1 text-xs text-slate-500">
					Ôn từ theo lịch lặp lại ngắt quãng, trắc nghiệm nhanh và nhận XP mỗi ngày.
				</p>
			</header>

			<div className="mb-4 flex items-center gap-3 rounded-3xl bg-gradient-to-br from-blue-500 to-violet-600 p-4 text-white shadow-sm">
				<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-lg font-bold">
					{level.level}
				</div>
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold">Cấp {level.level}</p>
					<div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
						<div
							className="h-full rounded-full bg-white"
							style={{ width: `${level.progressPercent}%` }}
						/>
					</div>
					<p className="mt-1 text-[11px] text-white/80">
						{level.xpInLevel}/{level.xpForNextLevel} XP · {stats.xp} XP tổng
					</p>
				</div>
				<div className="flex shrink-0 flex-col gap-1 text-right">
					<span className="inline-flex items-center justify-end gap-1 text-xs font-semibold">
						<Flame className="h-3.5 w-3.5" /> {stats.streak} ngày
					</span>
					<span className="inline-flex items-center justify-end gap-1 text-xs font-semibold">
						<Trophy className="h-3.5 w-3.5" /> {stats.coins}
					</span>
				</div>
			</div>

			<div className="mb-4 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-2">
						<Target className="h-5 w-5 text-blue-500" />
						<p className="text-sm font-semibold text-slate-900">Mục tiêu hôm nay</p>
					</div>
					<span className="text-xs font-semibold text-blue-600">{goalPercent}%</span>
				</div>
				<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
					<div className="h-full rounded-full bg-blue-500" style={{ width: `${goalPercent}%` }} />
				</div>
				<p className="mt-1.5 text-xs text-slate-500">
					{stats.todayMinutes}/{stats.dailyGoalMinutes} phút · mỗi phút +10 XP, +1 coin
				</p>
			</div>

			{notice && (
				<p className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
					{notice}
				</p>
			)}

			<div className="grid gap-3 sm:grid-cols-2">
				<button
					type="button"
					onClick={() => setMode("flashcard")}
					className="rounded-3xl bg-white p-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Layers className="h-6 w-6 text-violet-500" />
					<p className="mt-2 text-sm font-bold text-slate-900">Ôn thẻ từ</p>
					<p className="mt-1 text-xs text-slate-500">
						{dueWords.length > 0
							? `${dueWords.length} từ đến hạn ôn theo lịch SRS`
							: "Chưa có từ đến hạn — hãy đọc sách và lưu từ"}
					</p>
					<span className="mt-3 inline-block rounded-xl bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-600">
						Bắt đầu
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startQuiz()}
					className="rounded-3xl bg-white p-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Sparkles className="h-6 w-6 text-blue-500" />
					<p className="mt-2 text-sm font-bold text-slate-900">Trắc nghiệm nhanh</p>
					<p className="mt-1 text-xs text-slate-500">
						{QUIZ_LENGTH} câu chọn nghĩa từ bộ 3000 từ phổ biến
					</p>
					<span className="mt-3 inline-block rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600">
						Bắt đầu
					</span>
				</button>
			</div>

			<div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-white/60 p-4">
				<div className="flex items-center gap-2">
					<Zap className="h-5 w-5 text-amber-500" />
					<p className="text-sm font-semibold text-slate-800">Mẹo kiếm XP</p>
				</div>
				<ul className="mt-2 space-y-1.5 text-xs text-slate-600">
					<li className="flex items-start gap-1.5">
						<BookOpenCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
						Đọc sách 1 phút: +10 XP, +1 coin (ghi nhận khi đóng trình đọc).
					</li>
					<li className="flex items-start gap-1.5">
						<Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
						Nhớ 5 thẻ: +1 phút tương đương.
					</li>
					<li className="flex items-start gap-1.5">
						<Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
						Đúng 3 câu trắc nghiệm: +1 phút tương đương.
					</li>
				</ul>
			</div>
		</div>
	);
}
