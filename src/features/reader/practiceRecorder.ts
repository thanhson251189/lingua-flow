/** Các mime type thu âm ưu tiên: Chrome/Android WebView dùng WebM Opus; Safari/iOS dùng MP4. */
export const RECORDER_MIME_CANDIDATES = [
	"audio/webm;codecs=opus",
	"audio/webm",
	"audio/mp4",
	"audio/ogg;codecs=opus",
] as const;

/** Chọn mime type đầu tiên trình duyệt hỗ trợ; chuỗi rỗng = để trình duyệt tự chọn mặc định. */
export function chooseRecorderMimeType(isSupported: (mimeType: string) => boolean): string {
	for (const mimeType of RECORDER_MIME_CANDIDATES) {
		try {
			if (isSupported(mimeType)) {
				return mimeType;
			}
		} catch {
			// Một số WebView ném lỗi khi hỏi isTypeSupported — thử loại kế tiếp.
		}
	}
	return "";
}

/** Đổi lỗi getUserMedia thành câu tiếng Việt ngắn gọn để HUD hiển thị (không chặn buổi luyện). */
export function describeMicrophoneError(error: unknown): string {
	const name =
		typeof error === "object" && error !== null && "name" in error
			? String((error as { name?: unknown }).name ?? "")
			: "";
	switch (name) {
		case "NotAllowedError":
		case "PermissionDeniedError":
		case "SecurityError":
			return "Bạn chưa cho phép dùng micro — vẫn luyện bình thường, không ghi âm.";
		case "NotFoundError":
		case "DevicesNotFoundError":
			return "Không tìm thấy micro trên thiết bị — vẫn luyện bình thường.";
		case "NotReadableError":
		case "TrackStartError":
			return "Micro đang được ứng dụng khác dùng — vẫn luyện bình thường.";
		case "OverconstrainedError":
			return "Micro không phù hợp để ghi âm — vẫn luyện bình thường.";
		default:
			return "Không mở được micro — vẫn luyện bình thường.";
	}
}

/** Định dạng thời lượng bản ghi ngắn: 3.400 ms → "0:03". */
export function formatRecordingDuration(durationMs: number): string {
	const totalSeconds = Math.max(
		0,
		Math.round((Number.isFinite(durationMs) ? durationMs : 0) / 1000),
	);
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = String(totalSeconds % 60).padStart(2, "0");
	return `${minutes}:${seconds}`;
}
