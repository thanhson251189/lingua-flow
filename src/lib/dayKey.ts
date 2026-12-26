/** Chuỗi ngày cục bộ chuẩn YYYY-MM-DD (luôn có số 0 đứng trước để so sánh chuỗi luôn đúng thứ tự). */
export function formatDayKey(date: Date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/** Chuẩn hóa khóa ngày cũ `YYYY-M-D` hoặc `YYYY-MM-DD` về `YYYY-MM-DD` (rỗng nếu sai định dạng). */
export function normalizeDayKey(raw: string): string {
	const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim());
	if (!match) {
		return "";
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const parsed = new Date(year, month - 1, day);
	if (
		parsed.getFullYear() !== year ||
		parsed.getMonth() !== month - 1 ||
		parsed.getDate() !== day
	) {
		return "";
	}
	return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Chuyển khóa ngày về mốc 00:00 cục bộ (ms) để so sánh chính xác, trả null nếu hỏng. */
export function parseDayKeyMs(raw: string): number | null {
	const normalized = normalizeDayKey(raw);
	if (!normalized) {
		return null;
	}
	const [year, month, day] = normalized.split("-").map(Number);
	return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).getTime();
}
