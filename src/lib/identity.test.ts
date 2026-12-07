import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_IDENTITY, loadIdentity, saveIdentity } from "./identity";
import {
	buildReminderNotificationCopy,
	DEFAULT_REMINDER,
	loadReminder,
	parseReminderTime,
	shouldRemind,
} from "./reminder";

class MemoryStorage implements Storage {
	private store = new Map<string, string>();
	get length(): number {
		return this.store.size;
	}
	clear(): void {
		this.store.clear();
	}
	getItem(key: string): string | null {
		return this.store.get(key) ?? null;
	}
	key(index: number): string | null {
		return [...this.store.keys()][index] ?? null;
	}
	removeItem(key: string): void {
		this.store.delete(key);
	}
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("nhắc học trong app", () => {
	const at = (hours: number) => new Date(2026, 11, 6, hours, 0, 0);

	it("chưa tới giờ thì không nhắc", () => {
		expect(shouldRemind({ ...DEFAULT_REMINDER, time: "20:00" }, 0, at(19))).toBe(false);
	});

	it("qua giờ và chưa học phút nào thì nhắc", () => {
		expect(shouldRemind({ ...DEFAULT_REMINDER, time: "20:00" }, 0, at(21))).toBe(true);
	});

	it("hôm nay đã học thì không nhắc", () => {
		expect(shouldRemind({ ...DEFAULT_REMINDER, time: "20:00" }, 5, at(21))).toBe(false);
	});

	it("đã tắt nhắc hoặc đã hiện trong ngày thì không nhắc lại", () => {
		expect(shouldRemind({ ...DEFAULT_REMINDER, enabled: false }, 0, at(21))).toBe(false);
		expect(shouldRemind({ ...DEFAULT_REMINDER, lastShownDay: "2026-12-6" }, 0, at(21))).toBe(false);
	});

	it("đọc cài đặt hỏng thì quay về mặc định", () => {
		localStorage.setItem("linguaflow.reminder.v1", "{bad");
		expect(loadReminder()).toEqual(DEFAULT_REMINDER);
	});

	it("phân tích giờ nhắc hợp lệ và tạo nội dung thông báo theo từ đến hạn/streak", () => {
		expect(parseReminderTime("07:30")).toEqual([7, 30]);
		expect(parseReminderTime("bad")).toEqual([20, 0]);

		const withBoth = buildReminderNotificationCopy({ dueWords: 12, streak: 7 });
		expect(withBoth.title).toContain("ôn từ vựng");
		expect(withBoth.body).toContain("12 từ");
		expect(withBoth.body).toContain("7 ngày");

		const onlyStreak = buildReminderNotificationCopy({ dueWords: 0, streak: 5 });
		expect(onlyStreak.body).toContain("5 ngày");
	});
});

describe("hồ sơ cá nhân", () => {
	it("lưu và đọc lại tên + ảnh đại diện", () => {
		saveIdentity({ name: "Sơn", emoji: "🐼" });
		expect(loadIdentity()).toEqual({ name: "Sơn", emoji: "🐼" });
	});

	it("dữ liệu hỏng trả về mặc định", () => {
		localStorage.setItem("linguaflow.identity.v1", "null");
		expect(loadIdentity()).toEqual(DEFAULT_IDENTITY);
	});
});
