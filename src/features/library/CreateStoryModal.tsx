import { FileText, KeyRound, ListChecks, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "../../components/BottomSheet";
import { createStoryBook } from "../../lib/ai";
import { CEFR_LEVELS } from "../../lib/bookSets";
import { selectDueWords } from "../../lib/spacedRepetition";
import { loadSavedWords } from "../../lib/storage";
import type { Book, CefrLevel } from "../../types/models";

interface CreateStoryModalProps {
	geminiApiKey: string;
	onClose: () => void;
	onCreated: (book: Book) => void;
	onOpenSettings?: () => void;
}

export function CreateStoryModal({
	geminiApiKey,
	onClose,
	onCreated,
	onOpenSettings,
}: CreateStoryModalProps) {
	const [mode, setMode] = useState<"topic" | "import" | "review">("topic");
	const [dueWords] = useState(() => selectDueWords(loadSavedWords(), 8));
	const [reviewWordKeys, setReviewWordKeys] = useState<Set<string>>(
		() => new Set(dueWords.map((word) => word.normalizedWord)),
	);
	const [topic, setTopic] = useState("");
	const [rawText, setRawText] = useState("");
	const [level, setLevel] = useState<CefrLevel>("A2");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		closeButtonRef.current?.focus();
		return () => {
			mountedRef.current = false;
		};
	}, []);

	async function handleSubmit(event: React.FormEvent) {
		event.preventDefault();
		setError(null);

		if (mode === "topic" && !topic.trim()) {
			setError("Hãy nhập chủ đề truyện bạn muốn AI viết.");
			return;
		}
		if (mode === "import" && !rawText.trim()) {
			setError("Hãy dán đoạn văn bản tiếng Anh cần đưa vào trình đọc.");
			return;
		}
		const selectedReviewWords = dueWords
			.filter((word) => reviewWordKeys.has(word.normalizedWord))
			.map((word) => word.word);
		if (mode === "review" && selectedReviewWords.length === 0) {
			setError("Hãy chọn ít nhất một từ đến hạn để viết truyện.");
			return;
		}

		setLoading(true);
		try {
			const book = await createStoryBook({
				mode,
				topic: topic.trim(),
				rawText: rawText.trim(),
				focusWords: selectedReviewWords,
				level,
				geminiApiKey,
			});
			// Người dùng đã đóng modal giữa chừng → bỏ qua kết quả thay vì tự thêm và nhảy màn hình.
			if (!mountedRef.current) {
				return;
			}
			onCreated(book);
		} catch (err) {
			if (!mountedRef.current) {
				return;
			}
			setError(err instanceof Error ? err.message : "Không thể tạo bài đọc mới.");
		} finally {
			if (mountedRef.current) {
				setLoading(false);
			}
		}
	}

	return (
		<BottomSheet
			label="Thêm bài đọc song ngữ"
			onClose={onClose}
			centerOnDesktop
			panelClassName="max-w-lg bg-white p-5 text-slate-900"
		>
			<div className="mb-4 flex items-center justify-between">
				<h2 className="text-lg font-semibold text-slate-900">Thêm bài đọc song ngữ</h2>
				<button
					ref={closeButtonRef}
					type="button"
					onClick={onClose}
					aria-label="Đóng"
					className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
				>
					<X className="h-5 w-5" />
				</button>
			</div>

			<div className="mb-4 flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1">
				<button
					type="button"
					onClick={() => setMode("topic")}
					className={`flex min-w-[7rem] flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
						mode === "topic"
							? "bg-white text-slate-900 shadow-xs"
							: "text-slate-600 hover:text-slate-900"
					}`}
				>
					<Sparkles className="h-4 w-4 text-brand" />
					AI Tạo truyện
				</button>
				<button
					type="button"
					onClick={() => setMode("import")}
					className={`flex min-w-[7rem] flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
						mode === "import"
							? "bg-white text-slate-900 shadow-xs"
							: "text-slate-600 hover:text-slate-900"
					}`}
				>
					<FileText className="h-4 w-4 text-indigo-500" />
					Dán văn bản
				</button>
				{dueWords.length > 0 && (
					<button
						type="button"
						onClick={() => setMode("review")}
						className={`flex min-w-[7rem] flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
							mode === "review"
								? "bg-white text-slate-900 shadow-xs"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<ListChecks className="h-4 w-4 text-emerald-600" />
						Truyện ôn từ
					</button>
				)}
			</div>

			<form onSubmit={handleSubmit} className="space-y-4">
				<div>
					<label htmlFor="story-title" className="mb-1.5 block text-sm font-medium text-slate-700">
						{mode === "topic"
							? "Chủ đề câu chuyện"
							: mode === "review"
								? "Khung cảnh / chủ đề gợi ý (tùy chọn)"
								: "Tiêu đề bài đọc (tùy chọn)"}
					</label>
					<input
						id="story-title"
						type="text"
						value={topic}
						onChange={(e) => setTopic(e.target.value)}
						placeholder={
							mode === "topic"
								? "VD: Đặt phòng khách sạn ở Tokyo, phỏng vấn IT..."
								: mode === "review"
									? "VD: Một buổi sáng ở quán cà phê"
									: "VD: Bài báo công nghệ sáng nay"
						}
						className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
					/>
				</div>

				{mode === "review" && (
					<div>
						<p className="mb-1.5 text-sm font-medium text-slate-700">
							Từ đến hạn cần đưa vào truyện ({reviewWordKeys.size}/{dueWords.length})
						</p>
						<div className="flex flex-wrap gap-1.5">
							{dueWords.map((word) => {
								const selected = reviewWordKeys.has(word.normalizedWord);
								return (
									<button
										key={word.normalizedWord}
										type="button"
										aria-pressed={selected}
										onClick={() =>
											setReviewWordKeys((previous) => {
												const next = new Set(previous);
												if (next.has(word.normalizedWord)) next.delete(word.normalizedWord);
												else next.add(word.normalizedWord);
												return next;
											})
										}
										title={word.translation}
										className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
											selected
												? "bg-emerald-600 text-white"
												: "bg-slate-100 text-slate-600 hover:bg-slate-200"
										}`}
									>
										{word.word}
									</button>
								);
							})}
						</div>
						<p className="mt-2 text-[11px] text-slate-500">
							AI viết truyện 8–12 câu có các từ này, kèm bản dịch; sau khi tạo, từ vẫn cần được bạn
							xác nhận dùng đúng trong Gia sư để tính vào SRS. Cần Gemini API Key.
						</p>
					</div>
				)}

				{mode === "import" && (
					<div>
						<label htmlFor="raw-text" className="mb-1.5 block text-sm font-medium text-slate-700">
							Nội dung tiếng Anh
						</label>
						<textarea
							id="raw-text"
							rows={5}
							value={rawText}
							onChange={(e) => setRawText(e.target.value)}
							placeholder="Dán đoạn văn bản tiếng Anh vào đây. Nếu đã có Gemini API key, AI sẽ tự dịch song ngữ từng câu."
							className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
						/>
					</div>
				)}

				<div>
					<span className="mb-1.5 block text-sm font-medium text-slate-700">Trình độ CEFR</span>
					<div className="flex flex-wrap gap-2">
						{CEFR_LEVELS.map((lv) => (
							<button
								key={lv}
								type="button"
								onClick={() => setLevel(lv)}
								className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
									level === lv
										? "bg-slate-900 text-white"
										: "bg-slate-100 text-slate-600 hover:bg-slate-200"
								}`}
							>
								{lv}
							</button>
						))}
					</div>
				</div>

				{error && (
					<div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
						<p>{error}</p>
						{onOpenSettings && /API Key|Cài đặt/i.test(error) && (
							<button
								type="button"
								onClick={onOpenSettings}
								className="mt-2 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
							>
								<KeyRound className="h-3 w-3" /> Mở Cài đặt
							</button>
						)}
					</div>
				)}

				<button
					type="submit"
					disabled={loading}
					className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-strong disabled:opacity-60"
				>
					{loading ? (
						<>
							<Loader2 className="h-4 w-4 animate-spin" />
							Đang tạo bài đọc...
						</>
					) : mode === "topic" ? (
						"Tạo truyện song ngữ"
					) : mode === "review" ? (
						"Tạo truyện ôn từ"
					) : (
						"Nhập vào thư viện"
					)}
				</button>
			</form>
		</BottomSheet>
	);
}
