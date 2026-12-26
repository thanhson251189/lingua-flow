import { useMemo, useRef, useSyncExternalStore } from "react";
import type { ReviewMode, SavedWord, WordReviewLog } from "../types/models";
import { isMasteredWord, reviewWordWithFsrs, type SrsGrade, setWordMastered } from "./fsrs";
import { computeTodayReviewBudget } from "./fsrsPlan";
import { appendReviewLogs, loadReviewLogs, markReviewLogUndone } from "./reviewLogs";
import {
	loadDeletedWordKeys,
	loadSavedWords,
	loadWordStates,
	saveDeletedWordKeys,
	saveSavedWords,
	saveWordStates,
} from "./storage";
import {
	defaultSyncCloudAdapter,
	type SyncableUserState,
	type SyncCloudAdapter,
	type SyncStatePatch,
} from "./syncEngine";
import { mergeSavedWord } from "./text";
import { selectTutorFocusWords } from "./tutorEvidence";
import type { AuthSession } from "./useAccountSync";
import type { WordStatesMap } from "./wordStates";

export interface LastReviewUndo {
	word: string;
	previous: SavedWord;
	/** Snapshot sau lần chấm; nếu từ đã đổi tiếp thì không được ghi đè trạng thái mới bằng bản cũ. */
	after: SavedWord;
	logId: string;
}

export interface VocabularySnapshot {
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	reviewUndo: LastReviewUndo | null;
	reviewLogs: WordReviewLog[];
}

interface VocabularyStoreDeps {
	getSession: () => AuthSession;
	getCloud: () => SyncCloudAdapter;
	getFsrsWeights?: () => readonly number[] | null | undefined;
}

/**
 * Bộ điều khiển thuần (không phụ thuộc React) cho sổ từ, trạng thái từ đã biết/bỏ qua
 * và lịch sử ôn FSRS-6 — kiểm thử trực tiếp qua `SyncCloudAdapter` giả trong Node.
 */
export function createVocabularyStore(deps: VocabularyStoreDeps) {
	let savedWords = loadSavedWords();
	let wordStates = loadWordStates();
	let deletedWordKeys = new Set<string>(loadDeletedWordKeys());
	let reviewUndo: LastReviewUndo | null = null;
	let reviewLogs = loadReviewLogs();
	let snapshot: VocabularySnapshot = { savedWords, wordStates, reviewUndo, reviewLogs };
	const listeners = new Set<() => void>();

	const persistDeletedWordKeys = () => {
		saveDeletedWordKeys([...deletedWordKeys]);
	};

	const clearDeletedWordKeys = (keys: string[]) => {
		let changed = false;
		for (const key of keys) {
			if (deletedWordKeys.delete(key)) {
				changed = true;
			}
		}
		if (changed) {
			persistDeletedWordKeys();
		}
	};

	const emit = () => {
		snapshot = { savedWords, wordStates, reviewUndo, reviewLogs };
		for (const listener of listeners) {
			listener();
		}
	};

	const updateSavedWords = (next: SavedWord[]) => {
		savedWords = next;
		saveSavedWords(next);
		emit();
	};

	const updateWordStates = (next: WordStatesMap) => {
		wordStates = next;
		saveWordStates(next);
		emit();
	};

	const setReviewUndo = (next: LastReviewUndo | null) => {
		if (reviewUndo === next) return;
		reviewUndo = next;
		emit();
	};

	const getSyncSlice = (): Pick<
		SyncableUserState,
		"savedWords" | "wordStates" | "deletedWordKeys"
	> => ({
		savedWords,
		wordStates,
		deletedWordKeys,
	});

	const applySyncPatch = (patch: SyncStatePatch) => {
		if (patch.deletedWordKeys) {
			deletedWordKeys = patch.deletedWordKeys;
			persistDeletedWordKeys();
		}
		if (patch.savedWords) {
			savedWords = patch.savedWords;
			saveSavedWords(patch.savedWords);
		}
		if (patch.wordStates) {
			wordStates = patch.wordStates;
			saveWordStates(patch.wordStates);
		}
		reviewLogs = loadReviewLogs();
		emit();
	};

	const reloadFromStorage = () => {
		deletedWordKeys = new Set<string>(loadDeletedWordKeys());
		savedWords = loadSavedWords();
		wordStates = loadWordStates();
		reviewLogs = loadReviewLogs();
		emit();
	};

	const resetState = () => {
		deletedWordKeys = new Set<string>();
		savedWords = [];
		wordStates = {};
		reviewUndo = null;
		reviewLogs = [];
		emit();
	};

	const handleSaveWord = (word: SavedWord) => {
		clearDeletedWordKeys([word.normalizedWord]);
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		const existing = savedWords.find((item) => item.normalizedWord === word.normalizedWord);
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
				savedWords.map((item) => (item.normalizedWord === word.normalizedWord ? merged : item)),
			);
			if (userId) {
				session.syncCloudWrite(
					cloud.upsertCloudWord(userId, merged, { throwOnError: true }),
					"Không đồng bộ được từ vừa lưu",
				);
			}
			return;
		}
		updateSavedWords([word, ...savedWords]);
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertCloudWord(userId, word, { throwOnError: true }),
				"Không đồng bộ được từ vừa lưu",
			);
		}
	};

	/** Cập nhật trạng thái known/ignored: lưu máy ngay, đẩy user_state khi đã đăng nhập. */
	const handleWordStatesChange = (next: WordStatesMap) => {
		const session = deps.getSession();
		const cloud = deps.getCloud();
		updateWordStates(next);
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertUserState(userId, "wordStates", next, { throwOnError: true }),
				"Không đồng bộ được trạng thái từ vựng",
			);
		}
	};

	const handleRemoveWord = (normalizedWord: string) => {
		const session = deps.getSession();
		const cloud = deps.getCloud();
		deletedWordKeys.add(normalizedWord);
		persistDeletedWordKeys();
		updateSavedWords(savedWords.filter((item) => item.normalizedWord !== normalizedWord));
		const targetUserId = session.getUserId();
		if (targetUserId) {
			void cloud
				.deleteCloudWord(targetUserId, normalizedWord, { throwOnError: true })
				.then(() => {
					if (
						deps.getSession().getUserId() === targetUserId &&
						deletedWordKeys.delete(normalizedWord)
					) {
						persistDeletedWordKeys();
					}
				})
				.catch((error: unknown) => {
					if (deps.getSession().getUserId() === targetUserId) {
						deps.getSession().markSyncError();
					}
					console.warn("Không xóa được từ trên cloud:", error);
				});
		}
	};

	const handleToggleMastered = (normalizedWord: string) => {
		const target = savedWords.find((item) => item.normalizedWord === normalizedWord);
		if (!target) {
			return;
		}
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const updated: SavedWord = setWordMastered(target, !isMasteredWord(target), new Date());
		savedWords = savedWords.map((item) =>
			item.normalizedWord === normalizedWord ? updated : item,
		);
		saveSavedWords(savedWords);
		reviewUndo = null;
		emit();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được trạng thái thuộc từ",
			);
		}
	};

	const handleAddWordsBatch = (words: SavedWord[]) => {
		const seen = new Set(savedWords.map((word) => word.normalizedWord));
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
		clearDeletedWordKeys(fresh.map((word) => word.normalizedWord));
		const session = deps.getSession();
		const cloud = deps.getCloud();
		updateSavedWords([...fresh, ...savedWords]);
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertCloudWordsBatch(userId, fresh),
				"Không đồng bộ được lô từ vựng lên cloud",
			);
		}
	};

	/** Flashcard: 4 mức Again/Hard/Good/Easy → FSRS, log ngay từng thẻ. */
	const handleReviewWord = (word: SavedWord, grade: SrsGrade, mode: ReviewMode = "flashcard") => {
		const outcome = reviewWordWithFsrs(word, grade, new Date(), {
			mode,
			source: "manual",
			weights: deps.getFsrsWeights?.(),
		});
		const updated = outcome.word;
		const previous = savedWords.find((item) => item.normalizedWord === updated.normalizedWord);
		savedWords = savedWords.map((item) =>
			item.normalizedWord === updated.normalizedWord ? updated : item,
		);
		saveSavedWords(savedWords);
		appendReviewLogs(outcome.log);
		reviewLogs = loadReviewLogs();
		if (previous) {
			reviewUndo = { word: updated.word, previous, after: updated, logId: outcome.log.id };
		}
		emit();
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được tiến độ ôn từ",
			);
			session.syncCloudWrite(
				cloud.pushReviewLogs(userId, [outcome.log]),
				"Không đồng bộ được nhật ký ôn từ",
			);
		}
	};

	/** Hoàn tác lần chấm gần nhất: khôi phục nguyên trạng SavedWord và đánh dấu log đã hủy. */
	const handleUndoLastReview = () => {
		const pending = reviewUndo;
		if (!pending) return;
		const current = savedWords.find(
			(item) => item.normalizedWord === pending.previous.normalizedWord,
		);
		// Nếu từ đã được chấm lại theo lô / đổi trạng thái thuộc / sync khác thì snapshot đã cũ.
		if (!current || current !== pending.after) {
			setReviewUndo(null);
			return;
		}
		// Nâng srsUpdatedAt để đồng bộ LWW / echo Realtime không hoàn ngược lại lần chấm vừa hủy.
		const restored: SavedWord = {
			...pending.previous,
			srsUpdatedAt: new Date().toISOString(),
		};
		savedWords = savedWords.map((item) =>
			item.normalizedWord === pending.previous.normalizedWord ? restored : item,
		);
		saveSavedWords(savedWords);
		const changed = markReviewLogUndone(pending.logId);
		reviewUndo = null;
		if (changed) {
			reviewLogs = loadReviewLogs();
		}
		emit();
		if (!changed) return;
		const undoneLog = reviewLogs.find((log) => log.id === pending.logId);
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId && undoneLog) {
			session.syncCloudWrite(
				cloud.upsertCloudWord(userId, restored, { throwOnError: true }),
				"Không đồng bộ được hoàn tác tiến độ ôn từ",
			);
			session.syncCloudWrite(
				cloud.pushReviewLogs(userId, [undoneLog]),
				"Không đồng bộ được hoàn tác nhật ký ôn",
			);
		}
	};

	/** Người học xác nhận đã tự dùng đúng một từ đến hạn trong câu trả lời cho gia sư. */
	const handleConfirmTutorWord = (normalizedWord: string) => {
		const word = savedWords.find((item) => item.normalizedWord === normalizedWord);
		if (!word) return;
		handleReviewWord(word, 3, "tutor");
	};

	/** Quiz/cloze: đúng lần đầu → Good, sai → Again. Ghi log theo lô sau phiên. */
	const handleReviewWordsBatch = (
		results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>,
	) => {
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
				weights: deps.getFsrsWeights?.(),
			});
			updatedMap.set(result.word.normalizedWord, outcome.word);
			logs.push(outcome.log);
		}
		const updatedWords = [...updatedMap.values()];
		savedWords = savedWords.map((item) => updatedMap.get(item.normalizedWord) ?? item);
		saveSavedWords(savedWords);
		reviewUndo = null;
		appendReviewLogs(logs);
		reviewLogs = loadReviewLogs();
		emit();
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId && updatedWords.length > 0) {
			session.syncCloudWrite(
				cloud.upsertCloudWordsBatch(userId, updatedWords),
				"Không đồng bộ được tiến độ ôn lô từ vựng",
			);
			session.syncCloudWrite(
				cloud.pushReviewLogs(userId, logs),
				"Không đồng bộ được nhật ký ôn lô",
			);
		}
	};

	const handleRescheduleWords = (nextWords: SavedWord[], changedWords: SavedWord[]) => {
		if (changedWords.length === 0) {
			return;
		}
		savedWords = nextWords;
		saveSavedWords(savedWords);
		reviewUndo = null;
		emit();
		const session = deps.getSession();
		const cloud = deps.getCloud();
		const userId = session.getUserId();
		if (userId) {
			session.syncCloudWrite(
				cloud.upsertCloudWordsBatch(userId, changedWords),
				"Không đồng bộ được lịch giãn tải từ vựng",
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
		setReviewUndo,
		getSyncSlice,
		applySyncPatch,
		reloadFromStorage,
		resetState,
		handleSaveWord,
		handleWordStatesChange,
		handleRemoveWord,
		handleToggleMastered,
		handleAddWordsBatch,
		handleReviewWord,
		handleUndoLastReview,
		handleConfirmTutorWord,
		handleReviewWordsBatch,
		handleRescheduleWords,
	};
}

interface UseVocabularyStateOptions {
	session: AuthSession;
	cloud?: SyncCloudAdapter;
	fsrsWeights?: readonly number[] | null;
	dailyReviewLimit?: number;
}

/**
 * Gom toàn bộ state & thao tác sổ từ, trạng thái từ đã biết/bỏ qua và lịch sử ôn FSRS-6
 * (lưu cục bộ ngay lập tức, đẩy cloud qua `SyncCloudAdapter` nếu đã đăng nhập).
 */
export function useVocabularyState({
	session,
	cloud = defaultSyncCloudAdapter,
	fsrsWeights,
	dailyReviewLimit = 0,
}: UseVocabularyStateOptions) {
	const depsRef = useRef({ session, cloud, fsrsWeights });
	depsRef.current = { session, cloud, fsrsWeights };

	const storeRef = useRef<ReturnType<typeof createVocabularyStore> | null>(null);
	if (!storeRef.current) {
		storeRef.current = createVocabularyStore({
			getSession: () => depsRef.current.session,
			getCloud: () => depsRef.current.cloud,
			getFsrsWeights: () => depsRef.current.fsrsWeights,
		});
	}
	const store = storeRef.current;

	const { savedWords, wordStates, reviewUndo, reviewLogs } = useSyncExternalStore(
		store.subscribe,
		store.getSnapshot,
		store.getSnapshot,
	);

	const tutorFocusWords = useMemo(
		() => selectTutorFocusWords(savedWords, wordStates, new Date(), 4),
		[savedWords, wordStates],
	);

	const reviewBudget = useMemo(
		() => computeTodayReviewBudget(savedWords, reviewLogs, dailyReviewLimit),
		[savedWords, reviewLogs, dailyReviewLimit],
	);

	return {
		savedWords,
		wordStates,
		reviewUndo,
		setReviewUndo: store.setReviewUndo,
		tutorFocusWords,
		reviewBudget,
		getSyncSlice: store.getSyncSlice,
		applySyncPatch: store.applySyncPatch,
		reloadFromStorage: store.reloadFromStorage,
		resetState: store.resetState,
		handleSaveWord: store.handleSaveWord,
		handleWordStatesChange: store.handleWordStatesChange,
		handleRemoveWord: store.handleRemoveWord,
		handleToggleMastered: store.handleToggleMastered,
		handleAddWordsBatch: store.handleAddWordsBatch,
		handleReviewWord: store.handleReviewWord,
		handleUndoLastReview: store.handleUndoLastReview,
		handleConfirmTutorWord: store.handleConfirmTutorWord,
		handleReviewWordsBatch: store.handleReviewWordsBatch,
		handleRescheduleWords: store.handleRescheduleWords,
	};
}
