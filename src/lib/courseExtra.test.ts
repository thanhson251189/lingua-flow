import { describe, expect, it } from "vitest";
import { evaluateWriteAnswer, normalizeWriteAnswer } from "./courseCatalog";

describe("evaluateWriteAnswer", () => {
	it("khớp câu chính bỏ qua hoa thường, khoảng trắng thừa và dấu câu đầu cuối", () => {
		expect(evaluateWriteAnswer("  Have kids! ", "have kids")).toBe(true);
		expect(evaluateWriteAnswer("I’m ready.", "I'm ready")).toBe(true);
	});

	it("khớp biến thể trong danh sách accepted", () => {
		expect(
			evaluateWriteAnswer("to have children", "have kids", ["have children", "to have children"]),
		).toBe(true);
	});

	it("trả false khi đáp án sai hoặc rỗng", () => {
		expect(evaluateWriteAnswer("", "have kids")).toBe(false);
		expect(evaluateWriteAnswer("buy cars", "have kids", ["have children"])).toBe(false);
		expect(normalizeWriteAnswer("  Hello,   world! ")).toBe("hello, world");
	});
});
