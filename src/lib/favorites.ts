/** Danh sách sách yêu thích lưu cục bộ (không cần đăng nhập). */

const STORAGE_KEY = "linguaflow.favorites.v1";

export function loadFavorites(): string[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		const parsed = raw ? (JSON.parse(raw) as unknown) : [];
		return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
	} catch (error) {
		console.warn("Không đọc được danh sách yêu thích:", error);
		return [];
	}
}

export function saveFavorites(ids: string[]): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
	} catch (error) {
		console.warn("Không lưu được danh sách yêu thích:", error);
	}
}
