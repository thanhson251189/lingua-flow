import { describe, expect, it } from "vitest";
import { type ChatDialogue, groupChatsByLevel } from "./extras";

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
