import { describe, expect, it } from "vitest";
import {
	chooseRecorderMimeType,
	describeMicrophoneError,
	formatRecordingDuration,
	RECORDER_MIME_CANDIDATES,
} from "./practiceRecorder";

describe("chooseRecorderMimeType", () => {
	it("chọn mime type ưu tiên đầu tiên được hỗ trợ (WebM Opus trên Android/Chrome)", () => {
		expect(chooseRecorderMimeType((mime) => mime === "audio/webm;codecs=opus")).toBe(
			"audio/webm;codecs=opus",
		);
		expect(chooseRecorderMimeType((mime) => mime === "audio/mp4")).toBe("audio/mp4");
	});

	it("trả rỗng để trình duyệt tự chọn nếu không mime nào được xác nhận", () => {
		expect(chooseRecorderMimeType(() => false)).toBe("");
		expect(
			chooseRecorderMimeType((mime) => {
				if (mime === RECORDER_MIME_CANDIDATES[0]) throw new Error("unsupported");
				return mime === "audio/webm";
			}),
		).toBe("audio/webm");
	});
});

describe("describeMicrophoneError", () => {
	it("phân biệt từ chối quyền, không có micro và micro bận", () => {
		expect(describeMicrophoneError({ name: "NotAllowedError" })).toContain("chưa cho phép");
		expect(describeMicrophoneError({ name: "NotFoundError" })).toContain("Không tìm thấy micro");
		expect(describeMicrophoneError({ name: "NotReadableError" })).toContain("ứng dụng khác");
		expect(describeMicrophoneError(new Error("boom"))).toContain("Không mở được micro");
		expect(describeMicrophoneError(null)).toContain("Không mở được micro");
	});
});

describe("formatRecordingDuration", () => {
	it("hiển thị phút:giây và chịu được dữ liệu hỏng", () => {
		expect(formatRecordingDuration(3400)).toBe("0:03");
		expect(formatRecordingDuration(65_000)).toBe("1:05");
		expect(formatRecordingDuration(0)).toBe("0:00");
		expect(formatRecordingDuration(Number.NaN)).toBe("0:00");
	});
});
