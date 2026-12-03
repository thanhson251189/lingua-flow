import type { Book, ReadingProgress, SavedWord } from "../types/models";
import { supabase } from "./supabase";

/**
 * Tải toàn bộ sổ từ vựng của user hiện tại từ Supabase (khi đã đăng nhập).
 */
export async function fetchCloudWords(userId: string): Promise<SavedWord[]> {
	if (!supabase) {
		return [];
	}

	const { data, error } = await supabase
		.from("saved_words")
		.select("*")
		.eq("user_id", userId)
		.order("created_at", { ascending: false });

	if (error) {
		throw new Error(`Không tải được sổ từ từ Supabase: ${error.message}`);
	}

	return (data ?? []).map((row) => ({
		id: String(row.id),
		word: String(row.word),
		normalizedWord: String(row.normalized_word),
		translation: String(row.translation),
		ipa: String(row.ipa ?? ""),
		partOfSpeech: String(row.part_of_speech ?? ""),
		contextSentence: String(row.context_sentence ?? ""),
		bookId: row.book_id ? String(row.book_id) : undefined,
		masteryLevel: Number(row.mastery_level ?? 0),
		nextReviewAt: String(row.next_review_at),
		intervalDays: Number(row.interval_days ?? 1),
		easeFactor: Number(row.ease_factor ?? 2.5),
		createdAt: String(row.created_at),
	}));
}

export async function upsertCloudWord(userId: string, word: SavedWord): Promise<void> {
	if (!supabase) {
		return;
	}

	const { error } = await supabase.from("saved_words").upsert(
		{
			user_id: userId,
			word: word.word,
			normalized_word: word.normalizedWord,
			translation: word.translation,
			ipa: word.ipa,
			part_of_speech: word.partOfSpeech,
			context_sentence: word.contextSentence,
			mastery_level: word.masteryLevel,
			next_review_at: word.nextReviewAt,
			interval_days: word.intervalDays,
			ease_factor: word.easeFactor,
		},
		{ onConflict: "user_id,normalized_word" },
	);

	if (error) {
		console.error("Đồng bộ từ vựng lên Supabase thất bại:", error.message);
	}
}

export async function deleteCloudWord(userId: string, normalizedWord: string): Promise<void> {
	if (!supabase) {
		return;
	}

	const { error } = await supabase
		.from("saved_words")
		.delete()
		.eq("user_id", userId)
		.eq("normalized_word", normalizedWord);

	if (error) {
		console.error("Xóa từ vựng trên Supabase thất bại:", error.message);
	}
}

export async function upsertCloudProgress(
	userId: string,
	progress: ReadingProgress,
): Promise<void> {
	if (!supabase) {
		return;
	}

	// Bỏ qua sách mẫu cục bộ (không phải UUID của bảng books) để tránh lỗi khóa ngoại
	const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
		progress.bookId,
	);
	if (!isUuid) {
		return;
	}

	const { error } = await supabase.from("reading_progress").upsert({
		user_id: userId,
		book_id: progress.bookId,
		sentence_index: progress.sentenceIndex,
		percent: progress.percent,
		updated_at: progress.updatedAt,
	});

	if (error) {
		console.error("Đồng bộ tiến độ đọc lên Supabase thất bại:", error.message);
	}
}

export async function saveCloudBook(userId: string, book: Book): Promise<Book> {
	if (!supabase) {
		return book;
	}

	const { data: insertedBook, error: bookError } = await supabase
		.from("books")
		.insert({
			user_id: userId,
			title: book.title,
			author: book.author,
			description: book.description,
			level: book.level,
			source_lang: book.sourceLang,
			target_lang: book.targetLang,
			cover_accent: book.coverAccent,
		})
		.select("id")
		.single();

	if (bookError || !insertedBook) {
		console.error("Lưu sách lên Supabase thất bại:", bookError?.message);
		return book;
	}

	const cloudBookId = String(insertedBook.id);
	const chaptersPayload = book.chapters.map((ch) => ({
		book_id: cloudBookId,
		order_index: ch.orderIndex,
		title: ch.title,
		sentences: ch.sentences,
	}));

	const { error: chError } = await supabase.from("chapters").insert(chaptersPayload);
	if (chError) {
		console.error("Lưu chương sách lên Supabase thất bại:", chError.message);
	}

	return { ...book, id: cloudBookId };
}
