import { Download, HardDriveDownload, RotateCcw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	applyBackup,
	type BackupFile,
	type BackupSummaryItem,
	buildBackup,
	parseBackup,
	serializeBackup,
	summarizeBackup,
} from "../../lib/backup";
import { exportTextFile } from "../../lib/fileExport";
import { getSupabaseClient } from "../../lib/supabase";

function backupFilename(date: Date = new Date()): string {
	const pad = (value: number) => String(value).padStart(2, "0");
	return `linguaflow-backup-v1-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

function formattedExportTime(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleString("vi-VN");
}

/** Xuất/nhập toàn bộ dữ liệu học tập cục bộ (không gồm API key, session, cache). */
export function BackupSection({ isSignedIn = false }: { isSignedIn?: boolean }) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [pending, setPending] = useState<BackupFile | null>(null);
	const [summary, setSummary] = useState<BackupSummaryItem[]>([]);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function handleExport() {
		if (busy) return;
		setBusy(true);
		setError(null);
		setMessage(null);
		try {
			const backup = buildBackup();
			const result = await exportTextFile({
				filename: backupFilename(),
				content: serializeBackup(backup),
				mimeType: "application/json;charset=utf-8",
			});
			if (result === "canceled") {
				setMessage("Đã huỷ chia sẻ — chưa lưu tệp sao lưu nào.");
				return;
			}
			setMessage(
				result === "shared"
					? "Đã mở hộp chia sẻ tệp sao lưu — hãy chọn nơi lưu (Tệp/Drive) rồi cất tệp ở nơi an toàn: tệp chứa dữ liệu học cá nhân của bạn."
					: "Đã tạo tệp sao lưu. Hãy cất tệp ở nơi an toàn — tệp chứa dữ liệu học cá nhân của bạn.",
			);
		} catch (exportError) {
			setError(
				exportError instanceof Error ? exportError.message : "Không tạo được tệp sao lưu lúc này.",
			);
		} finally {
			setBusy(false);
		}
	}

	async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setError(null);
		setMessage(null);
		setPending(null);
		setSummary([]);
		if (file.size > 20 * 1024 * 1024) {
			setError("Tệp sao lưu quá lớn (tối đa 20 MB).");
			return;
		}
		try {
			const raw = await file.text();
			const parsed = parseBackup(raw);
			if (!parsed.ok) {
				setError(parsed.error);
				return;
			}
			setPending(parsed.backup);
			setSummary(summarizeBackup(parsed.backup));
		} catch (readError) {
			setError(readError instanceof Error ? readError.message : "Không đọc được tệp sao lưu.");
		}
	}

	async function handleRestore() {
		if (!pending || busy) return;
		setBusy(true);
		setError(null);
		setMessage(null);
		try {
			// Nếu còn phiên đăng nhập, lần sync sau reload sẽ kéo dữ liệu cloud cũ về đè bản restore.
			// Đăng xuất cục bộ trước (không xoá dữ liệu cloud) để bản khôi phục không bị ghi đè trộn lẫn.
			if (isSignedIn) {
				const supabase = await getSupabaseClient();
				if (!supabase) throw new Error("Không thể đăng xuất tài khoản để khôi phục an toàn.");
				const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
				if (signOutError) {
					throw new Error(
						"Không thể đăng xuất tài khoản. Hãy đăng xuất thủ công rồi khôi phục lại để tránh bị dữ liệu đám mây ghi đè.",
					);
				}
			}
			const result = applyBackup(pending);
			if (!result.ok) {
				setError(result.error);
				setBusy(false);
				return;
			}
			setPending(null);
			setSummary([]);
			setMessage(
				isSignedIn
					? "Đã khôi phục dữ liệu và đăng xuất tài khoản trên máy này. Đang tải lại ứng dụng để áp dụng…"
					: "Đã khôi phục dữ liệu. Đang tải lại ứng dụng để áp dụng…",
			);
			setTimeout(() => window.location.reload(), 700);
		} catch (restoreError) {
			setError(
				restoreError instanceof Error
					? restoreError.message
					: "Không thể khôi phục dữ liệu lúc này.",
			);
			setBusy(false);
		}
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				<HardDriveDownload className="h-5 w-5 text-emerald-600" />
				<h2 className="text-base font-semibold text-slate-900">Sao lưu & khôi phục dữ liệu</h2>
				<InfoTip
					label="Sao lưu & khôi phục"
					text="File JSON lưu toàn bộ sổ từ, lịch sử ôn FSRS, tiến độ đọc, khóa học và sách cá nhân (không gồm khóa API hay mật khẩu). Nếu đang đăng nhập, khôi phục sẽ tự đăng xuất trên máy này để cloud cũ không ghi đè bản vừa khôi phục."
				/>
			</div>
			<p className="text-xs leading-relaxed text-slate-600">
				Xuất toàn bộ sổ từ, trạng thái từ, lịch sử ôn, tiến độ đọc, khóa học, sách cá nhân… thành
				một tệp JSON. Tệp <strong>không chứa API key, mật khẩu hay cache</strong>; hãy giữ tệp kín
				vì nó có thể chứa nội dung học cá nhân.
			</p>
			<div className="mt-3 flex flex-wrap gap-2">
				<button
					type="button"
					disabled={busy}
					onClick={() => void handleExport()}
					className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
				>
					<Download className="h-4 w-4" /> Tải bản sao lưu
				</button>
				<button
					type="button"
					onClick={() => fileInputRef.current?.click()}
					className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
				>
					<Upload className="h-4 w-4" /> Chọn tệp khôi phục
				</button>
				<input
					ref={fileInputRef}
					type="file"
					accept=".json,application/json"
					onChange={(event) => void handleFileChange(event)}
					className="hidden"
				/>
			</div>

			{error && (
				<p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
					{error}
				</p>
			)}
			{message && (
				<p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700 ring-1 ring-emerald-200">
					{message}
				</p>
			)}

			{pending && (
				<div className="mt-4 rounded-2xl bg-amber-50 p-3.5 ring-1 ring-amber-200">
					<p className="text-xs font-semibold text-amber-900">
						Xem lại trước khi khôi phục (thay thế dữ liệu hiện tại)
					</p>
					<p className="mt-1 text-[11px] text-amber-800">
						Bản sao lưu lúc {formattedExportTime(pending.exportedAt)} · phiên bản{" "}
						{pending.appVersion}
					</p>
					<ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-900">
						{summary.map((item) => (
							<li key={item.label} className="flex justify-between gap-2">
								<span>{item.label}</span>
								<span className="font-semibold">{item.count}</span>
							</li>
						))}
					</ul>
					<p className="mt-2 text-[11px] text-amber-800">
						Khôi phục sẽ đánh dấu tất cả dữ liệu học trên máy này bị thay thế. Nếu một lần ghi lỗi,
						dữ liệu cũ được giữ nguyên. Gemini API key hiện tại của bạn không bị xóa.
					</p>
					{isSignedIn && (
						<p className="mt-2 rounded-xl bg-amber-100 px-2.5 py-2 text-[11px] font-medium text-amber-900">
							Bạn đang đăng nhập. Nếu khôi phục ngay khi còn phiên, dữ liệu đám mây cũ có thể được
							kéo về và trộn lại. Ứng dụng sẽ đăng xuất trên máy này trước để giữ đúng bản khôi
							phục; dữ liệu đám mây vẫn giữ nguyên và có thể đồng bộ lại khi bạn đăng nhập sau.
						</p>
					)}
					<div className="mt-2.5 flex gap-2">
						<button
							type="button"
							disabled={busy}
							onClick={handleRestore}
							className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
						>
							<RotateCcw className="h-3.5 w-3.5" />
							{busy
								? "Đang khôi phục..."
								: isSignedIn
									? "Đăng xuất & khôi phục"
									: "Khôi phục & thay thế"}
						</button>
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								setPending(null);
								setSummary([]);
							}}
							className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
						>
							Hủy
						</button>
					</div>
				</div>
			)}
		</section>
	);
}
