import { Languages } from "lucide-react";
import type { Sentence } from "../../types/models";
import { tokenizeSentence } from "./tokenizer";

interface SentenceRowProps {
	sentence: Sentence;
	fontSize: number;
	/** Câu đang được đọc (hoặc vừa chạm) — tô nền để người dùng thấy đang nghe tới đâu. */
	isActive: boolean;
	isTranslationOpen: boolean;
	savedWords: Set<string>;
	textClass: string;
	onToggleTranslation: () => void;
	onTapWord: (word: string, wordStart: number) => void;
	registerRow: (node: HTMLDivElement | null) => void;
}

/**
 * Một câu trong trình đọc. Khác bản cũ: không còn khối card cho từng câu, và nút
 * dịch chỉ mở bản dịch của đúng câu đó dưới dạng bong bóng xanh bên phải.
 */
export function SentenceRow({
	sentence,
	fontSize,
	isActive,
	isTranslationOpen,
	savedWords,
	textClass,
	onToggleTranslation,
	onTapWord,
	registerRow,
}: SentenceRowProps) {
	const tokens = tokenizeSentence(sentence.original);
	// Chỉ gạch chân từ có trong từ điển của sách (giống EWA), thay vì mọi từ.
	const dictionaryStarts = new Set((sentence.words ?? []).map((word) => word.textStart));
	const hasTranslation = sentence.translation.trim().length > 0;

	return (
		<div
			ref={registerRow}
			className={`relative flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors ${
				isActive ? "bg-brand-soft/50" : ""
			}`}
		>
			<p
				className={`font-reader flex-1 leading-[1.9] ${textClass}`}
				style={{ fontSize: `${fontSize}px` }}
			>
				{tokens.map((token) => {
					if (!token.isWord) {
						return <span key={`${sentence.id}-text-${token.start}`}>{token.text}</span>;
					}

					const isSaved = savedWords.has(token.normalized);
					const isDictionaryWord = dictionaryStarts.has(token.start);

					return (
						<button
							key={`${sentence.id}-word-${token.start}`}
							type="button"
							onClick={() => onTapWord(token.text, token.start)}
							className={`inline cursor-pointer rounded-xs transition hover:bg-brand/20 ${
								isSaved
									? "font-semibold text-brand-strong underline decoration-brand decoration-2 underline-offset-4"
									: isDictionaryWord
										? "underline decoration-ink-3/70 decoration-1 underline-offset-4"
										: ""
							}`}
						>
							{token.text}
						</button>
					);
				})}
			</p>

			<button
				type="button"
				onClick={onToggleTranslation}
				disabled={!hasTranslation}
				aria-label={isTranslationOpen ? "Ẩn bản dịch câu này" : "Dịch câu này"}
				aria-pressed={isTranslationOpen}
				className={`shrink-0 rounded-xl p-2.5 shadow-xs ring-1 transition ${
					isTranslationOpen
						? "bg-brand text-white ring-brand"
						: "bg-white text-brand ring-slate-200/80 hover:bg-brand-soft"
				} disabled:opacity-35`}
			>
				<Languages className="h-[18px] w-[18px]" />
			</button>

			{isTranslationOpen && hasTranslation && (
				<div className="pointer-events-none absolute top-1/2 right-[52px] z-10 -translate-y-1/2">
					<div className="relative max-w-[min(340px,65vw)] rounded-2xl bg-brand px-3.5 py-2.5 text-sm leading-snug font-medium text-white shadow-lg shadow-brand/30">
						{sentence.translation}
						<span className="absolute top-1/2 -right-1 h-3 w-3 -translate-y-1/2 rotate-45 rounded-[2px] bg-brand" />
					</div>
				</div>
			)}
		</div>
	);
}
