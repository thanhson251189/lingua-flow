import { App as CapacitorApp } from "@capacitor/app";
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
import { DictionaryLearningView } from "./features/dictionary/DictionaryLearningView";
import { DictionaryView } from "./features/dictionary/DictionaryView";
import { BookDetailView } from "./features/library/BookDetailView";
import { LibraryView } from "./features/library/LibraryView";
import { AchievementsView } from "./features/profile/AchievementsView";
import { type ProfileScreen, ProfileView } from "./features/profile/ProfileView";
import { RanksView } from "./features/profile/RanksView";
import { StatisticsView } from "./features/profile/StatisticsView";
import { ReaderView } from "./features/reader/ReaderView";
import { SettingsView } from "./features/settings/SettingsView";
import { CourseView } from "./features/training/CourseView";
import { ShopView } from "./features/training/ShopView";
import { type TrainingMode, TrainingView } from "./features/training/TrainingView";
import { TutorView } from "./features/tutor/TutorView";
import { VocabularyView } from "./features/vocabulary/VocabularyView";
import { dispatchBackAction } from "./lib/backStack";
import { loadBookChapters } from "./lib/catalog";
import { upsertUserState } from "./lib/cloudSync";
import {
	type CourseIndex,
	type CourseProgress,
	completeCourseLesson,
	emptyCourseProgress,
	fetchCourseIndex,
	flattenLessons,
	lessonStars,
	loadCourseProgress,
	saveCourseProgress,
} from "./lib/course";
import { countDueWords, isMasteredWord, setActiveFsrsWeights } from "./lib/fsrs";
import { DEFAULT_IDENTITY, loadIdentity, type ProfileIdentity, saveIdentity } from "./lib/identity";
import { cancelNativeReminder, syncNativeReminder } from "./lib/nativeReminder";
import { isNativePlatform } from "./lib/platform";
import { buildAchievements, type ProfileSnapshot } from "./lib/profile";
import {
	DEFAULT_REMINDER,
	loadReminder,
	type ReminderSettings,
	saveReminder,
} from "./lib/reminder";
import { loadReviewLogs, saveReviewLogs } from "./lib/reviewLogs";
import {
	consumeHintToken,
	defaultInventory,
	isXpBoostActive,
	loadInventory,
	buyItem as purchaseShopItem,
	type ShopInventory,
	type ShopItem,
	saveInventory,
} from "./lib/shop";
import {
	clearAllLocalUserData,
	getLastStorageQuotaExceededAt,
	loadPendingChapterSyncs,
	loadSettings,
	readJson,
	STORAGE_KEYS,
	STORAGE_QUOTA_EVENT,
	savePendingChapterSyncs,
	saveSettings,
} from "./lib/storage";
import type { SyncLocalStoreAdapter, SyncStatePatch } from "./lib/syncEngine";
import { useAccountSync } from "./lib/useAccountSync";
import { useLibraryState } from "./lib/useLibraryState";
import {
	addStreakShields,
	defaultStats,
	grantReward,
	loadStats,
	recordActivity,
	saveStats,
	setDailyGoal,
	spendCoins,
	type UserStats,
} from "./lib/userStats";
import { useVocabularyState } from "./lib/useVocabularyState";
import { computeWordCoverage } from "./lib/wordCoverage";
import type { AppSettings, Book, CefrLevel } from "./types/models";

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
	const [activeBook, setActiveBook] = useState<Book | null>(null);
	const [detailBook, setDetailBook] = useState<Book | null>(null);
	const [openBookInDiscussion, setOpenBookInDiscussion] = useState(false);
	const [loadingDetailChapters, setLoadingDetailChapters] = useState(false);
	const [readerAutoPlay, setReaderAutoPlay] = useState(false);
	const [loadingBook, setLoadingBook] = useState(false);
	const [bookLoadError, setBookLoadError] = useState<string | null>(null);

	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
	const [onboarding, setOnboarding] = useState<OnboardingChoice | null>(() => loadOnboarding());

	const [stats, setStats] = useState<UserStats>(() => {
		const base = loadStats();
		return onboarding ? setDailyGoal(base, onboarding.dailyGoalMinutes) : base;
	});
	const [courseProgress, setCourseProgress] = useState<CourseProgress>(() => loadCourseProgress());
	const [inventory, setInventory] = useState<ShopInventory>(() => loadInventory());

	const userIdBridgeRef = useRef<string | null>(null);
	const markSyncErrorRef = useRef<() => void>(() => {});
	const syncCloudWrite = useCallback((task: Promise<unknown>, label: string) => {
		void task.catch((error: unknown) => {
			markSyncErrorRef.current();
			console.warn(`${label}:`, error);
		});
	}, []);
	const handleMarkSyncError = useCallback(() => {
		markSyncErrorRef.current();
	}, []);

	const {
		savedWords,
		savedWordsRef,
		wordStates,
		wordStatesRef,
		reviewUndo,
		setReviewUndo,
		tutorFocusWords,
		applySyncedSavedWords,
		applySyncedWordStates,
		reloadVocabularyFromStorage,
		resetVocabularyState,
		handleSaveWord,
		handleWordStatesChange,
		handleRemoveWord,
		handleToggleMastered,
		handleAddWordsBatch,
		handleReviewWord,
		handleUndoLastReview,
		handleConfirmTutorWord,
		handleReviewWordsBatch,
	} = useVocabularyState({ userIdRef: userIdBridgeRef, syncCloudWrite });

	const handleBookMigrated = useCallback((localId: string, syncedBook: Book) => {
		setActiveBook((current) => (current?.id === localId ? syncedBook : current));
		setDetailBook((current) => (current?.id === localId ? syncedBook : current));
	}, []);

	const handleChapterUpdatedInView = useCallback(
		(bookId: string, replaceChapter: (chapters: Book["chapters"]) => Book["chapters"]) => {
			setActiveBook((prev) =>
				prev && prev.id === bookId ? { ...prev, chapters: replaceChapter(prev.chapters) } : prev,
			);
			// Giữ cả trang chi tiết và sách cá nhân đồng bộ đúng bookId (không ghi nhầm sang sách mới mở).
			setDetailBook((current) =>
				current && current.id === bookId
					? { ...current, chapters: replaceChapter(current.chapters) }
					: current,
			);
		},
		[],
	);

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
		getVariantsForBook,
		customBooksRef,
		deletedBookIdsRef,
		favoritesRef,
		progressMap,
		progressRef,
		updateCustomBooks,
		updateProgress,
		applySyncedFavorites,
		applySyncedDeletedBookIds,
		reloadLibraryFromStorage,
		resetLibraryState,
		handleSaveProgress,
		handleUpdateBookChapter,
		handleAddBook,
		handleDeleteBook,
		handleToggleFavorite,
	} = useLibraryState({
		userIdRef: userIdBridgeRef,
		syncCloudWrite,
		onMarkSyncError: handleMarkSyncError,
		onBookMigrated: handleBookMigrated,
		onChapterUpdatedInView: handleChapterUpdatedInView,
	});

	// Ghi lại trạng thái đã chuẩn hoá (reset ngày/khiên) và đồng bộ khi tab khác thay đổi,
	// tránh tab cũ ghi đè mất coin/XP/lộ trình vừa nhận.
	useEffect(() => {
		saveStats(statsRef.current);
		saveCourseProgress(courseRef.current);
		saveInventory(inventoryRef.current);
	}, []);

	// Trọng số FSRS cá nhân hoá (nếu có) áp dụng cho mọi lần chấm/preview sau khi cài đặt sẵn sàng.
	useEffect(() => {
		setActiveFsrsWeights(settings.fsrsWeights ?? null);
	}, [settings.fsrsWeights]);

	useEffect(() => {
		const stateKeys = new Set<string>([
			STORAGE_KEYS.stats,
			STORAGE_KEYS.course,
			STORAGE_KEYS.shop,
			STORAGE_KEYS.favorites,
			STORAGE_KEYS.customBooks,
			STORAGE_KEYS.savedWords,
			STORAGE_KEYS.wordStates,
			STORAGE_KEYS.progress,
			STORAGE_KEYS.settings,
			STORAGE_KEYS.identity,
		]);
		const reload = () => {
			const nextStats = loadStats();
			statsRef.current = nextStats;
			setStats(nextStats);

			const nextCourse = loadCourseProgress();
			courseRef.current = nextCourse;
			setCourseProgress(nextCourse);

			const nextInventory = loadInventory();
			inventoryRef.current = nextInventory;
			setInventory(nextInventory);

			reloadLibraryFromStorage();
			reloadVocabularyFromStorage();

			const nextSettings = loadSettings();
			settingsRef.current = nextSettings;
			setSettings(nextSettings);

			setIdentity(loadIdentity());
		};
		const onStorage = (event: StorageEvent) => {
			if (!event.key || stateKeys.has(event.key)) {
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
	}, [reloadLibraryFromStorage, reloadVocabularyFromStorage]);
	const [showOnboarding, setShowOnboarding] = useState(() => !hasCompletedOnboarding());

	const [storageQuotaAt, setStorageQuotaAt] = useState(() => getLastStorageQuotaExceededAt());

	// Ref mirrors giữ giá trị mới nhất để persistence không nằm trong setState updater.
	const courseRef = useRef(courseProgress);
	courseRef.current = courseProgress;
	/** Danh mục khóa học cần cho việc tính thưởng section; nạp nền ngay khi mở app. */
	const courseIndexRef = useRef<CourseIndex | null>(null);
	const [courseIndex, setCourseIndex] = useState<CourseIndex | null>(null);
	const [profileScreen, setProfileScreen] = useState<ProfileScreen | "hub">("hub");
	const [identity, setIdentity] = useState<ProfileIdentity>(() => loadIdentity());
	const [reminder, setReminder] = useState<ReminderSettings>(() => loadReminder());
	const inventoryRef = useRef(inventory);
	inventoryRef.current = inventory;
	const settingsRef = useRef(settings);
	const statsRef = useRef(stats);
	const activeBookRef = useRef<Book | null>(activeBook);
	activeBookRef.current = activeBook;
	const detailLoadTokenRef = useRef(0);
	const readingLoadTokenRef = useRef(0);
	const readingStartedAtRef = useRef<number | null>(null);
	/** Xử lý nút Back của Android bằng giá trị mới nhất. */
	const backHandlerRef = useRef<() => void>(() => {});
	statsRef.current = stats;

	useEffect(() => {
		const onQuota = () => setStorageQuotaAt(getLastStorageQuotaExceededAt());
		window.addEventListener(STORAGE_QUOTA_EVENT, onQuota);
		return () => window.removeEventListener(STORAGE_QUOTA_EVENT, onQuota);
	}, []);

	// Danh mục lộ trình chỉ cần cho việc tính thưởng khi học xong bài; nạp nền và tự tải lại khi có mạng.
	useEffect(() => {
		let cancelled = false;
		const loadIndex = () => {
			if (courseIndexRef.current) return;
			void fetchCourseIndex().then((data) => {
				if (!cancelled && data) {
					courseIndexRef.current = data;
					setCourseIndex(data);
				}
			});
		};
		loadIndex();
		window.addEventListener("online", loadIndex);
		return () => {
			cancelled = true;
			window.removeEventListener("online", loadIndex);
		};
	}, []);

	const createLocalSyncAdapter = useCallback(
		(): SyncLocalStoreAdapter => ({
			getState: () => ({
				savedWords: savedWordsRef.current,
				wordStates: wordStatesRef.current,
				customBooks: customBooksRef.current,
				progressMap: progressRef.current,
				courseProgress: courseRef.current,
				stats: statsRef.current,
				favorites: favoritesRef.current,
				inventory: inventoryRef.current,
				deletedBookIds: deletedBookIdsRef.current,
			}),
			applyPatch: (patch: SyncStatePatch) => {
				if (patch.savedWords) {
					applySyncedSavedWords(patch.savedWords);
				}
				if (patch.wordStates) {
					applySyncedWordStates(patch.wordStates);
				}
				if (patch.deletedBookIds) {
					applySyncedDeletedBookIds(patch.deletedBookIds);
				}
				if (patch.customBooks) {
					updateCustomBooks(patch.customBooks);
				}
				if (patch.migratedBooks && patch.migratedBooks.size > 0) {
					const migratedBooks = patch.migratedBooks;
					setActiveBook((current) =>
						current ? (migratedBooks.get(current.id) ?? current) : current,
					);
					setDetailBook((current) =>
						current ? (migratedBooks.get(current.id) ?? current) : current,
					);
				}
				if (patch.progressMap) {
					updateProgress(patch.progressMap);
				}
				if (patch.courseProgress) {
					courseRef.current = patch.courseProgress;
					setCourseProgress(patch.courseProgress);
					saveCourseProgress(patch.courseProgress);
				}
				if (patch.stats) {
					statsRef.current = patch.stats;
					setStats(patch.stats);
					saveStats(patch.stats);
				}
				if (patch.favorites) {
					applySyncedFavorites(patch.favorites);
				}
				if (patch.inventory) {
					inventoryRef.current = patch.inventory;
					setInventory(patch.inventory);
					saveInventory(patch.inventory);
				}
			},
			loadReviewLogs,
			saveReviewLogs,
			loadPendingChapterSyncs,
			savePendingChapterSyncs,
		}),
		[
			applySyncedDeletedBookIds,
			applySyncedFavorites,
			applySyncedSavedWords,
			applySyncedWordStates,
			updateCustomBooks,
			updateProgress,
			savedWordsRef,
			wordStatesRef,
			customBooksRef,
			progressRef,
			favoritesRef,
			deletedBookIdsRef,
		],
	);

	const { userId, userEmail, userIdRef, syncHadErrorRef, resetSyncFlags } = useAccountSync({
		createLocalAdapter: createLocalSyncAdapter,
	});
	userIdBridgeRef.current = userId;
	markSyncErrorRef.current = () => {
		syncHadErrorRef.current = true;
	};

	/** Xóa sạch toàn bộ dữ liệu học tập cục bộ khi chủ động đăng xuất để không trộn tài khoản. */
	function resetLocalSessionData(options?: { clearApiKey?: boolean }) {
		clearAllLocalUserData(options);
		if (options?.clearApiKey && settingsRef.current.geminiApiKey) {
			const nextSettings = { ...settingsRef.current, geminiApiKey: "" };
			settingsRef.current = nextSettings;
			setSettings(nextSettings);
		}
		resetSyncFlags();
		resetLibraryState();
		resetVocabularyState();

		const emptyCourse = emptyCourseProgress();
		courseRef.current = emptyCourse;
		setCourseProgress(emptyCourse);

		const freshStats = defaultStats();
		statsRef.current = freshStats;
		setStats(freshStats);

		const freshInv = defaultInventory();
		inventoryRef.current = freshInv;
		setInventory(freshInv);

		setIdentity(DEFAULT_IDENTITY);
		setOnboarding(null);
		setReminder(DEFAULT_REMINDER);
		void cancelNativeReminder();
		setActiveBook(null);
		setDetailBook(null);
		setTrainingMode("hub");
		setStorageQuotaAt(0);
		stopReadingClock();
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
	const profileSnapshot: ProfileSnapshot = useMemo(() => {
		const masteredCount = savedWords.filter(isMasteredWord).length;
		const progressValues = Object.values(progressMap);
		const booksStarted = progressValues.filter((progress) => progress.percent > 0).length;
		const booksFinished = progressValues.filter((progress) => progress.percent >= 100).length;
		const lessonScores = Object.values(courseProgress.lessons);
		const courseLessons = lessonScores.length;
		const courseStars = lessonScores.reduce((sum, score) => sum + lessonStars(score), 0);
		const courseTotal = courseIndex ? flattenLessons(courseIndex).length : 0;
		const mementoLevels = Object.keys(
			readJson<Record<string, unknown>>(STORAGE_KEYS.memento, {}),
		).length;
		let chatsCompleted = 0;
		try {
			chatsCompleted = Number(localStorage.getItem(STORAGE_KEYS.chats) ?? 0) || 0;
		} catch {
			chatsCompleted = 0;
		}
		const base = {
			stats,
			wordCount: savedWords.length,
			masteredCount,
			dueWordCount: countDueWords(savedWords),
			booksStarted,
			booksFinished,
			courseLessons,
			courseStars,
			courseTotal,
			mementoLevels,
			chatsCompleted,
		};
		return {
			...base,
			achievementsUnlocked: buildAchievements({ ...base, achievementsUnlocked: 0 }).filter(
				(item) => item.unlocked,
			).length,
		};
	}, [savedWords, progressMap, courseProgress, courseIndex, stats]);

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
		stopReadingClock();
		navigateWithTransition("fade", () => {
			setActiveBook(null);
			setDetailBook(null);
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

	/**
	 * Mở trang chi tiết và tải trước nội dung để đếm từ mới.
	 * Khi mở từ Thư viện ("Đọc tiếp"), nếu biến thể cấp độ khác của cùng bộ sách có tiến độ cao hơn
	 * thì mở đúng biến thể đó; riêng khi người dùng chủ động chọn cấp độ trong chi tiết thì giữ nguyên lựa chọn.
	 */
	function handleSelectBook(book: Book, options?: { autoPickProgressedVariant?: boolean }) {
		const autoPick = options?.autoPickProgressedVariant ?? true;
		const variants = variantsByDisplayId.get(book.id);
		let targetBook = book;
		const ownPercent = progressRef.current[book.id]?.percent ?? 0;
		if (autoPick && variants && variants.length > 1) {
			let bestVariant: Book | null = null;
			let bestPercent = ownPercent;
			for (const variant of variants) {
				const prog = progressRef.current[variant.id];
				if (prog && prog.percent > bestPercent) {
					bestPercent = prog.percent;
					bestVariant = variant;
				}
			}
			if (bestVariant) {
				targetBook = bestVariant;
			}
		}

		setBookLoadError(null);
		const token = ++detailLoadTokenRef.current;
		navigateWithTransition("forward", () => setDetailBook(targetBook));
		if (targetBook.chapters.length > 0) {
			setLoadingDetailChapters(false);
			return;
		}

		setLoadingDetailChapters(true);
		void loadBookChapters(targetBook)
			.then((chapters) => {
				if (detailLoadTokenRef.current !== token) return;
				setDetailBook((current) =>
					current?.id === targetBook.id ? { ...current, chapters } : current,
				);
			})
			.catch((error: unknown) => {
				console.error("Không tải trước được nội dung sách:", error);
			})
			.finally(() => {
				if (detailLoadTokenRef.current === token) {
					setLoadingDetailChapters(false);
				}
			});
	}

	/** Vào đọc từ trang chi tiết; `autoPlay` dùng cho nút "Nghe". */
	async function handleStartReading(book: Book, autoPlay = false) {
		if (loadingBook) {
			return;
		}
		setBookLoadError(null);
		setReaderAutoPlay(autoPlay);

		if (book.chapters.length > 0) {
			navigateWithTransition("forward", () => {
				setActiveBook(book);
				startReadingClock();
			});
			return;
		}

		const token = ++readingLoadTokenRef.current;
		setLoadingBook(true);
		try {
			const chapters = await loadBookChapters(book);
			if (readingLoadTokenRef.current !== token) {
				return;
			}
			navigateWithTransition("forward", () => {
				setActiveBook({ ...book, chapters });
				startReadingClock();
			});
		} catch (error) {
			if (readingLoadTokenRef.current !== token) {
				return;
			}
			setBookLoadError(error instanceof Error ? error.message : "Không tải được nội dung truyện.");
		} finally {
			if (readingLoadTokenRef.current === token) {
				setLoadingBook(false);
			}
		}
	}

	function handleBackFromDetail() {
		detailLoadTokenRef.current += 1;
		readingLoadTokenRef.current += 1;
		setLoadingDetailChapters(false);
		setLoadingBook(false);
		setOpenBookInDiscussion(false);
		navigateWithTransition("back", () => setDetailBook(null));
	}

	function handleUpdateSettings(patch: Partial<AppSettings>) {
		updateSettings({ ...settingsRef.current, ...patch });
	}

	function updateStats(next: UserStats) {
		statsRef.current = next;
		setStats(next);
		saveStats(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "userStats", next, { throwOnError: true }),
				"Không đồng bộ được thống kê học tập",
			);
		}
	}

	function updateInventory(next: ShopInventory) {
		inventoryRef.current = next;
		setInventory(next);
		saveInventory(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "shopInventory", next, { throwOnError: true }),
				"Không đồng bộ được kho đồ",
			);
		}
	}

	/** Cộng XP/coin và streak cho một phiên hoạt động; nhân đôi XP nếu đang mua boost. */
	function applyActivity(minutes: number) {
		const boosted = isXpBoostActive(inventoryRef.current);
		const result = recordActivity(statsRef.current, minutes, new Date(), {
			xpMultiplier: boosted ? 2 : 1,
		});
		updateStats(result.stats);
	}

	/** Hoàn thành một bài lộ trình EWA; thưởng theo điểm và thưởng thêm khi xong cả section. */
	function handleCompleteCourseLesson(lessonId: string, score: number): string {
		const index = courseIndexRef.current;
		if (!index) {
			const clamped = Math.max(0, Math.min(100, Math.round(score)));
			if (clamped >= 60) {
				const prev = courseRef.current.lessons[lessonId] ?? 0;
				const nextProgress: CourseProgress = {
					...courseRef.current,
					lessons: { ...courseRef.current.lessons, [lessonId]: Math.max(prev, clamped) },
				};
				courseRef.current = nextProgress;
				setCourseProgress(nextProgress);
				saveCourseProgress(nextProgress);
				if (userId) {
					syncCloudWrite(
						upsertUserState(userId, "courseProgress", nextProgress, { throwOnError: true }),
						"Không đồng bộ được tiến độ khóa học",
					);
				}
				return "Đã lưu tiến độ bài học.";
			}
			return "Chưa đạt 60% — hãy thử lại nhé.";
		}
		const outcome = completeCourseLesson(index, courseRef.current, lessonId, score);
		courseRef.current = outcome.progress;
		setCourseProgress(outcome.progress);
		saveCourseProgress(outcome.progress);
		if (userId) {
			syncCloudWrite(
				upsertUserState(userId, "courseProgress", outcome.progress, { throwOnError: true }),
				"Không đồng bộ được tiến độ khóa học",
			);
		}
		const boosted = isXpBoostActive(inventoryRef.current);
		const multiplier = boosted ? 2 : 1;
		const lessonXp = outcome.reward.xp * multiplier;
		const bonusXp = (outcome.sectionReward?.xp ?? 0) * multiplier;
		const totalXp = lessonXp + bonusXp;
		const totalCoins = outcome.reward.coins + (outcome.sectionReward?.coins ?? 0);
		if (totalXp > 0 || totalCoins > 0) {
			updateStats(grantReward(statsRef.current, { xp: totalXp, coins: totalCoins }));
		}
		const boostSuffix = boosted ? " (XP ×2)" : "";
		if (outcome.sectionReward) {
			return `Hoàn thành section “${outcome.sectionReward.title}” · +${totalXp} XP, +${totalCoins} coin${boostSuffix}.`;
		}
		if (Math.round(score) < 60) {
			return "Chưa đạt 60% nên chưa được cộng XP — làm lại bài để qua nhé.";
		}
		if (totalXp === 0 && totalCoins === 0) {
			return "Đã ôn lại bài học (đã nhận thưởng ở lần học trước).";
		}
		return `Đã học xong bài · +${totalXp} XP, +${totalCoins} coin${boostSuffix}.`;
	}

	/** Mua đồ trong cửa hàng coin; trả thông báo hiển thị ngay cho người dùng. */
	function handleBuyItem(item: ShopItem): string {
		if (item.id === "streakShield") {
			const paid = spendCoins(statsRef.current, item.price);
			if (!paid) {
				return "Chưa đủ coin để mua món này.";
			}
			updateStats(addStreakShields(paid, 1));
			return "Đã mua 1 khiên bảo vệ chuỗi.";
		}
		const result = purchaseShopItem(inventoryRef.current, item, statsRef.current.coins);
		if (!result) {
			return "Chưa đủ coin để mua món này.";
		}
		updateStats({ ...statsRef.current, coins: result.coins });
		updateInventory(result.inventory);
		return item.id === "hint" ? "Đã mua 1 lượt gợi ý trắc nghiệm." : "Đã bật nhân đôi XP 30 phút.";
	}

	function handleConsumeHint() {
		if (inventoryRef.current.hintTokens <= 0) {
			return;
		}
		updateInventory(consumeHintToken(inventoryRef.current));
	}

	function startReadingClock() {
		readingStartedAtRef.current = Date.now();
	}

	function stopReadingClock() {
		const started = readingStartedAtRef.current;
		readingStartedAtRef.current = null;
		if (!started) {
			return;
		}
		const minutes = Math.round((Date.now() - started) / 60000);
		if (minutes >= 1) {
			applyActivity(minutes);
		}
	}

	// Chốt phút đọc khi ẩn tab/đóng app (không mất phút khi thoát thẳng, không cộng ảo lúc khóa máy ngủ).
	const stopReadingClockRef = useRef(stopReadingClock);
	stopReadingClockRef.current = stopReadingClock;
	useEffect(() => {
		const onVisibility = () => {
			if (document.visibilityState === "hidden") {
				stopReadingClockRef.current();
			} else if (document.visibilityState === "visible" && activeBookRef.current) {
				readingStartedAtRef.current = Date.now();
			}
		};
		const onPageHide = () => {
			stopReadingClockRef.current();
		};
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("pagehide", onPageHide);
		return () => {
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("pagehide", onPageHide);
		};
	}, []);

	function handleBackFromReader() {
		navigateWithTransition("back", () => {
			stopReadingClock();
			setOpenBookInDiscussion(false);
			setActiveBook(null);
		});
	}

	function handleDiscussActiveBook() {
		if (!activeBook) return;
		const target = activeBook;
		navigateWithTransition("back", () => {
			stopReadingClock();
			setActiveBook(null);
			setDetailBook(target);
			setOpenBookInDiscussion(true);
		});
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
			handleBackFromReader();
			return;
		}
		if (detailBook) {
			handleBackFromDetail();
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

	/** Cộng XP/coin trực tiếp cho phần thưởng cố định (thách đấu hằng ngày). */
	function handleGrant(xp: number, coins: number) {
		updateStats(grantReward(statsRef.current, { xp, coins }));
	}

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
			dailyGoalMinutes: onboarding?.dailyGoalMinutes ?? statsRef.current.dailyGoalMinutes,
		};
		setOnboarding(next);
		saveOnboarding(next);
	}

	function handleOnboardingComplete(choice: OnboardingChoice) {
		const next = setDailyGoal(statsRef.current, choice.dailyGoalMinutes);
		statsRef.current = next;
		void navigateWithTransition("fade", () => {
			setShowOnboarding(false);
			setOnboarding(choice);
			setStats(next);
		});
		saveStats(next);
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
				onDiscussBook={handleDiscussActiveBook}
				onBack={handleBackFromReader}
			/>
		);
	}

	if (detailBook) {
		const detailDisplay = displayBookByAnyId.get(detailBook.id) ?? detailBook;
		return (
			<>
				<BookDetailView
					book={detailBook}
					variants={detailVariants}
					isFavorite={favoriteDisplayIds.has(detailDisplay.id)}
					progress={progressMap[detailBook.id]}
					userLevel={onboarding?.level ?? "A1"}
					wordCoverage={detailWordCoverage}
					loadingChapters={loadingDetailChapters}
					startingBook={loadingBook}
					geminiApiKey={settings.geminiApiKey}
					voiceLang={settings.voiceLang}
					savedWords={savedWords}
					focusWords={tutorFocusWords}
					onConfirmWord={handleConfirmTutorWord}
					onFinishDiscussion={() => applyActivity(3)}
					onOpenSettings={handleOpenSettings}
					initialDiscuss={openBookInDiscussion}
					onToggleFavorite={() => handleToggleFavorite(detailBook.id)}
					onSelectVariant={(variant) =>
						handleSelectBook(variant, { autoPickProgressedVariant: false })
					}
					onRead={() => void handleStartReading(detailBook)}
					onListen={() => void handleStartReading(detailBook, true)}
					onBack={handleBackFromDetail}
				/>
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
							onIndexLoaded={(data) => {
								courseIndexRef.current = data;
								setCourseIndex(data);
							}}
							onCompleteLesson={handleCompleteCourseLesson}
							onReward={applyActivity}
							onOpenChats={handleOpenChatsFromCourse}
						/>
					</div>
				)}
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
								onBack={() => setProfileScreen("hub")}
							/>
						)}
						{profileScreen === "achievements" && (
							<AchievementsView snapshot={profileSnapshot} onBack={() => setProfileScreen("hub")} />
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
