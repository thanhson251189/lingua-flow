import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	type ChatDialogue,
	countCompletedMementoLevels,
	groupChatsByLevel,
	incrementChatsCompleted,
	loadChatsCompleted,
} from "./extras";
import { STORAGE_KEYS } from "./storage";

function chat(overrides: Partial<ChatDialogue>): ChatDialogue {
	return {
		id: "id",
		character: "Superman",
		level: "easy",
		levelLabel: "Dễ",
		order: 1,
		title: "T",
		body: "",
		userImage: null,
		characterImage: null,
		messages: [],
		...overrides,
	};
}

describe("nội dung phụ EWA", () => {
	it("nhóm hội thoại theo độ khó dễ → vừa → khó và bỏ nhóm rỗng", () => {
		const groups = groupChatsByLevel([
			chat({ id: "hard-1", level: "hard", levelLabel: "Khó" }),
			chat({ id: "easy-1", level: "easy", levelLabel: "Dễ" }),
			chat({ id: "easy-2", level: "easy", levelLabel: "Dễ" }),
		]);
		expect(groups.map((group) => group.level)).toEqual(["easy", "hard"]);
		expect(groups[0]?.items).toHaveLength(2);
		expect(groups[0]?.label).toBe("Dễ");
		expect(groups[1]?.items[0]?.id).toBe("hard-1");
	});

	it("không có hội thoại thì trả mảng rỗng", () => {
		expect(groupChatsByLevel([])).toEqual([]);
	});
});

describe("chats & memento progress helpers", () => {
	const store = new Map<string, string>();
	beforeEach(() => {
		store.clear();
		vi.stubGlobal("localStorage", {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => {
				store.set(k, v);
			},
			removeItem: (k: string) => {
				store.delete(k);
			},
			clear: () => store.clear(),
			key: (i: number) => [...store.keys()][i] ?? null,
			get length() {
				return store.size;
			},
		} satisfies Storage);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("loadChatsCompleted / incrementChatsCompleted tương thích cả chuỗi số cũ", () => {
		expect(loadChatsCompleted()).toBe(0);
		localStorage.setItem(STORAGE_KEYS.chats, "3");
		expect(loadChatsCompleted()).toBe(3);
		expect(incrementChatsCompleted()).toBe(4);
		expect(loadChatsCompleted()).toBe(4);
		localStorage.setItem(STORAGE_KEYS.chats, "bad");
		expect(loadChatsCompleted()).toBe(0);
	});

	it("countCompletedMementoLevels đếm đúng và bỏ qua JSON không phải object", () => {
		expect(countCompletedMementoLevels()).toBe(0);
		localStorage.setItem(STORAGE_KEYS.memento, JSON.stringify({ m1: 5, m2: 8 }));
		expect(countCompletedMementoLevels()).toBe(2);
		localStorage.setItem(STORAGE_KEYS.memento, "null");
		expect(countCompletedMementoLevels()).toBe(0);
	});
});
