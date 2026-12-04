import { Download, Rocket, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
	type AppUpdate,
	checkForUpdate,
	dismissUpdate,
	openUpdateDownload,
} from "../lib/appUpdate";

/** Banner báo bản mới, chỉ hiện khi GitHub Releases có version cao hơn bản đang chạy. */
export function UpdateBanner() {
	const [update, setUpdate] = useState<AppUpdate | null>(null);
	const [opening, setOpening] = useState(false);

	useEffect(() => {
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
		return () => {
			cancelled = true;
		};
	}, []);

	if (!update) {
		return null;
	}
	const targetUpdate: AppUpdate = update;

	function handleDismiss() {
		dismissUpdate(targetUpdate.latestVersion);
		setUpdate(null);
	}

	async function handleDownload() {
		setOpening(true);
		try {
			await openUpdateDownload(targetUpdate);
		} finally {
			setOpening(false);
		}
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-3">
			<div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 p-3.5 text-white shadow-sm">
				<Rocket className="mt-0.5 h-5 w-5 shrink-0" />
				<div className="min-w-0 flex-1">
					<p className="text-sm font-semibold">Đã có bản cập nhật v{update.latestVersion}</p>
					<p className="mt-0.5 text-[11px] text-white/85">
						Bạn đang dùng v{update.currentVersion}. Tải bản mới để có thêm sách và tính năng.
					</p>
					<div className="mt-2 flex flex-wrap items-center gap-2">
						<button
							type="button"
							disabled={opening}
							onClick={() => void handleDownload()}
							className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 disabled:opacity-60"
						>
							<Download className="h-3.5 w-3.5" />
							{update.apkUrl ? "Tải APK mới" : "Xem bản phát hành"}
						</button>
						<button
							type="button"
							onClick={handleDismiss}
							className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/15"
						>
							Để sau
						</button>
					</div>
				</div>
				<button
					type="button"
					onClick={handleDismiss}
					aria-label="Đóng thông báo cập nhật"
					className="shrink-0 rounded-full p-1 text-white/80 transition hover:bg-white/15"
				>
					<X className="h-4 w-4" />
				</button>
			</div>
		</div>
	);
}
