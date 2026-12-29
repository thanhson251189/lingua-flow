import { useRef, useState } from "react";
import { translateChapterSentences } from "../../lib/ai";
import type { Book, Chapter } from "../../types/models";

interface UseChapterTranslationParams {
	book: Book;
	chapter: Chapter | undefined;
	chapterIndex: number;
	geminiApiKey: string;
	translateBatchSize: number;
	onUpdateChapter?: (bookId: string, chapterIndex: number, chapter: Chapter) => void;
}

export function useChapterTranslation({
	book,
	chapter,
	chapterIndex,
	geminiApiKey,
	translateBatchSize,
	onUpdateChapter,
}: UseChapterTranslationParams) {
	const [translatingChapterIdx, setTranslatingChapterIdx] = useState<number | null>(null);
	const [translateProgress, setTranslateProgress] = useState<string | null>(null);
	const [translateError, setTranslateError] = useState<string | null>(null);
	const chapterIndexRef = useRef(chapterIndex);
	chapterIndexRef.current = chapterIndex;
	const bookRef = useRef(book);
	bookRef.current = book;

	async function translateCurrentChapter() {
		if (!chapter || translatingChapterIdx !== null) {
			return;
		}
		const startChapterIndex = chapterIndex;
		const startChapter = chapter;
		const resolveTarget = () => {
			const currentBook = bookRef.current;
			const currentChapter = currentBook.chapters[startChapterIndex] ?? startChapter;
			return { bookId: currentBook.id, chapter: currentChapter };
		};
		setTranslatingChapterIdx(startChapterIndex);
		setTranslateProgress(null);
		setTranslateError(null);
		try {
			const translatedSentences = await translateChapterSentences({
				bookId: bookRef.current.id,
				bookTitle: bookRef.current.title,
				chapterId: startChapter.id,
				isCatalog: Boolean(bookRef.current.isAppewa),
				chapterIndex: startChapter.orderIndex,
				sentences: startChapter.sentences,
				sourceLang: bookRef.current.sourceLang,
				targetLang: bookRef.current.targetLang,
				geminiApiKey,
				batchSize: translateBatchSize,
				onProgress: (info) => {
					if (info.totalBatches > 1) {
						setTranslateProgress(`Đợt ${info.completedBatches}/${info.totalBatches}`);
					}
					const target = resolveTarget();
					onUpdateChapter?.(target.bookId, startChapterIndex, {
						...target.chapter,
						sentences: info.sentences,
					});
				},
			});
			const target = resolveTarget();
			onUpdateChapter?.(target.bookId, startChapterIndex, {
				...target.chapter,
				sentences: translatedSentences,
			});
		} catch (error) {
			if (chapterIndexRef.current !== startChapterIndex) {
				return;
			}
			setTranslateError(error instanceof Error ? error.message : "Không thể dịch chương này.");
		} finally {
			setTranslatingChapterIdx(null);
			setTranslateProgress(null);
		}
	}

	return {
		translatingChapter: translatingChapterIdx === chapterIndex,
		translateProgress,
		translateError,
		clearTranslateError: () => setTranslateError(null),
		translateCurrentChapter,
	};
}
