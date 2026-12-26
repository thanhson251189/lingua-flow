import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { explainSentenceInContext, lookupWordInContext } from "../../lib/ai";
import { useBackHandler } from "../../lib/backStack";
import { type DictionaryEntry, lookupDictionaryWord } from "../../lib/dictionary";
import { expandWordForms } from "../../lib/lemma";
import { createSavedWord } from "../../lib/text";
import { buildCoverageSets, computeWordCoverage } from "../../lib/wordCoverage";
import { canonicalWordKey, findWordHintAtStart, wordKeysForToken } from "../../lib/wordKeys";
import {
	applyWordStateBatch,
	restoreWordStateSnapshots,
	setWordState,
	type WordStateSnapshot,
	type WordStatesMap,
	type WordStateValue,
} from "../../lib/wordStates";
import type {
	Chapter,
	PhraseBreakdown,
	SavedWord,
	Sentence,
	SentenceExplanation,
	WordLookupResult,
} from "../../types/models";
import { normalizeWord } from "./tokenizer";

export interface SelectedReaderWord {
	word: string;
	normalized: string;
	contextSentence: string;
	sentence: Sentence;
	wordKey: string;
	candidateKeys: string[];
}

/** Kết quả tra nhanh từ bản ghi từ điển EWA (dùng khi sách không có gợi ý sẵn). */
function lookupFromDictionary(
	entry: DictionaryEntry,
	fallbackPos: string,
): WordLookupResult | null {
	const translation = entry.meanings.flatMap((meaning) => meaning.translations)[0];
	if (!translation) {
		return null;
	}
	const example = entry.meanings.flatMap((meaning) => meaning.examples).find((item) => item.text);
	return {
		word: entry.word,
		translation,
		ipa: entry.ipa,
		partOfSpeech: entry.meanings.find((meaning) => meaning.pos)?.pos ?? fallbackPos,
		example: example?.text ?? "",
		source: "dictionary",
	};
}

/**
 * Gom toàn bộ luồng tra từ (hint → từ điển offline → AI), giải thích câu, lưu từ/cụm
 * và đánh dấu trạng thái known/ignored (kèm hoàn tác) của trình đọc.
 */
export function useReaderLookup({
	bookId,
	chapters,
	sourceLang,
	targetLang,
	geminiApiKey,
	savedWords,
	wordStates,
	onChangeWordStates,
	onSaveWord,
	onRemoveWord,
	onBeforeExplain,
	onAfterMarkRemainingKnown,
}: {
	bookId: string;
	chapters: Chapter[];
	sourceLang: string;
	targetLang: string;
	geminiApiKey: string;
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	onChangeWordStates: (next: WordStatesMap) => void;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onBeforeExplain?: () => void;
	onAfterMarkRemainingKnown?: () => void;
}) {
	const [selectedWord, setSelectedWord] = useState<SelectedReaderWord | null>(null);
	const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(null);
	const [dictionaryEntry, setDictionaryEntry] = useState<DictionaryEntry | null>(null);
	const [lookupLoading, setLookupLoading] = useState(false);
	const [lookupError, setLookupError] = useState<string | null>(null);

	const [explainTarget, setExplainTarget] = useState<Sentence | null>(null);
	const [explainResult, setExplainResult] = useState<SentenceExplanation | null>(null);
	const [explainLoading, setExplainLoading] = useState(false);
	const [explainError, setExplainError] = useState<string | null>(null);

	const [wordStateUndo, setWordStateUndo] = useState<{
		snapshot: WordStateSnapshot;
		count: number;
	} | null>(null);
	const wordUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	/** Tăng mỗi lần chạm từ/giải thích: response cũ về muộn không được ghi đè kết quả mới. */
	const lookupRequestRef = useRef(0);
	const explainRequestRef = useRef(0);

	const clearWordUndoTimer = useCallback(() => {
		if (wordUndoTimerRef.current !== null) {
			clearTimeout(wordUndoTimerRef.current);
			wordUndoTimerRef.current = null;
		}
	}, []);

	useEffect(() => {
		return () => clearWordUndoTimer();
	}, [clearWordUndoTimer]);

	const closeWordLookup = useCallback(() => {
		lookupRequestRef.current += 1;
		setSelectedWord(null);
		setDictionaryEntry(null);
		setLookupLoading(false);
	}, []);

	const closeExplain = useCallback(() => {
		explainRequestRef.current += 1;
		setExplainTarget(null);
		setExplainResult(null);
		setExplainError(null);
		setExplainLoading(false);
	}, []);

	useBackHandler(explainTarget !== null, closeExplain);
	useBackHandler(selectedWord !== null, closeWordLookup);

	const savedWordSet = useMemo(
		() => new Set(savedWords.map((item) => item.normalizedWord)),
		[savedWords],
	);
	/** Mọi dạng của từ đã lưu → normalizedWord gốc, để "run" khớp cả "running"/"ran". */
	const savedWordByForm = useMemo(() => {
		const byForm = new Map<string, string>();
		for (const word of savedWords) {
			for (const form of expandWordForms(word.normalizedWord)) {
				if (!byForm.has(form)) byForm.set(form, word.normalizedWord);
			}
		}
		return byForm;
	}, [savedWords]);
	const coverageSets = useMemo(
		() => buildCoverageSets(wordStates, savedWords),
		[wordStates, savedWords],
	);
	const wordCoverage = useMemo(
		() => computeWordCoverage(chapters, wordStates, savedWords),
		[chapters, wordStates, savedWords],
	);

	const findSavedWordForKeys = useCallback(
		(keys: string[]): string | null => {
			for (const key of keys) {
				const normalized = savedWordByForm.get(key);
				if (normalized) return normalized;
			}
			return null;
		},
		[savedWordByForm],
	);

	const selectedWordState: WordStateValue | null = selectedWord
		? (selectedWord.candidateKeys
				.map((key) => wordStates[key]?.state)
				.find((state): state is WordStateValue => state === "known" || state === "ignored") ?? null)
		: null;

	const isSelectedWordSaved = selectedWord
		? findSavedWordForKeys(selectedWord.candidateKeys) !== null
		: false;

	async function tapWord(word: string, wordStart: number, sentence: Sentence) {
		const contextSentence = sentence.original;
		const normalized = normalizeWord(word);
		if (!normalized) {
			return;
		}
		const requestId = lookupRequestRef.current + 1;
		lookupRequestRef.current = requestId;
		const candidateKeys = wordKeysForToken(sentence, wordStart, word);
		const wordKey = canonicalWordKey(sentence, wordStart, word) || normalized;
		setSelectedWord({ word, normalized, contextSentence, sentence, wordKey, candidateKeys });
		setLookupResult(null);
		setDictionaryEntry(null);
		setLookupError(null);

		const hint = findWordHintAtStart(sentence, wordStart);
		const hasQuickResult = Boolean(hint?.translation);
		if (hint?.translation) {
			setLookupResult({
				word: hint.word,
				translation: hint.translation,
				ipa: hint.ipa,
				partOfSpeech: hint.partOfSpeech,
				example: "",
				source: "dictionary",
			});
			setLookupLoading(false);
		} else {
			setLookupLoading(true);
		}

		// 1) Bổ sung chi tiết từ từ điển EWA đã xuất sẵn (nghĩa, ví dụ, phát âm, ảnh).
		let entry: DictionaryEntry | null = null;
		try {
			entry = await lookupDictionaryWord(normalized);
		} catch (error) {
			console.warn("Tra từ điển offline thất bại:", error);
			entry = null;
		}
		if (lookupRequestRef.current !== requestId) {
			return;
		}
		setDictionaryEntry(entry);
		if (entry) {
			if (hasQuickResult) {
				return;
			}
			const fromDictionary = lookupFromDictionary(entry, hint?.partOfSpeech ?? "");
			if (fromDictionary) {
				setLookupResult(fromDictionary);
				setLookupLoading(false);
				return;
			}
		} else if (hasQuickResult) {
			return;
		}

		// 2) Không có trong từ điển → gọi AI theo ngữ cảnh.
		setLookupLoading(true);
		try {
			const result = await lookupWordInContext({
				word,
				contextSentence,
				sourceLang,
				targetLang,
				geminiApiKey,
			});
			if (lookupRequestRef.current !== requestId) {
				return;
			}
			setLookupResult(result);
		} catch (error) {
			if (lookupRequestRef.current !== requestId) {
				return;
			}
			setLookupError(error instanceof Error ? error.message : "Tra nghĩa thất bại.");
		} finally {
			if (lookupRequestRef.current === requestId) {
				setLookupLoading(false);
			}
		}
	}

	async function explainSentence(sentence: Sentence) {
		closeWordLookup();
		onBeforeExplain?.();
		const requestId = explainRequestRef.current + 1;
		explainRequestRef.current = requestId;
		setExplainTarget(sentence);
		setExplainResult(null);
		setExplainError(null);
		setExplainLoading(true);

		try {
			const explanation = await explainSentenceInContext({
				sentence: sentence.original,
				translation: sentence.translation,
				sourceLang,
				targetLang,
				geminiApiKey,
			});
			if (explainRequestRef.current !== requestId) {
				return;
			}
			setExplainResult(explanation);
		} catch (error) {
			if (explainRequestRef.current !== requestId) {
				return;
			}
			setExplainError(
				error instanceof Error ? error.message : "Không thể giải thích câu này lúc này.",
			);
		} finally {
			if (explainRequestRef.current === requestId) {
				setExplainLoading(false);
			}
		}
	}

	function toggleSavePhrase(phrase: PhraseBreakdown) {
		const normalized = normalizeWord(phrase.phrase);
		if (!normalized) {
			return;
		}
		if (savedWordSet.has(normalized)) {
			onRemoveWord(normalized);
			return;
		}
		onSaveWord(
			createSavedWord({
				word: phrase.phrase,
				normalizedWord: normalized,
				translation: phrase.meaning,
				partOfSpeech: phrase.type,
				contextSentence: explainTarget?.original ?? "",
				bookId,
			}),
		);
	}

	function toggleSaveSelectedWord() {
		if (!selectedWord || !lookupResult?.translation?.trim() || lookupResult.source === "fallback") {
			return;
		}
		const savedMatch = findSavedWordForKeys(selectedWord.candidateKeys);
		if (savedMatch) {
			onRemoveWord(savedMatch);
			return;
		}
		onSaveWord(
			createSavedWord({
				word: selectedWord.word,
				normalizedWord: selectedWord.normalized,
				translation: lookupResult.translation,
				ipa: lookupResult.ipa,
				partOfSpeech: lookupResult.partOfSpeech,
				contextSentence: selectedWord.contextSentence,
				bookId,
			}),
		);
	}

	function setSelectedWordState(nextState: WordStateValue | null) {
		if (!selectedWord) return;
		let next = wordStates;
		for (const key of selectedWord.candidateKeys) {
			if (next[key]) next = setWordState(next, key, null);
		}
		const target = nextState !== null && selectedWordState !== nextState ? nextState : null;
		if (target) next = setWordState(next, selectedWord.wordKey, target);
		onChangeWordStates(next);
	}

	function markRemainingKnown() {
		const keys = wordCoverage.newWordKeys;
		if (keys.length === 0) return;
		const batch = applyWordStateBatch(wordStates, keys, "known");
		if (batch.changedKeys.length === 0) return;
		onChangeWordStates(batch.next);
		onAfterMarkRemainingKnown?.();
		setWordStateUndo({ snapshot: batch.previous, count: batch.changedKeys.length });
		clearWordUndoTimer();
		wordUndoTimerRef.current = setTimeout(() => {
			setWordStateUndo(null);
			wordUndoTimerRef.current = null;
		}, 10_000);
	}

	function undoWordState() {
		if (!wordStateUndo) return;
		onChangeWordStates(restoreWordStateSnapshots(wordStates, wordStateUndo.snapshot));
		setWordStateUndo(null);
		clearWordUndoTimer();
	}

	return {
		selectedWord,
		lookupResult,
		dictionaryEntry,
		lookupLoading,
		lookupError,
		selectedWordState,
		isSelectedWordSaved,
		explainTarget,
		explainResult,
		explainLoading,
		explainError,
		wordStateUndo,
		savedWordSet,
		coverageSets,
		wordCoverage,
		tapWord,
		closeWordLookup,
		explainSentence,
		closeExplain,
		toggleSaveSelectedWord,
		toggleSavePhrase,
		setSelectedWordState,
		markRemainingKnown,
		undoWordState,
	};
}
