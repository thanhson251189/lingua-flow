import { App as CapacitorApp } from "@capacitor/app";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./lib/bookSets";
import { fetchCatalogIndex, loadBookChapters } from "./lib/catalog";
import {
	deleteCloudBook,
	deleteCloudWord,
	fetchCloudBooks,
	fetchCloudProgress,
	fetchCloudReviewLogs,
	fetchCloudWords,
	fetchUserState,
	isCloudId,
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
	pushReviewLogs,
	saveCloudBook,
	subscribeUserRealtime,
	updateCloudChapter,
	upsertCloudWord,
	upsertCloudWordsBatch,
	upsertUserState,
} from "./lib/cloudSync";
import {
	type CourseIndex,
	type CourseProgress,
	completeCourseLesson,
	emptyCourseProgress,
	fetchCourseIndex,
	flattenLessons,
	lessonStars,
	loadCourseProgress,
	mergeCourseProgress,
	parseCourseProgress,
	saveCourseProgress,
} from "./lib/course";
import { loadFavorites, saveFavorites } from "./lib/favorites";
import {
	migrateLegacyWord,
	reviewWordWithFsrs,
	setActiveFsrsWeights,
	setWordMastered,
} from "./lib/fsrs";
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
import {
	appendReviewLogs,
	loadReviewLogs,
	markReviewLogUndone,
	mergeReviewLogs,
	saveReviewLogs,
} from "./lib/reviewLogs";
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
import { countDueWords, isMasteredWord, type SrsGrade } from "./lib/spacedRepetition";
import {
	clearAllLocalUserData,
	getLastStorageQuotaExceededAt,
	loadCustomBooks,
	loadDeletedBookIds,
	loadPendingChapterSyncs,
	loadReadingProgress,
	loadSavedWords,
	loadSettings,
	loadWordStates,
	type PendingChapterSync,
	readJson,
	STORAGE_KEYS,
	STORAGE_QUOTA_EVENT,
	saveCustomBooks,
	saveDeletedBookIds,
	savePendingChapterSyncs,
	saveReadingProgress,
	saveSavedWords,
	saveSettings,
	saveWordStates,
} from "./lib/storage";
import { supabase } from "./lib/supabase";
import {
	mergeFavorites,
	mergeInventory,
	mergeProgress,
	mergeUserStats,
	mergeWordLists,
} from "./lib/syncMerge";
import { mergeSavedWord } from "./lib/text";
import { selectTutorFocusWords } from "./lib/tutorEvidence";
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
import { computeWordCoverage } from "./lib/wordCoverage";
import { mergeWordStates, normalizeWordStates, type WordStatesMap } from "./lib/wordStates";
import type {
	AppSettings,
	Book,
	CefrLevel,
	Chapter,
	ReadingProgress,
	ReviewMode,
	SavedWord,
	WordReviewLog,
} from "./types/models";

function isProgressMapEqual(
	a: Record<string, ReadingProgress>,
	b: Record<string, ReadingProgress>,
): boolean {
	const keysA = Object.keys(a);
	const keysB = Object.keys(b);
	if (keysA.length !== keysB.length) return false;
	for (const key of keysA) {
		const itemA = a[key];
		const itemB = b[key];
		if (!itemA || !itemB) return false;
		if (
			itemA.chapterId !== itemB.chapterId ||
			itemA.sentenceIndex !== itemB.sentenceIndex ||
			itemA.percent !== itemB.percent ||
			itemA.updatedAt !== itemB.updatedAt
		) {
			return false;
		}
	}
	return true;
}

/** Hướng chuyển màn hình: mở sâu, quay lại, hoặc đổi tab. */
type NavDirection = "forward" | "back" | "fade";

interface LastReviewUndo {
	word: string;
	previous: SavedWord;
	/** Snapshot sau lần chấm; nếu từ đã đổi tiếp thì không được ghi đè trạng thái mới bằng bản cũ. */
	after: SavedWord;
	logId: string;
}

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
	const [loadingDetailChapters, setLoadingDetailChapters] = useState(false);
	const [readerAutoPlay, setReaderAutoPlay] = useState(false);
	const [loadingBook, setLoadingBook] = useState(false);
	const [bookLoadError, setBookLoadError] = useState<string | null>(null);

	const [catalogBooks, setCatalogBooks] = useState<Book[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(true);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const [catalogReloadKey, setCatalogReloadKey] = useState(0);
	const [customBooks, setCustomBooks] = useState<Book[]>(() => loadCustomBooks());
	const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
	const [wordStates, setWordStates] = useState<WordStatesMap>(() => loadWordStates());
	const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() =>
		loadReadingProgress(),
	);
	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
	const [onboarding, setOnboarding] = useState<OnboardingChoice | null>(() => loadOnboarding());

	const [stats, setStats] = useState<UserStats>(() => {
		const base = loadStats();
		return onboarding ? setDailyGoal(base, onboarding.dailyGoalMinutes) : base;
	});
	const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
	const [courseProgress, setCourseProgress] = useState<CourseProgress>(() => loadCourseProgress());
	const [inventory, setInventory] = useState<ShopInventory>(() => loadInventory());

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

			const nextFavorites = loadFavorites();
			favoritesRef.current = nextFavorites;
			setFavorites(nextFavorites);

			const nextBooks = loadCustomBooks();
			customBooksRef.current = nextBooks;
			setCustomBooks(nextBooks);

			const nextWords = loadSavedWords();
			savedWordsRef.current = nextWords;
			setSavedWords(nextWords);

			const nextWordStates = loadWordStates();
			wordStatesRef.current = nextWordStates;
			setWordStates(nextWordStates);

			const nextProgress = loadReadingProgress();
			progressRef.current = nextProgress;
			setProgressMap(nextProgress);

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
	}, []);
	const [showOnboarding, setShowOnboarding] = useState(() => !hasCompletedOnboarding());

	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);
	const [syncRetryKey, setSyncRetryKey] = useState(0);
	const [reviewUndo, setReviewUndo] = useState<LastReviewUndo | null>(null);
	const [storageQuotaAt, setStorageQuotaAt] = useState(() => getLastStorageQuotaExceededAt());

	// Ref mirrors giữ giá trị mới nhất để persistence không nằm trong setState updater.
	const customBooksRef = useRef(customBooks);
	const savedWordsRef = useRef(savedWords);
	const wordStatesRef = useRef(wordStates);
	wordStatesRef.current = wordStates;
	const favoritesRef = useRef(favorites);
	favoritesRef.current = favorites;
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
	const progressRef = useRef(progressMap);
	const settingsRef = useRef(settings);
	const statsRef = useRef(stats);
	const userIdRef = useRef<string | null>(null);
	userIdRef.current = userId;
	const activeBookRef = useRef<Book | null>(activeBook);
	activeBookRef.current = activeBook;
	const syncedUserRef = useRef<string | null>(null);
	const syncInFlightRef = useRef(false);
	const lastSyncAtRef = useRef(0);
	const syncHadErrorRef = useRef(false);
	const deletedBookIdsRef = useRef<Set<string>>(new Set(loadDeletedBookIds()));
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

	useEffect(() => {
		void catalogReloadKey;
		let cancelled = false;
		setCatalogLoading(true);
		setCatalogError(null);
		void fetchCatalogIndex()
			.then((items) => {
				if (!cancelled) {
					setCatalogBooks(items);
				}
			})
			.catch((error: unknown) => {
				console.error("Không thể tải danh mục truyện:", error);
				if (!cancelled) {
					setCatalogError(error instanceof Error ? error.message : "Không tải được danh mục sách.");
				}
			})
			.finally(() => {
				if (!cancelled) {
					setCatalogLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [catalogReloadKey]);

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
		const onOnline = () => {
			loadIndex();
			if (userIdRef.current && syncHadErrorRef.current) {
				syncedUserRef.current = null;
				setSyncRetryKey((value) => value + 1);
			}
		};
		window.addEventListener("online", onOnline);
		return () => {
			cancelled = true;
			window.removeEventListener("online", onOnline);
		};
	}, []);

	/** Xóa sạch toàn bộ dữ liệu học tập cục bộ khi chủ động đăng xuất để không trộn tài khoản. */
	function resetLocalSessionData(options?: { clearApiKey?: boolean }) {
		clearAllLocalUserData(options);
		if (options?.clearApiKey && settingsRef.current.geminiApiKey) {
			const nextSettings = { ...settingsRef.current, geminiApiKey: "" };
			settingsRef.current = nextSettings;
			setSettings(nextSettings);
		}
		syncedUserRef.current = null;
		syncHadErrorRef.current = false;
		deletedBookIdsRef.current.clear();

		customBooksRef.current = [];
		setCustomBooks([]);

		savedWordsRef.current = [];
		setSavedWords([]);

		wordStatesRef.current = {};
		setWordStates({});

		progressRef.current = {};
		setProgressMap({});

		const emptyCourse = emptyCourseProgress();
		courseRef.current = emptyCourse;
		setCourseProgress(emptyCourse);

		const freshStats = defaultStats();
		statsRef.current = freshStats;
		setStats(freshStats);

		favoritesRef.current = [];
		setFavorites([]);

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
		setReviewUndo(null);
		setStorageQuotaAt(0);
		stopReadingClock();
	}

	useEffect(() => {
		if (!supabase) {
			return;
		}

		void supabase.auth.getSession().then(({ data }) => {
			setUserId(data.session?.user.id ?? null);
			setUserEmail(data.session?.user.email ?? null);
		});

		const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
			// Chỉ cập nhật phiên; không tự xóa dữ liệu cục bộ khi phiên hết hạn/mất mạng
			// (chỉ xóa khi người dùng chủ động bấm Đăng xuất và xác nhận trong Cài đặt).
			setUserId(session?.user.id ?? null);
			setUserEmail(session?.user.email ?? null);
		});

		return () => listener.subscription.unsubscribe();
	}, []);

	// Đồng bộ hai chiều toàn diện khi đăng nhập (web & app): sổ từ, tiến độ đọc mọi sách,
	// tiến độ khóa học, thống kê XP/coin/streak, yêu thích, kho đồ và sách cá nhân.
	useEffect(() => {
		void syncRetryKey;
		if (!userId) {
			syncedUserRef.current = null;
			return;
		}
		if (syncedUserRef.current === userId) {
			return;
		}
		syncedUserRef.current = userId;
		syncInFlightRef.current = true;
		lastSyncAtRef.current = Date.now();
		syncHadErrorRef.current = false;
		let cancelled = false;
		const isCurrent = () => !cancelled && userIdRef.current === userId;

		void (async () => {
			try {
				const cloudWords = await fetchCloudWords(userId);
				if (!isCurrent()) return;
				const merged = mergeWordLists(savedWordsRef.current, cloudWords).map((word) =>
					migrateLegacyWord(word, new Date()),
				);
				savedWordsRef.current = merged;
				setSavedWords(merged);
				saveSavedWords(merged);
				const cloudByKey = new Map(cloudWords.map((word) => [word.normalizedWord, word]));
				const toPush = merged.filter((word) => {
					const cloud = cloudByKey.get(word.normalizedWord);
					return !(
						cloud !== undefined &&
						cloud.translation === word.translation &&
						cloud.masteryLevel === word.masteryLevel &&
						cloud.nextReviewAt === word.nextReviewAt &&
						cloud.intervalDays === word.intervalDays &&
						cloud.easeFactor === word.easeFactor &&
						cloud.srsUpdatedAt === word.srsUpdatedAt &&
						JSON.stringify(cloud.srs) === JSON.stringify(word.srs)
					);
				});
				if (toPush.length > 0) {
					await upsertCloudWordsBatch(userId, toPush);
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được sổ từ khi đăng nhập:", error);
			}

			try {
				// Review log: union theo id; id do client tạo nên push idempotent. Bảng mới có thể chưa tạo.
				const cloudLogs = await fetchCloudReviewLogs(userId);
				if (!isCurrent()) return;
				const mergedLogs = mergeReviewLogs(loadReviewLogs(), cloudLogs);
				saveReviewLogs(mergedLogs);
				const cloudLogById = new Map(cloudLogs.map((log) => [log.id, log]));
				const logsToPush = mergedLogs.filter((log) => {
					const cloudLog = cloudLogById.get(log.id);
					return !cloudLog || Boolean(cloudLog.undone) !== Boolean(log.undone);
				});
				if (logsToPush.length > 0) {
					await pushReviewLogs(userId, logsToPush);
				}
			} catch (error) {
				console.warn(
					"Bỏ qua đồng bộ nhật ký ôn tập (có thể chưa chạy migration word_review_logs):",
					error,
				);
			}

			try {
				// Trạng thái known/ignored: gộp LWW theo từng từ; blob JSON nằm ở user_state.
				const remoteStates = normalizeWordStates(await fetchUserState(userId, "wordStates"));
				if (!isCurrent()) return;
				const mergedStates = mergeWordStates(wordStatesRef.current, remoteStates);
				wordStatesRef.current = mergedStates;
				setWordStates(mergedStates);
				saveWordStates(mergedStates);
				if (JSON.stringify(mergedStates) !== JSON.stringify(remoteStates)) {
					await upsertUserState(userId, "wordStates", mergedStates, { throwOnError: true });
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được trạng thái từ vựng:", error);
			}

			try {
				// Đẩy bù bản dịch chương chưa lên mây được (mất mạng giữa chừng) TRƯỚC khi gộp sách
				// từ mây, vì gộp trước sẽ lấy bản chưa dịch trên mây đè lên bản dịch cục bộ.
				for (const pending of loadPendingChapterSyncs()) {
					const localChapter = customBooksRef.current
						.find((book) => book.id === pending.bookId)
						?.chapters.find((chapter) => chapter.id === pending.chapterId);
					if (!localChapter) {
						savePendingChapterSyncs(
							loadPendingChapterSyncs().filter(
								(item) =>
									!(
										item.bookId === pending.bookId &&
										item.chapterId === pending.chapterId &&
										item.updatedAt === pending.updatedAt
									),
							),
						);
						continue;
					}
					try {
						await updateCloudChapter(pending.chapterId, localChapter, { throwOnError: true });
						savePendingChapterSyncs(
							loadPendingChapterSyncs().filter(
								(item) =>
									!(
										item.bookId === pending.bookId &&
										item.chapterId === pending.chapterId &&
										item.updatedAt === pending.updatedAt
									),
							),
						);
					} catch (error) {
						syncHadErrorRef.current = true;
						console.warn("Không đẩy được bản dịch chương lên cloud:", error);
					}
				}
				// Sách đã xóa khi offline: dọn nốt bản trên mây; chỉ bỏ dấu khi xóa thành công.
				for (const deletedId of [...deletedBookIdsRef.current]) {
					if (!isCloudId(deletedId)) continue;
					try {
						await deleteCloudBook(userId, deletedId, { throwOnError: true });
						if (deletedBookIdsRef.current.delete(deletedId)) {
							saveDeletedBookIds([...deletedBookIdsRef.current]);
						}
					} catch (error) {
						syncHadErrorRef.current = true;
						console.warn("Không xóa được sách đã xóa trên cloud:", error);
					}
				}
				if (!isCurrent()) return;
				const [cloudBooksRaw, unsyncedLocal] = [
					await fetchCloudBooks(userId),
					customBooksRef.current.filter((book) => !isCloudId(book.id)),
				];
				if (!isCurrent()) return;
				const cloudBooks = cloudBooksRaw.filter((book) => !deletedBookIdsRef.current.has(book.id));
				const uploadedBooks: Book[] = [];
				const syncedLocalIds = new Set(unsyncedLocal.map((book) => book.id));
				const idMigrations = new Map<string, string>();
				for (const book of unsyncedLocal) {
					const synced = await saveCloudBook(userId, book);
					if (!isCurrent()) return;
					if (deletedBookIdsRef.current.has(book.id)) {
						deletedBookIdsRef.current.delete(book.id);
						if (isCloudId(synced.id)) {
							deletedBookIdsRef.current.add(synced.id);
							saveDeletedBookIds([...deletedBookIdsRef.current]);
							try {
								await deleteCloudBook(userId, synced.id, { throwOnError: true });
								deletedBookIdsRef.current.delete(synced.id);
								saveDeletedBookIds([...deletedBookIdsRef.current]);
							} catch (error) {
								syncHadErrorRef.current = true;
								console.warn("Không xóa được sách đã xóa trên cloud:", error);
							}
						} else {
							saveDeletedBookIds([...deletedBookIdsRef.current]);
						}
						continue;
					}
					uploadedBooks.push(synced);
					if (synced.id !== book.id) {
						idMigrations.set(book.id, synced.id);
						setActiveBook((current) => (current?.id === book.id ? synced : current));
						setDetailBook((current) => (current?.id === book.id ? synced : current));
					}
				}
				const cloudBookIds = new Set(cloudBooks.map((book) => book.id));
				const uploadedIds = new Set(uploadedBooks.map((book) => book.id));
				const extraInState = customBooksRef.current.filter(
					(book) =>
						!syncedLocalIds.has(book.id) &&
						!cloudBookIds.has(book.id) &&
						!uploadedIds.has(book.id) &&
						!deletedBookIdsRef.current.has(book.id),
				);
				const mergedBooks = [...uploadedBooks, ...cloudBooks, ...extraInState];
				customBooksRef.current = mergedBooks;
				setCustomBooks(mergedBooks);
				saveCustomBooks(mergedBooks);

				// Chuyển tiến độ & yêu thích của sách cá nhân vừa đổi từ id local sang UUID cloud.
				if (idMigrations.size > 0) {
					const migratedProgress = { ...progressRef.current };
					for (const [oldId, newId] of idMigrations) {
						const oldProg = migratedProgress[oldId];
						if (oldProg) {
							migratedProgress[newId] = { ...oldProg, bookId: newId };
							delete migratedProgress[oldId];
						}
					}
					progressRef.current = migratedProgress;
					setProgressMap(migratedProgress);
					saveReadingProgress(migratedProgress);

					const migratedFavs = [
						...new Set(favoritesRef.current.map((id) => idMigrations.get(id) ?? id)),
					];
					favoritesRef.current = migratedFavs;
					setFavorites(migratedFavs);
					saveFavorites(migratedFavs);
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được sách cá nhân:", error);
			}

			try {
				// Chốt 1 nơi ghi chính là user_state["readingProgress"]; vẫn đọc bảng reading_progress
				// cũ 1 chiều khi login để tương thích người dùng đã đồng bộ từ phiên bản trước.
				const [tableProgress, stateProgressRaw] = await Promise.all([
					fetchCloudProgress(userId).catch((error) => {
						console.warn("Bỏ qua bảng reading_progress cũ khi đồng bộ:", error);
						return {} as Record<string, ReadingProgress>;
					}),
					fetchUserState(userId, "readingProgress"),
				]);
				if (!isCurrent()) return;
				const stateProgress = parseCloudReadingProgress(stateProgressRaw) ?? {};
				const combinedCloud = mergeProgress(tableProgress, stateProgress);
				const merged = mergeProgress(progressRef.current, combinedCloud);
				progressRef.current = merged;
				setProgressMap(merged);
				saveReadingProgress(merged);
				if (Object.keys(merged).length > 0 && !isProgressMapEqual(merged, stateProgress)) {
					await upsertUserState(userId, "readingProgress", merged, { throwOnError: true });
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được tiến độ đọc:", error);
			}

			try {
				const remote = parseCourseProgress(await fetchUserState(userId, "courseProgress"));
				if (!isCurrent()) return;
				const localCourse = courseRef.current;
				const hasLocalCourse =
					Object.keys(localCourse.lessons).length > 0 || localCourse.claimedSections.length > 0;
				if (remote) {
					const mergedCourse = mergeCourseProgress(localCourse, remote);
					const remoteBehind = JSON.stringify(mergedCourse) !== JSON.stringify(remote);
					courseRef.current = mergedCourse;
					setCourseProgress(mergedCourse);
					saveCourseProgress(mergedCourse);
					if (remoteBehind) {
						await upsertUserState(userId, "courseProgress", mergedCourse, { throwOnError: true });
					}
				} else if (hasLocalCourse) {
					await upsertUserState(userId, "courseProgress", localCourse, { throwOnError: true });
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được tiến độ khóa học:", error);
			}

			try {
				const [remoteStatsRaw, remoteFavRaw, remoteInvRaw] = await Promise.all([
					fetchUserState(userId, "userStats"),
					fetchUserState(userId, "favorites"),
					fetchUserState(userId, "shopInventory"),
				]);
				if (!isCurrent()) return;

				const remoteStats = parseCloudStats(remoteStatsRaw);
				const localStats = statsRef.current;
				const hasLocalStats =
					localStats.xp > 0 ||
					localStats.coins > 0 ||
					localStats.totalMinutes > 0 ||
					localStats.streak > 0 ||
					localStats.streakShields > 0;
				const nextStats = remoteStats ? mergeUserStats(localStats, remoteStats) : localStats;
				const statsBehind =
					!remoteStats || JSON.stringify(nextStats) !== JSON.stringify(remoteStats);
				statsRef.current = nextStats;
				setStats(nextStats);
				saveStats(nextStats);
				if ((remoteStats !== null || hasLocalStats) && statsBehind) {
					await upsertUserState(userId, "userStats", nextStats, { throwOnError: true });
				}

				const remoteFavs = parseCloudFavorites(remoteFavRaw);
				const nextFavs = remoteFavs
					? mergeFavorites(favoritesRef.current, remoteFavs)
					: favoritesRef.current;
				const favsBehind = !remoteFavs || JSON.stringify(nextFavs) !== JSON.stringify(remoteFavs);
				favoritesRef.current = nextFavs;
				setFavorites(nextFavs);
				saveFavorites(nextFavs);
				if ((nextFavs.length > 0 || remoteFavs !== null) && favsBehind) {
					await upsertUserState(userId, "favorites", nextFavs, { throwOnError: true });
				}

				const remoteInv = parseCloudInventory(remoteInvRaw);
				const localInv = inventoryRef.current;
				const hasLocalInv = localInv.hintTokens > 0 || localInv.xpBoostUntil !== null;
				const nextInv = remoteInv ? mergeInventory(localInv, remoteInv) : localInv;
				const invBehind = !remoteInv || JSON.stringify(nextInv) !== JSON.stringify(remoteInv);
				inventoryRef.current = nextInv;
				setInventory(nextInv);
				saveInventory(nextInv);
				if ((remoteInv !== null || hasLocalInv) && invBehind) {
					await upsertUserState(userId, "shopInventory", nextInv, { throwOnError: true });
				}
			} catch (error) {
				syncHadErrorRef.current = true;
				console.error("Không đồng bộ được thống kê/yêu thích/kho đồ:", error);
			} finally {
				syncInFlightRef.current = false;
			}
		})();

		return () => {
			cancelled = true;
			syncInFlightRef.current = false;
		};
	}, [userId, syncRetryKey]);

	// Cơ chế 1: Tự kéo dữ liệu mới khi mở lại app từ nền (Android appStateChange) hoặc
	// chuyển lại tab trình duyệt (visibilitychange / focus), chống spam tối thiểu 10 giây/lần.
	useEffect(() => {
		if (!userId) {
			return;
		}
		const MIN_RESYNC_INTERVAL_MS = 10_000;
		const triggerForegroundSync = () => {
			if (!userIdRef.current || syncInFlightRef.current) {
				return;
			}
			if (Date.now() - lastSyncAtRef.current < MIN_RESYNC_INTERVAL_MS) {
				return;
			}
			// Đánh dấu đồng bộ ngay lập tức để hai sự kiện visibilitychange + focus bắn sát nhau
			// không khởi chạy 2 lần sync chồng chéo.
			syncInFlightRef.current = true;
			lastSyncAtRef.current = Date.now();
			syncedUserRef.current = null;
			setSyncRetryKey((value) => value + 1);
		};

		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				triggerForegroundSync();
			}
		};
		const onWindowFocus = () => {
			triggerForegroundSync();
		};
		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("focus", onWindowFocus);

		let disposed = false;
		let removeNativeListener: (() => void) | undefined;
		if (isNativePlatform()) {
			void CapacitorApp.addListener("appStateChange", ({ isActive }) => {
				if (isActive) {
					triggerForegroundSync();
				}
			}).then((listener) => {
				if (disposed) {
					void listener.remove();
					return;
				}
				removeNativeListener = () => {
					void listener.remove();
				};
			});
		}

		return () => {
			disposed = true;
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("focus", onWindowFocus);
			removeNativeListener?.();
		};
	}, [userId]);

	// Cơ chế 2: Lắng nghe Supabase Realtime để khi đang mở song song Web & App,
	// lật trang/lưu từ/nhận XP ở máy này thì máy kia tự nhảy theo trong ~1 giây.
	useEffect(() => {
		if (!userId) {
			return;
		}
		let disposed = false;
		let booksRefreshTimer: ReturnType<typeof setTimeout> | null = null;
		let emptyChapterRetryTimer: ReturnType<typeof setTimeout> | null = null;

		const refreshCloudBooks = (allowEmptyRetry: boolean) => {
			void fetchCloudBooks(userId)
				.then((cloudBooks) => {
					if (disposed || userIdRef.current !== userId) return;
					const readyBooks = cloudBooks.filter((book) => book.chapters.length > 0);
					const hasPendingChapters = cloudBooks.some((book) => book.chapters.length === 0);
					const localOnly = customBooksRef.current.filter(
						(book) => !isCloudId(book.id) && !deletedBookIdsRef.current.has(book.id),
					);
					const mergedBooks = [...localOnly, ...readyBooks];
					customBooksRef.current = mergedBooks;
					setCustomBooks(mergedBooks);
					saveCustomBooks(mergedBooks);
					if (hasPendingChapters && allowEmptyRetry && emptyChapterRetryTimer === null) {
						emptyChapterRetryTimer = setTimeout(() => {
							emptyChapterRetryTimer = null;
							if (!disposed) {
								refreshCloudBooks(false);
							}
						}, 1200);
					}
				})
				.catch((error: unknown) => console.warn("Không tải lại được sách cá nhân:", error));
		};

		const unsubscribe = subscribeUserRealtime(userId, {
			onUserStateChange: (key, rawData) => {
				if (key === "readingProgress") {
					const remoteProgress = parseCloudReadingProgress(rawData);
					if (!remoteProgress) return;
					const merged = mergeProgress(progressRef.current, remoteProgress);
					if (isProgressMapEqual(merged, progressRef.current)) return;
					progressRef.current = merged;
					setProgressMap(merged);
					saveReadingProgress(merged);
					return;
				}
				if (key === "courseProgress") {
					const remoteCourse = parseCourseProgress(rawData);
					if (!remoteCourse) return;
					const merged = mergeCourseProgress(courseRef.current, remoteCourse);
					if (JSON.stringify(merged) === JSON.stringify(courseRef.current)) return;
					courseRef.current = merged;
					setCourseProgress(merged);
					saveCourseProgress(merged);
					return;
				}
				if (key === "userStats") {
					const remoteStats = parseCloudStats(rawData);
					if (!remoteStats) return;
					const merged = mergeUserStats(statsRef.current, remoteStats);
					if (JSON.stringify(merged) === JSON.stringify(statsRef.current)) return;
					statsRef.current = merged;
					setStats(merged);
					saveStats(merged);
					return;
				}
				if (key === "favorites") {
					const remoteFavs = parseCloudFavorites(rawData);
					if (!remoteFavs) return;
					if (JSON.stringify(remoteFavs) === JSON.stringify(favoritesRef.current)) return;
					favoritesRef.current = remoteFavs;
					setFavorites(remoteFavs);
					saveFavorites(remoteFavs);
					return;
				}
				if (key === "wordStates") {
					const remoteStates = normalizeWordStates(rawData);
					const merged = mergeWordStates(wordStatesRef.current, remoteStates);
					if (JSON.stringify(merged) === JSON.stringify(wordStatesRef.current)) return;
					wordStatesRef.current = merged;
					setWordStates(merged);
					saveWordStates(merged);
					return;
				}
				if (key === "shopInventory") {
					const remoteInv = parseCloudInventory(rawData);
					if (!remoteInv) return;
					const merged = mergeInventory(inventoryRef.current, remoteInv);
					if (JSON.stringify(merged) === JSON.stringify(inventoryRef.current)) return;
					inventoryRef.current = merged;
					setInventory(merged);
					saveInventory(merged);
				}
			},
			onWordUpsert: (word) => {
				const merged = mergeWordLists(savedWordsRef.current, [word]);
				if (JSON.stringify(merged) === JSON.stringify(savedWordsRef.current)) return;
				savedWordsRef.current = merged;
				setSavedWords(merged);
				saveSavedWords(merged);
			},
			onWordDelete: (normalizedWord) => {
				if (normalizedWord) {
					const next = savedWordsRef.current.filter(
						(item) => item.normalizedWord !== normalizedWord,
					);
					if (next.length === savedWordsRef.current.length) return;
					savedWordsRef.current = next;
					setSavedWords(next);
					saveSavedWords(next);
					return;
				}
				void fetchCloudWords(userId)
					.then((cloudWords) => {
						if (disposed || userIdRef.current !== userId) return;
						const cloudKeys = new Set(cloudWords.map((item) => item.normalizedWord));
						const recentThreshold = Date.now() - 30_000;
						const recentLocalOnly = savedWordsRef.current.filter((item) => {
							if (cloudKeys.has(item.normalizedWord)) return false;
							const createdMs = new Date(item.createdAt).getTime();
							return !Number.isNaN(createdMs) && createdMs >= recentThreshold;
						});
						const next = [...recentLocalOnly, ...cloudWords];
						savedWordsRef.current = next;
						setSavedWords(next);
						saveSavedWords(next);
					})
					.catch((error: unknown) => console.warn("Không tải lại được sổ từ sau khi xóa:", error));
			},
			onBooksChange: () => {
				if (booksRefreshTimer !== null) {
					clearTimeout(booksRefreshTimer);
				}
				booksRefreshTimer = setTimeout(() => {
					booksRefreshTimer = null;
					refreshCloudBooks(true);
				}, 350);
			},
		});

		return () => {
			disposed = true;
			if (booksRefreshTimer !== null) {
				clearTimeout(booksRefreshTimer);
			}
			if (emptyChapterRetryTimer !== null) {
				clearTimeout(emptyChapterRetryTimer);
			}
			unsubscribe();
		};
	}, [userId]);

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

	const allBooks = useMemo(() => [...customBooks, ...catalogBooks], [customBooks, catalogBooks]);

	/** Coverage cho màn chi tiết sách (chỉ tính khi nội dung chương đã tải). */
	const detailWordCoverage = useMemo(
		() => (detailBook ? computeWordCoverage(detailBook.chapters, wordStates, savedWords) : null),
		[detailBook, wordStates, savedWords],
	);

	// EWA phát hành nhiều bản khác cấp độ cho cùng một tựa: gom lại để thư viện chỉ hiện 1 thẻ,
	// còn trang chi tiết cho chọn cấp độ (mỗi bản có nội dung và audio riêng).
	const bookSets = useMemo(() => groupBooksInto(allBooks), [allBooks]);
	const displayBooks = useMemo(
		() => bookSets.map(pickDisplayVariant).filter((book): book is Book => book !== null),
		[bookSets],
	);
	const variantsByKey = useMemo(
		() => new Map(bookSets.map((set) => [set.key, set.variants])),
		[bookSets],
	);
	const detailVariants = useMemo(
		() => (detailBook ? (variantsByKey.get(bookSetKeyOf(detailBook)) ?? [detailBook]) : []),
		[detailBook, variantsByKey],
	);

	// Bản đại diện hiển thị ngoài thư viện/kệ sách; mọi id bản cấp độ được quy về bản này
	// để tiến độ, yêu thích và kệ sách không bị "mất" khi người dùng đọc một bản cấp độ khác.
	const displayBookByAnyId = useMemo(() => {
		const map = new Map<string, Book>();
		for (const set of bookSets) {
			const display = pickDisplayVariant(set);
			if (!display) continue;
			for (const variant of set.variants) {
				map.set(variant.id, display);
			}
		}
		return map;
	}, [bookSets]);

	const variantsByDisplayId = useMemo(() => {
		const map = new Map<string, Book[]>();
		for (const set of bookSets) {
			const display = pickDisplayVariant(set);
			if (!display) continue;
			map.set(display.id, set.variants);
		}
		return map;
	}, [bookSets]);

	/** Yêu thích quy về bản đại diện để tim không mất khi đổi cấp độ. */
	const favoriteDisplayIds = useMemo(() => {
		const ids = new Set<string>();
		for (const id of favorites) {
			ids.add(displayBookByAnyId.get(id)?.id ?? id);
		}
		return ids;
	}, [favorites, displayBookByAnyId]);

	/** Tiến độ hiển thị ngoài thẻ sách: lấy % cao nhất trong các bản cấp độ của cùng bộ. */
	const displayProgressMap = useMemo(() => {
		const map: Record<string, ReadingProgress> = {};
		for (const display of displayBooks) {
			let best: ReadingProgress | null = null;
			for (const variant of variantsByDisplayId.get(display.id) ?? [display]) {
				const progress = progressMap[variant.id];
				if (progress && (!best || progress.percent > best.percent)) {
					best = progress;
				}
			}
			if (best) {
				map[display.id] = best;
			}
		}
		return map;
	}, [displayBooks, variantsByDisplayId, progressMap]);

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

	const tutorFocusWords = useMemo(
		() => selectTutorFocusWords(savedWords, wordStates, new Date(), 4),
		[savedWords, wordStates],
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

	function updateCustomBooks(next: Book[]) {
		customBooksRef.current = next;
		setCustomBooks(next);
		saveCustomBooks(next);
	}

	function updateSavedWords(next: SavedWord[]) {
		savedWordsRef.current = next;
		setSavedWords(next);
		saveSavedWords(next);
	}

	function updateProgress(next: Record<string, ReadingProgress>) {
		progressRef.current = next;
		setProgressMap(next);
		saveReadingProgress(next);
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
		navigateWithTransition("back", () => setDetailBook(null));
	}

	function handleUpdateBookChapter(bookId: string, chapterIndex: number, updatedChapter: Chapter) {
		const replaceChapter = (chapters: Chapter[]) =>
			chapters.map((chapter, idx) => (idx === chapterIndex ? updatedChapter : chapter));

		setActiveBook((prev) =>
			prev && prev.id === bookId ? { ...prev, chapters: replaceChapter(prev.chapters) } : prev,
		);
		// Giữ cả trang chi tiết và sách cá nhân đồng bộ đúng bookId (không ghi nhầm sang sách mới mở).
		setDetailBook((current) =>
			current && current.id === bookId
				? { ...current, chapters: replaceChapter(current.chapters) }
				: current,
		);
		if (customBooksRef.current.some((book) => book.id === bookId)) {
			updateCustomBooks(
				customBooksRef.current.map((book) =>
					book.id === bookId ? { ...book, chapters: replaceChapter(book.chapters) } : book,
				),
			);
		}
		if (
			userId &&
			isCloudId(bookId) &&
			isCloudId(updatedChapter.id) &&
			customBooksRef.current.some((book) => book.id === bookId)
		) {
			const targetUserId = userId;
			const entry: PendingChapterSync = {
				bookId,
				chapterId: updatedChapter.id,
				updatedAt: new Date().toISOString(),
			};
			// Ghi dấu trước khi đẩy: mất mạng giữa chừng thì lần sync sau sẽ đẩy bù.
			savePendingChapterSyncs([
				...loadPendingChapterSyncs().filter(
					(item) => !(item.bookId === entry.bookId && item.chapterId === entry.chapterId),
				),
				entry,
			]);
			void updateCloudChapter(updatedChapter.id, updatedChapter, { throwOnError: true })
				.then(() => {
					if (userIdRef.current === targetUserId) {
						removePendingChapterSync(entry);
					}
				})
				.catch((error: unknown) => {
					syncHadErrorRef.current = true;
					console.warn("Không đẩy được bản dịch chương lên cloud:", error);
				});
		}
	}

	/** Bỏ dấu chờ đẩy chương — chỉ bỏ đúng bản đã đẩy xong để không xoá mất bản mới hơn. */
	function removePendingChapterSync(entry: PendingChapterSync) {
		const left = loadPendingChapterSyncs().filter(
			(item) =>
				!(
					item.bookId === entry.bookId &&
					item.chapterId === entry.chapterId &&
					item.updatedAt === entry.updatedAt
				),
		);
		savePendingChapterSyncs(left);
	}

	function handleUpdateSettings(patch: Partial<AppSettings>) {
		updateSettings({ ...settingsRef.current, ...patch });
	}

	function syncCloudWrite(task: Promise<unknown>, label: string): void {
		void task.catch((error: unknown) => {
			syncHadErrorRef.current = true;
			console.warn(`${label}:`, error);
		});
	}

	function handleSaveProgress(progress: ReadingProgress) {
		const next = { ...progressRef.current, [progress.bookId]: progress };
		updateProgress(next);
		if (userId) {
			syncCloudWrite(
				upsertUserState(userId, "readingProgress", next, { throwOnError: true }),
				"Không đồng bộ được tiến độ đọc",
			);
		}
	}

	function handleSaveWord(word: SavedWord) {
		const existing = savedWordsRef.current.find(
			(item) => item.normalizedWord === word.normalizedWord,
		);
		if (existing) {
			// Từ đã có trong sổ (ví dụ lưu từ sai từ Chép chính tả): không thay object mới để khỏi
			// xoá tiến độ SRS; chỉ bù các trường bản cũ còn trống.
			const merged = mergeSavedWord(existing, word);
			const changed =
				merged.translation !== existing.translation ||
				merged.ipa !== existing.ipa ||
				merged.partOfSpeech !== existing.partOfSpeech ||
				merged.contextSentence !== existing.contextSentence ||
				merged.bookId !== existing.bookId;
			if (!changed) {
				return;
			}
			updateSavedWords(
				savedWordsRef.current.map((item) =>
					item.normalizedWord === word.normalizedWord ? merged : item,
				),
			);
			if (userId) {
				syncCloudWrite(
					upsertCloudWord(userId, merged, { throwOnError: true }),
					"Không đồng bộ được từ vừa lưu",
				);
			}
			return;
		}
		updateSavedWords([word, ...savedWordsRef.current]);
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, word, { throwOnError: true }),
				"Không đồng bộ được từ vừa lưu",
			);
		}
	}

	/** Cập nhật trạng thái known/ignored: lưu máy ngay, đẩy user_state khi đã đăng nhập. */
	function handleWordStatesChange(next: WordStatesMap) {
		wordStatesRef.current = next;
		setWordStates(next);
		saveWordStates(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "wordStates", next, { throwOnError: true }),
				"Không đồng bộ được trạng thái từ vựng",
			);
		}
	}

	function handleRemoveWord(normalizedWord: string) {
		const next = savedWordsRef.current.filter((item) => item.normalizedWord !== normalizedWord);
		updateSavedWords(next);
		if (userId) {
			syncCloudWrite(
				deleteCloudWord(userId, normalizedWord, { throwOnError: true }),
				"Không xóa được từ trên cloud",
			);
		}
	}

	function handleToggleMastered(normalizedWord: string) {
		const current = savedWordsRef.current;
		const target = current.find((item) => item.normalizedWord === normalizedWord);
		if (!target) {
			return;
		}
		const updated: SavedWord = setWordMastered(target, !isMasteredWord(target), new Date());
		updateSavedWords(
			current.map((item) => (item.normalizedWord === normalizedWord ? updated : item)),
		);
		setReviewUndo(null);
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được trạng thái thuộc từ",
			);
		}
	}

	function persistDeletedBookIds() {
		saveDeletedBookIds([...deletedBookIdsRef.current]);
	}

	function handleAddBook(book: Book) {
		if (deletedBookIdsRef.current.delete(book.id)) {
			persistDeletedBookIds();
		}
		updateCustomBooks([book, ...customBooksRef.current]);
		if (!userId) {
			return;
		}
		const targetUserId = userId;
		void saveCloudBook(targetUserId, book).then((synced) => {
			if (userIdRef.current !== targetUserId) {
				return;
			}
			// Người dùng vừa xóa sách trong lúc đang upload lên cloud → xóa nốt bản ghi mồ côi.
			if (deletedBookIdsRef.current.has(book.id)) {
				deletedBookIdsRef.current.delete(book.id);
				if (isCloudId(synced.id)) {
					// Thay dấu bằng id mây để nếu xóa lỗi thì lần sync sau còn dấu mà dọn tiếp.
					deletedBookIdsRef.current.add(synced.id);
					persistDeletedBookIds();
					void deleteCloudBook(targetUserId, synced.id, { throwOnError: true })
						.then(() => {
							if (
								userIdRef.current === targetUserId &&
								deletedBookIdsRef.current.delete(synced.id)
							) {
								persistDeletedBookIds();
							}
						})
						.catch((error: unknown) => {
							syncHadErrorRef.current = true;
							console.warn("Không xóa được sách vừa tạo khi người dùng đã xóa:", error);
						});
				} else {
					persistDeletedBookIds();
				}
				return;
			}
			if (synced.id === book.id) {
				return;
			}
			updateCustomBooks(
				customBooksRef.current.map((item) => (item.id === book.id ? synced : item)),
			);
			setActiveBook((current) => (current?.id === book.id ? synced : current));
			setDetailBook((current) => (current?.id === book.id ? synced : current));
			const oldProg = progressRef.current[book.id];
			if (oldProg) {
				const migrated = { ...progressRef.current };
				migrated[synced.id] = { ...oldProg, bookId: synced.id };
				delete migrated[book.id];
				updateProgress(migrated);
				void upsertUserState(targetUserId, "readingProgress", migrated);
			}
			if (favoritesRef.current.includes(book.id)) {
				const nextFavs = [
					...new Set(favoritesRef.current.map((id) => (id === book.id ? synced.id : id))),
				];
				favoritesRef.current = nextFavs;
				setFavorites(nextFavs);
				saveFavorites(nextFavs);
				void upsertUserState(targetUserId, "favorites", nextFavs);
			}
		});
	}

	function handleDeleteBook(bookId: string) {
		deletedBookIdsRef.current.add(bookId);
		persistDeletedBookIds();
		updateCustomBooks(customBooksRef.current.filter((book) => book.id !== bookId));
		if (userId && isCloudId(bookId)) {
			const targetUserId = userId;
			void deleteCloudBook(targetUserId, bookId, { throwOnError: true })
				.then(() => {
					if (userIdRef.current === targetUserId && deletedBookIdsRef.current.delete(bookId)) {
						persistDeletedBookIds();
					}
				})
				.catch((error: unknown) => {
					syncHadErrorRef.current = true;
					console.warn("Không xóa được sách trên cloud", error);
				});
		}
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
			setActiveBook(null);
		});
	}

	function handleSelectTab(tab: AppTab) {
		if (tab === activeTab) {
			// Bấm lại tab đang mở thì quay về màn gốc của tab đó (giống EWA).
			if (tab === "games" && trainingMode !== "hub") {
				setTrainingMode("hub");
			}
			if (tab === "profile" && profileScreen !== "hub") {
				setProfileScreen("hub");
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

	function handleAddWordsBatch(words: SavedWord[]) {
		const seen = new Set(savedWordsRef.current.map((word) => word.normalizedWord));
		const fresh: SavedWord[] = [];
		for (const word of words) {
			if (!word.normalizedWord || seen.has(word.normalizedWord)) {
				continue;
			}
			seen.add(word.normalizedWord);
			fresh.push(word);
		}
		if (fresh.length === 0) {
			return;
		}
		updateSavedWords([...fresh, ...savedWordsRef.current]);
		if (userId) {
			syncCloudWrite(
				upsertCloudWordsBatch(userId, fresh),
				"Không đồng bộ được lô từ vựng lên cloud",
			);
		}
	}

	/** Cộng XP/coin trực tiếp cho phần thưởng cố định (thách đấu hằng ngày). */
	function handleGrant(xp: number, coins: number) {
		updateStats(grantReward(statsRef.current, { xp, coins }));
	}

	/** Flashcard: 4 mức Again/Hard/Good/Easy → FSRS, log ngay từng thẻ. */
	function handleReviewWord(word: SavedWord, grade: SrsGrade, mode: ReviewMode = "flashcard") {
		const outcome = reviewWordWithFsrs(word, grade, new Date(), {
			mode,
			source: "manual",
		});
		const updated = outcome.word;
		const previous = savedWordsRef.current.find(
			(item) => item.normalizedWord === updated.normalizedWord,
		);
		const next = savedWordsRef.current.map((item) =>
			item.normalizedWord === updated.normalizedWord ? updated : item,
		);
		updateSavedWords(next);
		appendReviewLogs(outcome.log);
		if (previous) {
			setReviewUndo({ word: updated.word, previous, after: updated, logId: outcome.log.id });
		}
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được tiến độ ôn từ",
			);
			syncCloudWrite(pushReviewLogs(userId, [outcome.log]), "Không đồng bộ được nhật ký ôn từ");
		}
	}

	/** Hoàn tác lần chấm gần nhất: khôi phục nguyên trạng SavedWord và đánh dấu log đã hủy. */
	function handleUndoLastReview() {
		const pending = reviewUndo;
		if (!pending) return;
		const current = savedWordsRef.current.find(
			(item) => item.normalizedWord === pending.previous.normalizedWord,
		);
		// Nếu từ đã được chấm lại theo lô / đổi trạng thái thuộc / sync khác thì snapshot đã cũ.
		if (!current || current !== pending.after) {
			setReviewUndo(null);
			return;
		}
		const next = savedWordsRef.current.map((item) =>
			item.normalizedWord === pending.previous.normalizedWord ? pending.previous : item,
		);
		updateSavedWords(next);
		const changed = markReviewLogUndone(pending.logId);
		setReviewUndo(null);
		if (!changed) return;
		const undoneLog = loadReviewLogs().find((log) => log.id === pending.logId);
		if (userId && undoneLog) {
			syncCloudWrite(
				upsertCloudWord(userId, pending.previous, { throwOnError: true }),
				"Không đồng bộ được hoàn tác tiến độ ôn từ",
			);
			syncCloudWrite(pushReviewLogs(userId, [undoneLog]), "Không đồng bộ được hoàn tác nhật ký ôn");
		}
	}

	/** Người học xác nhận đã tự dùng đúng một từ đến hạn trong câu trả lời cho gia sư. */
	function handleConfirmTutorWord(normalizedWord: string) {
		const word = savedWordsRef.current.find((item) => item.normalizedWord === normalizedWord);
		if (!word) return;
		handleReviewWord(word, 3, "tutor");
	}

	/** Quiz/cloze: đúng lần đầu → Good, sai → Again. Ghi log theo lô sau phiên. */
	function handleReviewWordsBatch(
		results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>,
	) {
		if (results.length === 0) {
			return;
		}
		const updatedMap = new Map<string, SavedWord>();
		const logs: WordReviewLog[] = [];
		const now = new Date();
		for (const result of results) {
			const base = updatedMap.get(result.word.normalizedWord) ?? result.word;
			const outcome = reviewWordWithFsrs(base, result.grade, now, {
				mode: result.mode,
				source: "auto",
			});
			updatedMap.set(result.word.normalizedWord, outcome.word);
			logs.push(outcome.log);
		}
		const updatedWords = [...updatedMap.values()];
		const next = savedWordsRef.current.map((item) => updatedMap.get(item.normalizedWord) ?? item);
		updateSavedWords(next);
		setReviewUndo(null);
		appendReviewLogs(logs);
		if (userId && updatedWords.length > 0) {
			syncCloudWrite(
				upsertCloudWordsBatch(userId, updatedWords),
				"Không đồng bộ được tiến độ ôn lô từ vựng",
			);
			syncCloudWrite(pushReviewLogs(userId, logs), "Không đồng bộ được nhật ký ôn lô");
		}
	}

	function handleToggleFavorite(bookId: string) {
		const displayId = displayBookByAnyId.get(bookId)?.id ?? bookId;
		const current = favoritesRef.current;
		const isFavorite = current.some((id) => (displayBookByAnyId.get(id)?.id ?? id) === displayId);
		const next = isFavorite
			? current.filter((id) => (displayBookByAnyId.get(id)?.id ?? id) !== displayId)
			: [...current, displayId];
		favoritesRef.current = next;
		setFavorites(next);
		saveFavorites(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "favorites", next, { throwOnError: true }),
				"Không đồng bộ được sách yêu thích",
			);
		}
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
							savedWords={savedWords}
							onSaveWord={handleSaveWord}
							onRemoveWord={handleRemoveWord}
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
						onRetryCatalog={() => setCatalogReloadKey((value) => value + 1)}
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
