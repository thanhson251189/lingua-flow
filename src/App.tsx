import { App as CapacitorApp } from "@capacitor/app";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppTabContent } from "./app/AppTabContent";
import {
	ActiveReaderOverlay,
	BookDetailOverlay,
	BookLoadErrorBanner,
	LoadingBookOverlay,
} from "./app/BookOverlays";
import { navigateWithTransition } from "./app/viewTransition";
import { type AppTab, BottomNav } from "./components/BottomNav";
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
		if (!isNativePlatform()) return;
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

	function handleOpenSettings() {
		navigateWithTransition("fade", () => {
			closeBooks();
			setActiveTab("profile");
			setProfileScreen("settings");
		});
	}

	function handleOpenChatsFromCourse() {
		setTrainingMode("chats");
		handleSelectTab("games");
	}

	function handleSelectBook(book: Book, options?: { autoPickProgressedVariant?: boolean }) {
		openBookDetail(book, pickBestProgressedVariant, options);
	}

	function handleUpdateSettings(patch: Partial<AppSettings>) {
		const next = { ...settingsRef.current, ...patch };
		settingsRef.current = next;
		setSettings(next);
		saveSettings(next);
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
		if (dispatchBackAction()) return;
		if (showOnboarding) return;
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

	function updateIdentity(next: ProfileIdentity) {
		setIdentity(next);
		saveIdentity(next);
	}

	function updateReminder(next: ReminderSettings) {
		setReminder(next);
		saveReminder(next);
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

	if (activeBook) {
		return (
			<ActiveReaderOverlay
				book={activeBook}
				initialProgress={progressMap[activeBook.id]}
				savedWords={savedWords}
				wordStates={wordStates}
				settings={settings}
				autoPlay={readerAutoPlay}
				onChangeWordStates={handleWordStatesChange}
				onUpdateSettings={handleUpdateSettings}
				onSaveProgress={handleSaveProgress}
				onSaveWord={handleSaveWord}
				onRemoveWord={handleRemoveWord}
				onUpdateChapter={handleUpdateBookChapter}
				onOpenSettings={handleOpenSettings}
				onDiscussBook={discussActiveBook}
				onBack={backFromReader}
			/>
		);
	}

	if (detailBook) {
		const detailDisplay = displayBookByAnyId.get(detailBook.id) ?? detailBook;
		return (
			<BookDetailOverlay
				book={detailBook}
				variants={detailVariants}
				isFavorite={favoriteDisplayIds.has(detailDisplay.id)}
				progress={progressMap[detailBook.id]}
				userLevel={onboarding?.level ?? "A1"}
				wordCoverage={detailWordCoverage}
				loadingChapters={loadingDetailChapters}
				loadingBook={loadingBook}
				bookLoadError={bookLoadError}
				geminiApiKey={settings.geminiApiKey}
				voiceLang={settings.voiceLang}
				savedWords={savedWords}
				focusWords={tutorFocusWords}
				initialOpenDiscussion={openBookInDiscussion}
				onConfirmWord={handleConfirmTutorWord}
				onFinishDiscussion={() => applyActivity(3)}
				onOpenSettings={handleOpenSettings}
				onToggleFavorite={() => handleToggleFavorite(detailBook.id)}
				onSelectVariant={(variant) =>
					handleSelectBook(variant, { autoPickProgressedVariant: false })
				}
				onRead={() => void startReading(detailBook)}
				onListen={() => void startReading(detailBook, true)}
				onBack={backFromDetail}
			/>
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
			{bookLoadError && (
				<div className="mx-auto max-w-2xl px-4 pt-4">
					<BookLoadErrorBanner error={bookLoadError} />
				</div>
			)}

			<LoadingBookOverlay visible={loadingBook} />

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
					onDismiss={(day) => updateReminder({ ...reminder, lastShownDay: day })}
					onStudy={() => setActiveTab("course")}
				/>
				<AppTabContent
					activeTab={activeTab}
					profileScreen={profileScreen}
					onProfileScreenChange={(screen) => {
						if (screen === "hub") {
							setProfileScreen("hub");
						} else {
							navigateWithTransition("forward", () => setProfileScreen(screen));
						}
					}}
					trainingMode={trainingMode}
					onTrainingModeChange={setTrainingMode}
					settings={settings}
					onUpdateSettings={handleUpdateSettings}
					userEmail={userEmail}
					userLevel={onboarding?.level ?? "A1"}
					onLevelChange={handleChangeLevel}
					identity={identity}
					onIdentityChange={updateIdentity}
					reminder={reminder}
					onReminderChange={updateReminder}
					onSignedOut={resetLocalSessionData}
					stats={stats}
					courseProgress={courseProgress}
					inventory={inventory}
					profileSnapshot={profileSnapshot}
					savedWords={savedWords}
					reviewBudget={reviewBudget}
					tutorFocusWords={tutorFocusWords}
					displayBooks={displayBooks}
					totalBooks={allBooks.length}
					variantsByDisplayId={variantsByDisplayId}
					catalogLoading={catalogLoading}
					catalogError={catalogError}
					onRetryCatalog={retryCatalog}
					displayProgressMap={displayProgressMap}
					favoriteDisplayIds={favoriteDisplayIds}
					onSaveWord={handleSaveWord}
					onRemoveWord={handleRemoveWord}
					onToggleMastered={handleToggleMastered}
					onAddWordsBatch={handleAddWordsBatch}
					onReviewWord={handleReviewWord}
					onReviewWordsBatch={handleReviewWordsBatch}
					onConfirmTutorWord={handleConfirmTutorWord}
					onRescheduleWords={handleRescheduleWords}
					onSelectBook={handleSelectBook}
					onAddBook={handleAddBook}
					onDeleteBook={handleDeleteBook}
					onToggleFavorite={handleToggleFavorite}
					onIndexLoaded={handleIndexLoaded}
					onCompleteCourseLesson={handleCompleteCourseLesson}
					onApplyActivity={applyActivity}
					onBuyItem={handleBuyItem}
					onConsumeHint={handleConsumeHint}
					onGrant={handleGrant}
					onOpenSettings={handleOpenSettings}
					onOpenChatsFromCourse={handleOpenChatsFromCourse}
				/>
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
