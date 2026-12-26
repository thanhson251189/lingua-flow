import { App as CapacitorApp } from "@capacitor/app";
import { Loader2 } from "lucide-react";
import {
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { type AppTab, BottomNav } from "./components/BottomNav";
import { ChunkErrorBoundary } from "./components/ChunkErrorBoundary";
import { MobileHeader } from "./components/MobileHeader";
import {
	hasCompletedOnboarding,
	loadOnboarding,
	type OnboardingChoice,
	OnboardingModal,
	saveOnboarding,
} from "./components/OnboardingModal";
import { RatingPrompt } from "./components/RatingPrompt";
import { ReminderBanner } from "./components/ReminderBanner";
import { Sidebar } from "./components/Sidebar";
import { TopStats } from "./components/TopStats";
import { UpdateBanner } from "./components/UpdateBanner";
import type { ProfileScreen } from "./features/profile/ProfileView";
import { CourseView } from "./features/training/CourseView";
import type { TrainingMode } from "./features/training/TrainingView";
import { dispatchBackAction } from "./lib/backStack";
import { countCompletedMementoLevels, loadChatsCompleted } from "./lib/extras";
import { DEFAULT_IDENTITY, loadIdentity, type ProfileIdentity, saveIdentity } from "./lib/identity";
import { cancelNativeReminder, syncNativeReminder } from "./lib/nativeReminder";
import { isNativePlatform } from "./lib/platform";
import { buildProfileSnapshot, type ProfileSnapshot } from "./lib/profile";
import {
	DEFAULT_REMINDER,
	loadReminder,
	type ReminderSettings,
	saveReminder,
} from "./lib/reminder";
import { loadReviewLogs, saveReviewLogs } from "./lib/reviewLogs";
import { isXpBoostActive } from "./lib/shop";
import {
	clearAllLocalUserData,
	getLastStorageQuotaExceededAt,
	loadPendingChapterSyncs,
	loadSettings,
	STORAGE_QUOTA_EVENT,
	SYNCED_STORAGE_KEYS,
	savePendingChapterSyncs,
	saveSettings,
} from "./lib/storage";
import type { SyncLocalStoreAdapter, SyncStatePatch } from "./lib/syncEngine";
import { useAccountSync, useAuthSession } from "./lib/useAccountSync";
import { useBookSession } from "./lib/useBookSession";
import { useLearningProgressState } from "./lib/useLearningProgressState";
import { useLibraryState } from "./lib/useLibraryState";
import { useVocabularyState } from "./lib/useVocabularyState";
import { computeWordCoverage } from "./lib/wordCoverage";
import type { AppSettings, Book, CefrLevel } from "./types/models";

const DictionaryLearningView = lazy(() =>
	import("./features/dictionary/DictionaryLearningView").then((m) => ({
		default: m.DictionaryLearningView,
	})),
);
const DictionaryView = lazy(() =>
	import("./features/dictionary/DictionaryView").then((m) => ({ default: m.DictionaryView })),
);
const BookDetailView = lazy(() =>
	import("./features/library/BookDetailView").then((m) => ({ default: m.BookDetailView })),
);
const LibraryView = lazy(() =>
	import("./features/library/LibraryView").then((m) => ({ default: m.LibraryView })),
);
const AchievementsView = lazy(() =>
	import("./features/profile/AchievementsView").then((m) => ({ default: m.AchievementsView })),
);
const ProfileView = lazy(() =>
	import("./features/profile/ProfileView").then((m) => ({ default: m.ProfileView })),
);
const RanksView = lazy(() =>
	import("./features/profile/RanksView").then((m) => ({ default: m.RanksView })),
);
const StatisticsView = lazy(() =>
	import("./features/profile/StatisticsView").then((m) => ({ default: m.StatisticsView })),
);
const ReaderView = lazy(() =>
	import("./features/reader/ReaderView").then((m) => ({ default: m.ReaderView })),
);
const SettingsView = lazy(() =>
	import("./features/settings/SettingsView").then((m) => ({ default: m.SettingsView })),
);
const ShopView = lazy(() =>
	import("./features/training/ShopView").then((m) => ({ default: m.ShopView })),
);
const TrainingView = lazy(() =>
	import("./features/training/TrainingView").then((m) => ({ default: m.TrainingView })),
);
const TutorView = lazy(() =>
	import("./features/tutor/TutorView").then((m) => ({ default: m.TutorView })),
);
const VocabularyView = lazy(() =>
	import("./features/vocabulary/VocabularyView").then((m) => ({ default: m.VocabularyView })),
);

function ViewFallback() {
	return (
		<div className="flex min-h-[40vh] items-center justify-center p-6">
			<Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Đang tải màn hình" />
		</div>
	);
}

/** Hướng chuyển màn hình: mở sâu, quay lại, hoặc đổi tab. */
type NavDirection = "forward" | "back" | "fade";

interface ViewTransitionHandle {
	finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
	startViewTransition?: (update: () => void) => ViewTransitionHandle;
};

let activeViewTransition: ViewTransitionHandle | null = null;

/**
 * Chuyển màn hình kiểu EWA: mở sách/trình đọc thì trượt sang trái, quay lại thì trượt
 * về phải, đổi tab thì mờ dần. Máy không hỗ trợ View Transitions hoặc người dùng bật
 * "giảm chuyển động" thì đổi ngay như trước — không ảnh hưởng dữ liệu hay thao tác.
 */
function navigateWithTransition(direction: NavDirection, update: () => void) {
	const doc = document as DocumentWithViewTransition;
	const canAnimate =
		typeof doc.startViewTransition === "function" &&
		!window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
		!document.hidden &&
		activeViewTransition === null;
	if (!canAnimate) {
		update();
		return;
	}

	const root = document.documentElement;
	root.dataset.nav = direction;
	const transition = doc.startViewTransition?.(() => {
		flushSync(update);
	});
	if (!transition) {
		delete root.dataset.nav;
		update();
		return;
	}
	activeViewTransition = transition;
	transition.finished
		.catch(() => {})
		.finally(() => {
			activeViewTransition = null;
			delete root.dataset.nav;
		});
}

export function App() {
	const [activeTab, setActiveTab] = useState<AppTab>("course");
	/** Chế độ đang mở trong tab Luyện tập, để nút Back Android không thoát app giữa phiên. */
	const [trainingMode, setTrainingMode] = useState<TrainingMode>("hub");
	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
	const [onboarding, setOnboarding] = useState<OnboardingChoice | null>(() => loadOnboarding());
	const [showOnboarding, setShowOnboarding] = useState(() => !hasCompletedOnboarding());
	const [storageQuotaAt, setStorageQuotaAt] = useState(() => getLastStorageQuotaExceededAt());
	const [profileScreen, setProfileScreen] = useState<ProfileScreen | "hub">("hub");
	const [identity, setIdentity] = useState<ProfileIdentity>(() => loadIdentity());
	const [reminder, setReminder] = useState<ReminderSettings>(() => loadReminder());

	const settingsRef = useRef(settings);
	settingsRef.current = settings;
	/** Xử lý nút Back của Android bằng giá trị mới nhất. */
	const backHandlerRef = useRef<() => void>(() => {});

	const session = useAuthSession();
	const { userEmail } = session;

	const {
		stats,
		courseProgress,
		inventory,
		courseIndex,
		getSyncSlice: getProgressSyncSlice,
		applySyncPatch: applyProgressSyncPatch,
		reloadFromStorage: reloadProgressFromStorage,
		resetState: resetProgressState,
		handleIndexLoaded,
		applyActivity,
		handleCompleteCourseLesson,
		handleBuyItem,
		handleConsumeHint,
		handleGrant,
		applyDailyGoal,
	} = useLearningProgressState({
		session,
		initialDailyGoalMinutes: onboarding?.dailyGoalMinutes,
	});

	const {
		activeBook,
		detailBook,
		openBookInDiscussion,
		loadingDetailChapters,
		readerAutoPlay,
		loadingBook,
		bookLoadError,
		handleBookMigrated,
		handleChapterUpdatedInView,
		openBookDetail,
		startReading,
		backFromDetail,
		backFromReader,
		discussActiveBook,
		closeBooks,
	} = useBookSession({
		navigate: navigateWithTransition,
		onRecordReadingMinutes: applyActivity,
	});

	const {
		savedWords,
		wordStates,
		reviewUndo,
		setReviewUndo,
		tutorFocusWords,
		reviewBudget,
		getSyncSlice: getVocabSyncSlice,
		applySyncPatch: applyVocabSyncPatch,
		reloadFromStorage: reloadVocabularyFromStorage,
		resetState: resetVocabularyState,
		handleSaveWord,
		handleWordStatesChange,
		handleRemoveWord,
		handleToggleMastered,
		handleAddWordsBatch,
		handleReviewWord,
		handleUndoLastReview,
		handleConfirmTutorWord,
		handleReviewWordsBatch,
		handleRescheduleWords,
	} = useVocabularyState({
		session,
		fsrsWeights: settings.fsrsWeights,
		dailyReviewLimit: settings.dailyReviewLimit ?? 0,
	});

	const {
		catalogLoading,
		catalogError,
		retryCatalog,
		allBooks,
		displayBooks,
		displayBookByAnyId,
		variantsByDisplayId,
		favoriteDisplayIds,
		displayProgressMap,
		progressMap,
		getVariantsForBook,
		pickBestProgressedVariant,
		getSyncSlice: getLibrarySyncSlice,
		applySyncPatch: applyLibrarySyncPatch,
		reloadFromStorage: reloadLibraryFromStorage,
		resetState: resetLibraryState,
		handleSaveProgress,
		handleUpdateBookChapter,
		handleAddBook,
		handleDeleteBook,
		handleToggleFavorite,
	} = useLibraryState({
		session,
		onBookMigrated: handleBookMigrated,
		onChapterUpdatedInView: handleChapterUpdatedInView,
	});

	useEffect(() => {
		const reload = () => {
			reloadProgressFromStorage();
			reloadLibraryFromStorage();
			reloadVocabularyFromStorage();

			const nextSettings = loadSettings();
			settingsRef.current = nextSettings;
			setSettings(nextSettings);

			setIdentity(loadIdentity());
		};
		const onStorage = (event: StorageEvent) => {
			if (!event.key || SYNCED_STORAGE_KEYS.has(event.key)) {
				reload();
			}
		};
		const onVisible = () => {
			if (document.visibilityState === "visible") {
				reload();
			}
		};
		window.addEventListener("storage", onStorage);
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			window.removeEventListener("storage", onStorage);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [reloadLibraryFromStorage, reloadProgressFromStorage, reloadVocabularyFromStorage]);

	useEffect(() => {
		const onQuota = () => setStorageQuotaAt(getLastStorageQuotaExceededAt());
		window.addEventListener(STORAGE_QUOTA_EVENT, onQuota);
		return () => window.removeEventListener(STORAGE_QUOTA_EVENT, onQuota);
	}, []);

	const createLocalSyncAdapter = useCallback(
		(): SyncLocalStoreAdapter => ({
			getState: () => ({
				...getVocabSyncSlice(),
				...getLibrarySyncSlice(),
				...getProgressSyncSlice(),
			}),
			applyPatch: (patch: SyncStatePatch) => {
				applyVocabSyncPatch(patch);
				applyLibrarySyncPatch(patch);
				applyProgressSyncPatch(patch);
			},
			loadReviewLogs,
			saveReviewLogs,
			loadPendingChapterSyncs,
			savePendingChapterSyncs,
		}),
		[
			applyLibrarySyncPatch,
			applyProgressSyncPatch,
			applyVocabSyncPatch,
			getLibrarySyncSlice,
			getProgressSyncSlice,
			getVocabSyncSlice,
		],
	);

	const { resetSyncFlags } = useAccountSync({
		session,
		createLocalAdapter: createLocalSyncAdapter,
	});

	/** Xóa sạch toàn bộ dữ liệu học tập cục bộ khi chủ động đăng xuất để không trộn tài khoản. */
	function resetLocalSessionData(options?: { clearApiKey?: boolean }) {
		clearAllLocalUserData(options);
		const cleanedSettings = loadSettings();
		settingsRef.current = cleanedSettings;
		setSettings(cleanedSettings);
		resetSyncFlags();
		resetLibraryState();
		resetVocabularyState();
		resetProgressState();

		setIdentity(DEFAULT_IDENTITY);
		setOnboarding(null);
		setReminder(DEFAULT_REMINDER);
		void cancelNativeReminder();
		closeBooks();
		setTrainingMode("hub");
		setStorageQuotaAt(0);
	}

	// Android: nút Back cứng đóng trình đọc trước khi thoát app.
	useEffect(() => {
		if (!isNativePlatform()) {
			return;
		}
		let disposed = false;
		let removeListener: (() => void) | undefined;

		void CapacitorApp.addListener("backButton", () => {
			backHandlerRef.current();
		}).then((listener) => {
			if (disposed) {
				void listener.remove();
				return;
			}
			removeListener = () => {
				void listener.remove();
			};
		});

		return () => {
			disposed = true;
			removeListener?.();
		};
	}, []);

	/** Coverage cho màn chi tiết sách (chỉ tính khi nội dung chương đã tải). */
	const detailWordCoverage = useMemo(
		() => (detailBook ? computeWordCoverage(detailBook.chapters, wordStates, savedWords) : null),
		[detailBook, wordStates, savedWords],
	);
	const detailVariants = useMemo(
		() => (detailBook ? getVariantsForBook(detailBook) : []),
		[detailBook, getVariantsForBook],
	);

	/** Số liệu cho màn Hồ sơ: tính lại khi từ vựng/tiến độ/khóa học/XP thay đổi. */
	const profileSnapshot: ProfileSnapshot = useMemo(
		() =>
			buildProfileSnapshot({
				stats,
				savedWords,
				progressMap,
				courseProgress,
				courseIndex,
				mementoLevels: countCompletedMementoLevels(),
				chatsCompleted: loadChatsCompleted(),
			}),
		[savedWords, progressMap, courseProgress, courseIndex, stats],
	);

	// Đồng bộ lịch thông báo nhắc học hệ thống Android khi bật/đổi giờ hoặc đã hoàn thành mục tiêu ngày.
	useEffect(() => {
		void syncNativeReminder(reminder, {
			todayMinutes: stats.todayMinutes,
			dueWords: profileSnapshot.dueWordCount,
			streak: stats.streak,
		});
	}, [reminder, stats.todayMinutes, stats.streak, profileSnapshot.dueWordCount]);

	/** Mở một mục con trong tab Hồ sơ. */
	function handleOpenProfileScreen(screen: ProfileScreen) {
		navigateWithTransition("forward", () => setProfileScreen(screen));
	}

	/** Mở nhanh trang Cài đặt từ bất kỳ màn nào (khi thiếu API key hoặc cần chỉnh cấu hình). */
	function handleOpenSettings() {
		navigateWithTransition("fade", () => {
			closeBooks();
			setActiveTab("profile");
			setProfileScreen("settings");
		});
	}

	/** Từ màn khóa học sang phần chơi (hội thoại nhân vật). */
	function handleOpenChatsFromCourse() {
		setTrainingMode("chats");
		handleSelectTab("games");
	}

	function updateSettings(next: AppSettings) {
		settingsRef.current = next;
		setSettings(next);
		saveSettings(next);
	}

	function handleSelectBook(book: Book, options?: { autoPickProgressedVariant?: boolean }) {
		openBookDetail(book, pickBestProgressedVariant, options);
	}

	function handleUpdateSettings(patch: Partial<AppSettings>) {
		updateSettings({ ...settingsRef.current, ...patch });
	}

	const scrollKey = `${activeTab}:${profileScreen}:${trainingMode}:${detailBook?.id ?? ""}`;
	const lastScrollKeyRef = useRef(scrollKey);
	useLayoutEffect(() => {
		if (activeBook || typeof window === "undefined") return;
		if (lastScrollKeyRef.current === scrollKey) return;
		lastScrollKeyRef.current = scrollKey;
		window.scrollTo(0, 0);
	}, [scrollKey, activeBook]);

	function handleSelectTab(tab: AppTab) {
		if (tab === activeTab) {
			// Bấm lại tab đang mở thì quay về màn gốc của tab đó (giống EWA).
			if (tab === "games" && trainingMode !== "hub") {
				setTrainingMode("hub");
				return;
			}
			if (tab === "profile" && profileScreen !== "hub") {
				setProfileScreen("hub");
				return;
			}
			if (typeof window !== "undefined") {
				window.scrollTo({ top: 0, behavior: "smooth" });
			}
			return;
		}
		navigateWithTransition("fade", () => setActiveTab(tab));
	}

	// Nút Back Android: ưu tiên đóng modal/màn con đăng ký trong backStack → đóng trình đọc →
	// đóng chi tiết → thoát màn con (game/hồ sơ) → về tab Học → thoát app.
	backHandlerRef.current = () => {
		if (dispatchBackAction()) {
			return;
		}
		if (showOnboarding) {
			// Không thoát app khi đang chọn trình độ/mục tiêu lần đầu.
			return;
		}
		if (activeBook) {
			backFromReader();
			return;
		}
		if (detailBook) {
			backFromDetail();
			return;
		}
		if (activeTab === "games" && trainingMode !== "hub") {
			setTrainingMode("hub");
			return;
		}
		if (activeTab === "profile" && profileScreen !== "hub") {
			setProfileScreen("hub");
			return;
		}
		if (activeTab !== "course") {
			setActiveTab("course");
			return;
		}
		void CapacitorApp.exitApp();
	};

	/** Đổi trình độ trong Cài đặt: áp cho khóa học, gia sư và quiz. */
	function updateIdentity(next: ProfileIdentity) {
		setIdentity(next);
		saveIdentity(next);
	}

	function updateReminder(next: ReminderSettings) {
		setReminder(next);
		saveReminder(next);
	}

	function dismissReminder(day: string) {
		updateReminder({ ...reminder, lastShownDay: day });
	}

	function handleChangeLevel(level: CefrLevel) {
		const next = {
			level,
			dailyGoalMinutes: onboarding?.dailyGoalMinutes ?? stats.dailyGoalMinutes,
		};
		setOnboarding(next);
		saveOnboarding(next);
	}

	function handleOnboardingComplete(choice: OnboardingChoice) {
		void navigateWithTransition("fade", () => {
			setShowOnboarding(false);
			setOnboarding(choice);
			applyDailyGoal(choice.dailyGoalMinutes);
		});
	}

	/** Khối báo lỗi mở sách dùng chung cho màn chi tiết và màn chính. */
	const bookLoadErrorBanner = bookLoadError ? (
		<p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{bookLoadError}</p>
	) : null;

	const loadingBookOverlay = loadingBook ? (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 backdrop-blur-[1px]">
			<div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-medium text-slate-800 shadow-xl">
				<Loader2 className="h-4 w-4 animate-spin text-brand" />
				Đang mở truyện...
			</div>
		</div>
	) : null;

	if (activeBook) {
		return (
			<ChunkErrorBoundary fallbackLabel="Không tải được trình đọc sách">
				<Suspense fallback={<ViewFallback />}>
					<ReaderView
						book={activeBook}
						initialProgress={progressMap[activeBook.id]}
						savedWords={savedWords}
						wordStates={wordStates}
						onChangeWordStates={handleWordStatesChange}
						settings={settings}
						autoPlay={readerAutoPlay}
						onUpdateSettings={handleUpdateSettings}
						onSaveProgress={handleSaveProgress}
						onSaveWord={handleSaveWord}
						onRemoveWord={handleRemoveWord}
						onUpdateChapter={handleUpdateBookChapter}
						onOpenSettings={handleOpenSettings}
						onDiscussBook={discussActiveBook}
						onBack={backFromReader}
					/>
				</Suspense>
			</ChunkErrorBoundary>
		);
	}

	if (detailBook) {
		const detailDisplay = displayBookByAnyId.get(detailBook.id) ?? detailBook;
		return (
			<>
				<ChunkErrorBoundary fallbackLabel="Không tải được chi tiết sách">
					<Suspense fallback={<ViewFallback />}>
						<BookDetailView
							book={detailBook}
							variants={detailVariants}
							isFavorite={favoriteDisplayIds.has(detailDisplay.id)}
							progress={progressMap[detailBook.id]}
							userLevel={onboarding?.level ?? "A1"}
							wordCoverage={detailWordCoverage}
							loadingChapters={loadingDetailChapters}
							startingBook={loadingBook}
							discussion={{
								geminiApiKey: settings.geminiApiKey,
								voiceLang: settings.voiceLang,
								savedWords,
								focusWords: tutorFocusWords,
								initialOpen: openBookInDiscussion,
								onConfirmWord: handleConfirmTutorWord,
								onFinish: () => applyActivity(3),
								onOpenSettings: handleOpenSettings,
							}}
							onToggleFavorite={() => handleToggleFavorite(detailBook.id)}
							onSelectVariant={(variant) =>
								handleSelectBook(variant, { autoPickProgressedVariant: false })
							}
							onRead={() => void startReading(detailBook)}
							onListen={() => void startReading(detailBook, true)}
							onBack={backFromDetail}
						/>
					</Suspense>
				</ChunkErrorBoundary>
				{loadingBookOverlay}
				{bookLoadErrorBanner && (
					<div className="fixed inset-x-4 top-4 z-30">{bookLoadErrorBanner}</div>
				)}
			</>
		);
	}

	return (
		<div className="min-h-screen bg-slate-50">
			<UpdateBanner />
			{storageQuotaAt > 0 && (
				<div className="mx-auto max-w-2xl px-4 pt-3">
					<div
						role="alert"
						className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-900 ring-1 ring-amber-200"
					>
						<span>
							Bộ nhớ cục bộ đã đầy — dữ liệu mới có thể không lưu được. Hãy tải bản sao lưu ngay.
						</span>
						<button
							type="button"
							onClick={handleOpenSettings}
							className="rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
						>
							Mở Cài đặt → Sao lưu
						</button>
					</div>
				</div>
			)}
			{bookLoadErrorBanner && (
				<div className="mx-auto max-w-2xl px-4 pt-4">{bookLoadErrorBanner}</div>
			)}

			{loadingBookOverlay}

			<Sidebar
				activeTab={activeTab}
				stats={stats}
				wordCount={savedWords.length}
				name={identity.name || userEmail || "Khách"}
				emoji={identity.emoji}
				onSelectTab={handleSelectTab}
			/>

			<div className="lg:pl-60">
				<MobileHeader />
				<TopStats stats={stats} />
				<ReminderBanner
					settings={reminder}
					todayMinutes={stats.todayMinutes}
					onDismiss={dismissReminder}
					onStudy={() => setActiveTab("course")}
				/>
				{activeTab === "course" && (
					<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
						<CourseView
							progress={courseProgress}
							userLevel={onboarding?.level ?? "A1"}
							settings={{
								voiceLang: settings.voiceLang,
								voiceUri: settings.voiceUri,
								speechRate: settings.speechRate,
							}}
							geminiApiKey={settings.geminiApiKey}
							savedWords={savedWords}
							onSaveWord={handleSaveWord}
							onRemoveWord={handleRemoveWord}
							onOpenSettings={handleOpenSettings}
							onIndexLoaded={handleIndexLoaded}
							onCompleteLesson={handleCompleteCourseLesson}
							onReward={applyActivity}
							onOpenChats={handleOpenChatsFromCourse}
						/>
					</div>
				)}
				<ChunkErrorBoundary key={`${activeTab}:${profileScreen}`}>
					<Suspense fallback={<ViewFallback />}>
						{activeTab === "library" && (
							<LibraryView
								books={displayBooks}
								totalBooks={allBooks.length}
								variantsByDisplayId={variantsByDisplayId}
								catalogLoading={catalogLoading}
								catalogError={catalogError}
								onRetryCatalog={retryCatalog}
								progressMap={displayProgressMap}
								userLevel={onboarding?.level ?? "A1"}
								favorites={[...favoriteDisplayIds]}
								savedWords={savedWords}
								geminiApiKey={settings.geminiApiKey}
								onOpenBook={handleSelectBook}
								onAddBook={handleAddBook}
								onDeleteBook={handleDeleteBook}
								onToggleFavorite={handleToggleFavorite}
								onOpenSettings={handleOpenSettings}
							/>
						)}
						{activeTab === "games" && (
							<TrainingView
								words={savedWords}
								userLevel={onboarding?.level ?? "A1"}
								voiceLang={settings.voiceLang}
								voiceUri={settings.voiceUri}
								speechRate={settings.speechRate}
								mode={trainingMode}
								onModeChange={setTrainingMode}
								onReviewWord={handleReviewWord}
								onReward={applyActivity}
								inventory={inventory}
								onConsumeHint={handleConsumeHint}
								onGrant={handleGrant}
								dailyReviewLimit={settings.dailyReviewLimit ?? 0}
								reviewBudget={reviewBudget}
								fsrsWeights={settings.fsrsWeights}
							/>
						)}
						{activeTab === "tutor" && (
							<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
								<TutorView
									geminiApiKey={settings.geminiApiKey}
									level={onboarding?.level ?? "A1"}
									voiceLang={settings.voiceLang}
									voiceUri={settings.voiceUri}
									speechRate={settings.speechRate}
									xpMultiplier={isXpBoostActive(inventory) ? 2 : 1}
									onFinish={() => applyActivity(3)}
									onCompleteAiLesson={(lessonId) => handleCompleteCourseLesson(lessonId, 100)}
									onOpenSettings={handleOpenSettings}
									focusWords={tutorFocusWords}
									onConfirmWord={handleConfirmTutorWord}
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
										onOpen={handleOpenProfileScreen}
									/>
								)}
								{profileScreen === "stats" && (
									<StatisticsView
										snapshot={profileSnapshot}
										savedWords={savedWords}
										dailyReviewLimit={settings.dailyReviewLimit ?? 0}
										onChangeDailyReviewLimit={(limit) =>
											handleUpdateSettings({ dailyReviewLimit: limit })
										}
										onRescheduleWords={handleRescheduleWords}
										onBack={() => setProfileScreen("hub")}
									/>
								)}
								{profileScreen === "achievements" && (
									<AchievementsView
										snapshot={profileSnapshot}
										onBack={() => setProfileScreen("hub")}
									/>
								)}
								{profileScreen === "ranks" && (
									<RanksView stats={stats} onBack={() => setProfileScreen("hub")} />
								)}
								{profileScreen === "dictionary" && (
									<DictionaryView
										savedWords={savedWords}
										onSaveWord={handleSaveWord}
										onRemoveWord={handleRemoveWord}
										onBack={() => setProfileScreen("hub")}
									/>
								)}
								{profileScreen === "dictionaryLearning" && (
									<DictionaryLearningView
										savedWords={savedWords}
										voiceLang={settings.voiceLang}
										voiceUri={settings.voiceUri}
										speechRate={settings.speechRate}
										xpMultiplier={isXpBoostActive(inventory) ? 2 : 1}
										onAddWords={handleAddWordsBatch}
										onReward={applyActivity}
										onBack={() => setProfileScreen("hub")}
									/>
								)}
								{profileScreen === "vocabulary" && (
									<div>
										<div className="mx-auto max-w-2xl px-4 pt-4">
											<button
												type="button"
												onClick={() => setProfileScreen("hub")}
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
											xpMultiplier={isXpBoostActive(inventory) ? 2 : 1}
											dailyReviewLimit={settings.dailyReviewLimit ?? 0}
											reviewBudget={reviewBudget}
											onOpenLoadRelief={() => setProfileScreen("stats")}
											onToggleMastered={handleToggleMastered}
											onDeleteWord={handleRemoveWord}
											onAddWords={handleAddWordsBatch}
											onReviewBatch={handleReviewWordsBatch}
											onReward={applyActivity}
										/>
									</div>
								)}
								{profileScreen === "settings" && (
									<div>
										<div className="mx-auto max-w-2xl px-4 pt-4">
											<button
												type="button"
												onClick={() => setProfileScreen("hub")}
												className="text-xs font-medium text-slate-500 hover:text-slate-700"
											>
												← Hồ sơ
											</button>
										</div>
										<SettingsView
											settings={settings}
											userEmail={userEmail}
											onUpdateSettings={handleUpdateSettings}
											level={onboarding?.level ?? "A1"}
											onLevelChange={handleChangeLevel}
											identity={identity}
											onIdentityChange={updateIdentity}
											reminder={reminder}
											onReminderChange={updateReminder}
											onSignedOut={resetLocalSessionData}
										/>
									</div>
								)}
								{profileScreen === "shop" && (
									<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
										<ShopView
											stats={stats}
											inventory={inventory}
											onBuy={handleBuyItem}
											onExit={() => setProfileScreen("hub")}
										/>
									</div>
								)}
							</>
						)}
					</Suspense>
				</ChunkErrorBoundary>
			</div>

			<BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />

			{reviewUndo && (
				<div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 lg:pl-60">
					<div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-xl">
						<span>Đã chấm “{reviewUndo.word}”</span>
						<button
							type="button"
							onClick={handleUndoLastReview}
							className="rounded-lg bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25"
						>
							Hoàn tác
						</button>
						<button
							type="button"
							onClick={() => setReviewUndo(null)}
							aria-label="Đóng thông báo hoàn tác"
							className="text-white/60 hover:text-white"
						>
							×
						</button>
					</div>
				</div>
			)}
			{showOnboarding && <OnboardingModal onComplete={handleOnboardingComplete} />}
			<RatingPrompt totalMinutes={stats.totalMinutes} />
		</div>
	);
}
