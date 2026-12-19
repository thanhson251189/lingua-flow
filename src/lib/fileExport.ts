import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNativePlatform } from "./platform";

export type ExportFileResult = "downloaded" | "shared" | "canceled";

function safeFilename(filename: string): string {
	const cleaned = filename.replace(/[\\/:*?"<>|]/g, "_").trim();
	return cleaned || "linguaflow-export.txt";
}

/**
 * Xuất tệp văn bản ra ngoài app.
 * - Web: tải bằng thẻ `<a download>` như bình thường.
 * - Android: ghi vào bộ nhớ đệm của app rồi mở hộp chia sẻ hệ thống. Hệ điều hành không báo
 *   ngược người dùng có thực sự lưu tệp hay không, nên kết quả "shared" chỉ có nghĩa là hộp
 *   chia sẻ đã mở — đừng hứa với người dùng là tệp đã nằm trên máy.
 */
export async function exportTextFile(options: {
	filename: string;
	content: string;
	mimeType: string;
}): Promise<ExportFileResult> {
	if (!isNativePlatform()) {
		const blob = new Blob([options.content], { type: options.mimeType });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = options.filename;
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		return "downloaded";
	}
	const path = `exports/${safeFilename(options.filename)}`;
	await Filesystem.writeFile({
		path,
		data: options.content,
		directory: Directory.Cache,
		encoding: Encoding.UTF8,
		recursive: true,
	});
	const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
	try {
		await Share.share({ title: options.filename, dialogTitle: options.filename, files: [uri] });
		return "shared";
	} catch (error) {
		// Plugin Share của Capacitor reject "Share canceled" khi người dùng bấm Back/Huỷ —
		// đó là huỷ bình thường, không phải lỗi xuất tệp.
		const message = error instanceof Error ? error.message : String(error);
		if (/cancel/i.test(message)) {
			return "canceled";
		}
		throw error;
	}
}
