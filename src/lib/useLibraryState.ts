import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import type { Book, Chapter, ReadingProgress } from "../types/models";
import { bookSetKeyOf, groupBooksInto, pickDisplayVariant } from "./bookSets";
import { fetchCatalogIndex } from "./catalog";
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
import {
	defaultSyncCloudAdapter,
	enqueueAndSyncChapterUpdate,
	isCloudId,
	migrateProgressForBook,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncStatePatch,
} from "./syncEngine";
import type { AuthSession } from "./useAccountSync";

export interface LibrarySnapshot {
	customBooks: Book[];
	favorites: string[];
	progressMap: Record<string, ReadingProgress>;
}

interface LibraryStoreDeps {
	getSession: () => AuthSession;
	getCloud: () => SyncCloudAdapter;
	getOnBookMigrated: () => (localId: string, syncedBook: Book) => void;
	getOnChapterUpdatedInView: () => (
		bookId: string,
		replaceChapter: (chapters: Chapter[]) => Chapter[],
	) => void;
}

/**
 * Bộ điều khiển thuần (không phụ thuộc React) cho sách cá nhân, yêu thích, tombstone xóa,
 * tiến độ đọc và đồng bộ cloud qua `SyncCloudAdapter` — kiểm thử trực tiếp trong Node.
 */
export function createLibraryStore(deps: LibraryStoreDeps) {
	let customBooks: Book[] = loadCustomBooks();
	let favorites: string[] = loadFavorites();
	let progressMap: Record<string, ReadingProgress> = loadReadingProgress();
	let deletedBookIds = new Set<string>(loadDeletedBookIds());
	let displayBookIdResolver: (bookId: string) => string = (id) => id;
	let variantsByDisplayId: Map<string, Book[]> = new Map();
	let snapshot: LibrarySnapshot = { customBooks, favorites, progressMap };
	const listeners = new Set<() => void>();

	const emit = () => {
		snapshot = { customBooks, favorites, progressMap };
		for (const listener of listeners) {
			listener();
		}
	};

	const setBookGrouping = (resolver: (bookId: string) => string, variants: Map<string, Book[]>) => {
		displayBookIdResolver = resolver;
		variantsByDisplayId = variants;
	};

	const updateCustomBooks = (next: Book[]) => {
		customBooks = next;
		saveCustomBooks(next);
		emit();
	};

	const updateProgress = (next: Record<string, ReadingProgress>) => {
		progressMap = next;
		saveReadingProgress(next);
		emit();
	};

	const applySyncedFavorites = (next: string[]) => {
		favorites = next;
		saveFavorites(next);
		emit();
	};

	const persistDeletedBookIds = () => {
		saveDeletedBookIds([...deletedBookIds]);
	};

	const applySyncedDeletedBookIds = (next: Set<string>) => {
		deletedBookIds = next;
		persistDeletedBookIds();
	};

	const pickBestProgressedVariant = (book: Book): Book => {
		const variants = variantsByDisplayId.get(book.id);
		const ownPercent = progressMap[book.id]?.percent ?? 0;
		if (!variants || variants.length <= 1) {
			return book;
		}
		let bestVariant: Book | null = null;
		let bestPercent = ownPercent;
		for (const variant of variants) {
			const prog = progressMap[variant.id];
			if (prog && prog.percent > bestPercent) {
				bestPercent = prog.percent;
				bestVariant = variant;
			}
		}
		return bestVariant ?? book;
	};

	const getSyncSlice = (): Pick<
		SyncableUserState,
		"customBooks" | "progressMap" | "favorites" | "deletedBookIds"
	> => ({
		customBooks,
		progressMap,
		favorites,
		deletedBookIds,
	});

	const applySyncPatch = (patch: SyncStatePatch) => {
		let changed = false;
		if (patch.deletedBookIds) {
			applySyncedDeletedBookIds(patch.deletedBookIds);
		}
		if (patch.customBooks) {
			customBooks = patch.customBooks;
			saveCustomBooks(patch.customBooks);
			changed = true;
		}
		if (patch.migratedBooks && patch.migratedBooks.size > 0) {
			const onMigrated = deps.getOnBookMigrated();
			for (const [localId, syncedBook] of patch.migratedBooks) {
				onMigrated(localId, syncedBook);
			}
		}
		if (patch.progressMap) {
			progressMap = patch.progressMap;
			saveReadingProgress(patch.progressMap);
			changed = true;
		}
		if (patch.favorites) {
			favorites = patch.favorites;
			saveFavorites(patch.favorites);
			changed = true;
		}
		if (changed) {
			emit();
		}
	};

	const reloadFromStorage = () => {
		deletedBookIds.clear();
		for (const id of loadDeletedBookIds()) {
			deletedBookIds.add(id);
		}
		favorites = loadFavorites();
		customBooks = loadCustomBooks();
		progressMap = loadReadingProgress();
		emit();
	};

	const resetState = () => {
		deletedBookIds.clear();
		customBooks = [];
		progressMap = {};
		favorites = [];
		emit();
	};

	const handleSaveProgress = (progress: ReadingProgress) => {
		const next = { ...progressMap, [progress.bookId]: progress };
		updateProgress(next);
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertUserState(userId, "readingProgress", next, { throwOnError: true }),
				"Không đồng bộ được tiến độ đọc",
			);
		}
	};

	const handleUpdateBookChapter = (
		bookId: string,
		chapterIndex: number,
		updatedChapter: Chapter,
	) => {
		const replaceChapter = (chapters: Chapter[]) =>
			chapters.map((chapter, idx) => (idx === chapterIndex ? updatedChapter : chapter));

		deps.getOnChapterUpdatedInView()(bookId, replaceChapter);
		const isCustom = customBooks.some((book) => book.id === bookId);
		if (isCustom) {
			updateCustomBooks(
				customBooks.map((book) =>
					book.id === bookId ? { ...book, chapters: replaceChapter(book.chapters) } : book,
				),
			);
		}
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId && isCloudId(bookId) && isCloudId(updatedChapter.id) && isCustom) {
			const targetUserId = userId;
			void enqueueAndSyncChapterUpdate({
				bookId,
				chapter: updatedChapter,
				isCurrent: () => deps.getSession().getUserId() === targetUserId,
				cloud,
			}).then(({ ok }) => {
				if (!ok && deps.getSession().getUserId() === targetUserId) {
					deps.getSession().markSyncError();
				}
			});
		}
	};

	const handleAddBook = (book: Book) => {
		if (deletedBookIds.delete(book.id)) {
			persistDeletedBookIds();
		}
		updateCustomBooks([book, ...customBooks]);
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const targetUserId = session.getUserId();
		if (!targetUserId) {
			return;
		}
		void cloud
			.saveCloudBook(targetUserId, book, { throwOnError: true })
			.then((synced) => {
				if (deps.getSession().getUserId() !== targetUserId) {
					return;
				}
				// Người dùng vừa xóa sách trong lúc đang upload lên cloud → xóa nốt bản ghi mồ côi.
				if (deletedBookIds.has(book.id)) {
					deletedBookIds.delete(book.id);
					if (isCloudId(synced.id)) {
						// Thay dấu bằng id mây để nếu xóa lỗi thì lần sync sau còn dấu mà dọn tiếp.
						deletedBookIds.add(synced.id);
						persistDeletedBookIds();
						void cloud
							.deleteCloudBook(targetUserId, synced.id, { throwOnError: true })
							.then(() => {
								if (
									deps.getSession().getUserId() === targetUserId &&
									deletedBookIds.delete(synced.id)
								) {
									persistDeletedBookIds();
								}
							})
							.catch((error: unknown) => {
								deps.getSession().markSyncError();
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
				// Giữ bản dịch chương nếu người dùng vừa dịch AI trong lúc upload sách chưa xong.
				const latestLocal = customBooks.find((item) => item.id === book.id);
				const updatedChapters: Chapter[] = [];
				const mergedSynced: Book = latestLocal
					? {
							...synced,
							chapters: synced.chapters.map((syncedCh, idx) => {
								const localCh = latestLocal.chapters[idx];
								const originalCh = book.chapters[idx];
								if (
									localCh &&
									originalCh &&
									JSON.stringify(localCh.sentences) !== JSON.stringify(originalCh.sentences)
								) {
									const nextChapter = { ...syncedCh, sentences: localCh.sentences };
									updatedChapters.push(nextChapter);
									return nextChapter;
								}
								return syncedCh;
							}),
						}
					: synced;
				updateCustomBooks(customBooks.map((item) => (item.id === book.id ? mergedSynced : item)));
				deps.getOnBookMigrated()(book.id, mergedSynced);
				for (const ch of updatedChapters) {
					if (isCloudId(mergedSynced.id) && isCloudId(ch.id)) {
						void enqueueAndSyncChapterUpdate({
							bookId: mergedSynced.id,
							chapter: ch,
							isCurrent: () => deps.getSession().getUserId() === targetUserId,
							cloud,
						}).then(({ ok }) => {
							if (!ok && deps.getSession().getUserId() === targetUserId) {
								deps.getSession().markSyncError();
							}
						});
					}
				}
				const oldProg = progressMap[book.id];
				if (oldProg) {
					const migrated = { ...progressMap };
					migrated[mergedSynced.id] = migrateProgressForBook(oldProg, book, mergedSynced);
					delete migrated[book.id];
					updateProgress(migrated);
					deps.getSession().syncCloudWrite(
						cloud.upsertUserState(targetUserId, "readingProgress", migrated, {
							throwOnError: true,
						}),
						"Không đồng bộ được tiến độ đọc sau khi tạo sách",
					);
				}
				if (favorites.includes(book.id)) {
					const nextFavs = [
						...new Set(favorites.map((id) => (id === book.id ? mergedSynced.id : id))),
					];
					applySyncedFavorites(nextFavs);
					deps
						.getSession()
						.syncCloudWrite(
							cloud.upsertUserState(targetUserId, "favorites", nextFavs, { throwOnError: true }),
							"Không đồng bộ được danh sách yêu thích sau khi tạo sách",
						);
				}
			})
			.catch((error: unknown) => {
				if (deps.getSession().getUserId() === targetUserId) {
					deps.getSession().markSyncError();
				}
				console.warn("Không đồng bộ được sách mới lên cloud:", error);
			});
	};

	const handleDeleteBook = (bookId: string) => {
		deletedBookIds.add(bookId);
		persistDeletedBookIds();
		updateCustomBooks(customBooks.filter((book) => book.id !== bookId));
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const targetUserId = session.getUserId();
		if (targetUserId && isCloudId(bookId)) {
			void cloud
				.deleteCloudBook(targetUserId, bookId, { throwOnError: true })
				.then(() => {
					if (deps.getSession().getUserId() === targetUserId && deletedBookIds.delete(bookId)) {
						persistDeletedBookIds();
					}
				})
				.catch((error: unknown) => {
					deps.getSession().markSyncError();
					console.warn("Không xóa được sách trên cloud", error);
				});
		}
	};

	const handleToggleFavorite = (bookId: string) => {
		const displayId = displayBookIdResolver(bookId);
		const isFavorite = favorites.some((id) => displayBookIdResolver(id) === displayId);
		const next = isFavorite
			? favorites.filter((id) => displayBookIdResolver(id) !== displayId)
			: [...favorites, displayId];
		applySyncedFavorites(next);
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertUserState(userId, "favorites", next, { throwOnError: true }),
				"Không đồng bộ được sách yêu thích",
			);
		}
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => snapshot,
		setBookGrouping,
		pickBestProgressedVariant,
		getSyncSlice,
		applySyncPatch,
		reloadFromStorage,
		resetState,
		handleSaveProgress,
		handleUpdateBookChapter,
		handleAddBook,
		handleDeleteBook,
		handleToggleFavorite,
	};
}

interface UseLibraryStateOptions {
	session: AuthSession;
	cloud?: SyncCloudAdapter;
	onBookMigrated: (localId: string, syncedBook: Book) => void;
	onChapterUpdatedInView: (
		bookId: string,
		replaceChapter: (chapters: Chapter[]) => Chapter[],
	) => void;
}

/**
 * Gom state danh mục EWA, sách cá nhân, yêu thích và tiến độ đọc (cùng toàn bộ phép gom
 * nhóm bộ sách `bookSetId` và đồng bộ cloud qua `SyncCloudAdapter`).
 */
export function useLibraryState({
	session,
	cloud = defaultSyncCloudAdapter,
	onBookMigrated,
	onChapterUpdatedInView,
}: UseLibraryStateOptions) {
	const depsRef = useRef({ session, cloud, onBookMigrated, onChapterUpdatedInView });
	depsRef.current = { session, cloud, onBookMigrated, onChapterUpdatedInView };

	const storeRef = useRef<ReturnType<typeof createLibraryStore> | null>(null);
	if (!storeRef.current) {
		storeRef.current = createLibraryStore({
			getSession: () => depsRef.current.session,
			getCloud: () => depsRef.current.cloud,
			getOnBookMigrated: () => depsRef.current.onBookMigrated,
			getOnChapterUpdatedInView: () => depsRef.current.onChapterUpdatedInView,
		});
	}
	const store = storeRef.current;

	const [catalogBooks, setCatalogBooks] = useState<Book[]>([]);
	const [catalogLoading, setCatalogLoading] = useState(true);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const [catalogReloadKey, setCatalogReloadKey] = useState(0);

	const { customBooks, favorites, progressMap } = useSyncExternalStore(
		store.subscribe,
		store.getSnapshot,
		store.getSnapshot,
	);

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

	useLayoutEffect(() => {
		store.setBookGrouping(
			(bookId) => displayBookByAnyId.get(bookId)?.id ?? bookId,
			variantsByDisplayId,
		);
	}, [displayBookByAnyId, variantsByDisplayId, store]);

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

	const retryCatalog = useCallback(() => {
		setCatalogReloadKey((key) => key + 1);
	}, []);

	return {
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
		pickBestProgressedVariant: store.pickBestProgressedVariant,
		getSyncSlice: store.getSyncSlice,
		applySyncPatch: store.applySyncPatch,
		reloadFromStorage: store.reloadFromStorage,
		resetState: store.resetState,
		handleSaveProgress: store.handleSaveProgress,
		handleUpdateBookChapter: store.handleUpdateBookChapter,
		handleAddBook: store.handleAddBook,
		handleDeleteBook: store.handleDeleteBook,
		handleToggleFavorite: store.handleToggleFavorite,
	};
}
