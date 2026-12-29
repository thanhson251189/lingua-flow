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
import { GamesHub, type HubGameId } from "./GamesHub";
import {
	BANK_MODES,
	DECK_MODES,
	QUIZ_LENGTH,
	TrainingSessionRouter,
} from "./TrainingSessionRouter";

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
			if (!question) break;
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
			const key = kind === "imposter" ? "impostor" : kind;
			if (!loaded.has(key)) {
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

	function finishScored(minutes: number, message: string, clearQuiz = false) {
		onReward(minutes);
		if (clearQuiz) setQuizQuestions([]);
		onModeChange("hub");
		setNotice(`${message} · +${xpForMinutes(minutes)} XP`);
	}

	function handleFlashcardFinish(rememberedCount: number) {
		if (rememberedCount <= 0) {
			onModeChange("hub");
			setNotice("Phiên ôn chưa có từ nào được ghi nhận — không cộng XP.");
			return;
		}
		finishScored(
			Math.max(1, Math.round(rememberedCount / 5)),
			`Ôn thẻ xong: nhớ ${rememberedCount} từ`,
		);
	}

	function handleQuizFinish(correct: number, total: number) {
		if (correct <= 0) {
			setQuizQuestions([]);
			onModeChange("hub");
			setNotice("Trắc nghiệm: chưa đúng câu nào — chưa cộng XP, thử lại nhé.");
			return;
		}
		finishScored(
			Math.max(1, Math.round(correct / 3)),
			`Trắc nghiệm: đúng ${correct}/${total}`,
			true,
		);
	}

	function handleRaceFinish(score: number) {
		if (score <= 0) {
			onModeChange("hub");
			setNotice("Word Race: chưa ghi điểm — thử lại nhé.");
			return;
		}
		finishScored(Math.max(1, Math.round(score / 5)), `Word Race: ${score} điểm`);
	}

	function handleMementoFinish(moves: number) {
		finishScored(
			Math.max(1, Math.round(8 / Math.max(1, moves))),
			`Memento: ghép xong sau ${moves} lượt`,
		);
	}

	function handleChatsFinish(correct: number, total: number) {
		if (correct <= 0) {
			onModeChange("hub");
			setNotice("Hội thoại: chưa có lượt nào đúng — thử lại nhé.");
			return;
		}
		incrementChatsCompleted();
		finishScored(
			Math.max(1, Math.round((correct / Math.max(1, total)) * 3)),
			`Hội thoại: đúng ${correct}/${total} lượt`,
		);
	}

	function handleQuizLikeFinish(correct: number, total: number) {
		if (correct <= 0) {
			onModeChange("hub");
			setNotice("Chưa đúng câu nào — thử lại nhé.");
			return;
		}
		finishScored(
			Math.max(1, Math.round((correct / Math.max(1, total)) * 3)),
			`Đúng ${correct}/${total}`,
		);
	}

	function handlePairfectFinish(matched: number, total: number) {
		if (matched <= 0) {
			onModeChange("hub");
			setNotice("Chưa ghép được cặp nào — thử lại nhé.");
			return;
		}
		finishScored(
			Math.max(1, Math.round((matched / Math.max(1, total)) * 3)),
			`Pairfect: ${matched}/${total} cặp`,
		);
	}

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
		const label =
			result.playerScore > result.botScore
				? `Đấu thắng ${result.playerScore}-${result.botScore}`
				: result.playerScore === result.botScore
					? `Hoà ${result.playerScore}-${result.botScore}`
					: `Đấu thua ${result.playerScore}-${result.botScore}`;
		finishScored(minutes, label);
	}

	function handleSnakeFinish(score: number) {
		if (score <= 0) {
			onModeChange("hub");
			setNotice("Rắn từ: chưa ghi điểm — thử lại nhé.");
			return;
		}
		finishScored(Math.max(1, Math.round(score / 10)), `Rắn từ: ${score} điểm`);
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
		if (!BANK_MODES.has(mode) || bank.length >= 8) return;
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

	if (mode !== "hub") {
		return (
			<TrainingSessionRouter
				mode={mode}
				userLevel={userLevel}
				voiceLang={voiceLang}
				voiceUri={voiceUri}
				speechRate={speechRate}
				dueWords={dueWords}
				quizQuestions={quizQuestions}
				bank={bank}
				gameDecks={gameDecks}
				pickDeckItems={(deck, level) => pickGameDeckItems(deck, level, { minCount: 60 })}
				notice={notice}
				inventory={inventory}
				fsrsWeights={fsrsWeights}
				onExit={() => onModeChange("hub")}
				onReviewWord={onReviewWord}
				onConsumeHint={onConsumeHint}
				onFlashcardFinish={handleFlashcardFinish}
				onQuizFinish={handleQuizFinish}
				onRaceFinish={handleRaceFinish}
				onMementoFinish={handleMementoFinish}
				onChatsFinish={handleChatsFinish}
				onQuizLikeFinish={handleQuizLikeFinish}
				onPairfectFinish={handlePairfectFinish}
				onChallengeFinish={handleChallengeFinish}
				onDuelFinish={handleDuelFinish}
				onSnakeFinish={handleSnakeFinish}
			/>
		);
	}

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
			mementoSolved={countCompletedMementoLevels()}
			mementoTotal={mementoTotal}
			challengeClaimed={claimedToday(10)}
			dueWords={hubDueWords}
			notice={notice}
			starting={starting}
			onPlay={handleHubPlay}
		/>
	);
}
