import { describe, expect, it } from "vitest";
import { formatDayKey, normalizeDayKey, parseDayKeyMs } from "./dayKey";

describe("dayKey", () => {
	it("formatDayKey luôn đệm số 0 theo giờ cục bộ", () => {
		expect(formatDayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
		expect(formatDayKey(new Date(2026, 11, 26))).toBe("2026-12-26");
	});

	it("normalizeDayKey chuẩn hóa ngày cũ và từ chối ngày không tồn tại", () => {
		expect(normalizeDayKey(" 2026-3-7 ")).toBe("2026-03-07");
		expect(normalizeDayKey("2026-12-26")).toBe("2026-12-26");
		expect(normalizeDayKey("2026-02-30")).toBe("");
		expect(normalizeDayKey("not-a-day")).toBe("");
	});

	it("parseDayKeyMs trả mốc 00:00 cục bộ hoặc null khi hỏng", () => {
		expect(parseDayKeyMs("2026-1-5")).toBe(new Date(2026, 0, 5).getTime());
		expect(parseDayKeyMs("2026-13-01")).toBeNull();
	});
});
