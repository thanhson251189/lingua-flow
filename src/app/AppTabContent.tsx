import { lazy, Suspense } from "react";
import type { AppTab } from "../components/BottomNav";
import { ChunkErrorBoundary } from "../components/ChunkErrorBoundary";
import type { ProfileScreen } from "../features/profile/ProfileView";
import { CourseView } from "../features/training/CourseView";
import type { TrainingMode } from "../features/training/TrainingView";
import type { CourseIndex } from "../lib/courseCatalog";
import type { CourseProgress } from "../lib/courseProgress";
import type { SrsGrade } from "../lib/fsrs";
import type { TodayReviewBudget } from "../lib/fsrsPlan";
import type { ProfileIdentity } from "../lib/identity";
import type { ProfileSnapshot } from "../lib/profile";
import type { ReminderSettings } from "../lib/reminder";
import { isXpBoostActive, type ShopInventory, type ShopItem } from "../lib/shop";
import type { TutorFocusWord } from "../lib/tutorEvidence";
import type { UserStats } from "../lib/userStats";
import type {
	AppSettings,
	Book,
	CefrLevel,
	ReadingProgress,
	ReviewMode,
	SavedWord,
} from "../types/models";
import { ViewFallback } from "./BookOverlays";

const DictionaryLearningView = lazy(() =>
	import("../features/dictionary/DictionaryLearningView").then((m) => ({
		default: m.DictionaryLearningView,
	})),
);
const DictionaryView = lazy(() =>
	import("../features/dictionary/DictionaryView").then((m) => ({ default: m.DictionaryView })),
);
const LibraryView = lazy(() =>
	import("../features/library/LibraryView").then((m) => ({ default: m.LibraryView })),
);
const AchievementsView = lazy(() =>
	import("../features/profile/AchievementsView").then((m) => ({ default: m.AchievementsView })),
);
const ProfileView = lazy(() =>
	import("../features/profile/ProfileView").then((m) => ({ default: m.ProfileView })),
);
const RanksView = lazy(() =>
	import("../features/profile/RanksView").then((m) => ({ default: m.RanksView })),
);
const StatisticsView = lazy(() =>
	import("../features/profile/StatisticsView").then((m) => ({ default: m.StatisticsView })),
);
const SettingsView = lazy(() =>
	import("../features/settings/SettingsView").then((m) => ({ default: m.SettingsView })),
);
const ShopView = lazy(() =>
	import("../features/training/ShopView").then((m) => ({ default: m.ShopView })),
);
const TrainingView = lazy(() =>
	import("../features/training/TrainingView").then((m) => ({ default: m.TrainingView })),
);
const TutorView = lazy(() =>
	import("../features/tutor/TutorView").then((m) => ({ default: m.TutorView })),
);
const VocabularyView = lazy(() =>
	import("../features/vocabulary/VocabularyView").then((m) => ({ default: m.VocabularyView })),
);

interface AppTabContentProps {
	activeTab: AppTab;
	profileScreen: ProfileScreen | "hub";
	onProfileScreenChange: (screen: ProfileScreen | "hub") => void;
	trainingMode: TrainingMode;
	onTrainingModeChange: (mode: TrainingMode) => void;
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	userEmail: string | null;
	userLevel: CefrLevel;
	onLevelChange: (level: CefrLevel) => void;
	identity: ProfileIdentity;
	onIdentityChange: (next: ProfileIdentity) => void;
	reminder: ReminderSettings;
	onReminderChange: (next: ReminderSettings) => void;
	onSignedOut: (options?: { clearApiKey?: boolean }) => void;
	stats: UserStats;
	courseProgress: CourseProgress;
	inventory: ShopInventory;
	profileSnapshot: ProfileSnapshot;
	savedWords: SavedWord[];
	reviewBudget: TodayReviewBudget;
	tutorFocusWords: TutorFocusWord[];
	displayBooks: Book[];
	totalBooks: number;
	variantsByDisplayId: Map<string, Book[]>;
	catalogLoading: boolean;
	catalogError: string | null;
	onRetryCatalog: () => void;
	displayProgressMap: Record<string, ReadingProgress>;
	favoriteDisplayIds: ReadonlySet<string>;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onToggleMastered: (normalizedWord: string) => void;
	onAddWordsBatch: (words: SavedWord[]) => void;
	onReviewWord: (word: SavedWord, grade: SrsGrade, mode?: ReviewMode) => void;
	onReviewWordsBatch: (
		results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>,
	) => void;
	onConfirmTutorWord: (normalizedWord: string) => void;
	onRescheduleWords: (nextWords: SavedWord[], changedWords: SavedWord[]) => void;
	onSelectBook: (book: Book, options?: { autoPickProgressedVariant?: boolean }) => void;
	onAddBook: (book: Book) => void;
	onDeleteBook: (bookId: string) => void;
	onToggleFavorite: (bookId: string) => void;
	onIndexLoaded: (index: CourseIndex) => void;
	onCompleteCourseLesson: (lessonId: string, score: number) => string;
	onApplyActivity: (minutes: number) => void;
	onBuyItem: (item: ShopItem) => string;
	onConsumeHint: () => void;
	onGrant: (xp: number, coins: number) => void;
	onOpenSettings: () => void;
	onOpenChatsFromCourse: () => void;
}

export function AppTabContent({
	activeTab,
	profileScreen,
	onProfileScreenChange,
	trainingMode,
	onTrainingModeChange,
	settings,
	onUpdateSettings,
	userEmail,
	userLevel,
	onLevelChange,
	identity,
	onIdentityChange,
	reminder,
	onReminderChange,
	onSignedOut,
	stats,
	courseProgress,
	inventory,
	profileSnapshot,
	savedWords,
	reviewBudget,
	tutorFocusWords,
	displayBooks,
	totalBooks,
	variantsByDisplayId,
	catalogLoading,
	catalogError,
	onRetryCatalog,
	displayProgressMap,
	favoriteDisplayIds,
	onSaveWord,
	onRemoveWord,
	onToggleMastered,
	onAddWordsBatch,
	onReviewWord,
	onReviewWordsBatch,
	onConfirmTutorWord,
	onRescheduleWords,
	onSelectBook,
	onAddBook,
	onDeleteBook,
	onToggleFavorite,
	onIndexLoaded,
	onCompleteCourseLesson,
	onApplyActivity,
	onBuyItem,
	onConsumeHint,
	onGrant,
	onOpenSettings,
	onOpenChatsFromCourse,
}: AppTabContentProps) {
	const xpMultiplier = isXpBoostActive(inventory) ? 2 : 1;

	return (
		<>
			{activeTab === "course" && (
				<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
					<CourseView
						progress={courseProgress}
						userLevel={userLevel}
						settings={{
							voiceLang: settings.voiceLang,
							voiceUri: settings.voiceUri,
							speechRate: settings.speechRate,
						}}
						geminiApiKey={settings.geminiApiKey}
						savedWords={savedWords}
						onSaveWord={onSaveWord}
						onRemoveWord={onRemoveWord}
						onOpenSettings={onOpenSettings}
						onIndexLoaded={onIndexLoaded}
						onCompleteLesson={onCompleteCourseLesson}
						onReward={onApplyActivity}
						onOpenChats={onOpenChatsFromCourse}
					/>
				</div>
			)}
			<ChunkErrorBoundary key={`${activeTab}:${profileScreen}`}>
				<Suspense fallback={<ViewFallback />}>
					{activeTab === "library" && (
						<LibraryView
							books={displayBooks}
							totalBooks={totalBooks}
							variantsByDisplayId={variantsByDisplayId}
							catalogLoading={catalogLoading}
							catalogError={catalogError}
							onRetryCatalog={onRetryCatalog}
							progressMap={displayProgressMap}
							userLevel={userLevel}
							favorites={[...favoriteDisplayIds]}
							savedWords={savedWords}
							geminiApiKey={settings.geminiApiKey}
							onOpenBook={onSelectBook}
							onAddBook={onAddBook}
							onDeleteBook={onDeleteBook}
							onToggleFavorite={onToggleFavorite}
							onOpenSettings={onOpenSettings}
						/>
					)}
					{activeTab === "games" && (
						<TrainingView
							words={savedWords}
							userLevel={userLevel}
							voiceLang={settings.voiceLang}
							voiceUri={settings.voiceUri}
							speechRate={settings.speechRate}
							mode={trainingMode}
							onModeChange={onTrainingModeChange}
							onReviewWord={onReviewWord}
							onReward={onApplyActivity}
							inventory={inventory}
							onConsumeHint={onConsumeHint}
							onGrant={onGrant}
							dailyReviewLimit={settings.dailyReviewLimit ?? 0}
							reviewBudget={reviewBudget}
							fsrsWeights={settings.fsrsWeights}
						/>
					)}
					{activeTab === "tutor" && (
						<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
							<TutorView
								geminiApiKey={settings.geminiApiKey}
								level={userLevel}
								voiceLang={settings.voiceLang}
								voiceUri={settings.voiceUri}
								speechRate={settings.speechRate}
								xpMultiplier={xpMultiplier}
								onFinish={() => onApplyActivity(3)}
								onCompleteAiLesson={(lessonId) => onCompleteCourseLesson(lessonId, 100)}
								onOpenSettings={onOpenSettings}
								focusWords={tutorFocusWords}
								onConfirmWord={onConfirmTutorWord}
							/>
						</div>
					)}
					{activeTab === "profile" && (
						<>
							{profileScreen === "hub" && (
								<ProfileView
									stats={stats}
									name={identity.name || userEmail || "Khách"}
									emoji={identity.emoji}
									snapshot={profileSnapshot}
									onOpen={onProfileScreenChange}
								/>
							)}
							{profileScreen === "stats" && (
								<StatisticsView
									snapshot={profileSnapshot}
									savedWords={savedWords}
									dailyReviewLimit={settings.dailyReviewLimit ?? 0}
									onChangeDailyReviewLimit={(limit) =>
										onUpdateSettings({ dailyReviewLimit: limit })
									}
									onRescheduleWords={onRescheduleWords}
									onBack={() => onProfileScreenChange("hub")}
								/>
							)}
							{profileScreen === "achievements" && (
								<AchievementsView
									snapshot={profileSnapshot}
									onBack={() => onProfileScreenChange("hub")}
								/>
							)}
							{profileScreen === "ranks" && (
								<RanksView stats={stats} onBack={() => onProfileScreenChange("hub")} />
							)}
							{profileScreen === "dictionary" && (
								<DictionaryView
									savedWords={savedWords}
									onSaveWord={onSaveWord}
									onRemoveWord={onRemoveWord}
									onBack={() => onProfileScreenChange("hub")}
								/>
							)}
							{profileScreen === "dictionaryLearning" && (
								<DictionaryLearningView
									savedWords={savedWords}
									voiceLang={settings.voiceLang}
									voiceUri={settings.voiceUri}
									speechRate={settings.speechRate}
									xpMultiplier={xpMultiplier}
									onAddWords={onAddWordsBatch}
									onReward={onApplyActivity}
									onBack={() => onProfileScreenChange("hub")}
								/>
							)}
							{profileScreen === "vocabulary" && (
								<div>
									<div className="mx-auto max-w-2xl px-4 pt-4">
										<button
											type="button"
											onClick={() => onProfileScreenChange("hub")}
											className="text-xs font-medium text-slate-500 hover:text-slate-700"
										>
											← Hồ sơ
										</button>
									</div>
									<VocabularyView
										words={savedWords}
										voiceLang={settings.voiceLang}
										voiceUri={settings.voiceUri}
										speechRate={settings.speechRate}
										xpMultiplier={xpMultiplier}
										dailyReviewLimit={settings.dailyReviewLimit ?? 0}
										reviewBudget={reviewBudget}
										onOpenLoadRelief={() => onProfileScreenChange("stats")}
										onToggleMastered={onToggleMastered}
										onDeleteWord={onRemoveWord}
										onAddWords={onAddWordsBatch}
										onReviewBatch={onReviewWordsBatch}
										onReward={onApplyActivity}
									/>
								</div>
							)}
							{profileScreen === "settings" && (
								<div>
									<div className="mx-auto max-w-2xl px-4 pt-4">
										<button
											type="button"
											onClick={() => onProfileScreenChange("hub")}
											className="text-xs font-medium text-slate-500 hover:text-slate-700"
										>
											← Hồ sơ
										</button>
									</div>
									<SettingsView
										settings={settings}
										userEmail={userEmail}
										onUpdateSettings={onUpdateSettings}
										level={userLevel}
										onLevelChange={onLevelChange}
										identity={identity}
										onIdentityChange={onIdentityChange}
										reminder={reminder}
										onReminderChange={onReminderChange}
										onSignedOut={onSignedOut}
									/>
								</div>
							)}
							{profileScreen === "shop" && (
								<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
									<ShopView
										stats={stats}
										inventory={inventory}
										onBuy={onBuyItem}
										onExit={() => onProfileScreenChange("hub")}
									/>
								</div>
							)}
						</>
					)}
				</Suspense>
			</ChunkErrorBoundary>
		</>
	);
}
