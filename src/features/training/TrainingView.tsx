import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { challengeReward, claimedToday, saveChallengeScore } from "../../lib/challenge";
import {
	countCompletedMementoLevels,
	type GameDeck,
	incrementChatsCompleted,
	loadGameDecks,
	loadMementoLevels,
	pickGameDeckItems,
} from "../../lib/extras";
import { countDueWords, type SrsGrade, selectDueWords } from "../../lib/fsrs";
import { computeTodayReviewBudget, type TodayReviewBudget } from "../../lib/fsrsPlan";
import { isXpBoostActive, type ShopInventory } from "../../lib/shop";
import {
	buildQuizQuestion,
	loadWordBank,
	type QuizQuestion,
	type WordEntry,
} from "../../lib/wordBank";
import type { CefrLevel, SavedWord } from "../../types/models";
import { ChatsView } from "../chats/ChatsView";
import { BubblesSession } from "./BubblesSession";
import { ChallengeSession } from "./ChallengeSession";
import { DuellingSession } from "./DuellingSession";
import { FlashcardSession } from "./FlashcardSession";
import { GamesHub, type HubGameId } from "./GamesHub";
import { ImposterSession } from "./ImposterSession";
import { MementoGame } from "./MementoGame";
import { PairfectSession } from "./PairfectSession";
import { QuizSession } from "./QuizSession";
import { RhythmWordsSession } from "./RhythmWordsSession";
import { SorterSession } from "./SorterSession";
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
	| "imposter"
	| "sorter"
	| "bubbles"
	| "rhythm"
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
	userLevel?: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	mode: TrainingMode;
	onModeChange: (mode: TrainingMode) => void;
	onReviewWord: (word: SavedWord, grade: SrsGrade) => void;
	onReward: (minutes: number) => void;
	inventory: ShopInventory;
	onConsumeHint: () => void;
	/** Cộng XP/coin trực tiếp (thách đấu thưởng cố định, không theo phút). */
	onGrant: (xp: number, coins: number) => void;
	dailyReviewLimit?: number;
	reviewBudget?: TodayReviewBudget;
	fsrsWeights?: readonly number[];
}

const QUIZ_LENGTH = 10;
const DECK_KEY_BY_MODE: Record<string, string> = {
	imposter: "impostor",
	sorter: "sorter",
	bubbles: "bubbles",
	rhythm: "rhythm",
};
const DECK_MODES = new Set<TrainingMode>(["imposter", "sorter", "bubbles", "rhythm"]);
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

function mergeDeckIntoBank(
	deck: GameDeck | undefined,
	level: CefrLevel,
	bank: WordEntry[],
): WordEntry[] {
	const deckItems = pickGameDeckItems(deck, level, { minCount: 60 });
	if (deckItems.length === 0) return bank;
	const seen = new Set<string>();
	const merged: WordEntry[] = [];
	for (const entry of deckItems) {
		const key = entry.word.trim().toLowerCase();
		if (!key || seen.has(key)) continue;
		seen.add(key);
		merged.push({
			word: entry.word,
			pos: entry.pos ?? "",
			translation: entry.translation,
			ipa: "",
		});
	}
	for (const entry of bank) {
		const key = entry.word.trim().toLowerCase();
		if (!key || seen.has(key)) continue;
		seen.add(key);
		merged.push(entry);
	}
	return merged;
}

export function TrainingView({
	words,
	userLevel = "A1",
	voiceLang,
	voiceUri,
	speechRate,
	mode,
	onModeChange,
	onReviewWord,
	onReward,
	inventory,
	onConsumeHint,
	onGrant,
	dailyReviewLimit = 0,
	reviewBudget: providedReviewBudget,
	fsrsWeights,
}: TrainingViewProps) {
	const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
	const [bank, setBank] = useState<WordEntry[]>([]);
	const [gameDecks, setGameDecks] = useState<Map<string, GameDeck>>(() => new Map());
	const [notice, setNotice] = useState<string | null>(null);
	const [starting, setStarting] = useState(false);
	const [mementoTotal, setMementoTotal] = useState(0);
	const prevModeRef = useRef<TrainingMode>(mode);

	const reviewBudget = useMemo(
		() => providedReviewBudget ?? computeTodayReviewBudget(words, [], dailyReviewLimit),
		[providedReviewBudget, words, dailyReviewLimit],
	);
	const flashcardCap =
		reviewBudget.remainingBudget !== null ? Math.min(20, reviewBudget.remainingBudget) : 20;
	const dueWords = selectDueWords(words, flashcardCap);
	const totalDueWords = countDueWords(words);
	const hubDueWords =
		reviewBudget.remainingBudget !== null ? reviewBudget.effectiveDueToday : totalDueWords;
	const xpForMinutes = (minutes: number) => minutes * 10 * (isXpBoostActive(inventory) ? 2 : 1);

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

	async function startDeckGame(kind: "imposter" | "sorter" | "bubbles" | "rhythm") {
		setNotice(null);
		setStarting(true);
		try {
			const loaded = gameDecks.size > 0 ? gameDecks : await loadGameDecks();
			if (!loaded.has(DECK_KEY_BY_MODE[kind] ?? kind)) {
				setNotice("Chưa tải được bộ từ game EWA. Kiểm tra kết nối mạng rồi thử lại.");
				return;
			}
			setGameDecks(loaded);
			onModeChange(kind);
		} finally {
			setStarting(false);
		}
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
			if ((kind === "corn" || kind === "snake") && gameDecks.size === 0) {
				void loadGameDecks()
					.then((decks) => {
						if (decks.size > 0) setGameDecks(decks);
					})
					.catch((error: unknown) => console.warn("Không tải được bộ thẻ game:", error));
			}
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

	function handleChatsFinish(correct: number, total: number) {
		if (correct <= 0) {
			onModeChange("hub");
			setNotice("Hội thoại: chưa có lượt nào đúng — thử lại nhé.");
			return;
		}
		const minutes = Math.max(1, Math.round((correct / Math.max(1, total)) * 3));
		incrementChatsCompleted();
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
		if (DECK_MODES.has(mode) && gameDecks.size === 0) {
			let cancelled = false;
			setStarting(true);
			setNotice(null);
			void loadGameDecks()
				.then((loaded) => {
					if (cancelled) return;
					if (loaded.size === 0) {
						setNotice("Chưa tải được bộ từ game EWA. Kiểm tra kết nối mạng rồi thử lại.");
						return;
					}
					setGameDecks(loaded);
				})
				.finally(() => {
					if (!cancelled) setStarting(false);
				});
			return () => {
				cancelled = true;
			};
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

	useEffect(() => {
		let cancelled = false;
		void loadMementoLevels()
			.then((levels) => {
				if (!cancelled) setMementoTotal(levels.length);
			})
			.catch((error: unknown) => console.warn("Không tải được số màn Memento:", error));
		return () => {
			cancelled = true;
		};
	}, []);

	if (DECK_MODES.has(mode) && !gameDecks.has(DECK_KEY_BY_MODE[mode] ?? mode)) {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
					{notice ? (
						<p className="text-sm text-rose-600">{notice}</p>
					) : (
						<p className="flex items-center justify-center gap-2 text-sm text-slate-600">
							<Loader2 className="h-4 w-4 animate-spin text-brand" />
							Đang chuẩn bị bộ thẻ game EWA...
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
					fsrsWeights={fsrsWeights}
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

	if (mode === "imposter") {
		const deck = gameDecks.get("impostor");
		if (!deck) return null;
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<ImposterSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "sorter") {
		const deck = gameDecks.get("sorter");
		if (!deck) return null;
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<SorterSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "bubbles") {
		const deck = gameDecks.get("bubbles");
		if (!deck) return null;
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<BubblesSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "rhythm") {
		const deck = gameDecks.get("rhythm");
		if (!deck) return null;
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<RhythmWordsSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={handleQuizLikeFinish}
					onExit={() => onModeChange("hub")}
				/>
			</div>
		);
	}

	if (mode === "snake") {
		return (
			<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
				<WordSnakeSession
					bank={mergeDeckIntoBank(gameDecks.get("snake"), userLevel, bank)}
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
					bank={mergeDeckIntoBank(gameDecks.get("pop-loud"), userLevel, bank)}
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

	const mementoSolved = countCompletedMementoLevels();

	function handleHubPlay(id: HubGameId) {
		if (id === "quiz") {
			void startQuiz();
			return;
		}
		if (id === "flashcard") {
			if (dueWords.length === 0) {
				setNotice(
					dailyReviewLimit > 0 && reviewBudget.remainingBudget === 0
						? `Bạn đã hoàn thành mục tiêu Ngày nhẹ hôm nay (${reviewBudget.reviewedToday}/${dailyReviewLimit} từ).`
						: "Chưa có từ nào đến hạn ôn. Hãy lưu thêm từ khi đọc sách.",
				);
				return;
			}
			onModeChange("flashcard");
			return;
		}
		if (id === "memento" || id === "chats") {
			onModeChange(id);
			return;
		}
		if (id === "imposter" || id === "sorter" || id === "bubbles" || id === "rhythm") {
			void startDeckGame(id);
			return;
		}
		const modeByGame: Record<
			Exclude<
				HubGameId,
				"quiz" | "flashcard" | "memento" | "chats" | "imposter" | "sorter" | "bubbles" | "rhythm"
			>,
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
			mementoTotal={mementoTotal}
			challengeClaimed={claimedToday(10)}
			dueWords={hubDueWords}
			notice={notice}
			starting={starting}
			onPlay={handleHubPlay}
		/>
	);
}
