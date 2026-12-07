import { describe, expect, it } from "vitest";
import { isNewerVersion, parseVersion } from "./appUpdate";

describe("parseVersion", () => {
	it("bỏ tiền tố v và tách thành số", () => {
		expect(parseVersion("v0.4.0")).toEqual([0, 4, 0]);
		expect(parseVersion("1.2")).toEqual([1, 2]);
	});
});

describe("isNewerVersion", () => {
	it("nhận diện bản mới hơn ở từng phần", () => {
		expect(isNewerVersion("0.4.0", "0.3.1")).toBe(true);
		expect(isNewerVersion("0.3.1", "0.3.0")).toBe(true);
		expect(isNewerVersion("1.0.0", "0.99.99")).toBe(true);
	});

	it("bản bằng nhau hoặc cũ hơn không phải cập nhật", () => {
		expect(isNewerVersion("0.3.0", "0.3.0")).toBe(false);
		expect(isNewerVersion("v0.3.0", "0.3.0")).toBe(false);
		expect(isNewerVersion("0.2.9", "0.3.0")).toBe(false);
	});

	it("xử lý version thiếu phần và bản thử nghiệm pre-release", () => {
		expect(isNewerVersion("0.4", "0.3.9")).toBe(true);
		expect(isNewerVersion("0.3.0", "0.3")).toBe(false);
		expect(isNewerVersion("1.0.0", "1.0.0-beta.1")).toBe(true);
		expect(isNewerVersion("1.0.0-beta.1", "1.0.0")).toBe(false);
		expect(isNewerVersion("1.0.0-beta.2", "1.0.0-beta.1")).toBe(true);
	});
});
