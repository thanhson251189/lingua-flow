import { Bell, X } from "lucide-react";
import { dayKey, type ReminderSettings, shouldRemind } from "../lib/reminder";

interface ReminderBannerProps {
	settings: ReminderSettings;
	todayMinutes: number;
	onDismiss: (day: string) => void;
	onStudy: () => void;
}

/** Banner nhắc học trong app: hiện sau giờ hẹn nếu hôm nay chưa học phút nào. */
export function ReminderBanner({
	settings,
	todayMinutes,
	onDismiss,
	onStudy,
}: ReminderBannerProps) {
	if (!shouldRemind(settings, todayMinutes)) {
		return null;
	}
	const today = dayKey();
	return (
		<div className="mx-auto mt-3 flex max-w-2xl items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-amber-200">
			<Bell className="mt-0.5 h-4 w-4 shrink-0" />
			<div className="min-w-0 flex-1">
				<p className="text-xs font-bold">Đến giờ học rồi!</p>
				<p className="text-[11px] text-amber-800">
					Hôm nay bạn chưa có phút học nào. Vào một bài ngắn để giữ chuỗi ngày nhé.
				</p>
				<div className="mt-2 flex gap-2">
					<button
						type="button"
						onClick={() => {
							onDismiss(today);
							onStudy();
						}}
						className="rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-600"
					>
						Học ngay
					</button>
					<button
						type="button"
						onClick={() => onDismiss(today)}
						className="rounded-xl bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200"
					>
						Để sau
					</button>
				</div>
			</div>
			<button
				type="button"
				onClick={() => onDismiss(today)}
				aria-label="Đóng nhắc học"
				className="rounded-lg p-1 text-amber-500 hover:bg-amber-100"
			>
				<X className="h-3.5 w-3.5" />
			</button>
		</div>
	);
}
