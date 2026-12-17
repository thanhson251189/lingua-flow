/**
 * Trạng thái từ người học tự đánh dấu, tách khỏi sổ từ:
 * - known: đã biết, không cần học nữa
 * - ignored: bỏ qua, không tô mà không tính là đã biết
 * Từ đang học vẫn nằm trong sổ từ (SavedWord); từ chưa có ở đây và chưa lưu là "new".
 */
export type WordStateValue = "known" | "ignored";

export interface WordStateEntry {
	state: WordStateValue;
	updatedAt: string;
}

export type WordStatesMap = Record<string, WordStateEntry>;

export type WordStateSnapshot = Record<string, WordStateEntry | null>;

const WORD_STATE_VALUES: readonly WordStateValue[] = ["known", "ignored"];

function isWordStateValue(value: unknown): value is WordStateValue {
	return typeof value === "string" && (WORD_STATE_VALUES as readonly string[]).includes(value);
}

function timeValue(value: string | undefined): number {
	const time = value ? new Date(value).getTime() : 0;
	return Number.isNaN(time) ? 0 : time;
}

/** Đọc dữ liệu localStorage/cloud an toàn: bỏ mục hỏng, không làm sập cả bản đồ. */
export function normalizeWordStates(raw: unknown): WordStatesMap {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return {};
	}
	const states: WordStatesMap = {};
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!key.trim() || !value || typeof value !== "object" || Array.isArray(value)) continue;
		const record = value as Partial<WordStateEntry>;
		if (!isWordStateValue(record.state)) continue;
		states[key] = {
			state: record.state,
			updatedAt:
				typeof record.updatedAt === "string" && Number.isFinite(timeValue(record.updatedAt))
					? record.updatedAt
					: new Date(0).toISOString(),
		};
	}
	return states;
}

function pickTieEntry(local: WordStateEntry, remote: WordStateEntry): WordStateEntry {
	// "known" thắng "ignored" khi hai máy đánh dấu cùng thời điểm; kết quả không phụ thuộc thứ tự gộp.
	if (local.state === remote.state) return remote;
	return local.state === "known" ? local : remote;
}

/**
 * Gộp hai bản đồ theo LWW từng từ (updatedAt mới hơn thắng).
 * Không dùng "due xa hơn" như SRS: trạng thái known/ignored không có khái niệm tiến độ.
 */
export function mergeWordStates(local: WordStatesMap, remote: WordStatesMap): WordStatesMap {
	const merged: WordStatesMap = { ...local };
	for (const [key, remoteEntry] of Object.entries(remote)) {
		const localEntry = merged[key];
		if (!localEntry) {
			merged[key] = remoteEntry;
			continue;
		}
		const localMs = timeValue(localEntry.updatedAt);
		const remoteMs = timeValue(remoteEntry.updatedAt);
		if (remoteMs > localMs) {
			merged[key] = remoteEntry;
		} else if (remoteMs === localMs) {
			merged[key] = pickTieEntry(localEntry, remoteEntry);
		}
	}
	return merged;
}

/** Đặt/xoá trạng thái một từ; trả bản đồ mới (không sửa bản đồ đầu vào). */
export function setWordState(
	states: WordStatesMap,
	key: string,
	state: WordStateValue | null,
	nowIso: string = new Date().toISOString(),
): WordStatesMap {
	const next = { ...states };
	if (state === null) {
		delete next[key];
	} else {
		next[key] = { state, updatedAt: nowIso };
	}
	return next;
}

/** Đặt cùng một trạng thái cho nhiều từ ("đánh dấu còn lại là đã biết"). */
export function setWordStatesForKeys(
	states: WordStatesMap,
	keys: readonly string[],
	state: WordStateValue,
	nowIso: string = new Date().toISOString(),
): WordStatesMap {
	if (keys.length === 0) return states;
	const next = { ...states };
	for (const key of keys) {
		next[key] = { state, updatedAt: nowIso };
	}
	return next;
}

/** Lưu lại giá trị cũ của các từ sắp đổi để Undo khôi phục đúng như trước. */
export function captureWordStateSnapshots(
	states: WordStatesMap,
	keys: readonly string[],
): WordStateSnapshot {
	const snapshot: WordStateSnapshot = {};
	for (const key of keys) {
		snapshot[key] = states[key] ?? null;
	}
	return snapshot;
}

/** Khôi phục snapshot; từ chưa từng có trạng thái (null) bị xoá khỏi bản đồ. */
export function restoreWordStateSnapshots(
	states: WordStatesMap,
	snapshot: WordStateSnapshot,
): WordStatesMap {
	const next = { ...states };
	for (const [key, entry] of Object.entries(snapshot)) {
		if (entry === null) {
			delete next[key];
		} else {
			next[key] = entry;
		}
	}
	return next;
}

export interface BatchWordStateResult {
	next: WordStatesMap;
	changedKeys: string[];
	previous: WordStateSnapshot;
}

/** Đổi trạng thái cả lô, chỉ trả các từ thực sự thay đổi (để báo số lượng/Undo gọn). */
export function applyWordStateBatch(
	states: WordStatesMap,
	keys: readonly string[],
	state: WordStateValue,
	nowIso: string = new Date().toISOString(),
): BatchWordStateResult {
	const changedKeys: string[] = [];
	for (const key of keys) {
		if (states[key]?.state !== state) {
			changedKeys.push(key);
		}
	}
	const previous = captureWordStateSnapshots(states, changedKeys);
	return {
		next: setWordStatesForKeys(states, changedKeys, state, nowIso),
		changedKeys,
		previous,
	};
}
