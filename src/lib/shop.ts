/**
 * Cửa hàng coin (nội dung tự biên soạn): mua gợi ý trắc nghiệm và nhân đôi XP,
 * còn khiên chuỗi nằm trong hồ sơ học tập (userStats) vì ảnh hưởng streak.
 */

import { readJson, STORAGE_KEYS, writeJson } from "./storage";

type ShopItemId = "hint" | "xpBoost" | "streakShield";

export interface ShopItem {
	id: ShopItemId;
	name: string;
	description: string;
	price: number;
	/** `consumable`: dùng dần; `boost`: kích hoạt theo thời gian; `shield`: cộng vào hồ sơ. */
	kind: "consumable" | "boost" | "shield";
}

export const SHOP_ITEMS: ShopItem[] = [
	{
		id: "hint",
		name: "Lượt gợi ý trắc nghiệm",
		description: "Dùng trong bài kiểm tra để loại 2 đáp án sai. Mua bao nhiêu dùng bấy nhiêu.",
		price: 40,
		kind: "consumable",
	},
	{
		id: "xpBoost",
		name: "Nhân đôi XP (30 phút)",
		description: "Mọi XP kiếm được trong 30 phút tới được nhân đôi. Kích hoạt ngay khi mua.",
		price: 80,
		kind: "boost",
	},
	{
		id: "streakShield",
		name: "Khiên bảo vệ chuỗi",
		description: "Nếu bỏ lỡ một ngày, chuỗi vẫn được giữ và tự dùng một khiên.",
		price: 120,
		kind: "shield",
	},
];

export interface ShopInventory {
	hintTokens: number;
	/** Thời điểm hết hiệu lực nhân đôi XP (ISO), null nếu không có. */
	xpBoostUntil: string | null;
	updatedAt?: string;
}

const STORAGE_KEY = STORAGE_KEYS.shop;
const XP_BOOST_MS = 30 * 60 * 1000;

export function defaultInventory(): ShopInventory {
	return { hintTokens: 0, xpBoostUntil: null };
}

function safeCount(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export function loadInventory(): ShopInventory {
	const parsed = readJson<unknown>(STORAGE_KEY, null);
	if (!parsed || typeof parsed !== "object") {
		return defaultInventory();
	}
	const record = parsed as Record<string, unknown>;
	const until =
		typeof record.xpBoostUntil === "string" &&
		!Number.isNaN(new Date(record.xpBoostUntil).getTime())
			? record.xpBoostUntil
			: null;
	const updatedAt =
		typeof record.updatedAt === "string" && !Number.isNaN(new Date(record.updatedAt).getTime())
			? record.updatedAt
			: undefined;
	return updatedAt
		? { hintTokens: safeCount(record.hintTokens), xpBoostUntil: until, updatedAt }
		: { hintTokens: safeCount(record.hintTokens), xpBoostUntil: until };
}

export function saveInventory(inventory: ShopInventory): void {
	writeJson(STORAGE_KEY, inventory);
}

export function isXpBoostActive(inventory: ShopInventory, now: Date = new Date()): boolean {
	if (!inventory.xpBoostUntil) {
		return false;
	}
	return new Date(inventory.xpBoostUntil).getTime() > now.getTime();
}

export function xpBoostRemainingMinutes(inventory: ShopInventory, now: Date = new Date()): number {
	if (!isXpBoostActive(inventory, now)) {
		return 0;
	}
	return Math.max(
		1,
		Math.ceil((new Date(inventory.xpBoostUntil ?? 0).getTime() - now.getTime()) / 60000),
	);
}

function addHintTokens(inventory: ShopInventory, count = 1, now: Date = new Date()): ShopInventory {
	return {
		...inventory,
		hintTokens: inventory.hintTokens + Math.max(0, Math.floor(count)),
		updatedAt: now.toISOString(),
	};
}

export function consumeHintToken(inventory: ShopInventory, now: Date = new Date()): ShopInventory {
	return {
		...inventory,
		hintTokens: Math.max(0, inventory.hintTokens - 1),
		updatedAt: now.toISOString(),
	};
}

export function activateXpBoost(inventory: ShopInventory, now: Date = new Date()): ShopInventory {
	const base = isXpBoostActive(inventory, now) ? new Date(inventory.xpBoostUntil ?? 0) : now;
	return {
		...inventory,
		xpBoostUntil: new Date(base.getTime() + XP_BOOST_MS).toISOString(),
		updatedAt: now.toISOString(),
	};
}

/** Mua một món: trả inventory mới, hoặc null nếu không đủ coin/không hợp lệ. */
export function buyItem(
	inventory: ShopInventory,
	item: ShopItem,
	coins: number,
	now: Date = new Date(),
): { inventory: ShopInventory; coins: number } | null {
	if (!Number.isFinite(coins) || coins < item.price) {
		return null;
	}
	// Khiên nằm trong hồ sơ học tập, không phải inventory; App mua riêng để tránh
	// trường hợp trừ coin mà không cộng khiên.
	if (item.kind === "shield") {
		return null;
	}
	let next = inventory;
	if (item.id === "hint") {
		next = addHintTokens(inventory, 1, now);
	} else if (item.id === "xpBoost") {
		next = activateXpBoost(inventory, now);
	}
	return { inventory: next, coins: coins - item.price };
}
