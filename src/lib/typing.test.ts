import { describe, expect, it } from "vitest";
import { evaluateSpelling, isAcceptedSpelling, spellingVariants } from "./typing";

describe("spellingVariants / isAcceptedSpelling", () => {
	it("chấp nhận biến thể UK ↔ US thường gặp", () => {
		expect(isAcceptedSpelling("color", "colour")).toBe(true);
		expect(isAcceptedSpelling("colour", "color")).toBe(true);
		expect(isAcceptedSpelling("center", "centre")).toBe(true);
		expect(isAcceptedSpelling("organize", "organise")).toBe(true);
		expect(isAcceptedSpelling("analyze", "analyse")).toBe(true);
		expect(isAcceptedSpelling("traveling", "travelling")).toBe(true);
		expect(isAcceptedSpelling("gray", "grey")).toBe(true);
		expect(isAcceptedSpelling("colors", "colours")).toBe(true);
	});

	it("không chấp nhận sai chính tả thật", () => {
		expect(isAcceptedSpelling("coulor", "colour")).toBe(false);
		expect(isAcceptedSpelling("colr", "colour")).toBe(false);
		expect(isAcceptedSpelling("", "colour")).toBe(false);
		expect(spellingVariants("serendipity")).toEqual(["serendipity"]);
	});
});

describe("evaluateSpelling", () => {
	it("đúng hoàn toàn: accepted, không có vị trí lệch", () => {
		const result = evaluateSpelling("colour", "colour");
		expect(result.accepted).toBe(true);
		expect(result.firstMismatchIndex).toBeNull();
		expect(result.typed.every((item) => item.status === "correct")).toBe(true);
	});

	it("gõ biến thể US được chấp nhận và so ký tự theo biến thể đó", () => {
		const result = evaluateSpelling("color", "colour");
		expect(result.accepted).toBe(true);
		expect(result.usedVariant).toBe(true);
		expect(result.comparedWith).toBe("color");
		expect(result.firstMismatchIndex).toBeNull();
	});

	it("gõ sai: chỉ ra vị trí lệch đầu tiên và ký tự thiếu/đúng", () => {
		const result = evaluateSpelling("colur", "colour");
		expect(result.accepted).toBe(false);
		expect(result.firstMismatchIndex).toBe(3);
		expect(result.typed[3]?.status).toBe("wrong");
		expect(result.answer.filter((item) => item.status === "missing").length).toBeGreaterThan(0);
	});

	it("gõ thừa ký tự cũng bị coi là chưa đúng", () => {
		const result = evaluateSpelling("colourr", "colour");
		expect(result.accepted).toBe(false);
		expect(result.firstMismatchIndex).toBe(6);
		expect(result.typed).toHaveLength(7);
	});
});
