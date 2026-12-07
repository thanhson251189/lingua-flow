import { ArrowLeft, Bookmark, BookmarkCheck, Loader2, Search, Volume2 } from "lucide-react";
import { useRef, useState } from "react";
import {
	type DictionaryEntry,
	lookupDictionaryWordDetailed,
	playDictionaryAudio,
} from "../../lib/dictionary";
import { normalizeWord } from "../../lib/text";
import type { SavedWord } from "../../types/models";

interface DictionaryViewProps {
	/** Các từ đã lưu (normalized) để hiện trạng thái "đã lưu". */
	savedWords: SavedWord[];
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onBack: () => void;
}

/** Từ điển EWA: tra nghĩa, phiên âm, ví dụ, ảnh minh hoạ và lưu thẳng vào sổ từ. */
export function DictionaryView({
	savedWords,
	onSaveWord,
	onRemoveWord,
	onBack,
}: DictionaryViewProps) {
	const [query, setQuery] = useState("");
	const [entry, setEntry] = useState<DictionaryEntry | null>(null);
	const [loading, setLoading] = useState(false);
	const [statusMessage, setStatusMessage] = useState<string | null>(null);
	const requestSeqRef = useRef(0);
	const savedSet = new Set(savedWords.map((word) => word.normalizedWord));

	async function search(event: React.FormEvent) {
		event.preventDefault();
		const needle = query.trim();
		if (!needle) return;
		const seq = ++requestSeqRef.current;
		setLoading(true);
		setStatusMessage(null);
		setEntry(null);
		try {
			const outcome = await lookupDictionaryWordDetailed(needle);
			if (seq !== requestSeqRef.current) return;
			if (outcome.status === "network_error") {
				setStatusMessage("Không tải được gói từ điển. Kiểm tra kết nối mạng rồi thử lại.");
				return;
			}
			if (outcome.status === "not_found") {
				setStatusMessage(
					`Không tìm thấy “${needle}” trong từ điển EWA. Thử từ khác (nguyên thể, số ít).`,
				);
				return;
			}
			setEntry(outcome.entry);
		} finally {
			if (seq === requestSeqRef.current) {
				setLoading(false);
			}
		}
	}

	function toggleSave(target: DictionaryEntry) {
		const normalized = normalizeWord(target.word);
		if (!normalized) return;
		if (savedSet.has(normalized)) {
			onRemoveWord(normalized);
			return;
		}
		const now = new Date().toISOString();
		const firstTranslation =
			target.meanings.flatMap((item) => item.translations).find((t) => t.trim().length > 0) ?? "";
		const meaningWithTranslation =
			target.meanings.find((item) => item.translations.some((t) => t.trim().length > 0)) ??
			target.meanings[0];
		onSaveWord({
			id: `word-${crypto.randomUUID()}`,
			word: target.word,
			normalizedWord: normalized,
			translation: firstTranslation,
			ipa: target.ipa,
			partOfSpeech: meaningWithTranslation?.pos ?? "",
			contextSentence: meaningWithTranslation?.examples[0]?.text ?? "",
			masteryLevel: 0,
			nextReviewAt: now,
			intervalDays: 1,
			easeFactor: 2.5,
			createdAt: now,
		});
	}

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Hồ sơ
			</button>

			<h1 className="text-xl font-bold text-slate-900">Từ điển</h1>
			<p className="mt-1 text-[11px] text-slate-500">
				16.790 từ của EWA: nghĩa theo từ loại, định nghĩa, ví dụ, phát âm và ảnh.
			</p>

			<form onSubmit={(event) => void search(event)} className="mt-3 flex gap-2">
				<div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-3 py-2 ring-1 ring-slate-200">
					<Search className="h-4 w-4 text-slate-400" />
					<input
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setStatusMessage(null);
						}}
						placeholder="Nhập từ tiếng Anh…"
						className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none"
					/>
				</div>
				<button
					type="submit"
					disabled={loading}
					className="rounded-2xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
				>
					{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Tra"}
				</button>
			</form>

			{statusMessage && (
				<p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-800 ring-1 ring-amber-200">
					{statusMessage}
				</p>
			)}

			{entry && (
				<div className="mt-3 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="text-xl font-bold text-slate-900">{entry.word}</p>
							{entry.ipa && <p className="text-xs text-slate-500">/{entry.ipa}/</p>}
						</div>
						<div className="flex shrink-0 items-center gap-1.5">
							<button
								type="button"
								onClick={() => {
									if (!entry.audioUrl) return;
									void playDictionaryAudio(entry.audioUrl).catch((error: unknown) =>
										console.warn("Không phát được âm thanh:", error),
									);
								}}
								disabled={!entry.audioUrl}
								className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand-strong disabled:opacity-40"
								aria-label="Nghe phát âm"
							>
								<Volume2 className="h-4 w-4" />
							</button>
							<button
								type="button"
								onClick={() => toggleSave(entry)}
								className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold ${
									savedSet.has(normalizeWord(entry.word))
										? "bg-emerald-50 text-emerald-700"
										: "bg-slate-100 text-slate-700"
								}`}
							>
								{savedSet.has(normalizeWord(entry.word)) ? (
									<>
										<BookmarkCheck className="h-3.5 w-3.5" /> Đã lưu
									</>
								) : (
									<>
										<Bookmark className="h-3.5 w-3.5" /> Lưu từ
									</>
								)}
							</button>
						</div>
					</div>

					<div className="mt-3 space-y-3">
						{entry.meanings.map((meaning) => (
							<div
								key={`${meaning.pos ?? "x"}-${meaning.translations.join("|")}-${meaning.definition ?? ""}`}
								className="rounded-2xl bg-slate-50 p-3"
							>
								<div className="flex items-center gap-2">
									{meaning.pos && (
										<span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">
											{meaning.pos}
										</span>
									)}
									{meaning.cefr && (
										<span className="text-[10px] font-semibold text-brand-strong">
											{meaning.cefr}
										</span>
									)}
								</div>
								<p className="mt-1 text-sm font-semibold text-slate-900">
									{meaning.translations.join(", ")}
								</p>
								{meaning.definition && (
									<p className="mt-1 text-xs text-slate-600">{meaning.definition}</p>
								)}
								{meaning.examples.length > 0 && (
									<div className="mt-2 space-y-1">
										{meaning.examples.slice(0, 2).map((example) => (
											<p key={example.text} className="text-xs text-slate-500">
												“{example.text}”{example.translation ? ` — ${example.translation}` : ""}
											</p>
										))}
									</div>
								)}
								{meaning.images[0] && (
									<img
										src={meaning.images[0]}
										alt=""
										className="mt-2 h-28 w-full rounded-xl object-cover"
									/>
								)}
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
