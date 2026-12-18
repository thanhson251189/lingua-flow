import { Loader2, SpellCheck2 } from "lucide-react";
import { useRef, useState } from "react";
import {
	applyWritingSuggestion,
	checkWritingWithHarper,
	HARPER_MAX_TEXT_LENGTH,
	type WritingIssue,
} from "../../lib/writingCheck";

interface WritingCheckProps {
	text: string;
	onApply: (nextText: string) => void;
	dialectKey?: string;
	disabled?: boolean;
}

const KIND_LABELS: Record<string, string> = {
	Agreement: "Hòa hợp chủ ngữ – động từ",
	Capitalization: "Viết hoa",
	Grammar: "Ngữ pháp",
	Nonstandard: "Cách viết không chuẩn",
	Punctuation: "Dấu câu",
	Spelling: "Chính tả",
	Typo: "Gõ nhầm",
	Usage: "Cách dùng từ",
	WordChoice: "Chọn từ",
	WordOrder: "Trật tự từ",
};

/**
 * Kiểm tra nhanh câu trả lời ngắn ngay trên máy bằng Harper WASM (tải rời).
 * Không thay thế nhận xét ngữ dụng của Gemini; chỉ bổ sung lỗi cơ học có gợi ý áp dụng được.
 */
export function WritingCheck({
	text,
	onApply,
	dialectKey = "en-US",
	disabled = false,
}: WritingCheckProps) {
	const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
	const [issues, setIssues] = useState<WritingIssue[]>([]);
	const [message, setMessage] = useState<string | null>(null);
	const seqRef = useRef(0);

	async function check() {
		const token = ++seqRef.current;
		setState("loading");
		setMessage(null);
		setIssues([]);
		try {
			const result = await checkWritingWithHarper(text, dialectKey);
			if (seqRef.current !== token) return;
			setIssues(result);
			setState("done");
			if (result.length === 0) setMessage("Không thấy lỗi cơ học nổi bật.");
		} catch (error) {
			if (seqRef.current !== token) return;
			setState("error");
			setMessage(
				error instanceof Error && error.message
					? error.message
					: "Không kiểm tra được câu lúc này. Kiểm tra mạng rồi thử lại.",
			);
		}
	}

	const tooLong = text.length > HARPER_MAX_TEXT_LENGTH;
	return (
		<div className="mt-1.5">
			<div className="flex flex-wrap items-center gap-2">
				<button
					type="button"
					onClick={() => void check()}
					disabled={disabled || state === "loading" || !text.trim() || tooLong}
					title="Lần đầu sẽ tải gói kiểm tra viết (~8 MB); sau đó chạy offline trên máy."
					className="inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-strong ring-1 ring-slate-200 hover:bg-brand-soft disabled:opacity-50"
				>
					{state === "loading" ? (
						<Loader2 className="h-3.5 w-3.5 animate-spin" />
					) : (
						<SpellCheck2 className="h-3.5 w-3.5" />
					)}
					{state === "loading" ? "Đang kiểm tra…" : "Kiểm tra nhanh (Harper)"}
				</button>
				<span className="text-[10px] text-slate-400">
					{tooLong
						? `Tối đa ${HARPER_MAX_TEXT_LENGTH} ký tự`
						: "Lần đầu tải ~8 MB · offline sau đó"}
				</span>
			</div>

			{state === "error" && message && (
				<p className="mt-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 ring-1 ring-amber-200">
					{message}
				</p>
			)}
			{state === "done" && issues.length === 0 && message && (
				<p className="mt-1.5 text-[11px] text-emerald-700">{message}</p>
			)}
			{state === "done" && issues.length > 0 && (
				<div className="mt-2 space-y-1.5">
					{issues.map((issue) => (
						<div
							key={`${issue.start}-${issue.end}-${issue.kind}`}
							className="rounded-xl bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700 ring-1 ring-slate-200/80"
						>
							<p>
								<span className="font-semibold text-rose-600 line-through">{issue.original}</span>{" "}
								<span className="text-slate-400">·</span>{" "}
								<span className="font-semibold">{KIND_LABELS[issue.kind] ?? issue.kind}</span>
							</p>
							<p className="mt-0.5 text-[10px] text-slate-500">{issue.message}</p>
							{issue.suggestions.length > 0 && (
								<div className="mt-1 flex flex-wrap gap-1">
									{issue.suggestions.slice(0, 3).map((suggestion) => (
										<button
											key={`${suggestion.kind}-${suggestion.label}`}
											type="button"
											onClick={() => onApply(applyWritingSuggestion(text, issue, suggestion))}
											className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
										>
											{suggestion.kind === "remove" ? "Xóa" : `Dùng: ${suggestion.label}`}
										</button>
									))}
								</div>
							)}
						</div>
					))}
					<button
						type="button"
						onClick={() => {
							setIssues([]);
							setState("idle");
							setMessage(null);
						}}
						className="text-[10px] font-medium text-slate-500 underline"
					>
						Ẩn gợi ý
					</button>
				</div>
			)}
		</div>
	);
}
