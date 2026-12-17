import { describe, expect, it } from "vitest";
import {
	applyWordStateBatch,
	captureWordStateSnapshots,
	mergeWordStates,
	normalizeWordStates,
	restoreWordStateSnapshots,
	setWordState,
	type WordStatesMap,
} from "./wordStates";

describe("normalizeWordStates", () => {
	it("bỏ mục hỏng và giữ mục hợp lệ", () => {
		expect(
			normalizeWordStates({
				run: { state: "known", updatedAt: "2026-12-17T00:00:00.000Z" },
				bad: { state: "maybe", updatedAt: "x" },
				empty: null,
			}),
		).toEqual({ run: { state: "known", updatedAt: "2026-12-17T00:00:00.000Z" } });
	});

	it("chịu được dữ liệu không phải object", () => {
		expect(normalizeWordStates(null)).toEqual({});
		expect(normalizeWordStates([1, 2])).toEqual({});
		expect(normalizeWordStates("x")).toEqual({});
	});
});

describe("mergeWordStates", () => {
	const older: WordStatesMap = { run: { state: "known", updatedAt: "2026-01-01T00:00:00.000Z" } };
	const newer: WordStatesMap = { run: { state: "ignored", updatedAt: "2026-02-01T00:00:00.000Z" } };

	it("bản updatedAt mới hơn thắng, kể cả khi state khác", () => {
		expect(mergeWordStates(older, newer).run?.state).toBe("ignored");
		expect(mergeWordStates(newer, older).run?.state).toBe("ignored");
	});

	it("gộp khoá chỉ có ở một bên và không phụ thuộc thứ tự khi hòa timestamp", () => {
		const at = "2026-01-01T00:00:00.000Z";
		const a: WordStatesMap = {
			run: { state: "ignored", updatedAt: at },
			go: { state: "known", updatedAt: at },
		};
		const b: WordStatesMap = {
			run: { state: "known", updatedAt: at },
			eat: { state: "ignored", updatedAt: at },
		};
		const first = mergeWordStates(a, b);
		const second = mergeWordStates(b, a);
		expect(first.run?.state).toBe("known");
		expect(second.run?.state).toBe("known");
		expect(first.eat?.state).toBe("ignored");
		expect(second.go?.state).toBe("known");
	});
});

describe("setWordState / Undo", () => {
	it("đặt rồi xoá trạng thái không sửa object cũ", () => {
		const before: WordStatesMap = {};
		const next = setWordState(before, "run", "known", "2026-01-01T00:00:00.000Z");
		expect(next.run?.state).toBe("known");
		expect(before.run).toBeUndefined();
		expect(setWordState(next, "run", null).run).toBeUndefined();
	});

	it("batch chỉ trả từ thực sự đổi và Undo khôi phục đúng snapshot", () => {
		const states: WordStatesMap = {
			run: { state: "ignored", updatedAt: "2026-01-01T00:00:00.000Z" },
		};
		const result = applyWordStateBatch(
			states,
			["run", "go", "eat"],
			"known",
			"2026-02-01T00:00:00.000Z",
		);
		expect(result.changedKeys).toEqual(["run", "go", "eat"]);
		expect(result.next.run?.state).toBe("known");
		expect(captureWordStateSnapshots(states, ["run", "go"]).run?.state).toBe("ignored");
		const undone = restoreWordStateSnapshots(result.next, result.previous);
		expect(undone).toEqual(states);
	});
});
