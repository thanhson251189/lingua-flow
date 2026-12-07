import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { challengeReward, claimedToday, saveChallengeScore } from "../../lib/challenge";
import { isXpBoostActive, type ShopInventory, type ShopItem } from "../../lib/shop";
import { selectDueWords } from "../../lib/spacedRepetition";
import type { UserStats } from "../../lib/userStats";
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
import { GamesHub, type HubGameId } from "./GamesHub";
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
	/** Cộng XP/coin trực tiếp (thách đấu thưởng cố định, không theo phút). */
	onGrant: (xp: number, coins: number) => void;
}

const QUIZ_LENGTH = 10;
const BANK_MODES = new Set<TrainingMode>([
	"race",
	"duel",
	"snake",
	"spin",
	"corn",
	"pairfect",
	"challenge",
	"wordcraft",
]);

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
	onGrant,
}: TrainingViewProps) {
	const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
	const [bank, setBank] = useState<WordEntry[]>([]);
	const [notice, setNotice] = useState<string | null>(null);
	const [starting, setStarting] = useState(false);
	const prevModeRef = useRef<TrainingMode>(mode);

	const dueWords = selectDueWords(words);
	const xpForMinutes = (minutes: number) =>
		minutes * 10 * (isXpBoostActive(inventory) ? 2 : 1);

	async function startQuiz() {
		setNotice(null);
		setStarting(true);
		const loaded = bank.length > 0 ? bank : await loadWordBank();
		setBank(loaded);
		setStarting(false);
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
		setStarting(true);
		try {
			const loaded = bank.length > 0 ? bank : await loadWordBank();
			if (loaded.length < 8) {
				setNotice("Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.");
				return;
			}
			setBank(loaded);
			onModeChange(kind);
		} finally {
			setStarting(false);
		}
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
		setNotice(`Ôn thẻ xong: nhớ ${rememberedCount} từ · +${xpForMinutes(minutes)} XP`);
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
		setNotice(`Trắc nghiệm: đúng ${correct}/${total} · +${xpForMinutes(minutes)} XP`);
	}

	function handleRaceFinish(score: number) {
		if (score <= 0) {
			onModeChange("hub");
			setNotice("Word Race: chưa ghi điểm — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round(score / 5));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Word Race: ${score} điểm · +${xpForMinutes(minutes)} XP`);
	}

	function handleMementoFinish(moves: number) {
		const minutes = Math.max(1, Math.round(8 / Math.max(1, moves)));
		onReward(minutes);
		onModeChange("hub");
		setNotice(`Memento: ghép xong sau ${moves} lượt · +${xpForMinutes(minutes)} XP`);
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
		setNotice(`Hội thoại: đúng ${correct}/${total} lượt · +${xpForMinutes(minutes)} XP`);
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
		setNotice(`Đúng ${correct}/${total} · +${xpForMinutes(minutes)} XP`);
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
		setNotice(`Pairfect: ${matched}/${total} cặp · +${xpForMinutes(minutes)} XP`);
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
				? `Đấu thắng ${result.playerScore}-${result.botScore} · +${xpForMinutes(minutes)} XP`
				: result.playerScore === result.botScore
					? `Hoà ${result.playerScore}-${result.botScore} · +${xpForMinutes(minutes)} XP`
					: `Đấu thua ${result.playerScore}-${result.botScore} · +${xpForMinutes(minutes)} XP, thử lại nhé!`,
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
		setNotice(`Rắn từ: ${score} điểm · +${xpForMinutes(minutes)} XP`);
	}

	// Chỉ chặn khi MỚI bước vào chế độ flashcard mà không có từ đến hạn (không đá ra lúc vừa ôn
	// xong thẻ cuối cùng khi dueWords giảm về 0 để người học vẫn thấy màn nhận thưởng).
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ kiểm tra đúng lúc chuyển sang mode flashcard
	useEffect(() => {
		const enteringFlashcard = mode === "flashcard" && prevModeRef.current !== "flashcard";
		prevModeRef.current = mode;
		if (enteringFlashcard && dueWords.length === 0) {
			setNotice("Chưa có từ nào đến hạn ôn. Hãy lưu thêm từ khi đọc sách.");
			onModeChange("hub");
		}
	}, [mode]);

	// Khi người dùng đổi tab rồi quay lại một game đang mở, TrainingView remount nên bank bị rỗng:
	// tự nạp lại bộ từ (đã cache RAM trong wordBank.ts) để 8 game không bị kẹt/trống.
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ cần nạp lại khi đổi mode hoặc bank rỗng
	useEffect(() => {
		if (mode === "quiz" && quizQuestions.length === 0) {
			void startQuiz();
			return;
		}
		if (!BANK_MODES.has(mode) || bank.length >= 8) {
			return;
		}
		let cancelled = false;
		setStarting(true);
		setNotice(null);
		void loadWordBank()
			.then((loaded) => {
				if (cancelled) return;
				if (loaded.length < 8) {
					setNotice("Chưa tải được bộ từ vựng. Kiểm tra kết nối mạng rồi thử lại.");
					return;
				}
				setBank(loaded);
			})
			.finally(() => {
				if (!cancelled) setStarting(false);
			});
		return () => {
			cancelled = true;
		};
	}, [mode, bank.length]);

	if (BANK_MODES.has(mode) && bank.length < 8) {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
					{notice ? (
						<p className="text-sm text-rose-600">{notice}</p>
					) : (
						<p className="flex items-center justify-center gap-2 text-sm text-slate-600">
							<Loader2 className="h-4 w-4 animate-spin text-brand" />
							Đang chuẩn bị bộ từ vựng...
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
			</div>
		);
	}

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

	const mementoSolved = (() => {
		try {
			const raw = localStorage.getItem("linguaflow.memento.v1");
			return raw ? Object.keys(JSON.parse(raw) as Record<string, unknown>).length : 0;
		} catch {
			return 0;
		}
	})();

	function handleHubPlay(id: HubGameId) {
		if (id === "quiz") {
			void startQuiz();
			return;
		}
		if (id === "flashcard") {
			if (dueWords.length === 0) {
				setNotice("Chưa có từ nào đến hạn ôn. Hãy lưu thêm từ khi đọc sách.");
				return;
			}
			onModeChange("flashcard");
			return;
		}
		if (id === "memento" || id === "chats") {
			onModeChange(id);
			return;
		}
		const modeByGame: Record<
			Exclude<HubGameId, "quiz" | "flashcard" | "memento" | "chats">,
			Parameters<typeof startGame>[0]
		> = {
			challenge: "challenge",
			duel: "duel",
			wordcraft: "wordcraft",
			"word-race": "race",
			snake: "snake",
			spin: "spin",
			corn: "corn",
			pairfect: "pairfect",
		};
		void startGame(modeByGame[id]);
	}

	return (
		<GamesHub
			mementoSolved={mementoSolved}
			challengeClaimed={claimedToday(10)}
			dueWords={dueWords.length}
			notice={notice}
			starting={starting}
			onPlay={handleHubPlay}
		/>
	);
}
