import { Languages, RotateCcw, Volume2, X } from "lucide-react";
import { useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import type { Sentence } from "../../types/models";

interface CurrentSentenceBarProps {
	sentence: Sentence;
	fontSize: number;
	isDark: boolean;
	textClass: string;
	onReplay: () => void;
	onClose: () => void;
}

/**
 * Dải phụ đề hiện riêng câu đang nghe ngay trên thanh điều khiển đáy:
 * luôn thấy rõ câu đang phát kể cả khi câu trong đoạn văn bị mờ hoặc nằm ngoài khung.
 */
export function CurrentSentenceBar({
	sentence,
	fontSize,
	isDark,
	textClass,
	onReplay,
	onClose,
}: CurrentSentenceBarProps) {
	const [showTranslation, setShowTranslation] = useState(false);
	const hasTranslation = (sentence.translation ?? "").trim().length > 0;
	const iconButtonClass = `flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
		isDark
			? "text-slate-300 hover:bg-slate-700"
			: "text-slate-500 hover:bg-slate-100 hover:text-brand"
	}`;

	return (
		<div className="shrink-0 px-3 pb-2">
			<div
				className={`mx-auto max-w-[640px] rounded-2xl px-3.5 py-2.5 shadow-sm ring-1 ${
					isDark ? "bg-slate-800 ring-sky-400/30" : "bg-white ring-brand/25"
				}`}
			>
				<div className="flex items-center justify-between gap-2">
					<div className="flex items-center gap-1.5">
						<Volume2 className="h-3.5 w-3.5 text-brand" />
						<span
							className={`text-[11px] font-semibold tracking-wide uppercase ${
								isDark ? "text-sky-300" : "text-brand-strong"
							}`}
						>
							Câu đang nghe
						</span>
						<InfoTip
							label="Câu đang nghe"
							text="Dải này luôn hiện chữ câu đang phát kể cả khi đoạn văn đang bị ẩn chữ. Bấm nút mũi tên vòng để nghe lại câu, nút bản dịch để xem nghĩa tiếng Việt. Muốn mở lại sau khi ẩn, bấm biểu tượng chữ T ở trên cùng và bật 'Hiện dải câu đang nghe'."
						/>
					</div>
					<div className="flex items-center gap-0.5">
						<button
							type="button"
							onClick={onReplay}
							aria-label="Nghe lại câu đang hiển thị"
							title="Nghe lại câu này"
							className={iconButtonClass}
						>
							<RotateCcw className="h-4 w-4" />
						</button>
						{hasTranslation && (
							<button
								type="button"
								onClick={() => setShowTranslation((value) => !value)}
								aria-label={showTranslation ? "Ẩn bản dịch trên dải" : "Hiện bản dịch trên dải"}
								aria-pressed={showTranslation}
								title="Bản dịch câu này"
								className={`${iconButtonClass} ${
									showTranslation
										? "bg-brand text-white hover:bg-brand-strong hover:text-white"
										: ""
								}`}
							>
								<Languages className="h-4 w-4" />
							</button>
						)}
						<button
							type="button"
							onClick={onClose}
							aria-label="Ẩn dải câu đang nghe"
							title="Ẩn dải câu đang nghe"
							className={iconButtonClass}
						>
							<X className="h-4 w-4" />
						</button>
					</div>
				</div>
				<p
					className={`font-reader mt-1 ${textClass}`}
					style={{ fontSize: `${fontSize}px`, lineHeight: `${Math.round(fontSize * 1.4)}px` }}
				>
					{sentence.original}
				</p>
				{showTranslation && hasTranslation && (
					<p
						className={`mt-1.5 text-[13px] leading-snug ${
							isDark ? "text-slate-300" : "text-slate-600"
						}`}
					>
						{sentence.translation}
					</p>
				)}
			</div>
		</div>
	);
}
