import {
	Bookmark,
	BookmarkCheck,
	Check,
	EyeOff,
	KeyRound,
	Loader2,
	Sparkles,
	Volume2,
	X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { type DictionaryEntry, playDictionaryAudio } from "../../lib/dictionary";
import { getWordFrequency, useWordFrequency, zipfBand } from "../../lib/wordFrequency";
import type { WordStateValue } from "../../lib/wordStates";
import type { WordLookupResult } from "../../types/models";

interface WordLookupSheetProps {
	word: string;
	contextSentence: string;
	lookup: WordLookupResult | null;
	/** Chi tiết từ điển EWA (nghĩa, ví dụ, phát âm, ảnh) nếu có. */
	dictionary: DictionaryEntry | null;
	loading: boolean;
	error: string | null;
	isSaved: boolean;
	/** Trạng thái người học tự đánh dấu: đã biết / bỏ qua. */
	wordState: WordStateValue | null;
	onSetWordState: (state: WordStateValue | null) => void;
	onSpeakWord: (word: string) => void;
	onToggleSave: () => void;
	onExplainSentence?: () => void;
	onOpenSettings?: () => void;
	onClose: () => void;
}

const SOURCE_LABELS: Record<WordLookupResult["source"], string> = {
	ai: "AI ngữ cảnh",
	cache: "Đã lưu đệm",
	dictionary: "Từ điển offline",
	fallback: "Cần AI key",
};

export function WordLookupSheet({
	word,
	contextSentence,
	lookup,
	dictionary,
	loading,
	error,
	isSaved,
	wordState,
	onSetWordState,
	onSpeakWord,
	onToggleSave,
	onExplainSentence,
	onOpenSettings,
	onClose,
}: WordLookupSheetProps) {
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const frequencyData = useWordFrequency();
	const frequency = frequencyData ? getWordFrequency(frequencyData, word) : null;

	// Chỉ focus nút đóng đúng 1 lần khi mở sheet để audio timeupdate ở cha không giật cuộn lên đầu.
	// Phím Escape đã do BottomSheet dùng chung xử lý.
	useEffect(() => {
		closeButtonRef.current?.focus();
	}, []);

	return (
		<BottomSheet
			label={`Tra nghĩa từ ${word}`}
			onClose={onClose}
			showHandle
			panelClassName="max-w-2xl bg-white px-5 pt-5 pb-0 text-slate-900"
		>
			<div className="flex items-start justify-between gap-3">
				<div>
					<div className="flex flex-wrap items-center gap-2">
						<h3 className="text-xl font-bold text-slate-900">{word}</h3>
						{lookup?.ipa && <span className="text-sm text-slate-500">{lookup.ipa}</span>}
						{lookup?.partOfSpeech && (
							<span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
								{lookup.partOfSpeech}
							</span>
						)}
						{frequency && (
							<span
								title="Điểm Zipf từ wordfreq — càng cao càng phổ biến"
								className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
							>
								Zipf {frequency.zipf.toFixed(1)} · {zipfBand(frequency.zipf)}
							</span>
						)}
					</div>
					{lookup && (
						<span className="mt-1 inline-block text-[11px] font-medium text-brand-strong">
							Nguồn: {SOURCE_LABELS[lookup.source]}
						</span>
					)}
				</div>

				<div className="flex items-center gap-1.5">
					<button
						type="button"
						onClick={() => {
							if (dictionary?.audioUrl) {
								void playDictionaryAudio(dictionary.audioUrl).then((ok) => {
									if (!ok) onSpeakWord(word);
								});
							} else {
								onSpeakWord(word);
							}
						}}
						aria-label={`Phát âm ${word}`}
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

			<div className="mt-4 min-h-[76px]">
				{loading ? (
					<div className="flex items-center gap-2 py-3 text-sm text-slate-500">
						<Loader2 className="h-4 w-4 animate-spin text-brand" />
						Đang phân tích nghĩa theo ngữ cảnh...
					</div>
				) : error ? (
					<p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
				) : lookup && (lookup.source === "fallback" || !lookup.translation.trim()) ? (
					<div className="space-y-3">
						<div className="rounded-2xl bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200">
							<p className="font-semibold">Từ này chưa có trong từ điển offline.</p>
							<p className="mt-1 text-amber-800">
								Thêm Gemini API Key miễn phí trong Cài đặt để AI dịch mọi từ theo đúng ngữ cảnh câu.
							</p>
							{onOpenSettings && (
								<button
									type="button"
									onClick={onOpenSettings}
									className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
								>
									<KeyRound className="h-3.5 w-3.5" /> Mở Cài đặt
								</button>
							)}
						</div>
						<p className="border-l-2 border-brand pl-3 text-xs italic text-slate-500">
							“{contextSentence}”
						</p>
					</div>
				) : lookup ? (
					<div className="space-y-3">
						<p className="text-base font-semibold text-slate-900">{lookup.translation}</p>

						{lookup.example && (
							<p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
								<span className="font-semibold text-slate-700">Ví dụ: </span>
								{lookup.example}
							</p>
						)}

						<p className="border-l-2 border-brand pl-3 text-xs italic text-slate-500">
							“{contextSentence}”
						</p>
					</div>
				) : null}
			</div>

			{onExplainSentence && contextSentence.trim() && (
				<button
					type="button"
					onClick={onExplainSentence}
					className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-brand-soft hover:text-brand-strong"
				>
					<Sparkles className="h-3.5 w-3.5 text-brand" />
					Giải thích cả câu &amp; cụm từ (AI)
				</button>
			)}

			{dictionary && dictionary.meanings.length > 0 && (
				<div className="mt-3 space-y-2">
					<p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
						Từ điển EWA
					</p>
					{dictionary.meanings.slice(0, 4).map((meaning, index) => (
						<div
							key={`${meaning.pos ?? "?"}-${meaning.translations[0] ?? meaning.definition?.slice(0, 16) ?? index}`}
							className="rounded-xl bg-slate-50 px-3 py-2.5"
						>
							<div className="flex flex-wrap items-center gap-1.5">
								{meaning.pos && (
									<span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
										{meaning.pos}
									</span>
								)}
								{meaning.cefr && (
									<span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-strong">
										{meaning.cefr}
									</span>
								)}
							</div>
							{meaning.translations.length > 0 && (
								<p className="mt-1 text-sm font-semibold text-slate-900">
									{meaning.translations.join(" · ")}
								</p>
							)}
							{meaning.definition && (
								<p className="mt-1 text-xs leading-relaxed text-slate-500 italic">
									{meaning.definition}
								</p>
							)}
							{meaning.examples.length > 0 && (
								<div className="mt-1.5 space-y-1">
									{meaning.examples.slice(0, 2).map((example) => (
										<div key={example.text} className="text-xs leading-relaxed text-slate-600">
											<p>{example.text}</p>
											{example.translation && (
												<p className="text-slate-500">{example.translation}</p>
											)}
										</div>
									))}
								</div>
							)}
							{meaning.images.length > 0 && (
								<div className="mt-2 flex gap-2 overflow-x-auto">
									{meaning.images.slice(0, 3).map((image) => (
										<img
											key={image}
											src={image}
											alt={`Minh hoạ ${dictionary.word}`}
											loading="lazy"
											className="h-16 w-16 shrink-0 rounded-lg bg-white object-cover ring-1 ring-slate-200"
											onError={(event) => {
												event.currentTarget.style.display = "none";
											}}
										/>
									))}
								</div>
							)}
						</div>
					))}
				</div>
			)}

			<div className="mt-4 grid grid-cols-2 gap-2">
				<button
					type="button"
					onClick={() => onSetWordState(wordState === "known" ? null : "known")}
					aria-pressed={wordState === "known"}
					className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
						wordState === "known"
							? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
							: "bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50"
					}`}
				>
					<Check className="h-3.5 w-3.5" />
					{wordState === "known" ? "Đã biết · bấm để bỏ" : "Đánh dấu đã biết"}
				</button>
				<button
					type="button"
					onClick={() => onSetWordState(wordState === "ignored" ? null : "ignored")}
					aria-pressed={wordState === "ignored"}
					className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
						wordState === "ignored"
							? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
							: "bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-amber-50"
					}`}
				>
					<EyeOff className="h-3.5 w-3.5" />
					{wordState === "ignored" ? "Đã bỏ qua · bấm để bỏ" : "Bỏ qua từ này"}
				</button>
			</div>
			<p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
				“Đã biết” được tính vào % từ hiểu được của sách; “Bỏ qua” không tô mà không tính là đã biết.
				Từ vẫn tra lại được.
			</p>

			<div className="sticky bottom-0 -mx-5 mt-4 flex gap-2 border-t border-slate-100 bg-white/95 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] backdrop-blur-xs">
				<button
					type="button"
					disabled={loading || !lookup?.translation?.trim() || lookup.source === "fallback"}
					onClick={onToggleSave}
					className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold transition disabled:opacity-50 ${
						isSaved
							? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
							: "bg-brand text-white shadow-sm hover:bg-brand-strong"
					}`}
				>
					{isSaved ? (
						<>
							<BookmarkCheck className="h-4 w-4" />
							Đã lưu trong sổ từ
						</>
					) : (
						<>
							<Bookmark className="h-4 w-4" />
							Học từ này
						</>
					)}
				</button>
			</div>
		</BottomSheet>
	);
}
