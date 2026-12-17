import { readJson, STORAGE_KEYS, writeJson } from "./storage";

export interface MinedRecord {
	minedAt: string;
}

export type MinedMap = Record<string, MinedRecord>;

function validIso(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return Number.isNaN(new Date(value).getTime()) ? null : value;
}

/** Bản đồ từ đã xuất Anki; bỏ mục hỏng để không làm hỏng cả dialog. */
export function normalizeMinedMap(raw: unknown): MinedMap {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const map: MinedMap = {};
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!key.trim() || !value || typeof value !== "object" || Array.isArray(value)) continue;
		const minedAt = validIso((value as { minedAt?: unknown }).minedAt);
		if (minedAt) map[key] = { minedAt };
	}
	return map;
}

export function loadMinedMap(): MinedMap {
	return normalizeMinedMap(readJson<unknown>(STORAGE_KEYS.mined, {}));
}

export function saveMinedMap(map: MinedMap): void {
	writeJson(STORAGE_KEYS.mined, map);
}

/** Đánh dấu các từ vừa xuất Anki (khoá normalizedWord); trả map mới. */
export function markWordsMined(
	map: MinedMap,
	keys: readonly string[],
	nowIso: string = new Date().toISOString(),
): MinedMap {
	if (keys.length === 0) return map;
	const next = { ...map };
	for (const key of keys) {
		if (key) next[key] = { minedAt: nowIso };
	}
	return next;
}

export function isWordMined(map: MinedMap, key: string): boolean {
	return Boolean(map[key]);
}
