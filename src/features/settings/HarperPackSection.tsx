import { CheckCircle2, Loader2, SpellCheck2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import { downloadHarperPack, getHarperPackState, removeHarperPack } from "../../lib/writingCheck";

/** Cài đặt gói kiểm tra chính tả/ngữ pháp chạy offline bằng Harper WASM. */
export function HarperPackSection() {
	const [state, setState] = useState<"checking" | "cached" | "missing" | "working">("checking");
	const [error, setError] = useState<string | null>(null);
	const [message, setMessage] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void getHarperPackState().then((value) => {
			if (!cancelled) setState(value);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function handleDownload() {
		setState("working");
		setError(null);
		setMessage(null);
		try {
			await downloadHarperPack();
			setState("cached");
			setMessage("Đã tải gói kiểm tra viết (~8 MB). Có thể kiểm tra offline từ giờ.");
		} catch (downloadError) {
			setState("missing");
			setError(
				downloadError instanceof Error
					? downloadError.message
					: "Không tải được gói kiểm tra viết. Kiểm tra mạng rồi thử lại.",
			);
		}
	}

	async function handleRemove() {
		setState("working");
		setError(null);
		setMessage(null);
		try {
			await removeHarperPack();
			setState("missing");
			setMessage("Đã xóa gói kiểm tra viết khỏi bộ nhớ đệm của app.");
		} catch (removeError) {
			setState("cached");
			setError(
				removeError instanceof Error ? removeError.message : "Không xóa được gói kiểm tra viết.",
			);
		}
	}

	const cached = state === "cached";
	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				<SpellCheck2 className="h-5 w-5 text-brand" />
				<h2 className="text-base font-semibold text-slate-900">Gói kiểm tra viết (Harper)</h2>
				<InfoTip
					label="Gói kiểm tra viết (Harper)"
					text="Harper bắt nhanh lỗi chính tả, viết hoa, dấu câu và ngữ pháp cơ bản ngay trên máy (không cần mạng hay API key). Để nhận xét cách diễn đạt tự nhiên, bạn vẫn dùng Gemini ở Gia sư AI."
				/>
			</div>
			<p className="text-xs leading-relaxed text-slate-600">
				Kiểm tra chính tả/ngữ pháp cơ học ngay trên máy cho câu trả lời ngắn trong Gia sư AI. Gói
				tải rời khoảng 8 MB, không nằm trong APK; sau lần đầu chạy offline. Không thay thế nhận xét
				ngữ dụng của Gemini.
			</p>
			<div className="mt-3 flex flex-wrap items-center gap-2">
				{cached ? (
					<span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
						<CheckCircle2 className="h-4 w-4" /> Đã tải gói
					</span>
				) : state === "working" ? (
					<span className="inline-flex items-center gap-1 text-xs text-slate-600">
						<Loader2 className="h-4 w-4 animate-spin" /> Đang xử lý…
					</span>
				) : (
					<span className="text-xs text-slate-500">Chưa tải gói</span>
				)}
				{!cached && state !== "working" && state !== "checking" && (
					<button
						type="button"
						onClick={() => void handleDownload()}
						className="rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
					>
						Tải gói (~8 MB)
					</button>
				)}
				{cached && (
					<button
						type="button"
						onClick={() => void handleRemove()}
						className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
					>
						<Trash2 className="h-3.5 w-3.5" /> Xóa gói
					</button>
				)}
			</div>
			{error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
			{message && <p className="mt-2 text-xs text-emerald-700">{message}</p>}
		</section>
	);
}
