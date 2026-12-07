/** Hồ sơ cá nhân cục bộ: tên hiển thị và ảnh đại diện dạng emoji (không cần server). */

import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const KEY = STORAGE_KEYS.identity;

export interface ProfileIdentity {
	name: string;
	emoji: string;
}

export const AVATAR_CHOICES = ["🦊", "🐼", "🐸", "🐨", "🦁", "🐧", "🐙", "🦄", "🐝", "🐳"];

export const DEFAULT_IDENTITY: ProfileIdentity = { name: "", emoji: "🦊" };

export function loadIdentity(): ProfileIdentity {
	const parsed = readJson<unknown>(KEY, null);
	if (!parsed || typeof parsed !== "object") return DEFAULT_IDENTITY;
	const record = parsed as Record<string, unknown>;
	const name = typeof record.name === "string" ? record.name.slice(0, 24) : "";
	const emoji =
		typeof record.emoji === "string" && record.emoji.length > 0 ? record.emoji.slice(0, 4) : "🦊";
	return { name, emoji };
}

export function saveIdentity(identity: ProfileIdentity): void {
	writeJson(KEY, identity);
}
