import { FileText, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createStoryBook } from "../../lib/ai";
import type { Book, CefrLevel } from "../../types/models";

interface CreateStoryModalProps {
	geminiApiKey: string;
	onClose: () => void;
	onCreated: (book: Book) => void;
}

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];

export function CreateStoryModal({ geminiApiKey, onClose, onCreated }: CreateStoryModalProps) {
	const [mode, setMode] = useState<"topic" | "import">("topic");
	const [topic, setTopic] = useState("");
	const [rawText, setRawText] = useState("");
	const [level, setLevel] = useState<CefrLevel>("A2");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		closeButtonRef.current?.focus();
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				onClose();
			}
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [onClose]);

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
			onCreated(book);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Không thể tạo bài đọc mới.");
		} finally {
			setLoading(false);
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
						className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
						<Sparkles className="h-4 w-4 text-amber-500" />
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
							className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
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
								className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
							/>
						</div>
					)}

					<div>
						<span className="mb-1.5 block text-sm font-medium text-slate-700">Trình độ CEFR</span>
						<div className="flex flex-wrap gap-2">
							{LEVELS.map((lv) => (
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
						<p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{error}</p>
					)}

					<button
						type="submit"
						disabled={loading}
						className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-60"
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
