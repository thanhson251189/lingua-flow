import type { SavedWord, WordReviewLog } from "../types/models";
import {
	deleteCloudBook,
	fetchCloudBooks,
	fetchCloudProgress,
	saveCloudBook,
	updateCloudChapter,
} from "./cloudBooksSync";
import {
	isCloudId,
	mapReviewLogRow,
	mapWordRow,
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
	toSavedWordRow,
} from "./cloudMappers";
import { type RealtimeSyncCallbacks, subscribeUserRealtime } from "./cloudRealtime";
import { getSupabaseClient } from "./supabase";

export {
	deleteCloudBook,
	fetchCloudBooks,
	fetchCloudProgress,
	isCloudId,
	parseCloudFavorites,
	parseCloudInventory,
	parseCloudReadingProgress,
	parseCloudStats,
	type RealtimeSyncCallbacks,
	saveCloudBook,
	subscribeUserRealtime,
	updateCloudChapter,
};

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
