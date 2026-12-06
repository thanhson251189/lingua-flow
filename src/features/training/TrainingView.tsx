import {
	BookOpenCheck,
	Flame,
	Layers,
	Loader2,
	Map as MapIcon,
	MessageCircle,
	ShieldCheck,
	Shuffle,
	Sparkles,
	Swords,
	Target,
	Trophy,
	Wand2,
	Zap,
	ZapIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { challengeReward, claimedToday, saveChallengeScore } from "../../lib/challenge";
import { isXpBoostActive, type ShopInventory, type ShopItem } from "../../lib/shop";
import { selectDueWords } from "../../lib/spacedRepetition";
import { dailyGoalPercent, levelForXp, type UserStats } from "../../lib/userStats";
import {
	buildQuizQuestion,
	loadWordBank,
	type QuizQuestion,
	type WordEntry,
} from "../../lib/wordBank";
import type { SavedWord } from "../../types/models";
import { ChatsView } from "../chats/ChatsView";
import { ChallengeSession } from "./ChallengeSession";
import { DuellingSession } from "./DuellingSession";
import { FlashcardSession } from "./FlashcardSession";
import { MementoGame } from "./MementoGame";
import { PairfectSession } from "./PairfectSession";
import { QuizSession } from "./QuizSession";
import { ShopView } from "./ShopView";
import { SpinItSession } from "./SpinItSession";
import { WordCornSession } from "./WordCornSession";
import { WordcraftSession } from "./WordcraftSession";
import { WordRaceSession } from "./WordRaceSession";
import { WordSnakeSession } from "./WordSnakeSession";

/** Chế độ đang mở trong màn Luyện tập; App giữ state để nút Back Android không thoát app. */
export type TrainingMode =
	| "hub"
	| "flashcard"
	| "quiz"
	| "race"
	| "memento"
	| "shop"
	| "duel"
	| "chats"
	| "snake"
	| "spin"
	| "corn"
	| "pairfect"
	| "challenge"
	| "wordcraft";

interface TrainingViewProps {
	words: SavedWord[];
	stats: UserStats;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	mode: TrainingMode;
	onModeChange: (mode: TrainingMode) => void;
	onReviewWord: (word: SavedWord, remembered: boolean) => void;
	onReward: (minutes: number) => void;
	inventory: ShopInventory;
	onBuyItem: (item: ShopItem) => string;
	onConsumeHint: () => void;
	/** Điều hướng sang tab khác (khóa học, gia sư) vì hai màn đó không còn nằm trong hub. */
	onNavigate: (target: "course" | "tutor") => void;
	/** Cộng XP/coin trực tiếp (thách đấu thưởng cố định, không theo phút). */
	onGrant: (xp: number, coins: number) => void;
}

const QUIZ_LENGTH = 10;

export function TrainingView({
	words,
	stats,
	voiceLang,
	voiceUri,
	speechRate,
	mode,
	onModeChange,
	onReviewWord,
	onReward,
	inventory,
	onBuyItem,
	onConsumeHint,
	onNavigate,
	onGrant,
}: TrainingViewProps) {
	const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
	const [bank, setBank] = useState<WordEntry[]>([]);
	const [notice, setNotice] = useState<string | null>(null);

	const levelInfo = levelForXp(stats.xp);
	const dueWords = selectDueWords(words);
	const goalPercent = dailyGoalPercent(stats);

	async function startQuiz() {
		setNotice(null);
		const loaded = bank.length > 0 ? bank : await loadWordBank();
		setBank(loaded);
		const questions: QuizQuestion[] = [];
		for (let i = 0; i < QUIZ_LENGTH; i += 1) {
			const question = buildQuizQuestion(loaded);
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
		onModeChange("quiz");
	}

	async function startGame(
		kind:
			| "race"
			| "memento"
			| "duel"
			| "snake"
			| "spin"
			| "corn"
			| "pairfect"
			| "challenge"
			| "wordcraft",
	) {
		setNotice(null);
		const loaded = bank.length > 0 ? bank : await loadWordBank();
		if (loaded.length < 8) {
			setNotice("Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.");
			return;
		}
		setBank(loaded);
		onModeChange(kind);
	}

	function handleFlashcardFinish(rememberedCount: number) {
		if (rememberedCount <= 0) {
			onModeChange("hub");
			setNotice("Phiên ôn chưa có từ nào được ghi nhận — không cộng XP.");
			return;
		}
		const minutes = Math.max(1, Math.round(rememberedCount / 5));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Ôn thẻ xong: nhớ ${rememberedCount} từ · +${minutes * 10} XP`);
	}

	function handleQuizFinish(correct: number, total: number) {
		if (correct <= 0) {
			setQuizQuestions([]);
			onModeChange("hub");
			setNotice("Trắc nghiệm: chưa đúng câu nào — chưa cộng XP, thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round(correct / 3));
		onReward(minutes);
		// Xoá bộ câu cũ để lần sau vào quiz là bộ mới, không lặp đúng 10 câu vừa làm.
		setQuizQuestions([]);
		onModeChange("hub");
		setNotice(`Trắc nghiệm: đúng ${correct}/${total} · +${minutes * 10} XP`);
	}

	function handleRaceFinish(score: number) {
		const minutes = Math.max(1, Math.round(score / 5));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Word Race: ${score} điểm · +${minutes * 10} XP`);
	}

	function handleMementoFinish(moves: number) {
		const minutes = Math.max(1, Math.round(8 / Math.max(1, moves)));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Memento: ghép xong sau ${moves} lượt · +${minutes * 10} XP`);
	}

	/** Hội thoại nhân vật: thưởng theo số lượt trả lời đúng ngay lần đầu. */
	function markChatDone() {
		try {
			const done = Number(localStorage.getItem("linguaflow.chats.v1") ?? 0) || 0;
			localStorage.setItem("linguaflow.chats.v1", String(done + 1));
		} catch (error) {
			console.warn("Không lưu được số hội thoại đã học:", error);
		}
	}

	function handleChatsFinish(correct: number, total: number) {
		if (correct <= 0) {
			onModeChange("hub");
			setNotice("Hội thoại: chưa có lượt nào đúng — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round((correct / Math.max(1, total)) * 3));
		markChatDone();
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Hội thoại: đúng ${correct}/${total} lượt · +${minutes * 10} XP`);
	}

	/** Spin It / Word Corn: thưởng theo tỉ lệ câu đúng. */
	function handleQuizLikeFinish(correct: number, total: number) {
		if (correct <= 0) {
			onModeChange("hub");
			setNotice("Chưa đúng câu nào — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round((correct / Math.max(1, total)) * 3));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Đúng ${correct}/${total} · +${minutes * 10} XP`);
	}

	/** Pairfect: mỗi cặp ghép được tính như một phút học nhẹ. */
	function handlePairfectFinish(matched: number, total: number) {
		if (matched <= 0) {
			onModeChange("hub");
			setNotice("Chưa ghép được cặp nào — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round((matched / Math.max(1, total)) * 3));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Pairfect: ${matched}/${total} cặp · +${minutes * 10} XP`);
	}

	/** Thách đấu hằng ngày: thưởng cố định, chỉ một lần mỗi ngày theo điểm cao nhất. */
	function handleChallengeFinish(correct: number, total: number) {
		const alreadyClaimed = claimedToday(total);
		const reward = challengeReward(correct, total);
		saveChallengeScore(correct);
		onModeChange("hub");
		if (reward.xp <= 0) {
			setNotice(`Thách đấu: đúng ${correct}/${total} — cần 70% để nhận thưởng.`);
			return;
		}
		if (alreadyClaimed) {
			setNotice(`Thách đấu: đúng ${correct}/${total} — hôm nay đã nhận thưởng rồi.`);
			return;
		}
		onGrant(reward.xp, reward.coins);
		setNotice(`Thách đấu đạt! +${reward.xp} XP, +${reward.coins} coin.`);
	}

	function handleDuelFinish(result: { win: boolean; playerScore: number; botScore: number }) {
		if (result.playerScore <= 0) {
			onModeChange("hub");
			setNotice("Đấu từ vựng: chưa ghi điểm — thử lại nhé.");
			return;
		}
		const minutes = result.win ? 4 : 2;
		onReward(minutes);
		onModeChange("hub");
		setNotice(
			result.playerScore > result.botScore
				? `Đấu thắng ${result.playerScore}-${result.botScore} · +${minutes * 10} XP`
				: result.playerScore === result.botScore
					? `Hoà ${result.playerScore}-${result.botScore} · +${minutes * 10} XP`
					: `Đấu thua ${result.playerScore}-${result.botScore} · +${minutes * 10} XP, thử lại nhé!`,
		);
	}

	function handleSnakeFinish(score: number) {
		if (score <= 0) {
			onModeChange("hub");
			setNotice("Rắn từ: chưa ghi điểm — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round(score / 10));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Rắn từ: ${score} điểm · +${minutes * 10} XP`);
	}

	// Chặn trường hợp Home mở thẳng chế độ flashcard nhưng không có từ đến hạn (trước đây vẫn +XP).
	useEffect(() => {
		if (mode === "flashcard" && dueWords.length === 0) {
			setNotice("Chưa có từ nào đến hạn ôn. Hãy lưu thêm từ khi đọc sách.");
			onModeChange("hub");
		}
	}, [mode, dueWords.length, onModeChange]);

	// Trang chủ có nút "Trắc nghiệm 10 câu" mở thẳng chế độ này, nên phải tự tạo câu hỏi
	// khi bộ câu hỏi còn rỗng. Chỉ chạy lại khi đổi chế độ để không tải lặp.
	// biome-ignore lint/correctness/useExhaustiveDependencies: quizQuestions/bank đọc qua closure, chỉ cần chạy khi đổi mode
	useEffect(() => {
		if (mode === "quiz" && quizQuestions.length === 0) {
			void startQuiz();
		}
	}, [mode]);

	if (mode === "flashcard") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<FlashcardSession
					words={dueWords}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onReview={onReviewWord}
					onFinish={handleFlashcardFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "quiz") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				{quizQuestions.length === 0 ? (
					<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
						{notice ? (
							<p className="text-sm text-rose-600">{notice}</p>
						) : (
							<p className="flex items-center justify-center gap-2 text-sm text-slate-600">
								<Loader2 className="h-4 w-4 animate-spin text-brand" />
								Đang chuẩn bị {QUIZ_LENGTH} câu hỏi...
							</p>
						)}
						<button
							type="button"
							onClick={() => onModeChange("hub")}
							className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
						>
							Quay lại
						</button>
					</div>
				) : (
					<QuizSession
						questions={quizQuestions}
						onFinish={handleQuizFinish}
						onExit={() => onModeChange("hub")}
						hintTokens={inventory.hintTokens}
						onUseHint={onConsumeHint}
					/>
				)}
			</div>
		);
	}

	if (mode === "race") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<WordRaceSession
					bank={bank}
					onFinish={handleRaceFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "memento") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<MementoGame
					onFinish={handleMementoFinish}
					onExit={() => onModeChange("hub")}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
				/>
			</div>
		);
	}

	if (mode === "chats") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<ChatsView
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleChatsFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "shop") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<ShopView
					stats={stats}
					inventory={inventory}
					onBuy={onBuyItem}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "duel") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<DuellingSession
					bank={bank}
					onFinish={handleDuelFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "snake") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<WordSnakeSession
					bank={bank}
					onFinish={handleSnakeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "spin") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<SpinItSession
					bank={bank}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "corn") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<WordCornSession
					bank={bank}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "pairfect") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<PairfectSession
					bank={bank}
					onFinish={handlePairfectFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "challenge") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<ChallengeSession
					bank={bank}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleChallengeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "wordcraft") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<WordcraftSession
					bank={bank}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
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

			<div className="mb-4 flex items-center gap-3 rounded-3xl bg-gradient-to-br from-brand to-accent p-4 text-white shadow-sm">
				<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-lg font-bold">
					{levelInfo.level}
				</div>
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold">Cấp {levelInfo.level}</p>
					<div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
						<div
							className="h-full rounded-full bg-white"
							style={{ width: `${levelInfo.progressPercent}%` }}
						/>
					</div>
					<p className="mt-1 text-[11px] text-white/80">
						{levelInfo.xpInLevel}/{levelInfo.xpForNextLevel} XP · {stats.xp} XP tổng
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
						<Target className="h-5 w-5 text-brand" />
						<p className="text-sm font-semibold text-slate-900">Mục tiêu hôm nay</p>
					</div>
					<span className="text-xs font-semibold text-brand-strong">{goalPercent}%</span>
				</div>
				<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
					<div className="h-full rounded-full bg-brand" style={{ width: `${goalPercent}%` }} />
				</div>
				<p className="mt-1.5 text-xs text-slate-500">
					{stats.todayMinutes}/{stats.dailyGoalMinutes} phút · mỗi phút +10 XP, +1 coin
				</p>
			</div>

			{notice && (
				<p
					role="status"
					aria-live="polite"
					className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
				>
					{notice}
				</p>
			)}

			<div className="mb-4 grid gap-3 sm:grid-cols-2">
				<button
					type="button"
					onClick={() => onNavigate("course")}
					className="rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-2"
				>
					<MapIcon className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Lộ trình khóa học</p>
					<p className="mt-1 text-xs text-white/85">
						19 chặng, hơn 1.600 bài học thật từ EWA: học từ, ghép câu, luyện nói, hội thoại — nhận
						XP và coin.
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Vào lộ trình
					</span>
				</button>
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<button
					type="button"
					onClick={() => {
						if (dueWords.length === 0) {
							setNotice("Chưa có từ nào đến hạn ôn. Hãy lưu thêm từ khi đọc sách.");
							return;
						}
						onModeChange("flashcard");
					}}
					className="rounded-3xl bg-white p-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Layers className="h-6 w-6 text-accent" />
					<p className="mt-2 text-sm font-bold text-slate-900">Ôn thẻ từ</p>
					<p className="mt-1 text-xs text-slate-500">
						{dueWords.length > 0
							? `${dueWords.length} từ đến hạn ôn theo lịch SRS`
							: "Chưa có từ đến hạn — hãy đọc sách và lưu từ"}
					</p>
					<span className="mt-3 inline-block rounded-xl bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent">
						Bắt đầu
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startQuiz()}
					className="rounded-3xl bg-white p-4 text-left shadow-xs ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Sparkles className="h-6 w-6 text-brand" />
					<p className="mt-2 text-sm font-bold text-slate-900">Trắc nghiệm nhanh</p>
					<p className="mt-1 text-xs text-slate-500">
						{QUIZ_LENGTH} câu chọn nghĩa từ bộ 3000 từ phổ biến
					</p>{" "}
					<span className="mt-3 inline-block rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-strong">
						Bắt đầu
					</span>
				</button>
			</div>

			<div className="mt-4 grid gap-3 sm:grid-cols-2">
				<button
					type="button"
					onClick={() => void startGame("challenge")}
					className="rounded-3xl bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-2"
				>
					<Flame className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Thách đấu hằng ngày</p>
					<p className="mt-1 text-xs text-white/85">
						10 câu trộn nghĩa và nghe · đạt 7 câu nhận {challengeReward(10, 10).xp} XP + coin · mỗi
						ngày một lượt thưởng
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						{claimedToday(10) ? "Đã nhận thưởng hôm nay · luyện thêm" : "Vào thách đấu"}
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("race")}
					className="rounded-3xl bg-gradient-to-br from-orange-500 to-rose-500 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<ZapIcon className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Word Race</p>
					<p className="mt-1 text-xs text-white/85">60 giây chọn nghĩa nhanh, combo nhân điểm</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Chơi ngay
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("duel")}
					className="rounded-3xl bg-gradient-to-br from-rose-500 to-red-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Swords className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Đấu từ vựng</p>
					<p className="mt-1 text-xs text-white/85">
						8 câu đối đầu với bot, ai đúng nhiều hơn thắng
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Thách đấu
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("snake")}
					className="rounded-3xl bg-gradient-to-br from-lime-500 to-emerald-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<ShieldCheck className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Rắn từ</p>
					<p className="mt-1 text-xs text-white/85">60 giây ghép chữ cái thành từ đúng nghĩa</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Chơi ngay
					</span>
				</button>

				<button
					type="button"
					onClick={() => onModeChange("memento")}
					className="rounded-3xl bg-gradient-to-br from-accent to-indigo-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Shuffle className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Memento</p>
					<p className="mt-1 text-xs text-white/85">
						100 màn của EWA: lật thẻ ghép từ với nghĩa hoặc ảnh
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Chơi ngay
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("spin")}
					className="rounded-3xl bg-gradient-to-br from-fuchsia-500 to-pink-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Sparkles className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Spin It</p>
					<p className="mt-1 text-xs text-white/85">
						Quay vòng chọn kiểu câu hỏi: nghĩa, từ hay nghe
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Quay ngay
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("corn")}
					className="rounded-3xl bg-gradient-to-br from-amber-500 to-yellow-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Layers className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Word Corn</p>
					<p className="mt-1 text-xs text-white/85">
						9 bắp ngô từ vựng, nhặt đúng từ theo nghĩa trong 60 giây
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Nhặt ngô
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("pairfect")}
					className="rounded-3xl bg-gradient-to-br from-cyan-500 to-sky-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Shuffle className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Pairfect</p>
					<p className="mt-1 text-xs text-white/85">
						Ghép 6 cặp từ ↔ nghĩa nhanh nhất trong 60 giây
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Ghép cặp
					</span>
				</button>

				<button
					type="button"
					onClick={() => void startGame("wordcraft")}
					className="rounded-3xl bg-gradient-to-br from-violet-500 to-purple-700 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<Wand2 className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Wordcraft</p>
					<p className="mt-1 text-xs text-white/85">
						8 từ: ghép các mảnh âm tiết thành từ đúng nghĩa
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Ghép chữ
					</span>
				</button>

				<button
					type="button"
					onClick={() => onModeChange("chats")}
					className="rounded-3xl bg-gradient-to-br from-sky-500 to-blue-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
				>
					<MessageCircle className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Hội thoại nhân vật</p>
					<p className="mt-1 text-xs text-white/85">
						105 câu chuyện EWA: nghe nhân vật nói và chọn câu trả lời
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Vào chuyện
					</span>
				</button>

				<button
					type="button"
					onClick={() => onNavigate("tutor")}
					className="rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-4 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-2"
				>
					<MessageCircle className="h-6 w-6" />
					<p className="mt-2 text-sm font-bold">Gia sư AI</p>
					<p className="mt-1 text-xs text-white/85">
						Luyện hội thoại theo tình huống thật, nhận xét ngay từng câu trả lời
					</p>
					<span className="mt-3 inline-block rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold">
						Bắt đầu
					</span>
				</button>
			</div>

			<div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-white/60 p-4">
				<div className="flex items-center gap-2">
					<Zap className="h-5 w-5 text-amber-500" />
					<p className="text-sm font-semibold text-slate-800">Mẹo kiếm XP</p>
				</div>
				{isXpBoostActive(inventory) && (
					<p className="mt-1 text-[11px] font-medium text-amber-600">
						Đang bật nhân đôi XP — mọi hoạt động được ×2 XP.
					</p>
				)}
				<ul className="mt-2 space-y-1.5 text-xs text-slate-600">
					<li className="flex items-start gap-1.5">
						<BookOpenCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
						Đọc sách 1 phút: +10 XP, +1 coin (ghi nhận khi đóng trình đọc).
					</li>
					<li className="flex items-start gap-1.5">
						<Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
						Nhớ 5 thẻ: +1 phút tương đương.
					</li>
					<li className="flex items-start gap-1.5">
						<Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
						Đúng 3 câu trắc nghiệm: +1 phút tương đương.
					</li>
				</ul>
			</div>
		</div>
	);
}
