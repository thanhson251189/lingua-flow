import { beforeEach, describe, expect, it, vi } from "vitest";
import { challengeReward, claimedToday, dayKey, saveChallengeScore } from "./challenge";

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

describe("thách đấu hằng ngày", () => {
	it("dưới 70% không có thưởng, từ 70% mới có", () => {
		expect(challengeReward(6, 10)).toEqual({ xp: 0, coins: 0 });
		expect(challengeReward(7, 10).xp).toBe(50);
		expect(challengeReward(10, 10).coins).toBeGreaterThan(challengeReward(7, 10).coins);
	});

	it("lưu điểm cao nhất trong ngày và biết hôm nay đã nhận thưởng chưa", () => {
		const date = new Date(2026, 11, 6);
		expect(claimedToday(10, date)).toBe(false);
		saveChallengeScore(8, date);
		expect(claimedToday(10, date)).toBe(true);
		// Điểm thấp hơn không làm giảm kỷ lục trong ngày.
		saveChallengeScore(3, date);
		expect(claimedToday(10, date)).toBe(true);
	});

	it("ngày khác thì tính lại từ đầu", () => {
		const day1 = new Date(2026, 11, 6);
		const day2 = new Date(2026, 11, 7);
		saveChallengeScore(9, day1);
		expect(claimedToday(10, day1)).toBe(true);
		expect(claimedToday(10, day2)).toBe(false);
		expect(dayKey(day1)).not.toBe(dayKey(day2));
	});
});
