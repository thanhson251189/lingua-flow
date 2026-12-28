import { Languages, Play, Sparkles } from "lucide-react";
import { wordKeysForToken } from "../../lib/wordKeys";
import type { Sentence } from "../../types/models";
import { groupTokensForLineBreaks, tokenizeSentence } from "./tokenizer";

export interface SentenceRowDisplay {
	fontSize: number;
	textClass: string;
	isDark?: boolean;
	/** Câu đang được đọc — tô nền nhẹ để thấy đang nghe tới đâu. */
	isActive: boolean;
	/** Đang phát bằng file MP3: hiện nút nghe lại từng câu như EWA. */
	showPlayButton: boolean;
	isAudioCurrent: boolean;
	isTranslationOpen: boolean;
	hideOriginalText?: boolean;
	isRevealed?: boolean;
}

export interface SentenceRowWordMarks {
	saved: Set<string>;
	/** Các khoá từ (đã mở rộng lemma) người học đánh dấu đã biết. */
	known: Set<string>;
	/** Các khoá từ người học đánh dấu bỏ qua. */
	ignored: Set<string>;
}

export interface SentenceRowActions {
	onToggleTranslation: () => void;
	onPlaySentence: () => void;
	onTapWord: (word: string, wordStart: number) => void;
	onRevealSentence?: () => void;
	onExplainSentence?: () => void;
}

interface SentenceRowProps {
	sentence: Sentence;
	display: SentenceRowDisplay;
	wordMarks: SentenceRowWordMarks;
	actions: SentenceRowActions;
}

/**
 * Một câu trong trình đọc, theo đúng số đo của EWA: chữ Charter 20px, dòng 29px,
 * từ điển gạch chân mảnh, nút dịch 36×36 bo 10 nền #F5F8FA ở bên phải câu.
 *
 * Sách EWA không chia chương: câu tiêu đề sách/chương nằm ngay trong dòng đọc và được
 * hiển thị cỡ lớn, căn giữa như EWA (không có gạch chân từ điển, không đọc thành tiếng).
 */
export function SentenceRow({ sentence, display, wordMarks, actions }: SentenceRowProps) {
	const {
		fontSize,
		isActive,
		showPlayButton,
		isAudioCurrent,
		isTranslationOpen,
		textClass,
		isDark = false,
		hideOriginalText = false,
		isRevealed = false,
	} = display;
	const { saved: savedWords, known: knownWords, ignored: ignoredWords } = wordMarks;
	const { onRevealSentence, onExplainSentence, onToggleTranslation, onPlaySentence, onTapWord } =
		actions;
	const tokens = tokenizeSentence(sentence.original);
	const tokenGroups = groupTokensForLineBreaks(tokens);
	// Chỉ gạch chân từ có trong từ điển của sách (giống EWA), thay vì mọi từ.
	const dictionaryStarts = new Set((sentence.words ?? []).map((word) => word.textStart));
	const hasTranslation = (sentence.translation ?? "").trim().length > 0;
	const obscured = hideOriginalText && !isRevealed && !sentence.isHeading;
	const showTranslation = isTranslationOpen && hasTranslation && !obscured;

	// Câu đang bị ẩn không hiện bản dịch sẵn (tránh lộ đáp án); bấm nút dịch lúc này là chủ động xem đáp án.
	function handleToggleTranslation() {
		if (obscured) {
			onRevealSentence?.();
			if (!isTranslationOpen) {
				onToggleTranslation();
			}
			return;
		}
		onToggleTranslation();
	}

	/** Từ đã biết không tô; bỏ qua mờ đi; từ đang học giữ gạch chân thương hiệu; còn lại gạch mảnh. */
	function wordStyleClass(
		isKnown: boolean,
		isIgnored: boolean,
		isSaved: boolean,
		isDictionaryWord: boolean,
	): string {
		if (isKnown) return "";
		if (isIgnored) return "opacity-40";
		if (isSaved) {
			return isDark
				? "font-semibold text-sky-300 underline decoration-sky-400 decoration-2 underline-offset-4"
				: "font-semibold text-brand-strong underline decoration-brand decoration-2 underline-offset-4";
		}
		if (!isDictionaryWord) return "";
		return isDark
			? "underline decoration-slate-600 decoration-1 underline-offset-[5px]"
			: "underline decoration-[#c5d2e0] decoration-1 underline-offset-[5px]";
	}

	const translateButton = (
		<button
			type="button"
			onClick={handleToggleTranslation}
			disabled={!hasTranslation}
			data-translation-toggle="true"
			aria-label={showTranslation ? "Ẩn bản dịch câu này" : "Dịch câu này"}
			aria-pressed={showTranslation}
			className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] transition ${
				showTranslation
					? "bg-brand text-white"
					: isDark
						? "bg-slate-800 text-sky-400 hover:bg-slate-700"
						: "bg-[#f5f8fa] text-brand hover:bg-brand-soft"
			} disabled:opacity-35`}
		>
			<Languages className="h-[18px] w-[18px]" />
		</button>
	);

	const translationBubble = showTranslation ? (
		<div
			data-translation-toggle="true"
			className="absolute top-1/2 right-[48px] z-10 -translate-y-1/2"
		>
			<div className="relative max-w-[min(340px,68vw)] rounded-2xl bg-brand px-3.5 py-2.5 text-[15px] leading-snug font-medium text-white shadow-lg shadow-brand/30">
				<p>{sentence.translation}</p>
				{onExplainSentence && (
					<button
						type="button"
						onClick={onExplainSentence}
						className="mt-2 inline-flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/30"
					>
						<Sparkles className="h-3 w-3" />
						Giải thích ngữ pháp &amp; cụm từ
					</button>
				)}
				<span className="absolute top-1/2 -right-1 h-3 w-3 -translate-y-1/2 rotate-45 rounded-[2px] bg-brand" />
			</div>
		</div>
	) : null;

	if (sentence.isHeading) {
		const headingSize = Math.round(fontSize * (sentence.headingLevel === 1 ? 1.7 : 1.5));
		return (
			<div className="relative flex items-start gap-3">
				<p
					className={`font-reader flex-1 text-center font-bold ${textClass}`}
					style={{
						fontSize: `${headingSize}px`,
						lineHeight: `${Math.round(headingSize * 1.12)}px`,
					}}
				>
					{sentence.original}
				</p>
				{translateButton}
				{translationBubble}
			</div>
		);
	}

	return (
		<div
			className={`relative flex items-center gap-3 rounded-lg transition-colors ${
				isActive
					? isDark
						? "bg-sky-500/25 ring-1 ring-sky-400/50"
						: "bg-brand-soft ring-1 ring-brand/40"
					: ""
			}`}
		>
			{showPlayButton && (
				<button
					type="button"
					onClick={onPlaySentence}
					aria-label="Nghe lại câu này"
					className={`shrink-0 rounded-full p-1 transition ${
						isAudioCurrent ? "text-brand" : "text-slate-300 hover:text-brand"
					}`}
				>
					<Play className="h-4 w-4" fill="currentColor" />
				</button>
			)}
			{obscured ? (
				<button
					type="button"
					onClick={onRevealSentence}
					aria-label="Chạm để hiện chữ câu này"
					className={`font-reader flex-1 cursor-pointer text-left transition ${textClass}`}
					style={{ fontSize: `${fontSize}px`, lineHeight: `${Math.round(fontSize * 1.45)}px` }}
				>
					<span className="blur-[5px] select-none">{sentence.original}</span>
				</button>
			) : (
				<p
					className={`font-reader flex-1 ${textClass}`}
					style={{ fontSize: `${fontSize}px`, lineHeight: `${Math.round(fontSize * 1.45)}px` }}
				>
					{tokenGroups.map((group) => (
						<span
							key={`${sentence.id}-group-${group[0]?.start ?? 0}`}
							// Khoảng trắng phải để trình duyệt ngắt dòng bình thường; chỉ cụm từ + dấu câu mới nowrap.
							className={
								group.every((token) => !token.isWord && token.text.trim() === "")
									? undefined
									: "whitespace-nowrap"
							}
						>
							{group.map((token) => {
								if (!token.isWord) {
									return <span key={`${sentence.id}-text-${token.start}`}>{token.text}</span>;
								}

								const tokenKeys = wordKeysForToken(sentence, token.start, token.text);
								const isSaved = tokenKeys.some((key) => savedWords.has(key));
								const isKnown = tokenKeys.some((key) => knownWords.has(key));
								const isIgnored = tokenKeys.some((key) => ignoredWords.has(key));
								const isDictionaryWord = dictionaryStarts.has(token.start);

								return (
									<button
										key={`${sentence.id}-word-${token.start}`}
										type="button"
										onClick={() => onTapWord(token.text, token.start)}
										title={isKnown ? "Đã biết" : isIgnored ? "Đã bỏ qua" : undefined}
										data-word-state={
											isKnown ? "known" : isIgnored ? "ignored" : isSaved ? "learning" : undefined
										}
										className={`inline cursor-pointer transition hover:bg-brand/10 ${wordStyleClass(isKnown, isIgnored, isSaved, isDictionaryWord)}`}
									>
										{token.text}
									</button>
								);
							})}
						</span>
					))}
				</p>
			)}

			{translateButton}
			{translationBubble}
		</div>
	);
}
