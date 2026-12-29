import { Loader2 } from "lucide-react";
import type { GameDeck } from "../../lib/extras";
import type { SrsGrade } from "../../lib/fsrs";
import type { ShopInventory } from "../../lib/shop";
import type { QuizQuestion, WordEntry } from "../../lib/wordBank";
import type { CefrLevel, SavedWord } from "../../types/models";
import { ChatsView } from "../chats/ChatsView";
import { BubblesSession } from "./BubblesSession";
import { ChallengeSession } from "./ChallengeSession";
import { DuellingSession } from "./DuellingSession";
import { FlashcardSession } from "./FlashcardSession";
import { ImposterSession } from "./ImposterSession";
import { MementoGame } from "./MementoGame";
import { PairfectSession } from "./PairfectSession";
import { QuizSession } from "./QuizSession";
import { RhythmWordsSession } from "./RhythmWordsSession";
import { SorterSession } from "./SorterSession";
import { SpinItSession } from "./SpinItSession";
import type { TrainingMode } from "./TrainingView";
import { WordCornSession } from "./WordCornSession";
import { WordcraftSession } from "./WordcraftSession";
import { WordRaceSession } from "./WordRaceSession";
import { WordSnakeSession } from "./WordSnakeSession";

export const QUIZ_LENGTH = 10;
export const DECK_KEY_BY_MODE: Record<string, string> = {
	imposter: "impostor",
	sorter: "sorter",
	bubbles: "bubbles",
	rhythm: "rhythm",
};
export const DECK_MODES = new Set<TrainingMode>(["imposter", "sorter", "bubbles", "rhythm"]);
export const BANK_MODES = new Set<TrainingMode>([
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
	pickItems: (
		deck: GameDeck | undefined,
		level: CefrLevel,
	) => Array<{
		word: string;
		pos?: string | null;
		translation: string;
	}>,
): WordEntry[] {
	const deckItems = pickItems(deck, level);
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

function SessionStatusCard({
	notice,
	loadingLabel,
	onBack,
}: {
	notice: string | null;
	loadingLabel: string;
	onBack: () => void;
}) {
	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<div className="rounded-3xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80">
				{notice ? (
					<p className="text-sm text-rose-600">{notice}</p>
				) : (
					<p className="flex items-center justify-center gap-2 text-sm text-slate-600">
						<Loader2 className="h-4 w-4 animate-spin text-brand" />
						{loadingLabel}
					</p>
				)}
				<button
					type="button"
					onClick={onBack}
					className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
				>
					Quay lại
				</button>
			</div>
		</div>
	);
}

interface TrainingSessionRouterProps {
	mode: Exclude<TrainingMode, "hub">;
	userLevel: CefrLevel;
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	dueWords: SavedWord[];
	quizQuestions: QuizQuestion[];
	bank: WordEntry[];
	gameDecks: Map<string, GameDeck>;
	pickDeckItems: (
		deck: GameDeck | undefined,
		level: CefrLevel,
	) => Array<{
		word: string;
		pos?: string | null;
		translation: string;
	}>;
	notice: string | null;
	inventory: ShopInventory;
	fsrsWeights?: readonly number[];
	onExit: () => void;
	onReviewWord: (word: SavedWord, grade: SrsGrade) => void;
	onConsumeHint: () => void;
	onFlashcardFinish: (rememberedCount: number) => void;
	onQuizFinish: (correct: number, total: number) => void;
	onRaceFinish: (score: number) => void;
	onMementoFinish: (moves: number) => void;
	onChatsFinish: (correct: number, total: number) => void;
	onQuizLikeFinish: (correct: number, total: number) => void;
	onPairfectFinish: (matched: number, total: number) => void;
	onChallengeFinish: (correct: number, total: number) => void;
	onDuelFinish: (result: { win: boolean; playerScore: number; botScore: number }) => void;
	onSnakeFinish: (score: number) => void;
}

export function TrainingSessionRouter({
	mode,
	userLevel,
	voiceLang,
	voiceUri,
	speechRate,
	dueWords,
	quizQuestions,
	bank,
	gameDecks,
	pickDeckItems,
	notice,
	inventory,
	fsrsWeights,
	onExit,
	onReviewWord,
	onConsumeHint,
	onFlashcardFinish,
	onQuizFinish,
	onRaceFinish,
	onMementoFinish,
	onChatsFinish,
	onQuizLikeFinish,
	onPairfectFinish,
	onChallengeFinish,
	onDuelFinish,
	onSnakeFinish,
}: TrainingSessionRouterProps) {
	if (DECK_MODES.has(mode) && !gameDecks.has(DECK_KEY_BY_MODE[mode] ?? mode)) {
		return (
			<SessionStatusCard
				notice={notice}
				loadingLabel="Đang chuẩn bị bộ thẻ game EWA..."
				onBack={onExit}
			/>
		);
	}

	if (BANK_MODES.has(mode) && bank.length < 8) {
		return (
			<SessionStatusCard
				notice={notice}
				loadingLabel="Đang chuẩn bị bộ từ vựng..."
				onBack={onExit}
			/>
		);
	}

	let content: React.ReactNode = null;

	switch (mode) {
		case "flashcard":
			content = (
				<FlashcardSession
					words={dueWords}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					fsrsWeights={fsrsWeights}
					onReview={onReviewWord}
					onFinish={onFlashcardFinish}
					onExit={onExit}
				/>
			);
			break;
		case "quiz":
			if (quizQuestions.length === 0) {
				return (
					<SessionStatusCard
						notice={notice}
						loadingLabel={`Đang chuẩn bị ${QUIZ_LENGTH} câu hỏi...`}
						onBack={onExit}
					/>
				);
			}
			content = (
				<QuizSession
					questions={quizQuestions}
					onFinish={onQuizFinish}
					onExit={onExit}
					hintTokens={inventory.hintTokens}
					onUseHint={onConsumeHint}
				/>
			);
			break;
		case "race":
			content = <WordRaceSession bank={bank} onFinish={onRaceFinish} onExit={onExit} />;
			break;
		case "memento":
			content = (
				<MementoGame
					onFinish={onMementoFinish}
					onExit={onExit}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
				/>
			);
			break;
		case "chats":
			content = (
				<ChatsView
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onChatsFinish}
					onExit={onExit}
				/>
			);
			break;
		case "duel":
			content = <DuellingSession bank={bank} onFinish={onDuelFinish} onExit={onExit} />;
			break;
		case "imposter": {
			const deck = gameDecks.get("impostor");
			if (!deck) return null;
			content = (
				<ImposterSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		}
		case "sorter": {
			const deck = gameDecks.get("sorter");
			if (!deck) return null;
			content = (
				<SorterSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		}
		case "bubbles": {
			const deck = gameDecks.get("bubbles");
			if (!deck) return null;
			content = (
				<BubblesSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		}
		case "rhythm": {
			const deck = gameDecks.get("rhythm");
			if (!deck) return null;
			content = (
				<RhythmWordsSession
					deck={deck}
					initialLevel={userLevel}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		}
		case "snake":
			content = (
				<WordSnakeSession
					bank={mergeDeckIntoBank(gameDecks.get("snake"), userLevel, bank, pickDeckItems)}
					onFinish={onSnakeFinish}
					onExit={onExit}
				/>
			);
			break;
		case "spin":
			content = (
				<SpinItSession
					bank={bank}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		case "corn":
			content = (
				<WordCornSession
					bank={mergeDeckIntoBank(gameDecks.get("pop-loud"), userLevel, bank, pickDeckItems)}
					onFinish={onQuizLikeFinish}
					onExit={onExit}
				/>
			);
			break;
		case "pairfect":
			content = <PairfectSession bank={bank} onFinish={onPairfectFinish} onExit={onExit} />;
			break;
		case "challenge":
			content = (
				<ChallengeSession
					bank={bank}
					voiceLang={voiceLang}
					voiceUri={voiceUri}
					speechRate={speechRate}
					onFinish={onChallengeFinish}
					onExit={onExit}
				/>
			);
			break;
		case "wordcraft":
			content = <WordcraftSession bank={bank} onFinish={onQuizLikeFinish} onExit={onExit} />;
			break;
	}

	return <div className="mx-auto max-w-2xl px-4 pt-5 pb-28">{content}</div>;
}
