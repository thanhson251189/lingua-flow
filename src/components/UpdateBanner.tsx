import { Download, Loader2, Rocket, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	downloadApkInApp,
	installDownloadedApk,
	isApkUpdaterAvailable,
	listenApkDownload,
} from "../lib/apkUpdater";
import {
	type AppUpdate,
	checkForUpdate,
	dismissUpdate,
	openUpdateDownload,
} from "../lib/appUpdate";

type DownloadState =
	| { kind: "idle" }
	| { kind: "downloading"; percent: number; bytes: number; total: number }
	| { kind: "installing" }
	| { kind: "permission" }
	| { kind: "failed" };

function formatMb(bytes: number): string {
	return `${(bytes / 1048576).toFixed(1)} MB`;
}

/** Banner báo bản mới; trên Android tải APK ngay trong app kèm tiến trình. */
export function UpdateBanner() {
	const [update, setUpdate] = useState<AppUpdate | null>(null);
	const [download, setDownload] = useState<DownloadState>({ kind: "idle" });
	const stopListenRef = useRef<(() => void) | null>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		let cancelled = false;
		void checkForUpdate()
			.then((result) => {
				if (!cancelled) {
					setUpdate(result);
				}
			})
			.catch((error: unknown) => {
				console.warn("Không kiểm tra được bản cập nhật:", error);
			});
		// Không dọn APK ở đây: banner unmount khi mở sách rồi mount lại sẽ xóa mất file vừa
		// tải. Plugin Java đã dọn APK cũ lúc app khởi động.
		return () => {
			cancelled = true;
			mountedRef.current = false;
			stopListenRef.current?.();
			stopListenRef.current = null;
		};
	}, []);

	if (!update) {
		return null;
	}
	const targetUpdate: AppUpdate = update;

	function handleDismiss() {
		stopListenRef.current?.();
		stopListenRef.current = null;
		dismissUpdate(targetUpdate.latestVersion);
		setUpdate(null);
		setDownload({ kind: "idle" });
	}

	async function startInAppDownload() {
		if (!targetUpdate.apkUrl || !isApkUpdaterAvailable()) {
			await openUpdateDownload(targetUpdate);
			return;
		}
		setDownload({ kind: "downloading", percent: 0, bytes: 0, total: 0 });
		stopListenRef.current?.();
		const stop = await listenApkDownload({
			onProgress: (data) =>
				setDownload({
					kind: "downloading",
					percent: data.percent,
					bytes: data.bytes,
					total: data.total,
				}),
			onDownloaded: () => setDownload({ kind: "installing" }),
			onInstallStarted: () => setDownload({ kind: "installing" }),
			onPermissionRequired: () => setDownload({ kind: "permission" }),
			onInstallFailed: () => setDownload({ kind: "failed" }),
			onFailed: () => setDownload({ kind: "failed" }),
		});
		if (!mountedRef.current) {
			stop();
			return;
		}
		stopListenRef.current = stop;
		try {
			await downloadApkInApp(targetUpdate.apkUrl, targetUpdate.latestVersion);
		} catch (error) {
			console.warn("Không tải được APK trong app:", error);
			setDownload({ kind: "failed" });
		}
	}

	async function retryInstall() {
		try {
			await installDownloadedApk();
		} catch (error) {
			console.warn("Không mở được trình cài đặt:", error);
			setDownload({ kind: "failed" });
		}
	}

	const downloading = download.kind === "downloading";
	const percent = downloading ? download.percent : 0;

	return (
		<div className="mx-auto max-w-2xl px-4 pt-3">
			<div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-accent to-brand p-3.5 text-white shadow-sm">
				<Rocket className="mt-0.5 h-5 w-5 shrink-0" />
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold">Đã có bản cập nhật v{targetUpdate.latestVersion}</p>

					{download.kind === "downloading" ? (
						<div className="mt-2">
							<div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
								<div
									className="h-full rounded-full bg-white transition-all"
									style={{ width: `${Math.max(2, percent)}%` }}
								/>
							</div>
							<p className="mt-1.5 text-[11px] text-white/90">
								Đang tải… {percent}%
								{download.total > 0 && ` · ${formatMb(download.bytes)}/${formatMb(download.total)}`}
							</p>
						</div>
					) : (
						<p className="mt-0.5 text-[11px] text-white/85">
							Bạn đang dùng v{targetUpdate.currentVersion}.{" "}
							{download.kind === "installing"
								? "Đang mở trình cài đặt — cài xong app sẽ tự dọn file APK."
								: download.kind === "permission"
									? "Bật quyền “Cài đặt ứng dụng không rõ nguồn gốc” cho LinguaFlow, rồi bấm Cài đặt lại."
									: download.kind === "failed"
										? "Tải chưa thành công. Thử lại hoặc tải qua trình duyệt."
										: "Tải bản mới ngay trong app, không cần mở trình duyệt."}
						</p>
					)}

					<div className="mt-2 flex flex-wrap items-center gap-2">
						{download.kind === "idle" && (
							<button
								type="button"
								onClick={() => void startInAppDownload()}
								className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-brand-strong transition hover:bg-brand-soft"
							>
								<Download className="h-3.5 w-3.5" />
								{targetUpdate.apkUrl
									? targetUpdate.apkSizeBytes
										? `Tải & cài (${Math.round(targetUpdate.apkSizeBytes / 1048576)} MB)`
										: "Tải & cài ngay"
									: "Xem bản phát hành"}
							</button>
						)}

						{download.kind === "downloading" && (
							<span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
								<Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải bản{" "}
								{targetUpdate.latestVersion}
							</span>
						)}

						{download.kind === "installing" && (
							<button
								type="button"
								onClick={() => void retryInstall()}
								className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-brand-strong hover:bg-brand-soft"
							>
								<ShieldCheck className="h-3.5 w-3.5" /> Mở lại trình cài đặt
							</button>
						)}

						{download.kind === "permission" && (
							<button
								type="button"
								onClick={() => void retryInstall()}
								className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-brand-strong hover:bg-brand-soft"
							>
								<ShieldCheck className="h-3.5 w-3.5" /> Cài đặt lại
							</button>
						)}

						{download.kind === "failed" && (
							<>
								<button
									type="button"
									onClick={() => void startInAppDownload()}
									className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-brand-strong hover:bg-brand-soft"
								>
									<Download className="h-3.5 w-3.5" /> Tải lại
								</button>
								<button
									type="button"
									onClick={() => void openUpdateDownload(targetUpdate)}
									className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
								>
									Tải qua trình duyệt
								</button>
							</>
						)}

						{download.kind !== "downloading" && (
							<button
								type="button"
								onClick={handleDismiss}
								className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/15"
							>
								Để sau
							</button>
						)}
					</div>
				</div>
				{download.kind !== "downloading" && (
					<button
						type="button"
						onClick={handleDismiss}
						aria-label="Đóng thông báo cập nhật"
						className="shrink-0 rounded-full p-1 text-white/80 transition hover:bg-white/15"
					>
						<X className="h-4 w-4" />
					</button>
				)}
			</div>
		</div>
	);
}
