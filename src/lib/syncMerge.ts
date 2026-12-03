import type { ReadingProgress, SavedWord } from "../types/models";

/**
 * Gộp sổ từ cục bộ và cloud theo normalizedWord.
 * Bản cloud thắng khi trùng từ vì đó là dữ liệu đã đồng bộ giữa các thiết bị.
 */
export function mergeWordLists(local: SavedWord[], cloud: SavedWord[]): SavedWord[] {
	const byWord = new Map<string, SavedWord>();
	for (const word of local) {
		byWord.set(word.normalizedWord, word);
	}
	for (const word of cloud) {
		byWord.set(word.normalizedWord, word);
	}
	return [...byWord.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Gộp tiến độ đọc, giữ bản có updatedAt mới hơn cho từng sách.
 */
export function mergeProgress(
	local: Record<string, ReadingProgress>,
	cloud: Record<string, ReadingProgress>,
): Record<string, ReadingProgress> {
	const merged: Record<string, ReadingProgress> = { ...local };
	for (const [bookId, cloudProgress] of Object.entries(cloud)) {
		const localProgress = merged[bookId];
		if (!localProgress || cloudProgress.updatedAt >= localProgress.updatedAt) {
			merged[bookId] = cloudProgress;
		}
	}
	return merged;
}
