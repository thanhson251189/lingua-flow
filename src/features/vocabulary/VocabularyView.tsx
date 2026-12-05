import { BookMarked, CheckCircle2, Circle, Search, Trash2, Volume2 } from "lucide-react";
import { useState } from "react";
import { WordDetailSheet } from "../../components/WordDetailSheet";
import { speakText } from "../../lib/tts";
import type { SavedWord } from "../../types/models";

interface VocabularyViewProps {
	words: SavedWord[];
	voiceLang: string;
	voiceUri: string;
	speechRate: number;
	onToggleMastered: (normalizedWord: string) => void;
	onDeleteWord: (normalizedWord: string) => void;
}

type WordFilter = "all" | "learning" | "mastered";

export function VocabularyView({
	words,
	voiceLang,
	voiceUri,
	speechRate,
	onToggleMastered,
	onDeleteWord,
}: VocabularyViewProps) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<WordFilter>("all");
	const [detail, setDetail] = useState<SavedWord | null>(null);

	const filtered = words.filter((item) => {
		const isMastered = item.masteryLevel >= 3;
		if (filter === "learning" && isMastered) {
			return false;
		}
		if (filter === "mastered" && !isMastered) {
			return false;
		}
		if (!query.trim()) {
			return true;
		}
		const needle = query.toLowerCase();
		return (
			item.word.toLowerCase().includes(needle) || item.translation.toLowerCase().includes(needle)
		);
	});

	return (
		<div className="mx-auto max-w-2xl px-4 pt-6 pb-28">
			<header className="mb-5">
				<h1 className="text-2xl font-bold tracking-tight text-slate-900">Sổ từ vựng</h1>
				<p className="mt-1 text-sm text-slate-500">
					{words.length} từ đã lưu từ quá trình đọc sách song ngữ.
				</p>
			</header>

			<div className="mb-4 flex flex-col gap-3 sm:flex-row">
				<div className="relative flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
						className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
					/>
				</div>

				<div className="flex gap-1.5 rounded-2xl bg-white p-1 ring-1 ring-slate-200">
					{(
						[
							["all", "Tất cả"],
							["learning", "Đang học"],
							["mastered", "Đã thuộc"],
						] as Array<[WordFilter, string]>
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => setFilter(key)}
							className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
								filter === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
							}`}
						>
							{label}
						</button>
					))}
				</div>
			</div>

			{filtered.length === 0 ? (
				<div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
					<BookMarked className="mx-auto mb-3 h-9 w-9 text-slate-300" />
					<p className="text-sm font-medium text-slate-700">
						{words.length === 0 ? "Bạn chưa lưu từ nào" : "Không tìm thấy từ khớp với bộ lọc"}
					</p>
					<p className="mt-1 text-xs text-slate-500">
						Mở một truyện trong Thư viện và chạm vào từ bất kỳ để tra nghĩa & lưu lại.
					</p>
				</div>
			) : (
				<ul className="space-y-3">
					{filtered.map((item) => {
						const mastered = item.masteryLevel >= 3;
						return (
							<li
								key={item.normalizedWord}
								className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80"
							>
								<div className="flex items-start justify-between gap-2">
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<button
												type="button"
												onClick={() => setDetail(item)}
												className="text-base font-bold text-slate-900 transition hover:text-brand-strong"
											>
												{item.word}
											</button>
											{item.ipa && <span className="text-xs text-slate-500">{item.ipa}</span>}
											{item.partOfSpeech && (
												<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
													{item.partOfSpeech}
												</span>
											)}
										</div>
										<p className="mt-1 text-sm font-medium text-brand-strong">{item.translation}</p>
										{item.contextSentence && (
											<p className="mt-2 border-l-2 border-slate-200 pl-2.5 text-xs italic text-slate-500">
												“{item.contextSentence}”
											</p>
										)}
									</div>

									<div className="flex shrink-0 items-center gap-1">
										<button
											type="button"
											onClick={() =>
												void speakText({
													text: item.word,
													lang: voiceLang,
													rate: speechRate,
													voiceUri,
												})
											}
											aria-label={`Phát âm ${item.word}`}
											className="rounded-full p-2 text-slate-500 hover:bg-brand-soft hover:text-brand-strong"
										>
											<Volume2 className="h-4 w-4" />
										</button>
										<button
											type="button"
											onClick={() => onToggleMastered(item.normalizedWord)}
											title={mastered ? "Chuyển về Đang học" : "Đánh dấu Đã thuộc"}
											className={`rounded-full p-2 transition ${
												mastered
													? "text-emerald-600 hover:bg-emerald-50"
													: "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
											}`}
										>
											{mastered ? (
												<CheckCircle2 className="h-4 w-4" />
											) : (
												<Circle className="h-4 w-4" />
											)}
										</button>
										<button
											type="button"
											onClick={() => onDeleteWord(item.normalizedWord)}
											aria-label={`Xóa từ ${item.word}`}
											className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
										>
											<Trash2 className="h-4 w-4" />
										</button>
									</div>
								</div>
							</li>
						);
					})}
				</ul>
			)}

			{detail && (
				<WordDetailSheet
					word={detail}
					onSpeak={(text) => void speakText({ text, lang: voiceLang, rate: speechRate, voiceUri })}
					onToggleMastered={() => {
						onToggleMastered(detail.normalizedWord);
						setDetail(null);
					}}
					onDelete={() => {
						onDeleteWord(detail.normalizedWord);
						setDetail(null);
					}}
					onClose={() => setDetail(null)}
				/>
			)}
		</div>
	);
}
