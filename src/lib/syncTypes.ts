import type { Book, Chapter, ReadingProgress, SavedWord, WordReviewLog } from "../types/models";
import {
	deleteCloudBook,
	deleteCloudWord,
	fetchCloudBooks,
	fetchCloudProgress,
	fetchCloudReviewLogs,
	fetchCloudWords,
	fetchUserState,
	isCloudId,
	pushReviewLogs,
	type RealtimeSyncCallbacks,
	saveCloudBook,
	subscribeUserRealtime,
	updateCloudChapter,
	upsertCloudWord,
	upsertCloudWordsBatch,
	upsertUserState,
} from "./cloudSync";
import type { CourseProgress } from "./courseProgress";
import type { ShopInventory } from "./shop";
import type { PendingChapterSync } from "./storage";
import type { UserStats } from "./userStats";
import type { WordStatesMap } from "./wordStates";

export { isCloudId };

export function isProgressMapEqual(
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

export interface SyncableUserState {
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	customBooks: Book[];
	progressMap: Record<string, ReadingProgress>;
	courseProgress: CourseProgress;
	stats: UserStats;
	favorites: string[];
	inventory: ShopInventory;
	deletedBookIds: ReadonlySet<string>;
	deletedWordKeys?: ReadonlySet<string>;
}

export interface SyncStatePatch {
	savedWords?: SavedWord[];
	wordStates?: WordStatesMap;
	customBooks?: Book[];
	progressMap?: Record<string, ReadingProgress>;
	courseProgress?: CourseProgress;
	stats?: UserStats;
	favorites?: string[];
	inventory?: ShopInventory;
	deletedBookIds?: Set<string>;
	deletedWordKeys?: Set<string>;
	/** Bản đồ oldLocalBookId → Book đã có UUID cloud để cập nhật màn đọc/chi tiết đang mở. */
	migratedBooks?: ReadonlyMap<string, Book>;
}

/** Seam tới tầng cloud (Supabase thật ở production, adapter trong bộ nhớ khi test). */
export interface SyncCloudAdapter {
	fetchCloudWords(userId: string): Promise<SavedWord[]>;
	upsertCloudWord(
		userId: string,
		word: SavedWord,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	deleteCloudWord(
		userId: string,
		normalizedWord: string,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	upsertCloudWordsBatch(userId: string, words: SavedWord[]): Promise<void>;
	fetchCloudReviewLogs(userId: string): Promise<WordReviewLog[]>;
	pushReviewLogs(userId: string, logs: WordReviewLog[]): Promise<void>;
	fetchUserState(userId: string, key: string): Promise<unknown | null>;
	upsertUserState(
		userId: string,
		key: string,
		data: unknown,
		options?: { throwOnError?: boolean },
	): Promise<unknown>;
	updateCloudChapter(
		chapterId: string,
		chapter: Chapter,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	deleteCloudBook(
		userId: string,
		bookId: string,
		options?: { throwOnError?: boolean },
	): Promise<void>;
	fetchCloudBooks(userId: string): Promise<Book[]>;
	saveCloudBook(userId: string, book: Book, options?: { throwOnError?: boolean }): Promise<Book>;
	fetchCloudProgress(userId: string): Promise<Record<string, ReadingProgress>>;
	subscribeUserRealtime(userId: string, callbacks: RealtimeSyncCallbacks): () => void;
}

/** Seam tới tầng lưu trữ cục bộ + React state của App. */
export interface SyncLocalStoreAdapter {
	getState(): SyncableUserState;
	applyPatch(patch: SyncStatePatch): void;
	loadReviewLogs(): WordReviewLog[];
	saveReviewLogs(logs: WordReviewLog[]): void;
	loadPendingChapterSyncs(): PendingChapterSync[];
	savePendingChapterSyncs(entries: PendingChapterSync[]): void;
}

function createDefaultSyncCloudAdapter(): SyncCloudAdapter {
	return {
		fetchCloudWords,
		upsertCloudWord,
		deleteCloudWord,
		upsertCloudWordsBatch,
		fetchCloudReviewLogs,
		pushReviewLogs,
		fetchUserState,
		upsertUserState,
		updateCloudChapter,
		deleteCloudBook,
		fetchCloudBooks,
		saveCloudBook,
		fetchCloudProgress,
		subscribeUserRealtime,
	};
}

export const defaultSyncCloudAdapter: SyncCloudAdapter = createDefaultSyncCloudAdapter();

export interface SyncContext {
	userId: string;
	isCurrent: () => boolean;
	local: SyncLocalStoreAdapter;
	cloud: SyncCloudAdapter;
	now: () => Date;
}

export function filterOutPendingEntry(
	entries: PendingChapterSync[],
	target: PendingChapterSync,
): PendingChapterSync[] {
	return entries.filter(
		(item) =>
			!(
				item.bookId === target.bookId &&
				item.chapterId === target.chapterId &&
				item.updatedAt === target.updatedAt
			),
	);
}
