import type { Book, SavedWord } from "../types/models";
import { LEVEL_LABELS } from "./bookSets";
import type { TutorDialogue } from "./extras";
import type { TutorFocusWord } from "./tutorEvidence";

const MAX_DISCUSSION_WORDS = 5;

function cleanBookWords(words?: readonly string[]): string[] {
	const result: string[] = [];
	const seen = new Set<string>();
	for (const raw of words ?? []) {
		const word = raw.trim();
		const key = word.toLowerCase();
		if (!word || seen.has(key)) continue;
		seen.add(key);
		result.push(word);
		if (result.length >= MAX_DISCUSSION_WORDS) break;
	}
	return result;
}

/**
 * Chọn tối đa `limit` từ người học đã lưu gắn với chính cuốn sách đang thảo luận
 * (ưu tiên từ có `bookId === book.id`, sau đó tới từ xuất hiện trong nội dung sách).
 */
export function selectBookDiscussionWords(
	book: Book,
	savedWords: readonly SavedWord[],
	limit = 4,
): { words: string[]; focusWords: TutorFocusWord[] } {
	const max = Math.max(0, Math.floor(limit));
	if (max === 0 || savedWords.length === 0) {
		return { words: [], focusWords: [] };
	}

	const selected: SavedWord[] = [];
	const seen = new Set<string>();
	const pushWord = (item: SavedWord) => {
		if (seen.has(item.normalizedWord) || selected.length >= max) return;
		seen.add(item.normalizedWord);
		selected.push(item);
	};

	for (const item of savedWords) {
		if (item.bookId === book.id) {
			pushWord(item);
		}
	}

	if (selected.length < max && book.chapters.length > 0) {
		const bookText = book.chapters
			.flatMap((chapter) => chapter.sentences.map((sentence) => sentence.original))
			.join(" ")
			.toLowerCase();
		if (bookText.length > 0) {
			for (const item of savedWords) {
				if (selected.length >= max) break;
				if (seen.has(item.normalizedWord)) continue;
				const needle = item.word.trim().toLowerCase();
				if (needle.length >= 2 && bookText.includes(needle)) {
					pushWord(item);
				}
			}
		}
	}

	return {
		words: selected.map((item) => item.word),
		focusWords: selected.map((item) => ({
			word: item.word,
			normalizedWord: item.normalizedWord,
			translation: item.translation,
		})),
	};
}

/**
 * Sinh chủ đề thảo luận 3 nhiệm vụ tiếng Anh gắn với chính cuốn sách đang/đã đọc,
 * dùng lại `TutorDialogueSession` để chấm bằng Gemini hoặc chế độ offline.
 */
export function buildBookDiscussionDialogue(
	book: Book,
	options?: { bookWords?: readonly string[] },
): TutorDialogue {
	const title = book.title.trim() || "cuốn sách này";
	const authorSuffix = book.author?.trim() ? ` của ${book.author.trim()}` : "";
	const shortDescription = book.description?.trim()
		? ` Tóm tắt ngắn: ${book.description.trim().slice(0, 180)}`
		: "";
	const bookWords = cleanBookWords(options?.bookWords);
	const wordsHint = bookWords.length > 0 ? ` Từ gợi ý từ sách: ${bookWords.join(", ")}.` : "";
	const task3 =
		bookWords.length > 0
			? `Try using at least one word from "${title}" (${bookWords.join(", ")}) in an example sentence about your daily life.`
			: `What lesson, word, or phrase from "${title}" would you use in your daily life? Give one example sentence.`;

	return {
		id: `book-discussion-${book.id}`,
		title: `Thảo luận: ${title}`,
		description: `Luyện viết hoặc nói 3 câu trả lời tiếng Anh về “${title}”${authorSuffix}.${shortDescription}${wordsHint}`,
		level: book.level,
		levelLabel: LEVEL_LABELS[book.level] ?? book.level,
		avatar: book.coverUrl ?? null,
		image: book.coverUrlLarge ?? book.coverUrl ?? null,
		minutes: 5,
		tasks: [
			`Summarize the main idea or your favorite moment from "${title}" in 2–3 English sentences.`,
			`Pick one character or idea from "${title}" and explain whether you agree with it and why.`,
			task3,
		],
	};
}
