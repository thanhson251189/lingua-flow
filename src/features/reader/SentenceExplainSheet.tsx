import {
	Bookmark,
	BookmarkCheck,
	KeyRound,
	Loader2,
	Sparkles,
	Volume2,
	X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { normalizeWord } from "../../lib/text";
import type { PhraseBreakdown, SentenceExplanation } from "../../types/models";

interface SentenceExplainSheetProps {
	sentence: string;
	explanation: SentenceExplanation | null;
	loading: boolean;
	error: string | null;
	savedWords: Set<string>;
	onSpeakSentence: (sentence: string) => void;
	onToggleSavePhrase: (phrase: PhraseBreakdown) => void;
	onOpenSettings?: () => void;
	onClose: () => void;
}

/**
 * BottomSheet giải thích cấu trúc ngữ pháp và trích xuất cụm động từ/thành ngữ trong câu bằng AI.
 */
export function SentenceExplainSheet({
	sentence,
	explanation,
	loading,
	error,
	savedWords,
	onSpeakSentence,
	onToggleSavePhrase,
	onOpenSettings,
	onClose,
}: SentenceExplainSheetProps) {
	const closeButtonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		closeButtonRef.current?.focus();
	}, []);

	return (
		<BottomSheet label="Giải thích câu và cụm từ" onClose={onClose} showHandle>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 flex-1">
					<p className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-brand-strong uppercase">
						<Sparkles className="h-3.5 w-3.5" /> Giải thích câu (AI)
					</p>
					<p className="mt-1 text-base leading-snug font-bold text-slate-900">{sentence}</p>
				</div>

				<div className="flex shrink-0 items-center gap-1.5">
					<button
						type="button"
						onClick={() => onSpeakSentence(sentence)}
						aria-label="Nghe câu này"
						className="rounded-full bg-brand-soft p-2.5 text-brand-strong transition hover:bg-brand-soft"
					>
						<Volume2 className="h-5 w-5" />
					</button>
					<button
						ref={closeButtonRef}
						type="button"
						onClick={onClose}
						aria-label="Đóng"
						className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-5 w-5" />
					</button>
				</div>
			</div>

			<div className="mt-4 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
				{loading ? (
					<div className="flex items-center gap-2 py-4 text-sm text-slate-500">
						<Loader2 className="h-4 w-4 animate-spin text-brand" />
						Đang phân tích cấu trúc câu &amp; cụm từ...
					</div>
				) : error ? (
					<div className="rounded-2xl bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-700 ring-1 ring-rose-200">
						<p>{error}</p>
						{onOpenSettings && /API Key|Cài đặt/i.test(error) && (
							<button
								type="button"
								onClick={onOpenSettings}
								className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
							>
								<KeyRound className="h-3.5 w-3.5" /> Mở Cài đặt
							</button>
						)}
					</div>
				) : explanation ? (
					<>
						{explanation.translation && (
							<div className="rounded-2xl bg-brand-soft/60 px-3.5 py-2.5">
								<p className="text-[11px] font-semibold tracking-wide text-brand-strong uppercase">
									Dịch tự nhiên
								</p>
								<p className="mt-1 text-sm font-medium text-slate-900">
									{explanation.translation}
								</p>
							</div>
						)}

						{explanation.phrases.length > 0 && (
							<div>
								<p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
									Cụm từ &amp; thành ngữ đáng chú ý
								</p>
								<ul className="space-y-2">
									{explanation.phrases.map((item) => {
										const isSaved = savedWords.has(normalizeWord(item.phrase));
										return (
											<li
												key={item.phrase}
												className="flex items-start justify-between gap-2 rounded-2xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200/70"
											>
												<div className="min-w-0 flex-1">
													<div className="flex flex-wrap items-center gap-1.5">
														<span className="text-sm font-bold text-slate-900">{item.phrase}</span>
														<span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
															{item.type}
														</span>
													</div>
													<p className="mt-0.5 text-xs text-slate-700">{item.meaning}</p>
												</div>
												<button
													type="button"
													onClick={() => onToggleSavePhrase(item)}
													aria-label={isSaved ? `Bỏ lưu ${item.phrase}` : `Lưu cụm ${item.phrase}`}
													className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
														isSaved
															? "bg-emerald-100 text-emerald-700"
															: "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-soft hover:text-brand-strong"
													}`}
												>
													{isSaved ? (
														<>
															<BookmarkCheck className="h-3.5 w-3.5" /> Đã lưu
														</>
													) : (
														<>
															<Bookmark className="h-3.5 w-3.5" /> Lưu cụm
														</>
													)}
												</button>
											</li>
										);
									})}
								</ul>
							</div>
						)}

						{explanation.grammarPoints.length > 0 && (
							<div>
								<p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
									Cấu trúc ngữ pháp
								</p>
								<ul className="space-y-1.5 rounded-2xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-700">
									{explanation.grammarPoints.map((point) => (
										<li key={point} className="flex gap-2">
											<span className="font-bold text-brand">•</span>
											<span>{point}</span>
										</li>
									))}
								</ul>
							</div>
						)}
					</>
				) : null}
			</div>
		</BottomSheet>
	);
}
