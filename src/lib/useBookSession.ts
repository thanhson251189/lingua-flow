import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Book, Chapter } from "../types/models";
import { loadBookChapters } from "./catalog";

export type BookNavDirection = "forward" | "back" | "fade";

export interface BookSessionSnapshot {
	activeBook: Book | null;
	detailBook: Book | null;
	openBookInDiscussion: boolean;
	loadingDetailChapters: boolean;
	readerAutoPlay: boolean;
	loadingBook: boolean;
	bookLoadError: string | null;
}

interface BookSessionStoreDeps {
	loadChapters: (book: Book) => Promise<Chapter[]>;
	navigate: (direction: BookNavDirection, update: () => void) => void;
	onRecordReadingMinutes: (minutes: number) => void;
	now?: () => number;
}

/**
 * Bộ điều khiển thuần (không phụ thuộc React) cho phiên mở sách (màn chi tiết + trình đọc),
 * chống tải chồng bằng token, đồng hồ tính phút đọc và cập nhật khi migrate UUID cloud.
 */
export function createBookSessionStore(deps: BookSessionStoreDeps) {
	const now = deps.now ?? (() => Date.now());
	let snapshot: BookSessionSnapshot = {
		activeBook: null,
		detailBook: null,
		openBookInDiscussion: false,
		loadingDetailChapters: false,
		readerAutoPlay: false,
		loadingBook: false,
		bookLoadError: null,
	};
	let detailLoadToken = 0;
	let readingLoadToken = 0;
	let readingStartedAt: number | null = null;
	const listeners = new Set<() => void>();

	const emit = (patch: Partial<BookSessionSnapshot>) => {
		snapshot = { ...snapshot, ...patch };
		for (const listener of listeners) {
			listener();
		}
	};

	const startReadingClock = () => {
		readingStartedAt = now();
	};

	const flushReadingClock = () => {
		const started = readingStartedAt;
		readingStartedAt = null;
		if (!started) {
			return;
		}
		const minutes = Math.round((now() - started) / 60000);
		if (minutes >= 1) {
			deps.onRecordReadingMinutes(minutes);
		}
	};

	const handleVisibilityChange = (hidden: boolean) => {
		if (hidden) {
			flushReadingClock();
		} else if (snapshot.activeBook) {
			readingStartedAt = now();
		}
	};

	const handleBookMigrated = (localId: string, syncedBook: Book) => {
		const patch: Partial<BookSessionSnapshot> = {};
		if (snapshot.activeBook?.id === localId) {
			patch.activeBook = syncedBook;
		}
		if (snapshot.detailBook?.id === localId) {
			patch.detailBook = syncedBook;
		}
		if (patch.activeBook || patch.detailBook) {
			emit(patch);
		}
	};

	const handleChapterUpdatedInView = (
		bookId: string,
		replaceChapter: (chapters: Book["chapters"]) => Book["chapters"],
	) => {
		const patch: Partial<BookSessionSnapshot> = {};
		if (snapshot.activeBook?.id === bookId) {
			patch.activeBook = {
				...snapshot.activeBook,
				chapters: replaceChapter(snapshot.activeBook.chapters),
			};
		}
		// Giữ cả trang chi tiết và sách cá nhân đồng bộ đúng bookId (không ghi nhầm sang sách mới mở).
		if (snapshot.detailBook?.id === bookId) {
			patch.detailBook = {
				...snapshot.detailBook,
				chapters: replaceChapter(snapshot.detailBook.chapters),
			};
		}
		if (patch.activeBook || patch.detailBook) {
			emit(patch);
		}
	};

	/**
	 * Mở trang chi tiết và tải trước nội dung để đếm từ mới.
	 * Khi mở từ Thư viện ("Đọc tiếp"), chọn biến thể có tiến độ cao nhất của cùng bộ sách.
	 */
	const openBookDetail = (
		book: Book,
		pickBestVariant: (book: Book) => Book,
		options?: { autoPickProgressedVariant?: boolean },
	) => {
		const autoPick = options?.autoPickProgressedVariant ?? true;
		const targetBook = autoPick ? pickBestVariant(book) : book;

		const token = ++detailLoadToken;
		deps.navigate("forward", () => {
			emit({
				detailBook: targetBook,
				bookLoadError: null,
				loadingDetailChapters: targetBook.chapters.length === 0,
			});
		});
		if (targetBook.chapters.length > 0) {
			return;
		}

		void deps
			.loadChapters(targetBook)
			.then((chapters) => {
				if (detailLoadToken !== token) return;
				if (snapshot.detailBook?.id === targetBook.id) {
					emit({ detailBook: { ...snapshot.detailBook, chapters } });
				}
			})
			.catch((error: unknown) => {
				console.error("Không tải trước được nội dung sách:", error);
			})
			.finally(() => {
				if (detailLoadToken === token) {
					emit({ loadingDetailChapters: false });
				}
			});
	};

	/** Vào đọc từ trang chi tiết; `autoPlay` dùng cho nút "Nghe". */
	const startReading = async (book: Book, autoPlay = false) => {
		if (snapshot.loadingBook) {
			return;
		}
		if (book.chapters.length > 0) {
			deps.navigate("forward", () => {
				emit({
					activeBook: book,
					readerAutoPlay: autoPlay,
					bookLoadError: null,
				});
				startReadingClock();
			});
			return;
		}

		const token = ++readingLoadToken;
		emit({ bookLoadError: null, readerAutoPlay: autoPlay, loadingBook: true });
		try {
			const chapters = await deps.loadChapters(book);
			if (readingLoadToken !== token) {
				return;
			}
			deps.navigate("forward", () => {
				emit({ activeBook: { ...book, chapters } });
				startReadingClock();
			});
		} catch (error) {
			if (readingLoadToken !== token) {
				return;
			}
			emit({
				bookLoadError: error instanceof Error ? error.message : "Không tải được nội dung truyện.",
			});
		} finally {
			if (readingLoadToken === token) {
				emit({ loadingBook: false });
			}
		}
	};

	const backFromDetail = () => {
		detailLoadToken += 1;
		readingLoadToken += 1;
		deps.navigate("back", () => {
			emit({
				detailBook: null,
				loadingDetailChapters: false,
				loadingBook: false,
				openBookInDiscussion: false,
			});
		});
	};

	const backFromReader = () => {
		deps.navigate("back", () => {
			flushReadingClock();
			emit({
				activeBook: null,
				openBookInDiscussion: false,
			});
		});
	};

	const discussActiveBook = () => {
		const target = snapshot.activeBook;
		if (!target) return;
		deps.navigate("back", () => {
			flushReadingClock();
			emit({
				activeBook: null,
				detailBook: target,
				openBookInDiscussion: true,
			});
		});
	};

	/** Đóng mọi màn sách (dùng khi mở Cài đặt hoặc đăng xuất). */
	const closeBooks = () => {
		detailLoadToken += 1;
		readingLoadToken += 1;
		flushReadingClock();
		emit({
			activeBook: null,
			detailBook: null,
			loadingDetailChapters: false,
			loadingBook: false,
			openBookInDiscussion: false,
		});
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		getSnapshot: () => snapshot,
		openBookDetail,
		startReading,
		backFromDetail,
		backFromReader,
		discussActiveBook,
		closeBooks,
		handleBookMigrated,
		handleChapterUpdatedInView,
		handleVisibilityChange,
		flushReadingClock,
	};
}

interface UseBookSessionOptions {
	navigate: (direction: BookNavDirection, update: () => void) => void;
	onRecordReadingMinutes: (minutes: number) => void;
}

/**
 * Quản lý phiên mở sách (màn chi tiết + trình đọc), chống tải chồng bằng token,
 * đồng hồ tính phút đọc (chốt khi ẩn tab/đóng app) và đồng bộ sách khi migrate UUID cloud.
 */
export function useBookSession({ navigate, onRecordReadingMinutes }: UseBookSessionOptions) {
	const depsRef = useRef({ navigate, onRecordReadingMinutes });
	depsRef.current = { navigate, onRecordReadingMinutes };

	const storeRef = useRef<ReturnType<typeof createBookSessionStore> | null>(null);
	if (!storeRef.current) {
		storeRef.current = createBookSessionStore({
			loadChapters: loadBookChapters,
			navigate: (direction, update) => depsRef.current.navigate(direction, update),
			onRecordReadingMinutes: (minutes) => depsRef.current.onRecordReadingMinutes(minutes),
		});
	}
	const store = storeRef.current;

	const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

	// Chốt phút đọc khi ẩn tab/đóng app (không mất phút khi thoát thẳng, không cộng ảo lúc khóa máy ngủ).
	useEffect(() => {
		const onVisibility = () => {
			store.handleVisibilityChange(document.visibilityState === "hidden");
		};
		const onPageHide = () => {
			store.flushReadingClock();
		};
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("pagehide", onPageHide);
		return () => {
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("pagehide", onPageHide);
		};
	}, [store]);

	return {
		...state,
		handleBookMigrated: store.handleBookMigrated,
		handleChapterUpdatedInView: store.handleChapterUpdatedInView,
		openBookDetail: store.openBookDetail,
		startReading: store.startReading,
		backFromDetail: store.backFromDetail,
		backFromReader: store.backFromReader,
		discussActiveBook: store.discussActiveBook,
		closeBooks: store.closeBooks,
	};
}
