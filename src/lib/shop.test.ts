import { afterEach, describe, expect, it, vi } from "vitest";
import {
	activateXpBoost,
	buyItem,
	consumeHintToken,
	defaultInventory,
	isXpBoostActive,
	loadInventory,
	SHOP_ITEMS,
	xpBoostRemainingMinutes,
} from "./shop";

afterEach(() => {
	vi.unstubAllGlobals();
});

const NOW = new Date("2026-12-05T10:00:00+07:00");

describe("cửa hàng coin", () => {
	it("mua gợi ý: trừ coin và cộng lượt", () => {
		const item = SHOP_ITEMS.find((entry) => entry.id === "hint");
		if (!item) throw new Error("thiếu item");
		const result = buyItem(defaultInventory(), item, 100, NOW);
		expect(result?.coins).toBe(60);
		expect(result?.inventory.hintTokens).toBe(1);
	});

	it("buyItem không bán khiên (khiên do hồ sơ học tập xử lý)", () => {
		const item = SHOP_ITEMS.find((entry) => entry.id === "streakShield");
		if (!item) throw new Error("thiếu item");
		expect(buyItem(defaultInventory(), item, 500, NOW)).toBeNull();
	});

	it("không đủ coin thì không mua", () => {
		const item = SHOP_ITEMS.find((entry) => entry.id === "hint");
		if (!item) throw new Error("thiếu item");
		expect(buyItem(defaultInventory(), item, 10, NOW)).toBeNull();
	});

	it("kích hoạt nhân đôi XP 30 phút và cộng dồn khi mua tiếp", () => {
		const item = SHOP_ITEMS.find((entry) => entry.id === "xpBoost");
		if (!item) throw new Error("thiếu item");
		const once = activateXpBoost(defaultInventory(), NOW);
		expect(isXpBoostActive(once, NOW)).toBe(true);
		expect(xpBoostRemainingMinutes(once, NOW)).toBe(30);
		const twice = activateXpBoost(once, NOW);
		expect(xpBoostRemainingMinutes(twice, NOW)).toBe(60);
	});

	it("hết hạn thì boost không còn hiệu lực", () => {
		const inventory = activateXpBoost(defaultInventory(), NOW);
		const later = new Date(NOW.getTime() + 31 * 60 * 1000);
		expect(isXpBoostActive(inventory, later)).toBe(false);
		expect(xpBoostRemainingMinutes(inventory, later)).toBe(0);
	});

	it("dùng gợi ý không xuống dưới 0", () => {
		expect(consumeHintToken(defaultInventory()).hintTokens).toBe(0);
	});

	it("đọc inventory hỏng thì dùng mặc định", () => {
		const storage = {
			getItem: () => JSON.stringify({ hintTokens: -5, xpBoostUntil: "bad-date" }),
			setItem: () => {},
			removeItem: () => {},
			clear: () => {},
			key: () => null,
			length: 0,
		} as Storage;
		vi.stubGlobal("localStorage", storage);
		expect(loadInventory()).toEqual(defaultInventory());
	});
});
