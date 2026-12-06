/** Hồ sơ cá nhân cục bộ: tên hiển thị và ảnh đại diện dạng emoji (không cần server). */

const KEY = "linguaflow.identity.v1";

export interface ProfileIdentity {
	name: string;
	emoji: string;
}

export const AVATAR_CHOICES = ["🦊", "🐼", "🐸", "🐨", "🦁", "🐧", "🐙", "🦄", "🐝", "🐳"];

export const DEFAULT_IDENTITY: ProfileIdentity = { name: "", emoji: "🦊" };

export function loadIdentity(): ProfileIdentity {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return DEFAULT_IDENTITY;
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return DEFAULT_IDENTITY;
		const record = parsed as Record<string, unknown>;
		const name = typeof record.name === "string" ? record.name.slice(0, 24) : "";
		const emoji =
			typeof record.emoji === "string" && record.emoji.length > 0 ? record.emoji.slice(0, 4) : "🦊";
		return { name, emoji };
	} catch (error) {
		console.warn("Không đọc được hồ sơ cá nhân:", error);
		return DEFAULT_IDENTITY;
	}
}

export function saveIdentity(identity: ProfileIdentity): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(identity));
	} catch (error) {
		console.warn("Không lưu được hồ sơ cá nhân:", error);
	}
}
