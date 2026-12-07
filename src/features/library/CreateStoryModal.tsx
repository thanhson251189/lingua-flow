import { FileText, KeyRound, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createStoryBook } from "../../lib/ai";
import { CEFR_LEVELS } from "../../lib/bookSets";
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
	const [mode, setMode] = useState<"topic" | "import">("topic");
	const [topic, setTopic] = useState("");
	const [rawText, setRawText] = useState("");
	const [level, setLevel] = useState<CefrLevel>("A2");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		closeButtonRef.current?.focus();
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				onCloseRef.current();
			}
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			mountedRef.current = false;
			document.removeEventListener("keydown", handleKeyDown);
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

		setLoading(true);
		try {
			const book = await createStoryBook({
				mode,
				topic: topic.trim(),
				rawText: rawText.trim(),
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
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Thêm bài đọc song ngữ"
			className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
		>
			<div className="w-full max-w-lg rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:rounded-3xl">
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

				<div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
					<button
						type="button"
						onClick={() => setMode("topic")}
						className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition ${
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
						className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition ${
							mode === "import"
								? "bg-white text-slate-900 shadow-xs"
								: "text-slate-600 hover:text-slate-900"
						}`}
					>
						<FileText className="h-4 w-4 text-indigo-500" />
						Dán văn bản
					</button>
				</div>

				<form onSubmit={handleSubmit} className="space-y-4">
					<div>
						<label
							htmlFor="story-title"
							className="mb-1.5 block text-sm font-medium text-slate-700"
						>
							{mode === "topic" ? "Chủ đề câu chuyện" : "Tiêu đề bài đọc (tùy chọn)"}
						</label>
						<input
							id="story-title"
							type="text"
							value={topic}
							onChange={(e) => setTopic(e.target.value)}
							placeholder={
								mode === "topic"
									? "VD: Đặt phòng khách sạn ở Tokyo, phỏng vấn IT..."
									: "VD: Bài báo công nghệ sáng nay"
							}
							className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
						/>
					</div>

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
						) : (
							"Nhập vào thư viện"
						)}
					</button>
				</form>
			</div>
		</div>
	);
}
