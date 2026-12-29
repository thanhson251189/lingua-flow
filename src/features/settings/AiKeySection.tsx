import { CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { verifyGeminiApiKey } from "../../lib/ai";
import { TRANSLATE_BATCH_RANGE } from "../../lib/storage";
import type { AppSettings } from "../../types/models";

interface AiKeySectionProps {
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function AiKeySection({ settings, onUpdateSettings }: AiKeySectionProps) {
	const [showKey, setShowKey] = useState(false);
	const [verifyingKey, setVerifyingKey] = useState(false);
	const [keyStatus, setKeyStatus] = useState<{ ok: boolean; message: string } | null>(null);
	const verifyKeySeqRef = useRef(0);

	async function handleVerifyKey() {
		const seq = ++verifyKeySeqRef.current;
		const keySnapshot = settings.geminiApiKey;
		setVerifyingKey(true);
		setKeyStatus(null);
		try {
			const result = await verifyGeminiApiKey(keySnapshot);
			if (seq !== verifyKeySeqRef.current) return;
			setKeyStatus(result);
		} finally {
			if (seq === verifyKeySeqRef.current) {
				setVerifyingKey(false);
			}
		}
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-3 flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<KeyRound className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Gemini API Key (cá nhân)</h2>
				</div>
				<a
					href="https://aistudio.google.com/apikey"
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
				>
					Lấy khóa miễn phí <ExternalLink className="h-3 w-3" />
				</a>
			</div>
			<p className="mb-3 text-xs leading-relaxed text-slate-500">
				Dùng để dịch mọi từ theo ngữ cảnh, tạo truyện song ngữ và chấm ngữ pháp trong Gia sư AI.
				Khóa chỉ lưu trên máy này.
			</p>
			<div className="relative">
				<input
					type={showKey ? "text" : "password"}
					value={settings.geminiApiKey}
					onChange={(e) => {
						verifyKeySeqRef.current += 1;
						setVerifyingKey(false);
						setKeyStatus(null);
						onUpdateSettings({ geminiApiKey: e.target.value });
					}}
					placeholder="Dán khóa bắt đầu bằng AIza..."
					className="w-full rounded-xl border border-slate-200 py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
				/>
				<button
					type="button"
					onClick={() => setShowKey((prev) => !prev)}
					aria-label={showKey ? "Ẩn API key" : "Hiện API key"}
					className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-slate-700"
				>
					{showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
				</button>
			</div>
			<div className="mt-2.5 flex items-center justify-between gap-2">
				<button
					type="button"
					disabled={verifyingKey || !settings.geminiApiKey.trim()}
					onClick={() => void handleVerifyKey()}
					className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
				>
					{verifyingKey ? (
						<>
							<Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang kiểm tra...
						</>
					) : (
						<>
							<CheckCircle2 className="h-3.5 w-3.5" /> Kiểm tra khóa
						</>
					)}
				</button>
				{settings.geminiApiKey.trim() && (
					<button
						type="button"
						onClick={() => {
							verifyKeySeqRef.current += 1;
							setVerifyingKey(false);
							setKeyStatus(null);
							onUpdateSettings({ geminiApiKey: "" });
						}}
						className="text-xs font-medium text-slate-500 hover:text-rose-600"
					>
						Xóa khóa
					</button>
				)}
			</div>
			{keyStatus && (
				<p
					className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-medium ${
						keyStatus.ok
							? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
							: "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
					}`}
				>
					{keyStatus.message}
				</p>
			)}

			<div className="mt-4 border-t border-slate-100 pt-4">
				<div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
					<label htmlFor="translate-batch-size">Số câu mỗi đợt dịch AI</label>
					<span className="font-semibold text-brand-strong">
						{settings.translateBatchSize} câu/đợt
					</span>
				</div>
				<input
					id="translate-batch-size"
					type="range"
					min={TRANSLATE_BATCH_RANGE.min}
					max={TRANSLATE_BATCH_RANGE.max}
					step={10}
					value={settings.translateBatchSize}
					onChange={(e) => onUpdateSettings({ translateBatchSize: Number(e.target.value) })}
					className="w-full accent-brand"
				/>
				<div className="mt-1.5 flex items-center justify-between gap-2">
					<p className="text-[11px] text-slate-500">
						Sách dài sẽ tự chia thành nhiều đợt để dịch không bị quá giờ.
					</p>
					<div className="flex shrink-0 gap-1">
						{[40, 80, 120].map((preset) => (
							<button
								key={preset}
								type="button"
								onClick={() => onUpdateSettings({ translateBatchSize: preset })}
								className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
									settings.translateBatchSize === preset
										? "bg-brand text-white"
										: "bg-slate-100 text-slate-600 hover:bg-slate-200"
								}`}
							>
								{preset}
							</button>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
