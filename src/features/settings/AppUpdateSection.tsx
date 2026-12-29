import { Database, Download, RefreshCw, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import {
	type AppUpdate,
	getAppVersion,
	getAvailableUpdate,
	openUpdateDownload,
} from "../../lib/appUpdate";
import { isNativePlatform } from "../../lib/platform";

export function DataLicensesSection() {
	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				<Database className="h-5 w-5 text-slate-500" />
				<h2 className="text-base font-semibold text-slate-900">Giấy phép dữ liệu</h2>
			</div>
			<p className="text-xs leading-relaxed text-slate-600">
				Tần suất từ: <span className="font-semibold">wordfreq</span> của Robyn Speer (Luminoso), dữ
				liệu <span className="font-semibold">CC BY-SA 4.0</span> ·{" "}
				<a
					href="https://creativecommons.org/licenses/by-sa/4.0/"
					target="_blank"
					rel="noreferrer"
					className="font-semibold text-brand-strong underline"
				>
					https://creativecommons.org/licenses/by-sa/4.0/
				</a>
				. Asset offline là top 50.000 từ tiếng Anh rút từ wordfreq 3.1.1.
			</p>
			<p className="mt-2 text-xs leading-relaxed text-slate-600">
				Độ khó đọc dùng công thức Flesch-Kincaid / Flesch Reading Ease (textstat, MIT); số âm tiết
				ước lượng bằng heuristic. FK/FRE là chỉ báo tương đối, không phải trình độ CEFR.
			</p>
			<p className="mt-2 text-xs leading-relaxed text-slate-600">
				Nội dung sách, từ điển và bài khóa: nguồn EWA. Giấy phép dữ liệu tần suất đầy đủ nằm ở
				<code className="rounded bg-slate-100 px-1">
					public/catalog/appewa/frequency/NOTICE.txt
				</code>
				.
			</p>
		</section>
	);
}

export function AppUpdateSection() {
	const [appVersion, setAppVersion] = useState<string | null>(null);
	const [update, setUpdate] = useState<AppUpdate | null>(null);
	const [checkingUpdate, setCheckingUpdate] = useState(false);
	const [updateMessage, setUpdateMessage] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void getAppVersion().then((value) => {
			if (!cancelled) {
				setAppVersion(value);
			}
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function handleCheckUpdate() {
		setCheckingUpdate(true);
		setUpdateMessage(null);
		try {
			const result = await getAvailableUpdate({ forceRefresh: true });
			setUpdate(result);
			if (!result) {
				setUpdateMessage("Bạn đang dùng bản mới nhất.");
			}
		} catch (error) {
			setUpdateMessage(
				error instanceof Error ? error.message : "Không kiểm tra được bản cập nhật.",
			);
		} finally {
			setCheckingUpdate(false);
		}
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				<Rocket className="h-5 w-5 text-slate-500" />
				<h2 className="text-base font-semibold text-slate-900">Phiên bản & cập nhật</h2>
			</div>
			<p className="text-xs text-slate-500">
				LinguaFlow <span className="font-semibold text-slate-900">v{appVersion ?? "..."}</span> ·{" "}
				{isNativePlatform() ? "Ứng dụng Android" : "Trình duyệt Web"}
			</p>

			{update && (
				<div className="mt-3 rounded-2xl bg-brand-soft p-3.5 ring-1 ring-brand-soft">
					<p className="text-xs font-semibold text-blue-800">Có bản mới v{update.latestVersion}</p>
					<button
						type="button"
						onClick={() => void openUpdateDownload(update)}
						className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						<Download className="h-3.5 w-3.5" />
						{update.apkUrl ? "Tải APK mới" : "Xem bản phát hành"}
					</button>
				</div>
			)}

			{updateMessage && (
				<p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
					{updateMessage}
				</p>
			)}

			<button
				type="button"
				disabled={checkingUpdate}
				onClick={() => void handleCheckUpdate()}
				className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
			>
				<RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
				{checkingUpdate ? "Đang kiểm tra..." : "Kiểm tra cập nhật"}
			</button>
		</section>
	);
}
