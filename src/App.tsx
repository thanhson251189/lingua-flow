import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type AppTab, BottomNav } from "./components/BottomNav";
import { SAMPLE_BOOKS } from "./data/sampleBooks";
import { LibraryView } from "./features/library/LibraryView";
import { ReaderView } from "./features/reader/ReaderView";
import { SettingsView } from "./features/settings/SettingsView";
import { VocabularyView } from "./features/vocabulary/VocabularyView";
import { fetchCatalogIndex, loadBookChapters } from "./lib/catalog";
import {
	deleteCloudWord,
	fetchCloudWords,
	saveCloudBook,
	upsertCloudProgress,
	upsertCloudWord,
} from "./lib/cloudSync";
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
import type { AppSettings, Book, Chapter, ReadingProgress, SavedWord } from "./types/models";

export function App() {
	const [activeTab, setActiveTab] = useState<AppTab>("library");
	const [activeBook, setActiveBook] = useState<Book | null>(null);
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

	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);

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

	useEffect(() => {
		if (!userId) {
			return;
		}
		void fetchCloudWords(userId)
			.then((cloudWords) => {
				if (cloudWords.length > 0) {
					setSavedWords(cloudWords);
					saveSavedWords(cloudWords);
				}
			})
			.catch((error: unknown) => {
				console.error("Không thể đồng bộ sổ từ khi đăng nhập:", error);
			});
	}, [userId]);

	const allBooks = useMemo(
		() => [...customBooks, ...SAMPLE_BOOKS, ...catalogBooks],
		[customBooks, catalogBooks],
	);

	async function handleOpenBook(book: Book) {
		setBookLoadError(null);
		if (book.chapters.length > 0) {
			setActiveBook(book);
			return;
		}

		setLoadingBook(true);
		try {
			const chapters = await loadBookChapters(book);
			setActiveBook({ ...book, chapters });
		} catch (error) {
			setBookLoadError(error instanceof Error ? error.message : "Không tải được nội dung truyện.");
		} finally {
			setLoadingBook(false);
		}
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
		setSettings((prev) => {
			const next = { ...prev, ...patch };
			saveSettings(next);
			return next;
		});
	}

	function handleSaveProgress(progress: ReadingProgress) {
		setProgressMap((prev) => {
			const next = { ...prev, [progress.bookId]: progress };
			saveReadingProgress(next);
			return next;
		});
		if (userId) {
			void upsertCloudProgress(userId, progress);
		}
	}

	function handleSaveWord(word: SavedWord) {
		setSavedWords((prev) => {
			const filtered = prev.filter((item) => item.normalizedWord !== word.normalizedWord);
			const next = [word, ...filtered];
			saveSavedWords(next);
			return next;
		});
		if (userId) {
			void upsertCloudWord(userId, word);
		}
	}

	function handleRemoveWord(normalizedWord: string) {
		setSavedWords((prev) => {
			const next = prev.filter((item) => item.normalizedWord !== normalizedWord);
			saveSavedWords(next);
			return next;
		});
		if (userId) {
			void deleteCloudWord(userId, normalizedWord);
		}
	}

	function handleToggleMastered(normalizedWord: string) {
		let updatedWord: SavedWord | null = null;
		setSavedWords((prev) => {
			const next = prev.map((item) => {
				if (item.normalizedWord !== normalizedWord) {
					return item;
				}
				const nextLevel = item.masteryLevel >= 3 ? 0 : 3;
				updatedWord = { ...item, masteryLevel: nextLevel };
				return updatedWord;
			});
			saveSavedWords(next);
			return next;
		});
		if (userId && updatedWord) {
			void upsertCloudWord(userId, updatedWord);
		}
	}

	function handleAddBook(book: Book) {
		setCustomBooks((prev) => {
			const next = [book, ...prev];
			saveCustomBooks(next);
			return next;
		});
		if (userId) {
			void saveCloudBook(userId, book).then((synced) => {
				if (synced.id !== book.id) {
					setCustomBooks((prev) => {
						const next = prev.map((b) => (b.id === book.id ? synced : b));
						saveCustomBooks(next);
						return next;
					});
					setActiveBook((curr) => (curr?.id === book.id ? synced : curr));
				}
			});
		}
	}

	function handleDeleteBook(bookId: string) {
		setCustomBooks((prev) => {
			const next = prev.filter((b) => b.id !== bookId);
			saveCustomBooks(next);
			return next;
		});
	}

	if (activeBook) {
		return (
			<ReaderView
				book={activeBook}
				initialProgress={progressMap[activeBook.id]}
				savedWords={savedWords}
				settings={settings}
				onUpdateSettings={handleUpdateSettings}
				onSaveProgress={handleSaveProgress}
				onSaveWord={handleSaveWord}
				onRemoveWord={handleRemoveWord}
				onUpdateChapter={handleUpdateActiveChapter}
				onBack={() => setActiveBook(null)}
			/>
		);
	}

	return (
		<div className="min-h-screen bg-slate-50">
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
						<Loader2 className="h-4 w-4 animate-spin text-amber-500" />
						Đang mở truyện...
					</div>
				</div>
			)}

			{activeTab === "library" && (
				<LibraryView
					books={allBooks}
					catalogLoading={catalogLoading}
					progressMap={progressMap}
					geminiApiKey={settings.geminiApiKey}
					onOpenBook={(book) => void handleOpenBook(book)}
					onAddBook={handleAddBook}
					onDeleteBook={handleDeleteBook}
				/>
			)}
			{activeTab === "vocabulary" && (
				<VocabularyView
					words={savedWords}
					voiceLang={settings.voiceLang}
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
		</div>
	);
}
