import { Check, Copy, Download, Loader2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import {
	type AnkiExportItem,
	ankiFilename,
	buildAnkiTsv,
	isValidAnkiItem,
} from "../../lib/ankiExport";
import { exportTextFile } from "../../lib/fileExport";
import { loadMinedMap, type MinedMap, markWordsMined, saveMinedMap } from "../../lib/mining";
import { formatDayKey } from "../../lib/storage";
import { foldSearchText } from "../../lib/text";
import type { SavedWord } from "../../types/models";

interface MiningDialogProps {
	words: SavedWord[];
	onClose: () => void;
	onExported?: (count: number) => void;
}

interface DraftFields {
	meaning: string;
	sentence: string;
	tags: string;
}

function initialDrafts(words: SavedWord[]): Record<string, DraftFields> {
	const drafts: Record<string, DraftFields> = {};
	for (const word of words) {
		drafts[word.normalizedWord] = {
			meaning: word.translation,
			sentence: word.contextSentence,
			tags: "linguaflow",
		};
	}
	return drafts;
}

/**
 * Xuất từ vựng sang Anki: xem/sửa nghĩa, câu ngữ cảnh, tags trước khi tải TSV;
 * từ đã xuất trước đây được đánh dấu để tránh trùng.
 */
export function MiningDialog({ words, onClose, onExported }: MiningDialogProps) {
	const [mined, setMined] = useState<MinedMap>(() => loadMinedMap());
	const [drafts, setDrafts] = useState<Record<string, DraftFields>>(() => initialDrafts(words));
	const [selected, setSelected] = useState<Set<string>>(
		() =>
			new Set(
				words.filter((word) => !mined[word.normalizedWord]).map((word) => word.normalizedWord),
			),
	);
	const [search, setSearch] = useState("");
	const [notice, setNotice] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);
	const [busy, setBusy] = useState(false);

	const filtered = useMemo(() => {
		const needle = foldSearchText(search.trim());
		if (!needle) return words;
		return words.filter(
			(word) =>
				foldSearchText(word.word).includes(needle) ||
				foldSearchText(word.translation).includes(needle),
		);
	}, [words, search]);

	const draftOf = (word: SavedWord): DraftFields =>
		drafts[word.normalizedWord] ?? {
			meaning: word.translation,
			sentence: word.contextSentence,
			tags: "linguaflow",
		};

	const selectedWords = words.filter((word) => selected.has(word.normalizedWord));
	const invalidCount = selectedWords.filter((word) => !isValidAnkiItem(itemFor(word))).length;

	function itemFor(word: SavedWord): AnkiExportItem {
		const draft = draftOf(word);
		return {
			word: word.word,
			ipa: word.ipa,
			partOfSpeech: word.partOfSpeech,
			meaning: draft.meaning,
			sentence: draft.sentence,
			tags: draft.tags,
		};
	}

	const preview = buildAnkiTsv(selectedWords.map(itemFor));
	const alreadyMinedCount = words.filter((word) => Boolean(mined[word.normalizedWord])).length;

	function toggle(key: string) {
		setCopied(false);
		setSelected((current) => {
			const next = new Set(current);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	function updateDraft(key: string, patch: Partial<DraftFields>) {
		setCopied(false);
		setDrafts((current) => ({
			...current,
			[key]: { ...(current[key] ?? { meaning: "", sentence: "", tags: "linguaflow" }), ...patch },
		}));
	}

	function selectVisible() {
		setSelected((current) => {
			const next = new Set(current);
			for (const word of filtered) next.add(word.normalizedWord);
			return next;
		});
	}

	function clearSelection() {
		setSelected(new Set());
	}

	function handleDownload() {
		if (selectedWords.length === 0) {
			setNotice("Hãy chọn ít nhất một từ để xuất.");
			return;
		}
		if (invalidCount > 0) {
			setNotice("Có từ chưa có nghĩa. Hãy điền nghĩa trước khi xuất.");
			return;
		}
		if (busy) {
			return;
		}
		setBusy(true);
		void (async () => {
			try {
				const ids = selectedWords.map((word) => word.normalizedWord);
				const result = await exportTextFile({
					filename: ankiFilename(),
					content: buildAnkiTsv(selectedWords.map(itemFor)),
					mimeType: "text/tab-separated-values;charset=utf-8",
				});
				if (result === "canceled") {
					setNotice("Đã huỷ chia sẻ — chưa từ nào bị đánh dấu là đã xuất.");
					return;
				}
				const next = markWordsMined(mined, ids, new Date().toISOString());
				saveMinedMap(next);
				setMined(next);
				setSelected(new Set());
				setNotice(
					result === "shared"
						? `Đã mở hộp chia sẻ tệp TSV — hãy chọn nơi lưu (Tệp/Drive). ${ids.length} từ được đánh dấu là đã xuất.`
						: `Đã tạo file TSV và đánh dấu ${ids.length} từ là đã xuất.`,
				);
				onExported?.(ids.length);
			} catch (error) {
				console.warn("Không tạo được file TSV Anki:", error);
				setNotice("Không tạo được file TSV. Hãy thử sao chép TSV.");
			} finally {
				setBusy(false);
			}
		})();
	}

	async function handleCopy() {
		if (selectedWords.length === 0 || invalidCount > 0) {
			setNotice(
				selectedWords.length === 0
					? "Hãy chọn ít nhất một từ để xuất."
					: "Có từ chưa có nghĩa. Hãy điền nghĩa trước khi xuất.",
			);
			return;
		}
		try {
			await navigator.clipboard.writeText(buildAnkiTsv(selectedWords.map(itemFor)));
			setCopied(true);
			setNotice("Đã sao chép TSV vào bộ nhớ tạm — dán vào file .tsv hoặc trang import.");
		} catch (error) {
			console.warn("Không sao chép được TSV:", error);
			setNotice("Không sao chép được TSV. Hãy thử tải file.");
		}
	}

	return (
		<BottomSheet
			label="Xuất Anki"
			onClose={onClose}
			centerOnDesktop
			showHandle
			panelClassName="max-w-2xl bg-white p-0 text-slate-900"
		>
			<div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white px-5 pt-1 pb-3">
				<div>
					<h2 className="text-lg font-bold text-slate-900">Xuất Anki (TSV)</h2>
					<p className="mt-0.5 text-xs text-slate-500">
						Xem/sửa nghĩa, câu ngữ cảnh, tags trước khi xuất; từ đã xuất được đánh dấu.
					</p>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="Đóng xuất Anki"
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
				>
					<X className="h-4 w-4" />
				</button>
			</div>

			<div className="px-5 pb-5">
				<div className="mt-3 rounded-2xl bg-brand-soft/60 p-3 text-[11px] leading-relaxed text-slate-600">
					Cột: Word · IPA · Part of speech · Meaning · Context sentence · Tags. Sau khi tải file: mở
					Anki → File → Import → chọn file .tsv → chọn note type (cột 1 vào Word, các cột sau vào
					mặt sau, cột 6 tự thành Tags).
					{alreadyMinedCount > 0 && (
						<span className="mt-1 block text-slate-500">
							{words.length} từ đã lưu · {alreadyMinedCount} từ đã xuất trước đây.
						</span>
					)}
				</div>

				{notice && (
					<p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
						{notice}
					</p>
				)}

				<div className="mt-3 flex flex-wrap items-center gap-2">
					<input
						type="search"
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Tìm từ hoặc nghĩa..."
						aria-label="Tìm từ để xuất"
						className="min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
					/>
					<button
						type="button"
						onClick={selectVisible}
						className="rounded-xl bg-slate-100 px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
					>
						Chọn tất cả
					</button>
					<button
						type="button"
						onClick={clearSelection}
						className="rounded-xl bg-slate-100 px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
					>
						Bỏ chọn
					</button>
				</div>

				<div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
					<span>
						Đã chọn {selectedWords.length}/{words.length} từ
						{invalidCount > 0 ? ` · ${invalidCount} từ chưa có nghĩa` : ""}
					</span>
				</div>

				<ul className="mt-2 max-h-[42dvh] space-y-2 overflow-y-auto overscroll-contain pr-1">
					{filtered.length === 0 && (
						<li className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
							Không tìm thấy từ khớp.
						</li>
					)}
					{filtered.map((word) => {
						const key = word.normalizedWord;
						const draft = draftOf(word);
						const isSelected = selected.has(key);
						const isMined = Boolean(mined[key]);
						return (
							<li
								key={key}
								className={`rounded-2xl border p-3 transition ${
									isSelected ? "border-brand/40 bg-brand-soft/30" : "border-slate-200 bg-white"
								}`}
							>
								<div className="flex items-start gap-2.5">
									<input
										type="checkbox"
										checked={isSelected}
										onChange={() => toggle(key)}
										aria-label={`Chọn từ ${word.word}`}
										className="mt-1 h-4 w-4 shrink-0 accent-brand"
									/>
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-1.5">
											<span className="text-sm font-bold text-slate-900">{word.word}</span>
											{word.ipa && <span className="text-[11px] text-slate-500">{word.ipa}</span>}
											{word.partOfSpeech && (
												<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
													{word.partOfSpeech}
												</span>
											)}
											{isMined && (
												<span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
													Đã xuất
												</span>
											)}
										</div>
										<div className="mt-2 grid gap-2 sm:grid-cols-2">
											<label className="block text-[11px] font-semibold text-slate-500">
												Nghĩa
												<input
													type="text"
													value={draft.meaning}
													onChange={(event) => updateDraft(key, { meaning: event.target.value })}
													className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-800 outline-none focus:border-brand"
												/>
											</label>
											<label className="block text-[11px] font-semibold text-slate-500">
												Tags (cách nhau dấu cách)
												<input
													type="text"
													value={draft.tags}
													onChange={(event) => updateDraft(key, { tags: event.target.value })}
													className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-800 outline-none focus:border-brand"
												/>
											</label>
										</div>
										<label className="mt-2 block text-[11px] font-semibold text-slate-500">
											Câu ngữ cảnh
											<textarea
												value={draft.sentence}
												onChange={(event) => updateDraft(key, { sentence: event.target.value })}
												rows={2}
												className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-800 outline-none focus:border-brand"
											/>
										</label>
									</div>
								</div>
							</li>
						);
					})}
				</ul>

				<details className="mt-3 rounded-2xl bg-slate-50 p-3">
					<summary className="cursor-pointer text-xs font-semibold text-slate-700">
						Xem trước TSV ({selectedWords.length} dòng)
					</summary>
					<pre className="mt-2 max-h-44 overflow-auto text-[10px] leading-relaxed whitespace-pre text-slate-600">
						{preview}
					</pre>
				</details>

				<div className="mt-3 flex flex-col gap-2 sm:flex-row">
					<button
						type="button"
						disabled={busy || selectedWords.length === 0}
						onClick={handleDownload}
						className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
					>
						{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
						Tải file .tsv ({selectedWords.length})
					</button>
					<button
						type="button"
						onClick={() => void handleCopy()}
						className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
					>
						{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
						{copied ? "Đã sao chép" : "Sao chép TSV"}
					</button>
				</div>
				<p className="mt-2 text-[10px] leading-relaxed text-slate-400">
					File tên {ankiFilename()} · {formatDayKey(new Date())} · không gửi dữ liệu đi đâu, mọi thứ
					chạy trên máy.
				</p>
			</div>
		</BottomSheet>
	);
}
