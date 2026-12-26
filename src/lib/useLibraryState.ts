import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book, Chapter, ReadingProgress } from "../types/models";
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./bookSets";
import { fetchCatalogIndex } from "./catalog";
import { deleteCloudBook, isCloudId, saveCloudBook, upsertUserState } from "./cloudSync";
import {
	loadCustomBooks,
	loadDeletedBookIds,
	loadFavorites,
	loadReadingProgress,
	saveCustomBooks,
	saveDeletedBookIds,
	saveFavorites,
	saveReadingProgress,
} from "./storage";
import { enqueueAndSyncChapterUpdate } from "./syncEngine";

interface UseLibraryStateOptions {
	userIdRef: RefObject<string | null>;
	syncCloudWrite: (task: Promise<unknown>, label: string) => void;
	onMarkSyncError: () => void;
	onBookMigrated: (localId: string, syncedBook: Book) => void;
	onChapterUpdatedInView: (
		bookId: string,
		replaceChapter: (chapters: Chapter[]) => Chapter[],
	) => void;
}

/**
 * Gom state danh mục EWA, sách cá nhân, yêu thích và tiến độ đọc (cùng toàn bộ phép gom
 * nhóm bộ sách `bookSetId` và đồng bộ cloud liên quan).
 */
export function useLibraryState({
	userIdRef,
	syncCloudWrite,
	onMarkSyncError,
	onBookMigrated,
	onChapterUpdatedInView,
}: UseLibraryStateOptions) {
	const [catalogBooks, setCatalogBooks] = useState<Book[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(true);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const [catalogReloadKey, setCatalogReloadKey] = useState(0);

	const [customBooks, setCustomBooks] = useState<Book[]>(() => loadCustomBooks());
	const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
	const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() =>
		loadReadingProgress(),
	);

	const customBooksRef = useRef(customBooks);
	const favoritesRef = useRef(favorites);
	favoritesRef.current = favorites;
	const progressRef = useRef(progressMap);
	const deletedBookIdsRef = useRef<Set<string>>(new Set(loadDeletedBookIds()));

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

	const allBooks = useMemo(() => [...customBooks, ...catalogBooks], [customBooks, catalogBooks]);
	const bookSets = useMemo(() => groupBooksInto(allBooks), [allBooks]);
	const displayBooks = useMemo(
		() => bookSets.map(pickDisplayVariant).filter((book): book is Book => book !== null),
		[bookSets],
	);
	const variantsByKey = useMemo(
		() => new Map(bookSets.map((set) => [set.key, set.variants])),
		[bookSets],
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

	const getVariantsForBook = useCallback(
		(book: Book): Book[] => variantsByKey.get(bookSetKeyOf(book)) ?? [book],
		[variantsByKey],
	);

	const updateCustomBooks = useCallback((next: Book[]) => {
		customBooksRef.current = next;
		setCustomBooks(next);
		saveCustomBooks(next);
	}, []);

	const updateProgress = useCallback((next: Record<string, ReadingProgress>) => {
		progressRef.current = next;
		setProgressMap(next);
		saveReadingProgress(next);
	}, []);

	const applySyncedFavorites = useCallback((next: string[]) => {
		favoritesRef.current = next;
		setFavorites(next);
		saveFavorites(next);
	}, []);

	const applySyncedDeletedBookIds = useCallback((next: Set<string>) => {
		deletedBookIdsRef.current = next;
		saveDeletedBookIds([...next]);
	}, []);

	const reloadLibraryFromStorage = useCallback(() => {
		const nextFavorites = loadFavorites();
		favoritesRef.current = nextFavorites;
		setFavorites(nextFavorites);

		const nextBooks = loadCustomBooks();
		customBooksRef.current = nextBooks;
		setCustomBooks(nextBooks);

		const nextProgress = loadReadingProgress();
		progressRef.current = nextProgress;
		setProgressMap(nextProgress);
	}, []);

	const resetLibraryState = useCallback(() => {
		deletedBookIdsRef.current.clear();

		customBooksRef.current = [];
		setCustomBooks([]);

		progressRef.current = {};
		setProgressMap({});

		favoritesRef.current = [];
		setFavorites([]);
	}, []);

	const retryCatalog = useCallback(() => {
		setCatalogReloadKey((key) => key + 1);
	}, []);

	function persistDeletedBookIds() {
		saveDeletedBookIds([...deletedBookIdsRef.current]);
	}

	function handleSaveProgress(progress: ReadingProgress) {
		const next = { ...progressRef.current, [progress.bookId]: progress };
		updateProgress(next);
		const userId = userIdRef.current;
		if (userId) {
			syncCloudWrite(
				upsertUserState(userId, "readingProgress", next, { throwOnError: true }),
				"Không đồng bộ được tiến độ đọc",
			);
		}
	}

	function handleUpdateBookChapter(bookId: string, chapterIndex: number, updatedChapter: Chapter) {
		const replaceChapter = (chapters: Chapter[]) =>
			chapters.map((chapter, idx) => (idx === chapterIndex ? updatedChapter : chapter));

		onChapterUpdatedInView(bookId, replaceChapter);
		if (customBooksRef.current.some((book) => book.id === bookId)) {
			updateCustomBooks(
				customBooksRef.current.map((book) =>
					book.id === bookId ? { ...book, chapters: replaceChapter(book.chapters) } : book,
				),
			);
		}
		const userId = userIdRef.current;
		if (
			userId &&
			isCloudId(bookId) &&
			isCloudId(updatedChapter.id) &&
			customBooksRef.current.some((book) => book.id === bookId)
		) {
			const targetUserId = userId;
			void enqueueAndSyncChapterUpdate({
				bookId,
				chapter: updatedChapter,
				isCurrent: () => userIdRef.current === targetUserId,
			}).then(({ ok }) => {
				if (!ok && userIdRef.current === targetUserId) {
					onMarkSyncError();
				}
			});
		}
	}

	function handleAddBook(book: Book) {
		if (deletedBookIdsRef.current.delete(book.id)) {
			persistDeletedBookIds();
		}
		updateCustomBooks([book, ...customBooksRef.current]);
		const targetUserId = userIdRef.current;
		if (!targetUserId) {
			return;
		}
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
							onMarkSyncError();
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
			onBookMigrated(book.id, synced);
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
				applySyncedFavorites(nextFavs);
				void upsertUserState(targetUserId, "favorites", nextFavs);
			}
		});
	}

	function handleDeleteBook(bookId: string) {
		deletedBookIdsRef.current.add(bookId);
		persistDeletedBookIds();
		updateCustomBooks(customBooksRef.current.filter((book) => book.id !== bookId));
		const targetUserId = userIdRef.current;
		if (targetUserId && isCloudId(bookId)) {
			void deleteCloudBook(targetUserId, bookId, { throwOnError: true })
				.then(() => {
					if (userIdRef.current === targetUserId && deletedBookIdsRef.current.delete(bookId)) {
						persistDeletedBookIds();
					}
				})
				.catch((error: unknown) => {
					onMarkSyncError();
					console.warn("Không xóa được sách trên cloud", error);
				});
		}
	}

	function handleToggleFavorite(bookId: string) {
		const displayId = displayBookByAnyId.get(bookId)?.id ?? bookId;
		const current = favoritesRef.current;
		const isFavorite = current.some((id) => (displayBookByAnyId.get(id)?.id ?? id) === displayId);
		const next = isFavorite
			? current.filter((id) => (displayBookByAnyId.get(id)?.id ?? id) !== displayId)
			: [...current, displayId];
		applySyncedFavorites(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "favorites", next, { throwOnError: true }),
				"Không đồng bộ được sách yêu thích",
			);
		}
	}

	return {
		catalogBooks,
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
		customBooks,
		customBooksRef,
		deletedBookIdsRef,
		favorites,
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
	};
}
