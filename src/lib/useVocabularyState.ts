import { type RefObject, useCallback, useMemo, useRef, useState } from "react";
import type { ReviewMode, SavedWord, WordReviewLog } from "../types/models";
import {
	deleteCloudWord,
	pushReviewLogs,
	upsertCloudWord,
	upsertCloudWordsBatch,
	upsertUserState,
} from "./cloudSync";
import { isMasteredWord, reviewWordWithFsrs, type SrsGrade, setWordMastered } from "./fsrs";
import { appendReviewLogs, loadReviewLogs, markReviewLogUndone } from "./reviewLogs";
import { loadSavedWords, loadWordStates, saveSavedWords, saveWordStates } from "./storage";
import { mergeSavedWord } from "./text";
import { selectTutorFocusWords } from "./tutorEvidence";
import type { WordStatesMap } from "./wordStates";

export interface LastReviewUndo {
	word: string;
	previous: SavedWord;
	/** Snapshot sau lần chấm; nếu từ đã đổi tiếp thì không được ghi đè trạng thái mới bằng bản cũ. */
	after: SavedWord;
	logId: string;
}

interface UseVocabularyStateOptions {
	userIdRef: RefObject<string | null>;
	syncCloudWrite: (task: Promise<unknown>, label: string) => void;
}

/**
 * Gom toàn bộ state & thao tác sổ từ, trạng thái từ đã biết/bỏ qua và lịch sử ôn FSRS-6
 * (lưu cục bộ ngay lập tức, đẩy cloud nếu đã đăng nhập).
 */
export function useVocabularyState({ userIdRef, syncCloudWrite }: UseVocabularyStateOptions) {
	const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
	const [wordStates, setWordStates] = useState<WordStatesMap>(() => loadWordStates());
	const [reviewUndo, setReviewUndo] = useState<LastReviewUndo | null>(null);

	const savedWordsRef = useRef(savedWords);
	const wordStatesRef = useRef(wordStates);
	wordStatesRef.current = wordStates;

	const updateSavedWords = useCallback((next: SavedWord[]) => {
		savedWordsRef.current = next;
		setSavedWords(next);
		saveSavedWords(next);
	}, []);

	const applySyncedSavedWords = useCallback((next: SavedWord[]) => {
		savedWordsRef.current = next;
		setSavedWords(next);
		saveSavedWords(next);
	}, []);

	const applySyncedWordStates = useCallback((next: WordStatesMap) => {
		wordStatesRef.current = next;
		setWordStates(next);
		saveWordStates(next);
	}, []);

	const reloadVocabularyFromStorage = useCallback(() => {
		const nextWords = loadSavedWords();
		savedWordsRef.current = nextWords;
		setSavedWords(nextWords);

		const nextWordStates = loadWordStates();
		wordStatesRef.current = nextWordStates;
		setWordStates(nextWordStates);
	}, []);

	const resetVocabularyState = useCallback(() => {
		savedWordsRef.current = [];
		setSavedWords([]);

		wordStatesRef.current = {};
		setWordStates({});

		setReviewUndo(null);
	}, []);

	function handleSaveWord(word: SavedWord) {
		const userId = userIdRef.current;
		const existing = savedWordsRef.current.find(
			(item) => item.normalizedWord === word.normalizedWord,
		);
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
				savedWordsRef.current.map((item) =>
					item.normalizedWord === word.normalizedWord ? merged : item,
				),
			);
			if (userId) {
				syncCloudWrite(
					upsertCloudWord(userId, merged, { throwOnError: true }),
					"Không đồng bộ được từ vừa lưu",
				);
			}
			return;
		}
		updateSavedWords([word, ...savedWordsRef.current]);
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, word, { throwOnError: true }),
				"Không đồng bộ được từ vừa lưu",
			);
		}
	}

	/** Cập nhật trạng thái known/ignored: lưu máy ngay, đẩy user_state khi đã đăng nhập. */
	function handleWordStatesChange(next: WordStatesMap) {
		wordStatesRef.current = next;
		setWordStates(next);
		saveWordStates(next);
		if (userIdRef.current) {
			syncCloudWrite(
				upsertUserState(userIdRef.current, "wordStates", next, { throwOnError: true }),
				"Không đồng bộ được trạng thái từ vựng",
			);
		}
	}

	function handleRemoveWord(normalizedWord: string) {
		const next = savedWordsRef.current.filter((item) => item.normalizedWord !== normalizedWord);
		updateSavedWords(next);
		const userId = userIdRef.current;
		if (userId) {
			syncCloudWrite(
				deleteCloudWord(userId, normalizedWord, { throwOnError: true }),
				"Không xóa được từ trên cloud",
			);
		}
	}

	function handleToggleMastered(normalizedWord: string) {
		const current = savedWordsRef.current;
		const target = current.find((item) => item.normalizedWord === normalizedWord);
		if (!target) {
			return;
		}
		const updated: SavedWord = setWordMastered(target, !isMasteredWord(target), new Date());
		updateSavedWords(
			current.map((item) => (item.normalizedWord === normalizedWord ? updated : item)),
		);
		setReviewUndo(null);
		const userId = userIdRef.current;
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được trạng thái thuộc từ",
			);
		}
	}

	function handleAddWordsBatch(words: SavedWord[]) {
		const seen = new Set(savedWordsRef.current.map((word) => word.normalizedWord));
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
		updateSavedWords([...fresh, ...savedWordsRef.current]);
		const userId = userIdRef.current;
		if (userId) {
			syncCloudWrite(
				upsertCloudWordsBatch(userId, fresh),
				"Không đồng bộ được lô từ vựng lên cloud",
			);
		}
	}

	/** Flashcard: 4 mức Again/Hard/Good/Easy → FSRS, log ngay từng thẻ. */
	function handleReviewWord(word: SavedWord, grade: SrsGrade, mode: ReviewMode = "flashcard") {
		const outcome = reviewWordWithFsrs(word, grade, new Date(), {
			mode,
			source: "manual",
		});
		const updated = outcome.word;
		const previous = savedWordsRef.current.find(
			(item) => item.normalizedWord === updated.normalizedWord,
		);
		const next = savedWordsRef.current.map((item) =>
			item.normalizedWord === updated.normalizedWord ? updated : item,
		);
		updateSavedWords(next);
		appendReviewLogs(outcome.log);
		if (previous) {
			setReviewUndo({ word: updated.word, previous, after: updated, logId: outcome.log.id });
		}
		const userId = userIdRef.current;
		if (userId) {
			syncCloudWrite(
				upsertCloudWord(userId, updated, { throwOnError: true }),
				"Không đồng bộ được tiến độ ôn từ",
			);
			syncCloudWrite(pushReviewLogs(userId, [outcome.log]), "Không đồng bộ được nhật ký ôn từ");
		}
	}

	/** Hoàn tác lần chấm gần nhất: khôi phục nguyên trạng SavedWord và đánh dấu log đã hủy. */
	function handleUndoLastReview() {
		const pending = reviewUndo;
		if (!pending) return;
		const current = savedWordsRef.current.find(
			(item) => item.normalizedWord === pending.previous.normalizedWord,
		);
		// Nếu từ đã được chấm lại theo lô / đổi trạng thái thuộc / sync khác thì snapshot đã cũ.
		if (!current || current !== pending.after) {
			setReviewUndo(null);
			return;
		}
		const next = savedWordsRef.current.map((item) =>
			item.normalizedWord === pending.previous.normalizedWord ? pending.previous : item,
		);
		updateSavedWords(next);
		const changed = markReviewLogUndone(pending.logId);
		setReviewUndo(null);
		if (!changed) return;
		const undoneLog = loadReviewLogs().find((log) => log.id === pending.logId);
		const userId = userIdRef.current;
		if (userId && undoneLog) {
			syncCloudWrite(
				upsertCloudWord(userId, pending.previous, { throwOnError: true }),
				"Không đồng bộ được hoàn tác tiến độ ôn từ",
			);
			syncCloudWrite(pushReviewLogs(userId, [undoneLog]), "Không đồng bộ được hoàn tác nhật ký ôn");
		}
	}

	/** Người học xác nhận đã tự dùng đúng một từ đến hạn trong câu trả lời cho gia sư. */
	function handleConfirmTutorWord(normalizedWord: string) {
		const word = savedWordsRef.current.find((item) => item.normalizedWord === normalizedWord);
		if (!word) return;
		handleReviewWord(word, 3, "tutor");
	}

	/** Quiz/cloze: đúng lần đầu → Good, sai → Again. Ghi log theo lô sau phiên. */
	function handleReviewWordsBatch(
		results: Array<{ word: SavedWord; grade: SrsGrade; mode?: ReviewMode }>,
	) {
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
			});
			updatedMap.set(result.word.normalizedWord, outcome.word);
			logs.push(outcome.log);
		}
		const updatedWords = [...updatedMap.values()];
		const next = savedWordsRef.current.map((item) => updatedMap.get(item.normalizedWord) ?? item);
		updateSavedWords(next);
		setReviewUndo(null);
		appendReviewLogs(logs);
		const userId = userIdRef.current;
		if (userId && updatedWords.length > 0) {
			syncCloudWrite(
				upsertCloudWordsBatch(userId, updatedWords),
				"Không đồng bộ được tiến độ ôn lô từ vựng",
			);
			syncCloudWrite(pushReviewLogs(userId, logs), "Không đồng bộ được nhật ký ôn lô");
		}
	}

	const tutorFocusWords = useMemo(
		() => selectTutorFocusWords(savedWords, wordStates, new Date(), 4),
		[savedWords, wordStates],
	);

	return {
		savedWords,
		savedWordsRef,
		wordStates,
		wordStatesRef,
		reviewUndo,
		setReviewUndo,
		tutorFocusWords,
		applySyncedSavedWords,
		applySyncedWordStates,
		reloadVocabularyFromStorage,
		resetVocabularyState,
		handleSaveWord,
		handleWordStatesChange,
		handleRemoveWord,
		handleToggleMastered,
		handleAddWordsBatch,
		handleReviewWord,
		handleUndoLastReview,
		handleConfirmTutorWord,
		handleReviewWordsBatch,
	};
}
