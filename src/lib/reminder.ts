/**
 * Nhắc học trong app (không cần plugin thông báo hệ thống): người dùng chọn giờ, khi mở app
 * sau giờ đó mà hôm nay chưa học phút nào thì hiện một banner nhắc, mỗi ngày một lần.
 */

const KEY = "linguaflow.reminder.v1";

export interface ReminderSettings {
	enabled: boolean;
	/** Giờ nhắc dạng HH:mm (24h). */
	time: string;
	/** Ngày đã hiện nhắc gần nhất (YYYY-M-D). */
	lastShownDay: string;
}

export const DEFAULT_REMINDER: ReminderSettings = {
	enabled: true,
	time: "20:00",
	lastShownDay: "",
};

export function dayKey(date: Date = new Date()): string {
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function parseTimeValue(value: unknown): [number, number] | null {
	if (typeof value !== "string") return null;
	const match = /^(\d{2}):(\d{2})$/.exec(value);
	if (!match) return null;
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
		return null;
	}
	return [hours, minutes];
}

function isTimeValue(value: unknown): value is string {
	return parseTimeValue(value) !== null;
}

export function loadReminder(): ReminderSettings {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return DEFAULT_REMINDER;
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return DEFAULT_REMINDER;
		const record = parsed as Record<string, unknown>;
		return {
			enabled: typeof record.enabled === "boolean" ? record.enabled : true,
			time: isTimeValue(record.time) ? record.time : "20:00",
			lastShownDay: typeof record.lastShownDay === "string" ? record.lastShownDay : "",
		};
	} catch (error) {
		console.warn("Không đọc được cài đặt nhắc học:", error);
		return DEFAULT_REMINDER;
	}
}

export function saveReminder(settings: ReminderSettings): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(settings));
	} catch (error) {
		console.warn("Không lưu được cài đặt nhắc học:", error);
	}
}

/** Có nên hiện nhắc bây giờ không: đang bật, đã qua giờ hẹn, hôm nay chưa hiện, chưa học phút nào. */
export function shouldRemind(
	settings: ReminderSettings,
	todayMinutes: number,
	now: Date = new Date(),
): boolean {
	if (!settings.enabled || todayMinutes > 0) return false;
	if (settings.lastShownDay === dayKey(now)) return false;
	const [hours, minutes] = parseTimeValue(settings.time) ?? [20, 0];
	const target = new Date(now);
	target.setHours(hours, minutes, 0, 0);
	return now >= target;
}
