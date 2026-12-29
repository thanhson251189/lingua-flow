import type { Book, Chapter, ReadingProgress } from "../types/models";
import {
	loadPendingChapterSyncs,
	type PendingChapterSync,
	savePendingChapterSyncs,
} from "./storage";
import {
	defaultSyncCloudAdapter,
	filterOutPendingEntry,
	isCloudId,
	type SyncCloudAdapter,
	type SyncContext,
	type SyncStatePatch,
} from "./syncTypes";

/** Remap bookId và chapterId trong ReadingProgress khi sách local được đẩy lên cloud. */
export function migrateProgressForBook(
	oldProgress: ReadingProgress,
	oldBook: Book | undefined,
	syncedBook: Book,
): ReadingProgress {
	let chapterId = syncedBook.chapters[0]?.id ?? oldProgress.chapterId;
	if (oldBook) {
		const chapterIndex = oldBook.chapters.findIndex(
			(chapter) => chapter.id === oldProgress.chapterId,
		);
		if (chapterIndex >= 0 && syncedBook.chapters[chapterIndex]?.id) {
			chapterId = syncedBook.chapters[chapterIndex].id;
		}
	}
	return {
		...oldProgress,
		bookId: syncedBook.id,
		chapterId,
	};
}

/**
 * Giữ lại bản dịch chương cục bộ đang chờ đồng bộ (`pendingChapterSync`)
 * để fetch/realtime từ cloud không ghi đè bản dịch AI chưa kịp đẩy lên.
 */
export function preservePendingChapters(
	cloudBooks: Book[],
	localBooks: Book[],
	pendingEntries: PendingChapterSync[],
): Book[] {
	if (pendingEntries.length === 0) return cloudBooks;
	const pendingByBook = new Map<string, Set<string>>();
	for (const entry of pendingEntries) {
		const set = pendingByBook.get(entry.bookId) ?? new Set<string>();
		set.add(entry.chapterId);
		pendingByBook.set(entry.bookId, set);
	}
	const localById = new Map(localBooks.map((book) => [book.id, book]));
	return cloudBooks.map((cloudBook) => {
		const pendingChapterIds = pendingByBook.get(cloudBook.id);
		const localBook = localById.get(cloudBook.id);
		if (!pendingChapterIds || !localBook) return cloudBook;
		let changed = false;
		const nextChapters = cloudBook.chapters.map((cloudChapter) => {
			if (!pendingChapterIds.has(cloudChapter.id)) return cloudChapter;
			const localChapter = localBook.chapters.find((chapter) => chapter.id === cloudChapter.id);
			if (!localChapter) return cloudChapter;
			changed = true;
			return localChapter;
		});
		return changed ? { ...cloudBook, chapters: nextChapters } : cloudBook;
	});
}

async function flushPendingChapters(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	for (const pending of ctx.local.loadPendingChapterSyncs()) {
		const localChapter = ctx.local
			.getState()
			.customBooks.find((book) => book.id === pending.bookId)
			?.chapters.find((chapter) => chapter.id === pending.chapterId);
		if (!localChapter) {
			ctx.local.savePendingChapterSyncs(
				filterOutPendingEntry(ctx.local.loadPendingChapterSyncs(), pending),
			);
			continue;
		}
		try {
			await ctx.cloud.updateCloudChapter(pending.chapterId, localChapter, { throwOnError: true });
			ctx.local.savePendingChapterSyncs(
				filterOutPendingEntry(ctx.local.loadPendingChapterSyncs(), pending),
			);
		} catch (error) {
			hadError = true;
			console.warn("Không đẩy được bản dịch chương lên cloud:", error);
		}
	}
	return hadError;
}

async function cleanupDeletedBooks(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	for (const deletedId of [...ctx.local.getState().deletedBookIds]) {
		if (!isCloudId(deletedId)) continue;
		try {
			await ctx.cloud.deleteCloudBook(ctx.userId, deletedId, { throwOnError: true });
			const nextDeleted = new Set(ctx.local.getState().deletedBookIds);
			if (nextDeleted.delete(deletedId)) {
				ctx.local.applyPatch({ deletedBookIds: nextDeleted });
			}
		} catch (error) {
			hadError = true;
			console.warn("Không xóa được sách đã xóa trên cloud:", error);
		}
	}
	return hadError;
}

export async function syncCustomBooksStep(ctx: SyncContext): Promise<boolean> {
	let hadError = false;
	try {
		// Đẩy bù bản dịch chương chờ & dọn tombstone TRƯỚC khi kéo sách từ cloud.
		if (await flushPendingChapters(ctx)) hadError = true;
		if (await cleanupDeletedBooks(ctx)) hadError = true;
		if (!ctx.isCurrent()) return hadError;

		const [cloudBooksRaw, unsyncedLocal] = [
			await ctx.cloud.fetchCloudBooks(ctx.userId),
			ctx.local.getState().customBooks.filter((book) => !isCloudId(book.id)),
		];
		if (!ctx.isCurrent()) return hadError;

		const cloudBooks = preservePendingChapters(
			cloudBooksRaw.filter((book) => !ctx.local.getState().deletedBookIds.has(book.id)),
			ctx.local.getState().customBooks,
			ctx.local.loadPendingChapterSyncs(),
		);
		const uploadedBooks: Book[] = [];
		const syncedLocalIds = new Set(unsyncedLocal.map((book) => book.id));
		const migratedBooks = new Map<string, Book>();
		const originalById = new Map(unsyncedLocal.map((book) => [book.id, book]));

		for (const book of unsyncedLocal) {
			let synced: Book;
			try {
				synced = await ctx.cloud.saveCloudBook(ctx.userId, book, { throwOnError: true });
			} catch (error) {
				hadError = true;
				console.warn("Không đồng bộ được sách cá nhân mới lên cloud:", error);
				if (!ctx.local.getState().deletedBookIds.has(book.id)) {
					uploadedBooks.push(book);
				}
				continue;
			}
			if (!ctx.isCurrent()) return hadError;
			if (ctx.local.getState().deletedBookIds.has(book.id)) {
				const nextDeleted = new Set(ctx.local.getState().deletedBookIds);
				nextDeleted.delete(book.id);
				if (isCloudId(synced.id)) {
					nextDeleted.add(synced.id);
					ctx.local.applyPatch({ deletedBookIds: nextDeleted });
					try {
						await ctx.cloud.deleteCloudBook(ctx.userId, synced.id, { throwOnError: true });
						const afterDelete = new Set(ctx.local.getState().deletedBookIds);
						afterDelete.delete(synced.id);
						ctx.local.applyPatch({ deletedBookIds: afterDelete });
					} catch (error) {
						hadError = true;
						console.warn("Không xóa được sách đã xóa trên cloud:", error);
					}
				} else {
					ctx.local.applyPatch({ deletedBookIds: nextDeleted });
				}
				continue;
			}
			uploadedBooks.push(synced);
			if (synced.id !== book.id) {
				migratedBooks.set(book.id, synced);
			}
		}

		const latestState = ctx.local.getState();
		const cloudBookIds = new Set(cloudBooks.map((book) => book.id));
		const uploadedIds = new Set(uploadedBooks.map((book) => book.id));
		const extraInState = latestState.customBooks.filter(
			(book) =>
				!syncedLocalIds.has(book.id) &&
				!cloudBookIds.has(book.id) &&
				!uploadedIds.has(book.id) &&
				!latestState.deletedBookIds.has(book.id),
		);

		const patch: SyncStatePatch = {
			customBooks: [...uploadedBooks, ...cloudBooks, ...extraInState],
		};
		if (migratedBooks.size > 0) {
			const migratedProgress = { ...latestState.progressMap };
			for (const [oldId, synced] of migratedBooks) {
				const oldProg = migratedProgress[oldId];
				if (oldProg) {
					migratedProgress[synced.id] = migrateProgressForBook(
						oldProg,
						originalById.get(oldId),
						synced,
					);
					delete migratedProgress[oldId];
				}
			}
			patch.progressMap = migratedProgress;
			patch.favorites = [
				...new Set(latestState.favorites.map((id) => migratedBooks.get(id)?.id ?? id)),
			];
			patch.migratedBooks = migratedBooks;
		}
		ctx.local.applyPatch(patch);
		return hadError;
	} catch (error) {
		console.error("Không đồng bộ được sách cá nhân:", error);
		return true;
	}
}

const chapterWriteChains = new Map<string, Promise<unknown>>();

/**
 * Ghi dấu chờ đẩy bản dịch chương TRƯỚC khi gọi cloud và tuần tự hóa theo `chapterId`
 * để đợt dịch trước đến chậm không ghi đè đợt dịch cuối trên Supabase.
 */
export async function enqueueAndSyncChapterUpdate({
	bookId,
	chapter,
	isCurrent,
	cloud = defaultSyncCloudAdapter,
	loadPending = loadPendingChapterSyncs,
	savePending = savePendingChapterSyncs,
	now = () => new Date(),
}: {
	bookId: string;
	chapter: Chapter;
	isCurrent: () => boolean;
	cloud?: SyncCloudAdapter;
	loadPending?: () => PendingChapterSync[];
	savePending?: (entries: PendingChapterSync[]) => void;
	now?: () => Date;
}): Promise<{ ok: boolean }> {
	const entry: PendingChapterSync = {
		bookId,
		chapterId: chapter.id,
		updatedAt: now().toISOString(),
	};
	savePending([
		...loadPending().filter(
			(item) => !(item.bookId === entry.bookId && item.chapterId === entry.chapterId),
		),
		entry,
	]);
	const previous = chapterWriteChains.get(chapter.id) ?? Promise.resolve();
	const run = previous
		.catch(() => {})
		.then(async () => {
			try {
				await cloud.updateCloudChapter(chapter.id, chapter, { throwOnError: true });
				if (isCurrent()) {
					savePending(filterOutPendingEntry(loadPending(), entry));
				}
				return { ok: true };
			} catch (error) {
				console.warn("Không đẩy được bản dịch chương lên cloud:", error);
				return { ok: false };
			}
		});
	chapterWriteChains.set(chapter.id, run);
	try {
		return await run;
	} finally {
		if (chapterWriteChains.get(chapter.id) === run) {
			chapterWriteChains.delete(chapter.id);
		}
	}
}
