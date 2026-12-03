import { useEffect, useMemo, useState } from "react";
import { type AppTab, BottomNav } from "./components/BottomNav";
import { SAMPLE_BOOKS } from "./data/sampleBooks";
import { LibraryView } from "./features/library/LibraryView";
import { ReaderView } from "./features/reader/ReaderView";
import { SettingsView } from "./features/settings/SettingsView";
import { VocabularyView } from "./features/vocabulary/VocabularyView";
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
import type { AppSettings, Book, ReadingProgress, SavedWord } from "./types/models";

export function App() {
	const [activeTab, setActiveTab] = useState<AppTab>("library");
	const [activeBookId, setActiveBookId] = useState<string | null>(null);

	const [customBooks, setCustomBooks] = useState<Book[]>(() => loadCustomBooks());
	const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
	const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() =>
		loadReadingProgress(),
	);
	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

	const [userId, setUserId] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState<string | null>(null);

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

	const allBooks = useMemo(() => [...customBooks, ...SAMPLE_BOOKS], [customBooks]);
	const activeBook = useMemo(
		() => allBooks.find((b) => b.id === activeBookId) ?? null,
		[allBooks, activeBookId],
	);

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
					setActiveBookId((curr) => (curr === book.id ? synced.id : curr));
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
				onBack={() => setActiveBookId(null)}
			/>
		);
	}

	return (
		<div className="min-h-screen bg-slate-50">
			{activeTab === "library" && (
				<LibraryView
					books={allBooks}
					progressMap={progressMap}
					geminiApiKey={settings.geminiApiKey}
					onOpenBook={(book) => setActiveBookId(book.id)}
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
