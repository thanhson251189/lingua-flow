import { ArrowLeft, BarChart3 } from "lucide-react";
import { findLeechWords, forecastReviewLoad } from "../../lib/fsrsPlan";
import { buildStatCards, type ProfileSnapshot } from "../../lib/profile";
import type { SavedWord } from "../../types/models";

interface StatisticsViewProps {
	snapshot: ProfileSnapshot;
	savedWords: readonly SavedWord[];
	onBack: () => void;
}

function forecastLabel(dayKey: string, index: number): string {
	if (index === 0) return "Hôm nay";
	if (index === 1) return "Mai";
	const parts = dayKey.split("-");
	return parts.length === 3 ? `${parts[2]}/${parts[1]}` : dayKey;
}

/** Thống kê học tập: mọi con số suy ra từ dữ liệu đã lưu trên máy. */
export function StatisticsView({ snapshot, savedWords, onBack }: StatisticsViewProps) {
	const cards = buildStatCards(snapshot);
	const forecast = forecastReviewLoad(savedWords, new Date(), 7);
	const forecastTotal = forecast.reduce((sum, day) => sum + day.count, 0);
	const maxCount = Math.max(1, ...forecast.map((day) => day.count));
	const leeches = findLeechWords(savedWords);
	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Hồ sơ
			</button>

			<h1 className="inline-flex items-center gap-2 text-xl font-bold text-slate-900">
				<BarChart3 className="h-5 w-5 text-brand" /> Thống kê
			</h1>

			<div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
				{cards.map((card) => (
					<div
						key={card.label}
						className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200/80"
					>
						<p className="text-[11px] font-medium text-slate-500">{card.label}</p>
						<p className="mt-1 text-lg font-bold text-slate-900">{card.value}</p>
					</div>
				))}
			</div>

			<div className="mt-4 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-baseline justify-between gap-2">
					<p className="text-sm font-semibold text-slate-900">Tải ôn 7 ngày</p>
					<p className="text-[11px] text-slate-500">{forecastTotal} thẻ đến hạn</p>
				</div>
				{forecastTotal === 0 ? (
					<p className="mt-2 text-xs text-slate-500">Chưa có thẻ nào đến hạn trong 7 ngày tới.</p>
				) : (
					<div className="mt-3 flex h-24 items-end gap-1.5">
						{forecast.map((day, index) => {
							const label = forecastLabel(day.dayKey, index);
							return (
								<div key={day.dayKey} className="flex min-w-0 flex-1 flex-col items-center gap-1">
									<span className="text-[10px] font-semibold text-slate-500">{day.count}</span>
									<div
										role="img"
										className={`w-full rounded-t-md ${index === 0 ? "bg-brand" : "bg-brand/30"}`}
										style={{ height: `${Math.max(6, Math.round((day.count / maxCount) * 64))}px` }}
										aria-label={`${label}: ${day.count} thẻ`}
									/>
									<span className="w-full truncate text-center text-[10px] text-slate-500">
										{label}
									</span>
								</div>
							);
						})}
					</div>
				)}
				<p className="mt-2 text-[11px] text-slate-500">
					Theo lịch hiện tại; chưa tính thay đổi nếu bạn ôn thêm hôm nay.
				</p>
			</div>

			<div className="mt-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm font-semibold text-slate-900">Từ khó cần chú ý</p>
				{leeches.length === 0 ? (
					<p className="mt-1.5 text-xs text-slate-500">
						Chưa có từ nào bị quên từ 4 lần trở lên. Cứ ôn đều nhé.
					</p>
				) : (
					<>
						<p className="mt-1 text-[11px] text-slate-500">
							Bị quên từ 4 lần trở lên — thử tạo câu ví dụ mới hoặc học lại trong ngữ cảnh khác.
						</p>
						<ul className="mt-2 space-y-1.5">
							{leeches.slice(0, 5).map((word) => (
								<li key={word.normalizedWord} className="flex items-baseline justify-between gap-2">
									<span className="min-w-0 truncate text-xs">
										<span className="font-semibold text-slate-900">{word.word}</span>
										<span className="text-slate-500"> · {word.translation}</span>
									</span>
									<span className="shrink-0 text-[11px] font-semibold text-rose-600">
										{word.srs?.lapses ?? 0} lần quên
									</span>
								</li>
							))}
						</ul>
						{leeches.length > 5 && (
							<p className="mt-1.5 text-[11px] text-slate-500">
								… và {leeches.length - 5} từ khó khác. Lọc “Từ khó” trong Sổ từ để xem tất cả.
							</p>
						)}
					</>
				)}
			</div>

			<div className="mt-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm font-semibold text-slate-900">Tiến độ khóa học</p>
				<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
					<div
						className="h-full rounded-full bg-brand"
						style={{
							width: `${
								snapshot.courseTotal === 0
									? 0
									: Math.min(100, Math.round((snapshot.courseLessons / snapshot.courseTotal) * 100))
							}%`,
						}}
					/>
				</div>
				<p className="mt-1.5 text-[11px] text-slate-500">
					{snapshot.courseLessons}/{snapshot.courseTotal} bài · {snapshot.courseStars} sao
				</p>
			</div>

			<div className="mt-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm font-semibold text-slate-900">Mục tiêu hôm nay</p>
				<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
					<div
						className="h-full rounded-full bg-emerald-500"
						style={{
							width: `${Math.min(
								100,
								Math.round(
									(snapshot.stats.todayMinutes / Math.max(1, snapshot.stats.dailyGoalMinutes)) *
										100,
								),
							)}%`,
						}}
					/>
				</div>
				<p className="mt-1.5 text-[11px] text-slate-500">
					{snapshot.stats.todayMinutes}/{snapshot.stats.dailyGoalMinutes} phút
				</p>
			</div>
		</div>
	);
}
