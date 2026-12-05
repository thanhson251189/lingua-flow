import { App as CapacitorApp } from "@capacitor/app";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type AppTab, BottomNav } from "./components/BottomNav";
import {
	hasCompletedOnboarding,
	loadOnboarding,
	type OnboardingChoice,
	OnboardingModal,
} from "./components/OnboardingModal";
import { UpdateBanner } from "./components/UpdateBanner";
import { HomeView } from "./features/home/HomeView";
import { BookDetailView } from "./features/library/BookDetailView";
import { LibraryView } from "./features/library/LibraryView";
import { ReaderView } from "./features/reader/ReaderView";
import { SettingsView } from "./features/settings/SettingsView";
import { TrainingView } from "./features/training/TrainingView";
import { VocabularyView } from "./features/vocabulary/VocabularyView";
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./lib/bookSets";
import {
	type AppewaShelf,
	fetchAppewaShelves,
	fetchCatalogIndex,
	loadBookChapters,
} from "./lib/catalog";
import {
	deleteCloudBook,
	deleteCloudWord,
	fetchCloudBooks,
	fetchCloudProgress,
	fetchCloudWords,
	isCloudId,
	saveCloudBook,
	upsertCloudProgress,
	upsertCloudWord,
} from "./lib/cloudSync";
import { loadFavorites, saveFavorites, toggleFavorite } from "./lib/favorites";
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
	loadStats,
	recordActivity,
	saveStats,
	setDailyGoal,
	type UserStats,
} from "./lib/userStats";
import type { AppSettings, Book, Chapter, ReadingProgress, SavedWord } from "./types/models";

export function App() {
	const [activeTab, setActiveTab] = useState<AppTab>("home");
	const [activeBook, setActiveBook] = useState<Book | null>(null);
	const [detailBook, setDetailBook] = useState<Book | null>(null);
	const [loadingDetailChapters, setLoadingDetailChapters] = useState(false);
	const [readerAutoPlay, setReaderAutoPlay] = useState(false);
	const [loadingBook, setLoadingBook] = useState(false);
	const [bookLoadError, setBookLoadError] = useState<string | null>(null);

	const [catalogBooks, setCatalogBooks] = useState<Book[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(true);
	const [appewaShelves, setAppewaShelves] = useState<AppewaShelf[]>([]);
	const [customBooks, setCustomBooks] = useState<Book[]>(() => loadCustomBooks());
	const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
	const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() =>
		loadReadingProgress(),
	);
	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

	const [stats, setStats] = useState<UserStats>(() => {
		const base = loadStats();
		const onboarding = loadOnboarding();
		return onboarding ? setDailyGoal(base, onboarding.dailyGoalMinutes) : base;
	});
	const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
	const [showOnboarding, setShowOnboarding] = useState(() => !hasCompletedOnboarding());

	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);

	// Ref mirrors giữ giá trị mới nhất để persistence không nằm trong setState updater.
	const customBooksRef = useRef(customBooks);
	const savedWordsRef = useRef(savedWords);
	const progressRef = useRef(progressMap);
	const settingsRef = useRef(settings);
	const statsRef = useRef(stats);
	const activeBookRef = useRef<Book | null>(activeBook);
	const detailBookRef = useRef<Book | null>(detailBook);
	const syncedUserRef = useRef<string | null>(null);
	const readingStartedAtRef = useRef<number | null>(null);
	activeBookRef.current = activeBook;
	detailBookRef.current = detailBook;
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

	useEffect(() => {
		let cancelled = false;
		void fetchAppewaShelves().then((items) => {
			if (!cancelled) {
				setAppewaShelves(items);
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
				const cloudKeys = new Set(cloudWords.map((word) => word.normalizedWord));
				for (const word of localWords) {
					if (!cloudKeys.has(word.normalizedWord)) {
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
			if (activeBookRef.current) {
				setActiveBook(null);
				return;
			}
			if (detailBookRef.current) {
				setDetailBook(null);
				return;
			}
			void CapacitorApp.exitApp();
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

	async function handleOpenBook(book: Book) {
		setBookLoadError(null);
		if (book.chapters.length > 0) {
			setActiveBook(book);
			startReadingClock();
			return;
		}

		setLoadingBook(true);
		try {
			const chapters = await loadBookChapters(book);
			setActiveBook({ ...book, chapters });
			startReadingClock();
		} catch (error) {
			setBookLoadError(error instanceof Error ? error.message : "Không tải được nội dung truyện.");
		} finally {
			setLoadingBook(false);
		}
	}

	/** Mở trang chi tiết và tải trước nội dung để đếm từ mới (vào đọc sau đó là có ngay). */
	function handleSelectBook(book: Book) {
		setBookLoadError(null);
		setDetailBook(book);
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
	function handleStartReading(book: Book, autoPlay = false) {
		setReaderAutoPlay(autoPlay);
		void handleOpenBook(book);
	}

	function handleBackFromDetail() {
		setDetailBook(null);
	}

	function handleUpdateActiveChapter(chapterIndex: number, updatedChapter: Chapter) {
		setActiveBook((prev) => {
			if (!prev) {
				return prev;
			}
			const nextChapters = prev.chapters.map((ch, idx) =>
				idx === chapterIndex ? updatedChapter : ch,
			);
			return { ...prev, chapters: nextChapters };
		});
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

	/** Cộng XP/coin và streak cho một phiên hoạt động (đọc sách, ôn từ, trắc nghiệm). */
	function applyActivity(minutes: number) {
		const result = recordActivity(statsRef.current, minutes);
		statsRef.current = result.stats;
		setStats(result.stats);
		saveStats(result.stats);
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
		stopReadingClock();
		setActiveBook(null);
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
		const next = toggleFavorite(favorites, bookId);
		setFavorites(next);
		saveFavorites(next);
	}

	function handleOnboardingComplete(choice: OnboardingChoice) {
		setShowOnboarding(false);
		const next = setDailyGoal(statsRef.current, choice.dailyGoalMinutes);
		statsRef.current = next;
		setStats(next);
		saveStats(next);
	}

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
		return (
			<>
				<BookDetailView
					book={detailBook}
					variants={detailVariants}
					isFavorite={favorites.includes(detailBook.id)}
					progress={progressMap[detailBook.id]}
					loadingChapters={loadingDetailChapters}
					onToggleFavorite={() => handleToggleFavorite(detailBook.id)}
					onSelectVariant={handleSelectBook}
					onRead={() => handleStartReading(detailBook)}
					onListen={() => handleStartReading(detailBook, true)}
					onBack={handleBackFromDetail}
				/>
				{bookLoadError && (
					<div className="fixed inset-x-4 top-4 z-30">
						<p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
							{bookLoadError}
						</p>
					</div>
				)}
			</>
		);
	}

	return (
		<div className="min-h-screen bg-slate-50">
			<UpdateBanner />
			{bookLoadError && (
				<div className="mx-auto max-w-2xl px-4 pt-4">
					<p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
						{bookLoadError}
					</p>
				</div>
			)}

			{loadingBook && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 backdrop-blur-[1px]">
					<div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-medium text-slate-800 shadow-xl">
						<Loader2 className="h-4 w-4 animate-spin text-brand" />
						Đang mở truyện...
					</div>
				</div>
			)}

			{activeTab === "home" && (
				<HomeView
					books={displayBooks}
					shelves={appewaShelves}
					progressMap={progressMap}
					wordCount={savedWords.length}
					dueWordCount={selectDueWords(savedWords).length}
					userLevel={loadOnboarding()?.level ?? "B2"}
					stats={stats}
					favorites={favorites}
					onOpenBook={handleSelectBook}
					onContinueReading={(book) => handleStartReading(book)}
					onOpenLibrary={() => setActiveTab("library")}
					onOpenTraining={() => setActiveTab("training")}
				/>
			)}
			{activeTab === "library" && (
				<LibraryView
					books={displayBooks}
					catalogLoading={catalogLoading}
					progressMap={progressMap}
					favorites={favorites}
					geminiApiKey={settings.geminiApiKey}
					onOpenBook={handleSelectBook}
					onAddBook={handleAddBook}
					onDeleteBook={handleDeleteBook}
					onToggleFavorite={handleToggleFavorite}
				/>
			)}
			{activeTab === "training" && (
				<TrainingView
					words={savedWords}
					stats={stats}
					voiceLang={settings.voiceLang}
					voiceUri={settings.voiceUri}
					speechRate={settings.speechRate}
					geminiApiKey={settings.geminiApiKey}
					level={loadOnboarding()?.level ?? "B2"}
					onReviewWord={handleReviewWord}
					onReward={applyActivity}
				/>
			)}
			{activeTab === "vocabulary" && (
				<VocabularyView
					words={savedWords}
					voiceLang={settings.voiceLang}
					voiceUri={settings.voiceUri}
					speechRate={settings.speechRate}
					onToggleMastered={handleToggleMastered}
					onDeleteWord={handleRemoveWord}
				/>
			)}
			{activeTab === "settings" && (
				<SettingsView
					settings={settings}
					userEmail={userEmail}
					onUpdateSettings={handleUpdateSettings}
				/>
			)}

			<BottomNav activeTab={activeTab} wordCount={savedWords.length} onSelectTab={setActiveTab} />

			{showOnboarding && <OnboardingModal onComplete={handleOnboardingComplete} />}
		</div>
	);
}
