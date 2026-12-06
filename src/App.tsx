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
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./lib/bookSets";
import { fetchCatalogIndex, loadBookChapters } from "./lib/catalog";
import {
	deleteCloudBook,
	deleteCloudWord,
	fetchCloudBooks,
	fetchCloudProgress,
	fetchCloudWords,
	fetchUserState,
	isCloudId,
	saveCloudBook,
	upsertCloudProgress,
	upsertCloudWord,
	upsertUserState,
} from "./lib/cloudSync";
import {
	type CourseIndex,
	type CourseProgress,
	completeCourseLesson,
	fetchCourseIndex,
	flattenLessons,
	lessonStars,
	loadCourseProgress,
	mergeCourseProgress,
	parseCourseProgress,
	saveCourseProgress,
} from "./lib/course";
import { loadFavorites, saveFavorites } from "./lib/favorites";
import { loadIdentity, type ProfileIdentity, saveIdentity } from "./lib/identity";
import { buildAchievements, type ProfileSnapshot } from "./lib/profile";
import { loadReminder, type ReminderSettings, saveReminder } from "./lib/reminder";
import {
	consumeHintToken,
	isXpBoostActive,
	loadInventory,
	buyItem as purchaseShopItem,
	type ShopInventory,
	type ShopItem,
	saveInventory,
} from "./lib/shop";
import { reviewWord, selectDueWords } from "./lib/spacedRepetition";
import {
	loadCustomBooks,
	loadReadingProgress,
	loadSavedWords,
	loadSettings,
	saveCustomBooks,
	saveReadingProgress,
	saveSavedWords,
	saveSettings,
} from "./lib/storage";
import { supabase } from "./lib/supabase";
import { mergeProgress, mergeWordLists } from "./lib/syncMerge";
import { isNativePlatform } from "./lib/tts";
import {
	addStreakShields,
	grantReward,
	loadStats,
	recordActivity,
	saveStats,
	setDailyGoal,
	spendCoins,
	type UserStats,
} from "./lib/userStats";
import type {
	AppSettings,
	Book,
	CefrLevel,
	Chapter,
	ReadingProgress,
	SavedWord,
} from "./types/models";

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
	/** Bộ lọc cấp độ của Thư viện, nâng lên đây để trang chủ mở thẳng theo trình độ người dùng. */
	const [libraryLevel, setLibraryLevel] = useState<"ALL" | CefrLevel>("ALL");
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
	const [customBooks, setCustomBooks] = useState<Book[]>(() => loadCustomBooks());
	const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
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

	useEffect(() => {
		const stateKeys = new Set([
			"linguaflow.stats.v1",
			"linguaflow.course.v1",
			"linguaflow.shop.v1",
			"linguaflow.favorites.v1",
		]);
		const reload = () => {
			setStats(loadStats());
			setCourseProgress(loadCourseProgress());
			setInventory(loadInventory());
			setFavorites(loadFavorites());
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

	// Ref mirrors giữ giá trị mới nhất để persistence không nằm trong setState updater.
	const customBooksRef = useRef(customBooks);
	const savedWordsRef = useRef(savedWords);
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
	const syncedUserRef = useRef<string | null>(null);
	const readingStartedAtRef = useRef<number | null>(null);
	/** Xử lý nút Back của Android bằng giá trị mới nhất. */
	const backHandlerRef = useRef<() => void>(() => {});
	statsRef.current = stats;

	useEffect(() => {
		let cancelled = false;
		void fetchCatalogIndex()
			.then((items) => {
				if (!cancelled) {
					setCatalogBooks(items);
				}
			})
			.catch((error: unknown) => {
				console.error("Không thể tải danh mục 500 truyện:", error);
			})
			.finally(() => {
				if (!cancelled) {
					setCatalogLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, []);

	// Danh mục lộ trình chỉ cần cho việc tính thưởng khi học xong bài; nạp nền, lỗi không chặn app.
	useEffect(() => {
		let cancelled = false;
		void fetchCourseIndex().then((data) => {
			if (!cancelled) {
				courseIndexRef.current = data;
				setCourseIndex(data);
			}
		});
		return () => {
			cancelled = true;
		};
	}, []);

	useEffect(() => {
		if (!supabase) {
			return;
		}

		void supabase.auth.getSession().then(({ data }) => {
			setUserId(data.session?.user.id ?? null);
			setUserEmail(data.session?.user.email ?? null);
		});

		const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
			setUserId(session?.user.id ?? null);
			setUserEmail(session?.user.email ?? null);
		});

		return () => listener.subscription.unsubscribe();
	}, []);

	// Đồng bộ hai chiều khi đăng nhập: gộp từ vựng/tiến độ, tải sách cloud và đẩy sách Guest lên.
	// Chỉ chạy một lần cho mỗi user (ref guard) để StrictMode không upload trùng.
	useEffect(() => {
		if (!userId) {
			syncedUserRef.current = null;
			return;
		}
		if (syncedUserRef.current === userId) {
			return;
		}
		syncedUserRef.current = userId;

		void (async () => {
			const localWords = loadSavedWords();
			try {
				const cloudWords = await fetchCloudWords(userId);
				const merged = mergeWordLists(localWords, cloudWords);
				savedWordsRef.current = merged;
				setSavedWords(merged);
				saveSavedWords(merged);
				// Đẩy lên cloud cả từ đã có nhưng trạng thái SRS ở máy mới hơn (trước đây chỉ
				// đẩy từ chưa từng có trên cloud nên tiến độ ôn offline bị mất sau đăng nhập).
				const cloudByKey = new Map(cloudWords.map((word) => [word.normalizedWord, word]));
				for (const word of merged) {
					const cloud = cloudByKey.get(word.normalizedWord);
					const isSame =
						cloud !== undefined &&
						cloud.translation === word.translation &&
						cloud.masteryLevel === word.masteryLevel &&
						cloud.nextReviewAt === word.nextReviewAt &&
						cloud.intervalDays === word.intervalDays &&
						cloud.easeFactor === word.easeFactor;
					if (!isSame) {
						void upsertCloudWord(userId, word);
					}
				}
			} catch (error) {
				console.error("Không đồng bộ được sổ từ khi đăng nhập:", error);
			}

			try {
				const cloudProgress = await fetchCloudProgress(userId);
				const merged = mergeProgress(loadReadingProgress(), cloudProgress);
				progressRef.current = merged;
				setProgressMap(merged);
				saveReadingProgress(merged);
			} catch (error) {
				console.error("Không đồng bộ được tiến độ đọc:", error);
			}

			try {
				const remote = parseCourseProgress(await fetchUserState(userId, "courseProgress"));
				if (remote) {
					const mergedCourse = mergeCourseProgress(courseRef.current, remote);
					courseRef.current = mergedCourse;
					setCourseProgress(mergedCourse);
					saveCourseProgress(mergedCourse);
					await upsertUserState(userId, "courseProgress", mergedCourse);
				}
			} catch (error) {
				console.error("Không đồng bộ được tiến độ khóa học:", error);
			}

			try {
				const cloudBooks = await fetchCloudBooks(userId);
				const unsyncedBooks = loadCustomBooks().filter((book) => !isCloudId(book.id));
				const uploadedBooks: Book[] = [];
				const syncedLocalIds = new Set(unsyncedBooks.map((book) => book.id));
				for (const book of unsyncedBooks) {
					const synced = await saveCloudBook(userId, book);
					uploadedBooks.push(synced);
					if (synced.id !== book.id) {
						setActiveBook((current) => (current?.id === book.id ? synced : current));
					}
				}
				const pendingLocal = customBooksRef.current.filter(
					(book) => !isCloudId(book.id) && !syncedLocalIds.has(book.id),
				);
				const mergedBooks = [...uploadedBooks, ...cloudBooks, ...pendingLocal];
				customBooksRef.current = mergedBooks;
				setCustomBooks(mergedBooks);
				saveCustomBooks(mergedBooks);
			} catch (error) {
				console.error("Không đồng bộ được sách cá nhân:", error);
			}
		})();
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
		const masteredCount = savedWords.filter((word) => word.masteryLevel >= 3).length;
		const progressValues = Object.values(progressMap);
		const booksStarted = progressValues.filter((progress) => progress.percent > 0).length;
		const booksFinished = progressValues.filter((progress) => progress.percent >= 100).length;
		const lessonScores = Object.values(courseProgress.lessons);
		const courseLessons = lessonScores.length;
		const courseStars = lessonScores.reduce((sum, score) => sum + lessonStars(score), 0);
		const courseTotal = courseIndex ? flattenLessons(courseIndex).length : 0;
		let mementoLevels = 0;
		try {
			const raw = localStorage.getItem("linguaflow.memento.v1");
			if (raw) {
				mementoLevels = Object.keys(JSON.parse(raw) as Record<string, unknown>).length;
			}
		} catch {
			mementoLevels = 0;
		}
		let chatsCompleted = 0;
		try {
			chatsCompleted = Number(localStorage.getItem("linguaflow.chats.v1") ?? 0) || 0;
		} catch {
			chatsCompleted = 0;
		}
		const base = {
			stats,
			wordCount: savedWords.length,
			masteredCount,
			dueWordCount: selectDueWords(savedWords).length,
			booksStarted,
			booksFinished,
			minuteRead: stats.totalMinutes,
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

	/** Mở một mục con trong tab Hồ sơ. */
	function handleOpenProfileScreen(screen: ProfileScreen) {
		navigateWithTransition("forward", () => setProfileScreen(screen));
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

	/** Mở trang chi tiết và tải trước nội dung để đếm từ mới (vào đọc sau đó là có ngay). */
	function handleSelectBook(book: Book) {
		setBookLoadError(null);
		navigateWithTransition("forward", () => setDetailBook(book));
		if (book.chapters.length > 0) {
			return;
		}

		setLoadingDetailChapters(true);
		void loadBookChapters(book)
			.then((chapters) => {
				setDetailBook((current) => (current?.id === book.id ? { ...current, chapters } : current));
			})
			.catch((error: unknown) => {
				console.error("Không tải trước được nội dung sách:", error);
			})
			.finally(() => {
				setLoadingDetailChapters(false);
			});
	}

	/** Vào đọc từ trang chi tiết; `autoPlay` dùng cho nút "Nghe". */
	async function handleStartReading(book: Book, autoPlay = false) {
		setBookLoadError(null);
		setReaderAutoPlay(autoPlay);

		if (book.chapters.length > 0) {
			navigateWithTransition("forward", () => {
				setActiveBook(book);
				startReadingClock();
			});
			return;
		}

		setLoadingBook(true);
		try {
			const chapters = await loadBookChapters(book);
			navigateWithTransition("forward", () => {
				setActiveBook({ ...book, chapters });
				startReadingClock();
			});
		} catch (error) {
			setBookLoadError(error instanceof Error ? error.message : "Không tải được nội dung truyện.");
		} finally {
			setLoadingBook(false);
		}
	}

	function handleBackFromDetail() {
		navigateWithTransition("back", () => setDetailBook(null));
	}

	function handleUpdateActiveChapter(chapterIndex: number, updatedChapter: Chapter) {
		const replaceChapter = (chapters: Chapter[]) =>
			chapters.map((chapter, idx) => (idx === chapterIndex ? updatedChapter : chapter));

		setActiveBook((prev) => (prev ? { ...prev, chapters: replaceChapter(prev.chapters) } : prev));
		// Giữ cả trang chi tiết đồng bộ: đóng trình đọc rồi mở lại sách vẫn còn bản dịch
		// vừa dịch (trước đây trang chi tiết giữ bản cũ không có bản dịch).
		const activeBookId = activeBook?.id;
		setDetailBook((current) =>
			current && current.id === activeBookId
				? { ...current, chapters: replaceChapter(current.chapters) }
				: current,
		);
	}

	function handleUpdateSettings(patch: Partial<AppSettings>) {
		updateSettings({ ...settingsRef.current, ...patch });
	}

	function handleSaveProgress(progress: ReadingProgress) {
		updateProgress({ ...progressRef.current, [progress.bookId]: progress });
		if (userId) {
			void upsertCloudProgress(userId, progress);
		}
	}

	function handleSaveWord(word: SavedWord) {
		const filtered = savedWordsRef.current.filter(
			(item) => item.normalizedWord !== word.normalizedWord,
		);
		updateSavedWords([word, ...filtered]);
		if (userId) {
			void upsertCloudWord(userId, word);
		}
	}

	function handleRemoveWord(normalizedWord: string) {
		const next = savedWordsRef.current.filter((item) => item.normalizedWord !== normalizedWord);
		updateSavedWords(next);
		if (userId) {
			void deleteCloudWord(userId, normalizedWord);
		}
	}

	function handleToggleMastered(normalizedWord: string) {
		const current = savedWordsRef.current;
		const target = current.find((item) => item.normalizedWord === normalizedWord);
		if (!target) {
			return;
		}
		const updated: SavedWord = {
			...target,
			masteryLevel: target.masteryLevel >= 3 ? 0 : 3,
		};
		updateSavedWords(
			current.map((item) => (item.normalizedWord === normalizedWord ? updated : item)),
		);
		if (userId) {
			void upsertCloudWord(userId, updated);
		}
	}

	function handleAddBook(book: Book) {
		updateCustomBooks([book, ...customBooksRef.current]);
		if (!userId) {
			return;
		}
		void saveCloudBook(userId, book).then((synced) => {
			if (synced.id === book.id) {
				return;
			}
			updateCustomBooks(
				customBooksRef.current.map((item) => (item.id === book.id ? synced : item)),
			);
			setActiveBook((current) => (current?.id === book.id ? synced : current));
		});
	}

	function handleDeleteBook(bookId: string) {
		updateCustomBooks(customBooksRef.current.filter((book) => book.id !== bookId));
		if (userId) {
			void deleteCloudBook(userId, bookId);
		}
	}

	function updateStats(next: UserStats) {
		statsRef.current = next;
		setStats(next);
		saveStats(next);
	}

	function updateInventory(next: ShopInventory) {
		inventoryRef.current = next;
		setInventory(next);
		saveInventory(next);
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
			return "Đã ghi nhận bài học.";
		}
		const outcome = completeCourseLesson(index, courseRef.current, lessonId, score);
		courseRef.current = outcome.progress;
		setCourseProgress(outcome.progress);
		saveCourseProgress(outcome.progress);
		if (userId) {
			void upsertUserState(userId, "courseProgress", outcome.progress);
		}
		const boosted = isXpBoostActive(inventoryRef.current);
		const multiplier = boosted ? 2 : 1;
		const bonusXp = (outcome.sectionReward?.xp ?? 0) * multiplier;
		if (outcome.reward.xp > 0 || outcome.reward.coins > 0 || bonusXp > 0) {
			updateStats(
				grantReward(statsRef.current, {
					xp: outcome.reward.xp * multiplier + bonusXp,
					coins: outcome.reward.coins + (outcome.sectionReward?.coins ?? 0),
				}),
			);
		}
		if (outcome.sectionReward) {
			return `Hoàn thành section “${outcome.sectionReward.title}” · +${outcome.sectionReward.xp * multiplier} XP, +${outcome.sectionReward.coins} coin.`;
		}
		if (outcome.reward.xp === 0) {
			return "Chưa đạt 60% nên chưa được cộng XP — làm lại bài để qua nhé.";
		}
		return `Đã học xong bài · +${outcome.reward.xp * multiplier} XP, +${outcome.reward.coins} coin.`;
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

	// Nút Back Android: đóng trình đọc → đóng chi tiết → thoát màn con (game/hồ sơ) → về tab
	// Học → thoát app.
	backHandlerRef.current = () => {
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
		const existing = new Set(savedWordsRef.current.map((word) => word.normalizedWord));
		const fresh = words.filter((word) => !existing.has(word.normalizedWord));
		if (fresh.length === 0) {
			return;
		}
		updateSavedWords([...fresh, ...savedWordsRef.current]);
		if (userId) {
			for (const word of fresh) {
				void upsertCloudWord(userId, word);
			}
		}
	}

	/** Cộng XP/coin trực tiếp cho phần thưởng cố định (thách đấu hằng ngày). */
	function handleGrant(xp: number, coins: number) {
		updateStats(grantReward(statsRef.current, { xp, coins }));
	}

	function handleReviewWord(word: SavedWord, remembered: boolean) {
		const updated = reviewWord(word, remembered);
		const next = savedWordsRef.current.map((item) =>
			item.normalizedWord === updated.normalizedWord ? updated : item,
		);
		updateSavedWords(next);
		if (userId) {
			void upsertCloudWord(userId, updated);
		}
	}

	function handleToggleFavorite(bookId: string) {
		const displayId = displayBookByAnyId.get(bookId)?.id ?? bookId;
		const isFavorite = favorites.some((id) => (displayBookByAnyId.get(id)?.id ?? id) === displayId);
		const next = isFavorite
			? favorites.filter((id) => (displayBookByAnyId.get(id)?.id ?? id) !== displayId)
			: [...favorites, displayId];
		setFavorites(next);
		saveFavorites(next);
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

	if (activeBook) {
		return (
			<ReaderView
				book={activeBook}
				initialProgress={progressMap[activeBook.id]}
				savedWords={savedWords}
				settings={settings}
				autoPlay={readerAutoPlay}
				onUpdateSettings={handleUpdateSettings}
				onSaveProgress={handleSaveProgress}
				onSaveWord={handleSaveWord}
				onRemoveWord={handleRemoveWord}
				onUpdateChapter={handleUpdateActiveChapter}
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
					progress={displayProgressMap[detailDisplay.id]}
					loadingChapters={loadingDetailChapters}
					onToggleFavorite={() => handleToggleFavorite(detailBook.id)}
					onSelectVariant={handleSelectBook}
					onRead={() => handleStartReading(detailBook)}
					onListen={() => handleStartReading(detailBook, true)}
					onBack={handleBackFromDetail}
				/>
				{bookLoadErrorBanner && (
					<div className="fixed inset-x-4 top-4 z-30">{bookLoadErrorBanner}</div>
				)}
			</>
		);
	}

	return (
		<div className="min-h-screen bg-slate-50">
			<UpdateBanner />
			{bookLoadErrorBanner && (
				<div className="mx-auto max-w-2xl px-4 pt-4">{bookLoadErrorBanner}</div>
			)}

			{loadingBook && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 backdrop-blur-[1px]">
					<div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-medium text-slate-800 shadow-xl">
						<Loader2 className="h-4 w-4 animate-spin text-brand" />
						Đang mở truyện...
					</div>
				</div>
			)}

			<Sidebar
				activeTab={activeTab}
				stats={stats}
				wordCount={savedWords.length}
				name={identity.name || userEmail || "Khách"}
				emoji={identity.emoji}
				onSelectTab={handleSelectTab}
			/>

			<div className="lg:pl-60">
				<MobileHeader streak={stats.streak} coins={stats.coins} />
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
							userLevel={onboarding?.level ?? "B2"}
							settings={{
								voiceLang: settings.voiceLang,
								voiceUri: settings.voiceUri,
								speechRate: settings.speechRate,
							}}
							onCompleteLesson={handleCompleteCourseLesson}
							onReward={applyActivity}
							onOpenChats={handleOpenChatsFromCourse}
							onExit={() => setActiveTab("profile")}
						/>
					</div>
				)}
				{activeTab === "library" && (
					<LibraryView
						books={displayBooks}
						totalBooks={allBooks.length}
						variantsByDisplayId={variantsByDisplayId}
						catalogLoading={catalogLoading}
						progressMap={displayProgressMap}
						favorites={[...favoriteDisplayIds]}
						geminiApiKey={settings.geminiApiKey}
						levelFilter={libraryLevel}
						onLevelFilterChange={setLibraryLevel}
						onOpenBook={handleSelectBook}
						onAddBook={handleAddBook}
						onDeleteBook={handleDeleteBook}
						onToggleFavorite={handleToggleFavorite}
					/>
				)}
				{activeTab === "games" && (
					<TrainingView
						words={savedWords}
						stats={stats}
						voiceLang={settings.voiceLang}
						voiceUri={settings.voiceUri}
						speechRate={settings.speechRate}
						mode={trainingMode}
						onModeChange={setTrainingMode}
						onReviewWord={handleReviewWord}
						onReward={applyActivity}
						inventory={inventory}
						onBuyItem={handleBuyItem}
						onConsumeHint={handleConsumeHint}
						onGrant={handleGrant}
						onNavigate={(target) => setActiveTab(target === "course" ? "course" : "tutor")}
					/>
				)}
				{activeTab === "tutor" && (
					<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
						<TutorView
							geminiApiKey={settings.geminiApiKey}
							level={onboarding?.level ?? "B2"}
							voiceLang={settings.voiceLang}
							voiceUri={settings.voiceUri}
							speechRate={settings.speechRate}
							onFinish={() => applyActivity(3)}
							onExit={() => setActiveTab("games")}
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
							<StatisticsView snapshot={profileSnapshot} onBack={() => setProfileScreen("hub")} />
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
								onAddWords={handleAddWordsBatch}
								onReward={applyActivity}
								onBack={() => setProfileScreen("dictionary")}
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
									onToggleMastered={handleToggleMastered}
									onDeleteWord={handleRemoveWord}
									onAddWords={handleAddWordsBatch}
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
									level={onboarding?.level ?? "B2"}
									onLevelChange={handleChangeLevel}
									identity={identity}
									onIdentityChange={updateIdentity}
									reminder={reminder}
									onReminderChange={updateReminder}
								/>
							</div>
						)}
						{profileScreen === "shop" && (
							<div>
								<div className="mx-auto max-w-2xl px-4 pt-4">
									<button
										type="button"
										onClick={() => setProfileScreen("hub")}
										className="mb-2 text-xs font-medium text-slate-500 hover:text-slate-700"
									>
										← Hồ sơ
									</button>
								</div>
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

			<BottomNav
				activeTab={activeTab}
				wordCount={savedWords.length}
				onSelectTab={handleSelectTab}
			/>

			{showOnboarding && <OnboardingModal onComplete={handleOnboardingComplete} />}
			<RatingPrompt totalMinutes={stats.totalMinutes} />
		</div>
	);
}
