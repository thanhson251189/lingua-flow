import { beforeEach, describe, expect, it, vi } from "vitest";

const platformState = { native: false };
vi.mock("./platform", () => ({ isNativePlatform: () => platformState.native }));

const writeFile = vi.fn();
const getUri = vi.fn();
vi.mock("@capacitor/filesystem", () => ({
	Directory: { Cache: "CACHE" },
	Encoding: { UTF8: "utf8" },
	Filesystem: {
		writeFile: (...args: unknown[]) => writeFile(...args),
		getUri: (...args: unknown[]) => getUri(...args),
	},
}));

const share = vi.fn();
vi.mock("@capacitor/share", () => ({
	Share: { share: (...args: unknown[]) => share(...args) },
}));

import { exportTextFile } from "./fileExport";

describe("exportTextFile", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		platformState.native = false;
	});

	it("trên web thì tải tệp bằng thẻ <a download> như trước", async () => {
		vi.useFakeTimers();
		const anchor = {
			href: "",
			download: "",
			click: vi.fn(),
			remove: vi.fn(),
		};
		const appendChild = vi.fn();
		vi.stubGlobal("document", {
			createElement: vi.fn(() => anchor),
			body: { appendChild },
		});
		const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
		const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

		const result = await exportTextFile({
			filename: "a.tsv",
			content: "x",
			mimeType: "text/plain",
		});

		expect(result).toBe("downloaded");
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		expect(anchor.download).toBe("a.tsv");
		expect(anchor.click).toHaveBeenCalledTimes(1);
		expect(appendChild).toHaveBeenCalledWith(anchor);
		expect(revokeObjectURL).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1000);
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");
		expect(writeFile).not.toHaveBeenCalled();
		expect(share).not.toHaveBeenCalled();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("trên Android thì ghi cache bằng UTF-8 rồi mở hộp chia sẻ", async () => {
		platformState.native = true;
		writeFile.mockResolvedValue({ uri: "file:///cache/exports/x.tsv" });
		getUri.mockResolvedValue({ uri: "file:///cache/exports/x.tsv" });
		share.mockResolvedValue({});

		const result = await exportTextFile({
			filename: "linguaflow-anki-2026-12-19.tsv",
			content: "Word\tMeaning",
			mimeType: "text/tab-separated-values;charset=utf-8",
		});

		expect(result).toBe("shared");
		expect(writeFile).toHaveBeenCalledWith({
			path: "exports/linguaflow-anki-2026-12-19.tsv",
			data: "Word\tMeaning",
			directory: "CACHE",
			encoding: "utf8",
			recursive: true,
		});
		expect(getUri).toHaveBeenCalledWith({
			path: "exports/linguaflow-anki-2026-12-19.tsv",
			directory: "CACHE",
		});
		expect(share).toHaveBeenCalledWith(
			expect.objectContaining({ files: ["file:///cache/exports/x.tsv"] }),
		);
	});

	it("làm sạch ký tự cấm trong tên tệp trước khi ghi", async () => {
		platformState.native = true;
		writeFile.mockResolvedValue({ uri: "file:///cache/exports/a_b.tsv" });
		getUri.mockResolvedValue({ uri: "file:///cache/exports/a_b.tsv" });
		share.mockResolvedValue({});

		await exportTextFile({ filename: "../a/b.tsv", content: "x", mimeType: "text/plain" });

		expect(writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: "exports/.._a_b.tsv" }));
	});

	it("hộp chia sẻ lỗi thì ném lỗi để chỗ gọi không đánh dấu đã xuất", async () => {
		platformState.native = true;
		writeFile.mockResolvedValue({ uri: "file:///cache/exports/a.tsv" });
		getUri.mockResolvedValue({ uri: "file:///cache/exports/a.tsv" });
		share.mockRejectedValue(new Error("no share target"));

		await expect(
			exportTextFile({ filename: "a.tsv", content: "x", mimeType: "text/plain" }),
		).rejects.toThrow("no share target");
	});

	it("người dùng bấm huỷ hộp chia sẻ thì trả về canceled chứ không ném lỗi", async () => {
		platformState.native = true;
		writeFile.mockResolvedValue({ uri: "file:///cache/exports/a.tsv" });
		getUri.mockResolvedValue({ uri: "file:///cache/exports/a.tsv" });
		share.mockRejectedValue(new Error("Share canceled"));

		const result = await exportTextFile({
			filename: "a.tsv",
			content: "x",
			mimeType: "text/plain",
		});

		expect(result).toBe("canceled");
	});
});
