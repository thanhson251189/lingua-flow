import { CheckCircle2, Loader2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	buildFsrsTrainingSet,
	FSRS_OPTIMIZER_MIN_REVIEWS,
	FSRS_OPTIMIZER_MIN_SPAN_DAYS,
	FSRS_OPTIMIZER_MIN_WORDS,
	optimizeFsrsWeights,
} from "../../lib/fsrsOptimizer";
import { loadReviewLogs } from "../../lib/reviewLogs";
import type { AppSettings } from "../../types/models";

interface FsrsOptimizerSectionProps {
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

/** Tối ưu trọng số FSRS-6 từ log ôn cục bộ bằng fsrs-browser WASM; chỉ chạy khi người dùng bấm. */
export function FsrsOptimizerSection({ settings, onUpdateSettings }: FsrsOptimizerSectionProps) {
	const logs = useMemo(() => loadReviewLogs(), []);
	const gate = useMemo(() => buildFsrsTrainingSet(logs), [logs]);
	const [optimizing, setOptimizing] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const personalized = Boolean(settings.fsrsWeights?.length);
	const stats = gate.ok
		? { reviews: gate.data.reviews, words: gate.data.words, spanDays: gate.data.spanDays }
		: { reviews: gate.reviews, words: gate.words, spanDays: gate.spanDays };

	async function handleOptimize() {
		if (!gate.ok || optimizing) return;
		setOptimizing(true);
		setError(null);
		setMessage(null);
		// Nhường một nhịp để nút loading vẽ xong trước khi WASM optimizer chạy.
		await new Promise((resolve) => setTimeout(resolve, 30));
		try {
			const result = await optimizeFsrsWeights(logs);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			onUpdateSettings({
				fsrsWeights: result.weights,
				fsrsOptimizedAt: new Date().toISOString(),
			});
			setMessage(
				`Đã tối ưu từ ${result.reviews} lượt ôn / ${result.words} từ. Các lần chấm tiếp theo dùng lịch mới.`,
			);
		} catch (optimizeError) {
			console.warn("Không tối ưu được trọng số FSRS:", optimizeError);
			setError("Không chạy được bộ tối ưu trên thiết bị này; đã giữ trọng số cũ.");
		} finally {
			setOptimizing(false);
		}
	}

	function handleReset() {
		onUpdateSettings({ fsrsWeights: undefined, fsrsOptimizedAt: undefined });
		setError(null);
		setMessage("Đã khôi phục trọng số FSRS mặc định.");
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center gap-2">
				<SlidersHorizontal className="h-5 w-5 text-brand" />
				<h2 className="text-base font-semibold text-slate-900">Tối ưu lịch ôn (FSRS)</h2>
				<InfoTip
					label="FSRS-6"
					text="FSRS-6 là thuật toán lặp lại ngắt quãng thế hệ mới: tự tính thời điểm sắp quên của từng từ dựa trên 4 mức chấm. Đủ lịch sử ôn thì bộ tối ưu sẽ chỉnh 21 trọng số riêng cho trí nhớ của bạn."
				/>
			</div>
			<p className="text-xs leading-relaxed text-slate-600">
				Tối ưu trọng số FSRS-6 từ chính lịch sử ôn trên máy (chạy offline bằng WASM, không gửi log
				đi đâu). Chỉ nên bật khi đã có đủ dữ liệu; bạn có thể khôi phục mặc định bất cứ lúc nào.
			</p>
			<div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
				<span className="font-semibold">{stats.reviews}</span>/{FSRS_OPTIMIZER_MIN_REVIEWS} lượt ôn
				· <span className="font-semibold">{stats.words}</span>/{FSRS_OPTIMIZER_MIN_WORDS} từ (≥2 lần
				ôn) · <span className="font-semibold">{stats.spanDays}</span>/{FSRS_OPTIMIZER_MIN_SPAN_DAYS}{" "}
				ngày
			</div>
			{!gate.ok && (
				<p className="mt-2 text-[11px] leading-relaxed text-slate-500">
					Chưa đủ dữ liệu để tối ưu: {gate.reason} Cứ ôn đều thêm rồi quay lại nhé.
				</p>
			)}
			{personalized && (
				<p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
					<CheckCircle2 className="h-4 w-4" /> Đang dùng trọng số cá nhân hoá
					{settings.fsrsOptimizedAt
						? ` · ${new Date(settings.fsrsOptimizedAt).toLocaleDateString("vi-VN")}`
						: ""}
				</p>
			)}
			<div className="mt-3 flex flex-wrap gap-2">
				{gate.ok && (
					<button
						type="button"
						disabled={optimizing}
						onClick={() => void handleOptimize()}
						className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
					>
						{optimizing ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin" />
						) : (
							<SlidersHorizontal className="h-3.5 w-3.5" />
						)}
						{optimizing ? "Đang tối ưu… (có thể mất vài giây)" : "Tối ưu từ lịch sử ôn"}
					</button>
				)}
				{personalized && !optimizing && (
					<button
						type="button"
						onClick={handleReset}
						className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200"
					>
						<RotateCcw className="h-3.5 w-3.5" /> Khôi phục mặc định
					</button>
				)}
			</div>
			{error && (
				<p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
					{error}
				</p>
			)}
			{message && (
				<p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700 ring-1 ring-emerald-200">
					{message}
				</p>
			)}
		</section>
	);
}
