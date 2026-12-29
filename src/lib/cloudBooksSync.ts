import type { Book, ReadingProgress, Sentence } from "../types/models";
import { isCloudId, mapBookRow } from "./cloudMappers";
import { getSupabaseClient } from "./supabase";

/**
 * Tải sách cá nhân (kèm chương) đã lưu trên Supabase để đồng bộ giữa các thiết bị.
 */
export async function fetchCloudBooks(userId: string): Promise<Book[]> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return [];
	}

	const { data, error } = await supabase
		.from("books")
		.select("*, chapters(*)")
		.eq("user_id", userId)
		.order("created_at", { ascending: false });

	if (error) {
		throw new Error(`Không tải được sách từ Supabase: ${error.message}`);
	}

	return (data ?? []).map((row) => mapBookRow(row as Record<string, unknown>));
}

/**
 * Tải tiến độ đọc đã đồng bộ, khóa theo book_id.
 */
export async function fetchCloudProgress(userId: string): Promise<Record<string, ReadingProgress>> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return {};
	}

	const { data, error } = await supabase
		.from("reading_progress")
		.select("book_id, chapter_id, sentence_index, percent, updated_at")
		.eq("user_id", userId);

	if (error) {
		throw new Error(`Không tải được tiến độ đọc từ Supabase: ${error.message}`);
	}

	const progressMap: Record<string, ReadingProgress> = {};
	for (const row of data ?? []) {
		const record = row as Record<string, unknown>;
		const bookId = String(record.book_id);
		const rawSentenceIndex = Number(record.sentence_index);
		const rawPercent = Number(record.percent);
		progressMap[bookId] = {
			bookId,
			chapterId: String(record.chapter_id ?? ""),
			sentenceIndex: Number.isFinite(rawSentenceIndex)
				? Math.max(0, Math.floor(rawSentenceIndex))
				: 0,
			percent: Number.isFinite(rawPercent) ? Math.min(100, Math.max(0, rawPercent)) : 0,
			updatedAt: String(record.updated_at ?? new Date().toISOString()),
		};
	}
	return progressMap;
}

export async function deleteCloudBook(
	userId: string,
	bookId: string,
	options?: { throwOnError?: boolean },
): Promise<void> {
	const supabase = await getSupabaseClient();
	if (!supabase || !isCloudId(bookId)) {
		return;
	}

	const { error } = await supabase.from("books").delete().eq("id", bookId).eq("user_id", userId);

	if (error) {
		console.error("Xóa sách trên Supabase thất bại:", error.message);
		if (options?.throwOnError) {
			throw new Error(`Xóa sách trên Supabase thất bại: ${error.message}`);
		}
	}
}

/**
 * Lưu sách cá nhân lên Supabase, trả về sách với id cloud và id chương cloud
 * để bản dịch/tiến độ sau đó tham chiếu đúng bảng chapters.
 */
export async function saveCloudBook(
	userId: string,
	book: Book,
	options?: { throwOnError?: boolean },
): Promise<Book> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return book;
	}

	const chapterCount = book.chapters.length;
	const sentenceCount = book.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);

	// Chèn sách với chapter_count = 0 trước, chỉ cập nhật số liệu thật sau khi mọi chương đã lưu xong
	// để Realtime phía nhận bỏ qua sách tạm 0 chương và retry sau khi chương ghi xong.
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
			chapter_count: 0,
			sentence_count: 0,
		})
		.select("id")
		.single();

	if (bookError || !insertedBook) {
		const message = `Lưu sách lên Supabase thất bại: ${bookError?.message ?? "không có dữ liệu trả về"}`;
		console.error(message);
		if (options?.throwOnError) {
			throw new Error(message);
		}
		return book;
	}

	const cloudBookId = String(insertedBook.id);
	const chaptersPayload = book.chapters.map((chapter) => ({
		book_id: cloudBookId,
		order_index: chapter.orderIndex,
		title: chapter.title,
		sentences: chapter.sentences,
	}));

	const { data: insertedChapters, error: chaptersError } = await supabase
		.from("chapters")
		.insert(chaptersPayload)
		.select("id, order_index");

	// Chương lỗi/thiếu là bản ghi dở dang: xóa sách vừa tạo (best-effort) và trả nguyên sách
	// local để lần đồng bộ sau tạo lại, thay vì trả id cloud nửa vời rồi thành sách mồ côi.
	if (chaptersError || (insertedChapters?.length ?? 0) !== chaptersPayload.length) {
		const message = `Lưu chương sách lên Supabase thất bại: ${
			chaptersError?.message ?? "không nhận đủ chương đã ghi"
		}`;
		console.error(message);
		await deleteCloudBook(userId, cloudBookId);
		if (options?.throwOnError) {
			throw new Error(message);
		}
		return book;
	}

	const { error: countError } = await supabase
		.from("books")
		.update({ chapter_count: chapterCount, sentence_count: sentenceCount })
		.eq("id", cloudBookId)
		.eq("user_id", userId);
	if (countError) {
		console.warn("Cập nhật số chương sách trên Supabase thất bại:", countError.message);
	}

	const cloudChapterIds = new Map<number, string>();
	for (const row of insertedChapters ?? []) {
		cloudChapterIds.set(Number(row.order_index), String(row.id));
	}

	const chapters = book.chapters.map((chapter) => ({
		...chapter,
		id: cloudChapterIds.get(chapter.orderIndex) ?? chapter.id,
	}));

	return { ...book, id: cloudBookId, chapters };
}

/**
 * Cập nhật nội dung một chương đã có trên mây (thường là bản dịch AI vừa sinh xong).
 * RLS của bảng chapters chỉ cho phép sửa chương thuộc sách của chính người dùng.
 */
export async function updateCloudChapter(
	chapterId: string,
	chapter: { title?: string; sentences: Sentence[] },
	options?: { throwOnError?: boolean },
): Promise<void> {
	const supabase = await getSupabaseClient();
	if (!supabase || !isCloudId(chapterId)) {
		return;
	}
	const payload: { title?: string; sentences: Sentence[] } = {
		sentences: chapter.sentences,
		...(chapter.title !== undefined ? { title: chapter.title } : {}),
	};
	const { error } = await supabase.from("chapters").update(payload).eq("id", chapterId);

	if (error) {
		console.error("Cập nhật chương trên Supabase thất bại:", error.message);
		if (options?.throwOnError) {
			throw new Error(`Cập nhật chương trên Supabase thất bại: ${error.message}`);
		}
	}
}
