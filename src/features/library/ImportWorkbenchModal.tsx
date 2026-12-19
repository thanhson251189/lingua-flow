import { FileText, Loader2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { CEFR_LEVELS } from "../../lib/bookSets";
import {
	buildImportedBook,
	IMPORT_ACCEPT,
	IMPORT_MAX_FILE_BYTES,
	type ImportedDocument,
	parseImportedFile,
} from "../../lib/importContent";
import type { Book, CefrLevel } from "../../types/models";

interface ImportWorkbenchModalProps {
	onClose: () => void;
	onCreated: (book: Book) => void;
	defaultLevel?: CefrLevel;
}

const FORMAT_LABELS: Record<string, string> = {
	txt: "TXT/MD",
	srt: "SRT",
	vtt: "VTT",
	epub: "EPUB",
};

/**
 * Nhập TXT/MD, EPUB text-only hoặc SRT/VTT: chọn tệp → xem lại chương → tạo sách custom.
 * Không upload file, không gọi AI; draft nằm trong bộ nhớ cho tới khi người dùng bấm tạo.
 */
export function ImportWorkbenchModal({
	onClose,
	onCreated,
	defaultLevel = "A1",
}: ImportWorkbenchModalProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [doc, setDoc] = useState<ImportedDocument | null>(null);
	const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
	const [title, setTitle] = useState("");
	const [level, setLevel] = useState<CefrLevel>(defaultLevel);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleFile(file: File | undefined) {
		if (!file) return;
		setError(null);
		if (file.size > IMPORT_MAX_FILE_BYTES) {
			setError("Tệp quá lớn. Giới hạn hiện tại là 10 MB.");
			return;
		}
		setLoading(true);
		try {
			const bytes = new Uint8Array(await file.arrayBuffer());
			// Chỉ thay tài liệu đang có sau khi tệp mới đọc được — tệp lỗi không được xoá
			// lựa chọn chương người dùng đã tick.
			const parsed = parseImportedFile(file.name, bytes);
			setDoc(parsed);
			setTitle(parsed.title);
			setSelectedIds(new Set(parsed.chapters.map((chapter) => chapter.id)));
		} catch (parseError) {
			setError(parseError instanceof Error ? parseError.message : "Không đọc được tệp này.");
		} finally {
			setLoading(false);
		}
	}

	function toggleChapter(id: string) {
		setSelectedIds((previous) => {
			const next = new Set(previous);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}

	function selectAll(checked: boolean) {
		setSelectedIds(checked && doc ? new Set(doc.chapters.map((chapter) => chapter.id)) : new Set());
	}

	function handleCreate() {
		if (!doc) return;
		setError(null);
		try {
			const book = buildImportedBook(doc, {
				title,
				level,
				chapterIds: [...selectedIds],
			});
			onCreated(book);
		} catch (createError) {
			setError(createError instanceof Error ? createError.message : "Không tạo được sách.");
		}
	}

	const selectedCount = doc?.chapters.filter((chapter) => selectedIds.has(chapter.id)).length ?? 0;
	const selectedSentences =
		doc?.chapters
			.filter((chapter) => selectedIds.has(chapter.id))
			.reduce((sum, chapter) => sum + chapter.sentences.length, 0) ?? 0;

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Nhập tệp thành sách"
			className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm sm:items-center"
		>
			<div className="my-5 w-full max-w-2xl rounded-3xl bg-white p-5 shadow-2xl sm:my-0">
				<div className="mb-3 flex items-center justify-between gap-3">
					<div>
						<h2 className="text-lg font-bold text-slate-900">Nhập tệp thành sách</h2>
						<p className="mt-0.5 text-[11px] text-slate-500">
							TXT/MD · EPUB (chữ) · SRT/VTT — xử lý ngay trên máy, không gọi AI.
						</p>
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Đóng nhập tệp"
						className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				<input
					ref={inputRef}
					type="file"
					accept={IMPORT_ACCEPT}
					className="hidden"
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						void handleFile(file);
					}}
				/>

				{!doc ? (
					<div>
						<button
							type="button"
							disabled={loading}
							onClick={() => inputRef.current?.click()}
							className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-brand hover:bg-brand-soft disabled:opacity-60"
						>
							{loading ? (
								<Loader2 className="h-7 w-7 animate-spin text-brand" />
							) : (
								<Upload className="h-7 w-7 text-brand" />
							)}
							<span className="text-sm font-semibold text-slate-800">
								{loading ? "Đang đọc tệp…" : "Chọn tệp để bắt đầu"}
							</span>
							<span className="text-[11px] text-slate-500">
								Tối đa 10 MB · tối đa 4.000 câu · EPUB chỉ lấy chữ, không lấy ảnh/âm thanh
							</span>
						</button>
						<p className="mt-3 text-[11px] leading-relaxed text-slate-500">
							SRT/VTT được giữ nguyên mốc thời gian để dùng cho luyện nghe sau này. V1 chưa gắn tệp
							audio và không nhập PDF/ảnh scan. Bạn có thể chọn chương, sửa tên sách và trình độ
							trước khi tạo.
						</p>
					</div>
				) : (
					<div>
						<div className="flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800 ring-1 ring-emerald-200">
							<FileText className="h-4 w-4" />
							<span className="font-semibold">{doc.fileName}</span>
							<span>· {FORMAT_LABELS[doc.format] ?? doc.format}</span>
							<span>· {doc.chapters.length} chương</span>
							<span>· {doc.totalSentences} câu</span>
							<button
								type="button"
								disabled={loading}
								onClick={() => inputRef.current?.click()}
								className="ml-auto font-semibold underline hover:no-underline"
							>
								Chọn tệp khác
							</button>
						</div>

						{doc.warnings.length > 0 && (
							<ul className="mt-2 space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
								{doc.warnings.map((warning) => (
									<li key={warning}>• {warning}</li>
								))}
							</ul>
						)}

						<div className="mt-4 grid gap-3 sm:grid-cols-2">
							<label className="block">
								<span className="text-[11px] font-semibold text-slate-600">Tên sách</span>
								<input
									value={title}
									onChange={(event) => setTitle(event.target.value)}
									className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand"
								/>
							</label>
							<label className="block">
								<span className="text-[11px] font-semibold text-slate-600">
									Trình độ gợi ý cho trình đọc
								</span>
								<select
									value={level}
									onChange={(event) => setLevel(event.target.value as CefrLevel)}
									className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
								>
									{CEFR_LEVELS.map((item) => (
										<option key={item} value={item}>
											{item}
										</option>
									))}
								</select>
							</label>
						</div>

						<div className="mt-4">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-[11px] font-semibold text-slate-600">
									Chương được nhập ({selectedCount}/{doc.chapters.length} · {selectedSentences} câu)
								</p>
								<div className="flex gap-2 text-[11px]">
									<button
										type="button"
										onClick={() => selectAll(true)}
										className="font-semibold text-brand-strong hover:underline"
									>
										Chọn tất cả
									</button>
									<button
										type="button"
										onClick={() => selectAll(false)}
										className="font-semibold text-slate-500 hover:underline"
									>
										Bỏ chọn
									</button>
								</div>
							</div>
							<ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
								{doc.chapters.map((chapter) => {
									const checked = selectedIds.has(chapter.id);
									return (
										<li key={chapter.id}>
											<label
												className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 ring-1 transition ${
													checked
														? "bg-brand-soft ring-brand/30"
														: "bg-white ring-slate-200 hover:bg-slate-50"
												}`}
											>
												<input
													type="checkbox"
													checked={checked}
													onChange={() => toggleChapter(chapter.id)}
													className="mt-0.5 h-3.5 w-3.5 accent-brand"
												/>
												<span className="min-w-0 flex-1">
													<span className="block text-xs font-semibold text-slate-800">
														{chapter.title}
													</span>
													<span className="mt-0.5 block truncate text-[11px] text-slate-500">
														{chapter.sentences.length} câu · “{chapter.sentences[0]?.original}”
													</span>
												</span>
											</label>
										</li>
									);
								})}
							</ul>
						</div>

						{error && (
							<p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
								{error}
							</p>
						)}
						<div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
							<button
								type="button"
								onClick={onClose}
								className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
							>
								Hủy
							</button>
							<button
								type="button"
								disabled={selectedCount === 0 || !title.trim() || loading}
								onClick={handleCreate}
								className="rounded-2xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
							>
								Tạo sách ({selectedSentences} câu)
							</button>
						</div>
					</div>
				)}

				{!doc && error && (
					<p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
						{error}
					</p>
				)}
			</div>
		</div>
	);
}
