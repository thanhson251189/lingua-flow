/** Danh sách sách yêu thích lưu cục bộ (không cần đăng nhập). */

import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const STORAGE_KEY = STORAGE_KEYS.favorites;

export function loadFavorites(): string[] {
	const parsed = readJson<unknown>(STORAGE_KEY, []);
	return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
}

export function saveFavorites(ids: string[]): void {
	writeJson(STORAGE_KEY, ids);
}
