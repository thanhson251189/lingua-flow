import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_IDENTITY, loadIdentity, saveIdentity } from "./identity";
import { DEFAULT_REMINDER, loadReminder, shouldRemind } from "./reminder";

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
