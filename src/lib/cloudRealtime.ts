import type { SavedWord } from "../types/models";
import { mapWordRow } from "./cloudMappers";
import { getSupabaseClient } from "./supabase";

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
