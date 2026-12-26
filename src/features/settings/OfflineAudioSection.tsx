import { Headphones, Trash2 } from "lucide-react";
import { useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	clearAllOfflineAudio,
	formatBytes,
	isOfflineAudioSupported,
	listOfflineAudioBooks,
	type OfflineAudioEntry,
	removeBookAudio,
} from "../../lib/offlineAudio";

/** Quản lý các file MP3 sách đã tải về bộ nhớ đệm trình duyệt/app để nghe offline. */
export function OfflineAudioSection() {
	const supported = isOfflineAudioSupported();
	const [entries, setEntries] = useState<OfflineAudioEntry[]>(() => listOfflineAudioBooks());
	const [busy, setBusy] = useState(false);

	const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);

	async function handleRemove(entry: OfflineAudioEntry) {
		setBusy(true);
		try {
			await removeBookAudio(entry.bookId, entry.url);
			setEntries(listOfflineAudioBooks());
		} finally {
			setBusy(false);
		}
	}

	async function handleClearAll() {
		setBusy(true);
		try {
			await clearAllOfflineAudio();
			setEntries([]);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
			<div className="mb-2 flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<Headphones className="h-5 w-5 text-brand" />
					<h2 className="text-base font-semibold text-slate-900">Audio sách offline</h2>
					<InfoTip
						label="Audio sách offline"
						text="Danh sách các file MP3 bạn đã tải ở trang chi tiết sách để nghe không cần mạng. Có thể xóa từng cuốn hoặc xóa hết để giải phóng bộ nhớ."
					/>
				</div>
				{entries.length > 0 && (
					<span className="text-xs font-semibold text-slate-500">
						{entries.length} sách · {formatBytes(totalBytes)}
					</span>
				)}
			</div>

			{!supported ? (
				<p className="text-xs text-slate-500">Trình duyệt này không hỗ trợ Cache Storage API.</p>
			) : entries.length === 0 ? (
				<p className="text-xs text-slate-500">
					Chưa có file audio nào được lưu. Mở một cuốn sách → bấm “Tải audio offline”.
				</p>
			) : (
				<>
					<ul className="mt-3 space-y-1.5">
						{entries.map((entry) => (
							<li
								key={entry.bookId}
								className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
							>
								<div className="min-w-0">
									<p className="truncate text-xs font-semibold text-slate-800">{entry.title}</p>
									<p className="text-[11px] text-slate-500">{formatBytes(entry.bytes)}</p>
								</div>
								<button
									type="button"
									disabled={busy}
									onClick={() => void handleRemove(entry)}
									aria-label={`Xóa audio ${entry.title}`}
									className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
								>
									<Trash2 className="h-3.5 w-3.5" />
								</button>
							</li>
						))}
					</ul>
					<button
						type="button"
						disabled={busy}
						onClick={() => void handleClearAll()}
						className="mt-3 inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
					>
						<Trash2 className="h-3.5 w-3.5" /> Xóa tất cả audio offline
					</button>
				</>
			)}
		</section>
	);
}
