/**
 * Lưu các câu làm sai của từng bài khóa học để màn "Ôn câu sai" cho làm lại đúng những câu đó
 * (tương đương `/lesson/mistakes` của EWA). Dữ liệu nhỏ nên giữ hết trong localStorage.
 */

const KEY = "linguaflow.mistakes.v1";

/** lessonId → danh sách chỉ số exercise làm sai. */
export type MistakeMap = Record<string, number[]>;

export function loadMistakes(): MistakeMap {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return {};
		const map: MistakeMap = {};
		for (const [lessonId, value] of Object.entries(parsed as Record<string, unknown>)) {
			if (!Array.isArray(value)) continue;
			const indexes = value.filter(
				(index): index is number =>
					typeof index === "number" && Number.isInteger(index) && index >= 0,
			);
			if (indexes.length > 0) {
				map[lessonId] = [...new Set(indexes)].sort((a, b) => a - b);
			}
		}
		return map;
	} catch (error) {
		console.warn("Không đọc được danh sách câu sai:", error);
		return {};
	}
}

export function saveMistakes(map: MistakeMap): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(map));
	} catch (error) {
		console.warn("Không lưu được danh sách câu sai:", error);
	}
}

/** Ghi nhận câu sai của một bài (thay thế danh sách cũ). */
export function recordMistakes(lessonId: string, indexes: number[]): MistakeMap {
	const map = loadMistakes();
	if (indexes.length === 0) {
		delete map[lessonId];
	} else {
		map[lessonId] = [...new Set(indexes)].sort((a, b) => a - b);
	}
	saveMistakes(map);
	return map;
}

export function clearMistakes(lessonIds: string[]): MistakeMap {
	const map = loadMistakes();
	for (const id of lessonIds) {
		delete map[id];
	}
	saveMistakes(map);
	return map;
}

export function totalMistakes(map: MistakeMap): number {
	return Object.values(map).reduce((sum, indexes) => sum + indexes.length, 0);
}
