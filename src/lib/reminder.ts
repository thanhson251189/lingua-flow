/**
 * Nhắc học trong app (không cần plugin thông báo hệ thống): người dùng chọn giờ, khi mở app
 * sau giờ đó mà hôm nay chưa học phút nào thì hiện một banner nhắc, mỗi ngày một lần.
 */

import { formatDayKey, normalizeDayKey } from "./dayKey";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

const KEY = STORAGE_KEYS.reminder;

export interface ReminderSettings {
	enabled: boolean;
	/** Giờ nhắc dạng HH:mm (24h). */
	time: string;
	/** Ngày đã hiện nhắc gần nhất (YYYY-MM-DD). */
	lastShownDay: string;
}

export const DEFAULT_REMINDER: ReminderSettings = {
	enabled: true,
	time: "20:00",
	lastShownDay: "",
};

export function dayKey(date: Date = new Date()): string {
	return formatDayKey(date);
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
	const parsed = readJson<unknown>(KEY, null);
	if (!parsed || typeof parsed !== "object") return DEFAULT_REMINDER;
	const record = parsed as Record<string, unknown>;
	return {
		enabled: typeof record.enabled === "boolean" ? record.enabled : true,
		time: isTimeValue(record.time) ? record.time : "20:00",
		lastShownDay:
			typeof record.lastShownDay === "string" ? normalizeDayKey(record.lastShownDay) : "",
	};
}

export function saveReminder(settings: ReminderSettings): void {
	writeJson(KEY, settings);
}

export function parseReminderTime(time: string): [number, number] {
	return parseTimeValue(time) ?? [20, 0];
}

/** Tạo tiêu đề và nội dung thông báo nhắc học cá nhân hóa theo số từ đến hạn và chuỗi ngày. */
export function buildReminderNotificationCopy({
	dueWords,
	streak,
}: {
	dueWords: number;
	streak: number;
}): { title: string; body: string } {
	const safeDue = Math.max(0, Math.floor(dueWords));
	const safeStreak = Math.max(0, Math.floor(streak));
	const title = safeDue > 0 ? "Đến giờ ôn từ vựng rồi!" : "Đến giờ học tiếng Anh rồi!";
	if (safeDue > 0 && safeStreak > 0) {
		return {
			title,
			body: `Bạn có ${safeDue} từ sắp quên · học 3 phút để giữ chuỗi ${safeStreak} ngày nhé.`,
		};
	}
	if (safeDue > 0) {
		return {
			title,
			body: `Bạn có ${safeDue} từ đến hạn ôn hôm nay — mở app ôn nhanh vài phút nhé.`,
		};
	}
	if (safeStreak > 0) {
		return {
			title,
			body: `Đừng để đứt chuỗi ${safeStreak} ngày — đọc vài trang hoặc học 1 bài ngắn hôm nay.`,
		};
	}
	return {
		title,
		body: "Dành 5 phút đọc truyện song ngữ hoặc làm một bài học hôm nay nhé.",
	};
}

/** Có nên hiện nhắc bây giờ không: đang bật, đã qua giờ hẹn, hôm nay chưa hiện, chưa học phút nào. */
export function shouldRemind(
	settings: ReminderSettings,
	todayMinutes: number,
	now: Date = new Date(),
): boolean {
	if (!settings.enabled || todayMinutes > 0) return false;
	if (normalizeDayKey(settings.lastShownDay) === dayKey(now)) return false;
	const [hours, minutes] = parseTimeValue(settings.time) ?? [20, 0];
	const target = new Date(now);
	target.setHours(hours, minutes, 0, 0);
	return now >= target;
}
