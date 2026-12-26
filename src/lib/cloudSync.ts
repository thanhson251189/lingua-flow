import type {
	Book,
	CefrLevel,
	Chapter,
	CoverAccent,
	ReadingProgress,
	SavedWord,
	Sentence,
	WordReviewLog,
} from "../types/models";
import { CEFR_LEVELS } from "./bookSets";
import { normalizeDayKey } from "./dayKey";
import { normalizeSrsCardState } from "./fsrs";
import { normalizeReviewLog } from "./reviewLogs";
import type { ShopInventory } from "./shop";
import { getSupabaseClient } from "./supabase";
import { defaultStats, resetIfNewDay, type UserStats } from "./userStats";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];

export function isCloudId(id: string): boolean {
	return UUID_PATTERN.test(id);
}

function mapWordRow(row: Record<string, unknown>): SavedWord {
	return {
		id: String(row.id),
		word: String(row.word ?? ""),
		normalizedWord: String(row.normalized_word ?? ""),
		translation: String(row.translation ?? ""),
		ipa: String(row.ipa ?? ""),
		partOfSpeech: String(row.part_of_speech ?? ""),
		contextSentence: String(row.context_sentence ?? ""),
		bookId: row.book_id ? String(row.book_id) : undefined,
		masteryLevel: Number.isFinite(Number(row.mastery_level)) ? Number(row.mastery_level) : 0,
		nextReviewAt: String(row.next_review_at ?? row.created_at ?? new Date().toISOString()),
		intervalDays: Number.isFinite(Number(row.interval_days)) ? Number(row.interval_days) : 1,
		easeFactor: Number.isFinite(Number(row.ease_factor)) ? Number(row.ease_factor) : 2.5,
		createdAt: String(row.created_at ?? row.next_review_at ?? new Date().toISOString()),
		srs: normalizeSrsCardState(row.srs) ?? undefined,
		srsUpdatedAt:
			typeof row.srs_updated_at === "string" &&
			!Number.isNaN(new Date(row.srs_updated_at).getTime())
				? row.srs_updated_at
				: undefined,
		srsSchema: normalizeSrsCardState(row.srs) ? 1 : undefined,
	};
}

function mapChapterRow(row: Record<string, unknown>): Chapter {
	const rawSentences = Array.isArray(row.sentences) ? row.sentences : [];
	const sentences: Sentence[] = rawSentences
		.map((item, index) => {
			const record = item as Record<string, unknown>;
			return {
				id: String(record.id ?? `s-${index + 1}`),
				original: String(record.original ?? ""),
				translation: String(record.translation ?? ""),
			};
		})
		.filter((sentence) => sentence.original.trim().length > 0);

	return {
		id: String(row.id),
		orderIndex: Number(row.order_index ?? 0),
		title: String(row.title ?? ""),
		sentences,
	};
}

function mapBookRow(row: Record<string, unknown>): Book {
	const level = CEFR_LEVELS.includes(row.level as CefrLevel) ? (row.level as CefrLevel) : "A2";
	const accent = ACCENTS.includes(row.cover_accent as CoverAccent)
		? (row.cover_accent as CoverAccent)
		: "amber";
	const rawChapters = Array.isArray(row.chapters) ? row.chapters : [];
	const chapters = rawChapters
		.map((item) => mapChapterRow(item as Record<string, unknown>))
		.sort((a, b) => a.orderIndex - b.orderIndex);
	const sentenceCount = chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);

	return {
		id: String(row.id),
		title: String(row.title ?? "Bài đọc của bạn"),
		author: String(row.author ?? "Bài đọc của bạn"),
		description: String(row.description ?? ""),
		level,
		sourceLang: String(row.source_lang ?? "en"),
		targetLang: String(row.target_lang ?? "vi"),
		coverAccent: accent,
		sentenceCount,
		chapters,
		createdAt: String(row.created_at ?? new Date().toISOString()),
	};
}

/**
 * Tải toàn bộ sổ từ vựng của user hiện tại từ Supabase (khi đã đăng nhập),
 * phân trang từng lô 1000 dòng để không bị cắt cụt với tài khoản nhiều từ.
 */
export async function fetchCloudWords(userId: string): Promise<SavedWord[]> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return [];
	}

	const PAGE_SIZE = 1000;
	const rows: Record<string, unknown>[] = [];
	for (let from = 0; ; from += PAGE_SIZE) {
		const { data, error } = await supabase
			.from("saved_words")
			.select("*")
			.eq("user_id", userId)
			.order("created_at", { ascending: false })
			.order("id", { ascending: false })
			.range(from, from + PAGE_SIZE - 1);

		if (error) {
			throw new Error(`Không tải được sổ từ từ Supabase: ${error.message}`);
		}

		const batch = (data ?? []) as Record<string, unknown>[];
		rows.push(...batch);
		if (batch.length < PAGE_SIZE) {
			break;
		}
	}

	return rows.map((row) => mapWordRow(row)).filter((word) => Boolean(word.normalizedWord));
}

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

function toSavedWordRow(userId: string, word: SavedWord) {
	return {
		user_id: userId,
		word: word.word,
		normalized_word: word.normalizedWord,
		translation: word.translation,
		ipa: word.ipa,
		part_of_speech: word.partOfSpeech,
		context_sentence: word.contextSentence,
		// Không ghi cứng book_id lên cloud để tránh lỗi FK nếu sách cá nhân đã bị xóa ở máy khác.
		mastery_level: Math.max(0, Math.min(5, Math.round(word.masteryLevel))),
		next_review_at: word.nextReviewAt,
		interval_days: Math.max(0, Math.round(word.intervalDays)),
		ease_factor: word.easeFactor,
		srs: word.srs ?? null,
		srs_updated_at: word.srsUpdatedAt ?? null,
	};
}

/** Đẩy nhiều từ vựng lên Supabase theo lô 50 từ thay vì bắn hàng trăm request song song. */
export async function upsertCloudWordsBatch(userId: string, words: SavedWord[]): Promise<void> {
	const supabase = await getSupabaseClient();
	if (!supabase || words.length === 0) {
		return;
	}
	const CHUNK_SIZE = 50;
	for (let start = 0; start < words.length; start += CHUNK_SIZE) {
		const chunk = words
			.slice(start, start + CHUNK_SIZE)
			.map((word) => toSavedWordRow(userId, word));
		const { error } = await supabase
			.from("saved_words")
			.upsert(chunk, { onConflict: "user_id,normalized_word" });
		if (error) {
			throw new Error(`Đồng bộ lô từ vựng lên Supabase thất bại: ${error.message}`);
		}
	}
}

export async function upsertCloudWord(
	userId: string,
	word: SavedWord,
	options?: { throwOnError?: boolean },
): Promise<void> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return;
	}

	const { error } = await supabase
		.from("saved_words")
		.upsert(toSavedWordRow(userId, word), { onConflict: "user_id,normalized_word" });

	if (error) {
		console.error("Đồng bộ từ vựng lên Supabase thất bại:", error.message);
		if (options?.throwOnError) {
			throw new Error(`Đồng bộ từ vựng lên Supabase thất bại: ${error.message}`);
		}
	}
}

export async function deleteCloudWord(
	userId: string,
	normalizedWord: string,
	options?: { throwOnError?: boolean },
): Promise<void> {
	const supabase = await getSupabaseClient();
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
		if (options?.throwOnError) {
			throw new Error(`Xóa từ vựng trên Supabase thất bại: ${error.message}`);
		}
	}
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

/**
 * Đọc trạng thái học tập dạng JSON theo khóa từ bảng `user_state`.
 * Ném lỗi khi mất mạng/lỗi server để luồng đồng bộ KHÔNG nhầm lỗi mạng với "tài khoản trống"
 * rồi ghi đè xóa trắng dữ liệu trên mây. Riêng trường hợp chưa chạy migration tạo bảng thì trả null.
 */
export async function fetchUserState(userId: string, key: string): Promise<unknown | null> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return null;
	}
	const { data, error } = await supabase
		.from("user_state")
		.select("data")
		.eq("user_id", userId)
		.eq("key", key)
		.maybeSingle();

	if (error) {
		const message = error.message ?? "";
		if (/does not exist|schema cache|PGRST205|relation.*user_state/i.test(message)) {
			console.warn("Bảng user_state chưa được tạo trên Supabase:", message);
			return null;
		}
		throw new Error(`Không đọc được trạng thái học tập (${key}) trên Supabase: ${message}`);
	}
	return data?.data ?? null;
}

/** Ghi trạng thái học tập dạng JSON (upsert theo user + key). Trả true nếu thành công. */
export async function upsertUserState(
	userId: string,
	key: string,
	data: unknown,
	options?: { throwOnError?: boolean },
): Promise<boolean> {
	const supabase = await getSupabaseClient();
	if (!supabase) {
		return false;
	}
	const { error } = await supabase.from("user_state").upsert(
		{
			user_id: userId,
			key,
			data,
			updated_at: new Date().toISOString(),
		},
		{ onConflict: "user_id,key" },
	);

	if (error) {
		console.warn(`Không lưu được trạng thái học tập (${key}) lên Supabase:`, error.message);
		if (options?.throwOnError) {
			throw new Error(`Không lưu được trạng thái học tập (${key}): ${error.message}`);
		}
		return false;
	}
	return true;
}

/** Đọc bản đồ tiến độ đọc (bao gồm cả sách EWA và sách cá nhân) từ bảng `user_state`. */
export function parseCloudReadingProgress(value: unknown): Record<string, ReadingProgress> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const result: Record<string, ReadingProgress> = {};
	for (const [bookId, item] of Object.entries(value as Record<string, unknown>)) {
		if (!item || typeof item !== "object") continue;
		const record = item as Partial<ReadingProgress>;
		if (typeof record.chapterId !== "string") continue;
		result[bookId] = {
			bookId,
			chapterId: record.chapterId,
			sentenceIndex: Number.isFinite(record.sentenceIndex)
				? Math.max(0, Math.floor(Number(record.sentenceIndex)))
				: 0,
			percent: Number.isFinite(record.percent)
				? Math.min(100, Math.max(0, Number(record.percent)))
				: 0,
			updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString(),
		};
	}
	return result;
}

/** Đọc hồ sơ thống kê học tập (XP, coin, streak, mục tiêu ngày) từ `user_state`. */
export function parseCloudStats(value: unknown, now: Date = new Date()): UserStats | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const defaults = defaultStats(now);
	const record = value as Record<string, unknown>;
	const nonNeg = (raw: unknown, fallback: number) =>
		typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : fallback;
	const dailyGoalMinutes = nonNeg(record.dailyGoalMinutes, defaults.dailyGoalMinutes);
	const lastActiveDay =
		typeof record.lastActiveDay === "string" ? normalizeDayKey(record.lastActiveDay) : "";
	const updatedAt =
		typeof record.updatedAt === "string" && !Number.isNaN(new Date(record.updatedAt).getTime())
			? record.updatedAt
			: undefined;
	const stats: UserStats = {
		xp: nonNeg(record.xp, defaults.xp),
		coins: nonNeg(record.coins, defaults.coins),
		streak: lastActiveDay === "" ? 0 : nonNeg(record.streak, defaults.streak),
		lastActiveDay,
		dailyGoalMinutes: dailyGoalMinutes > 0 ? dailyGoalMinutes : defaults.dailyGoalMinutes,
		todayMinutes: nonNeg(record.todayMinutes, defaults.todayMinutes),
		todayDay: typeof record.todayDay === "string" ? normalizeDayKey(record.todayDay) : "",
		totalMinutes: nonNeg(record.totalMinutes, defaults.totalMinutes),
		streakShields: nonNeg(record.streakShields, defaults.streakShields),
		...(updatedAt ? { updatedAt } : {}),
	};
	return resetIfNewDay(stats, now);
}

/** Đọc danh sách sách yêu thích từ `user_state`. */
export function parseCloudFavorites(value: unknown): string[] | null {
	if (!Array.isArray(value)) {
		return null;
	}
	return [
		...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0)),
	];
}

/** Đọc kho đồ (gợi ý, XP ×2) từ `user_state`. */
export function parseCloudInventory(value: unknown): ShopInventory | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}
	const record = value as Record<string, unknown>;
	const hintTokens =
		typeof record.hintTokens === "number" &&
		Number.isFinite(record.hintTokens) &&
		record.hintTokens >= 0
			? Math.floor(record.hintTokens)
			: 0;
	const xpBoostUntil =
		typeof record.xpBoostUntil === "string" &&
		!Number.isNaN(new Date(record.xpBoostUntil).getTime())
			? record.xpBoostUntil
			: null;
	const updatedAt =
		typeof record.updatedAt === "string" && !Number.isNaN(new Date(record.updatedAt).getTime())
			? record.updatedAt
			: undefined;
	return updatedAt ? { hintTokens, xpBoostUntil, updatedAt } : { hintTokens, xpBoostUntil };
}

export interface RealtimeSyncCallbacks {
	onUserStateChange: (key: string, data: unknown) => void;
	onWordUpsert: (word: SavedWord) => void;
	onWordDelete: (normalizedWord?: string) => void;
	onBooksChange: () => void;
}

/**
 * Đăng ký kênh Supabase Realtime lắng nghe thay đổi của chính tài khoản hiện tại
 * trên `user_state`, `saved_words`, `books` để Web và Android tự cập nhật tức thì (~1 giây).
 */
export function subscribeUserRealtime(
	userId: string,
	callbacks: RealtimeSyncCallbacks,
): () => void {
	let disposed = false;
	let removeChannelFn: (() => void) | null = null;

	void getSupabaseClient().then((client) => {
		if (!client || disposed) {
			return;
		}
		const channel = client
			.channel(`linguaflow-sync:${userId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "user_state",
					filter: `user_id=eq.${userId}`,
				},
				(payload) => {
					if (payload.eventType === "DELETE") {
						return;
					}
					const row = payload.new as Record<string, unknown> | undefined;
					if (row && typeof row.key === "string" && "data" in row) {
						callbacks.onUserStateChange(row.key, row.data);
					}
				},
			)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "saved_words",
					filter: `user_id=eq.${userId}`,
				},
				(payload) => {
					if (payload.eventType === "DELETE") {
						const oldRow = payload.old as Record<string, unknown> | undefined;
						const normalized =
							typeof oldRow?.normalized_word === "string" ? oldRow.normalized_word : undefined;
						callbacks.onWordDelete(normalized);
						return;
					}
					const row = payload.new as Record<string, unknown> | undefined;
					if (row) {
						const word = mapWordRow(row);
						if (word.normalizedWord) {
							callbacks.onWordUpsert(word);
						}
					}
				},
			)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "books",
					filter: `user_id=eq.${userId}`,
				},
				() => {
					callbacks.onBooksChange();
				},
			)
			.on(
				"postgres_changes",
				{
					event: "UPDATE",
					schema: "public",
					table: "chapters",
				},
				() => {
					callbacks.onBooksChange();
				},
			)
			.subscribe();

		removeChannelFn = () => {
			void client.removeChannel(channel);
		};
	});

	return () => {
		disposed = true;
		removeChannelFn?.();
	};
}

function mapReviewLogRow(row: Record<string, unknown>): WordReviewLog | null {
	return normalizeReviewLog({
		id: row.id,
		wordKey: row.word_key,
		reviewedAt: row.reviewed_at,
		rating: row.rating,
		stateBefore: row.state_before,
		dueBefore: row.due_before,
		scheduledDaysBefore: row.scheduled_days_before,
		elapsedDays: row.elapsed_days,
		stabilityBefore: row.stability_before,
		difficultyBefore: row.difficulty_before,
		stabilityAfter: row.stability_after,
		difficultyAfter: row.difficulty_after,
		dueAfter: row.due_after,
		scheduledDaysAfter: row.scheduled_days_after,
		durationMs: row.duration_ms ?? undefined,
		mode: row.mode ?? undefined,
		source: row.source,
		early: row.early,
		undone: row.undone,
	});
}

/** Tải toàn bộ review log của user từ Supabase (phân trang 1000 dòng). */
export async function fetchCloudReviewLogs(userId: string): Promise<WordReviewLog[]> {
	const supabase = await getSupabaseClient();
	if (!supabase) return [];
	const PAGE_SIZE = 1000;
	const rows: Record<string, unknown>[] = [];
	for (let from = 0; ; from += PAGE_SIZE) {
		const { data, error } = await supabase
			.from("word_review_logs")
			.select("*")
			.eq("user_id", userId)
			.order("reviewed_at", { ascending: true })
			.order("id", { ascending: true })
			.range(from, from + PAGE_SIZE - 1);
		if (error) {
			throw new Error(`Không tải được nhật ký ôn tập từ Supabase: ${error.message}`);
		}
		const batch = (data ?? []) as Record<string, unknown>[];
		rows.push(...batch);
		if (batch.length < PAGE_SIZE) break;
	}
	return rows.map(mapReviewLogRow).filter((log): log is WordReviewLog => log !== null);
}

/** Đẩy review log lên Supabase; id do client tạo nên upsert idempotent (cần cập nhật cờ undone). */
export async function pushReviewLogs(
	userId: string,
	logs: readonly WordReviewLog[],
): Promise<void> {
	const supabase = await getSupabaseClient();
	if (!supabase || logs.length === 0) return;
	// Bỏ qua id không chuẩn UUID (từ dữ liệu import/cũ) để 1 dòng lỗi không làm gãy cả lô 500 dòng.
	const validLogs = logs.filter((log) => isCloudId(log.id));
	if (validLogs.length !== logs.length) {
		console.warn(
			`Bỏ qua ${logs.length - validLogs.length} nhật ký ôn có id không phải UUID khi đồng bộ.`,
		);
	}
	if (validLogs.length === 0) return;
	const CHUNK_SIZE = 500;
	for (let start = 0; start < validLogs.length; start += CHUNK_SIZE) {
		const chunk = validLogs.slice(start, start + CHUNK_SIZE).map((log) => ({
			id: log.id,
			user_id: userId,
			word_key: log.wordKey,
			reviewed_at: log.reviewedAt,
			rating: log.rating,
			state_before: log.stateBefore,
			due_before: log.dueBefore,
			scheduled_days_before: log.scheduledDaysBefore,
			elapsed_days: log.elapsedDays,
			stability_before: log.stabilityBefore,
			difficulty_before: log.difficultyBefore,
			stability_after: log.stabilityAfter,
			difficulty_after: log.difficultyAfter,
			due_after: log.dueAfter,
			scheduled_days_after: log.scheduledDaysAfter,
			duration_ms: log.durationMs ?? null,
			mode: log.mode ?? null,
			source: log.source,
			early: log.early,
			undone: log.undone ?? false,
		}));
		const { error } = await supabase
			.from("word_review_logs")
			.upsert(chunk, { onConflict: "id", ignoreDuplicates: false });
		if (error) {
			throw new Error(`Không đẩy được nhật ký ôn tập lên Supabase: ${error.message}`);
		}
	}
}
