import { Capacitor, registerPlugin } from "@capacitor/core";
import {
	buildReminderNotificationCopy,
	parseReminderTime,
	type ReminderSettings,
} from "./reminder";

interface StudyReminderPlugin {
	checkPermission(): Promise<{ granted: boolean }>;
	requestPermission(): Promise<{ granted: boolean }>;
	scheduleDaily(options: {
		hour: number;
		minute: number;
		title: string;
		body: string;
		skipToday: boolean;
	}): Promise<{ scheduledAt: number }>;
	cancel(): Promise<void>;
}

const StudyReminder = registerPlugin<StudyReminderPlugin>("StudyReminder");

/** Plugin nhắc học hệ thống chỉ có trên APK Android. */
export function isNativeReminderAvailable(): boolean {
	return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("StudyReminder");
}

/** Kiểm tra và xin quyền gửi thông báo (Android 13+); trên Web trả true mặc định. */
export async function requestReminderPermission(): Promise<boolean> {
	if (!isNativeReminderAvailable()) {
		return true;
	}
	try {
		const res = await StudyReminder.requestPermission();
		return Boolean(res.granted);
	} catch (error) {
		console.warn("Không xin được quyền thông báo Android:", error);
		return false;
	}
}

/**
 * Đồng bộ lịch nhắc học xuống AlarmManager Android.
 * Nếu hôm nay người dùng đã học (`todayMinutes > 0`), tự dời sang ngày mai để không làm phiền.
 */
export async function syncNativeReminder(
	reminder: ReminderSettings,
	context: { todayMinutes: number; dueWords: number; streak: number },
): Promise<void> {
	if (!isNativeReminderAvailable()) {
		return;
	}
	try {
		if (!reminder.enabled) {
			await StudyReminder.cancel();
			return;
		}
		const { granted } = await StudyReminder.checkPermission();
		if (!granted) {
			return;
		}
		const [hour, minute] = parseReminderTime(reminder.time);
		const { title, body } = buildReminderNotificationCopy({
			dueWords: context.dueWords,
			streak: context.streak,
		});
		await StudyReminder.scheduleDaily({
			hour,
			minute,
			title,
			body,
			skipToday: context.todayMinutes > 0,
		});
	} catch (error) {
		console.warn("Không đồng bộ được lịch nhắc học Android:", error);
	}
}

export async function cancelNativeReminder(): Promise<void> {
	if (!isNativeReminderAvailable()) {
		return;
	}
	try {
		await StudyReminder.cancel();
	} catch (error) {
		console.warn("Không hủy được lịch nhắc học Android:", error);
	}
}
