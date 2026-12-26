import { ArrowLeft, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	countReviewedToday,
	findLeechWords,
	forecastReviewLoad,
	formatForecastDayLabel,
} from "../../lib/fsrsPlan";
import { buildPeriodicSummary, buildStatCards, type ProfileSnapshot } from "../../lib/profile";
import { loadReviewLogs } from "../../lib/reviewLogs";
import type { SavedWord } from "../../types/models";
import { LoadReliefSection } from "./LoadReliefSection";

interface StatisticsViewProps {
	snapshot: ProfileSnapshot;
	savedWords: readonly SavedWord[];
	dailyReviewLimit?: number;
	onChangeDailyReviewLimit?: (limit: number) => void;
	onRescheduleWords?: (nextWords: SavedWord[], changedWords: SavedWord[]) => void;
	onBack: () => void;
}

/** Thống kê học tập: mọi con số suy ra từ dữ liệu đã lưu trên máy. */
export function StatisticsView({
	snapshot,
	savedWords,
	dailyReviewLimit = 0,
	onChangeDailyReviewLimit,
	onRescheduleWords,
	onBack,
}: StatisticsViewProps) {
	const [period, setPeriod] = useState<"7d" | "30d">("7d");
	const cards = buildStatCards(snapshot);
	const forecast = forecastReviewLoad(savedWords, new Date(), 7);
	const forecastTotal = forecast.reduce((sum, day) => sum + day.count, 0);
	const dueToday = forecast[0]?.count ?? 0;
	const maxCount = Math.max(1, ...forecast.map((day) => day.count));
	const leeches = findLeechWords(savedWords);
	const reviewLogs = useMemo(() => loadReviewLogs(), []);
	const summary = useMemo(() => buildPeriodicSummary(reviewLogs), [reviewLogs]);
	const reviewedToday = useMemo(() => countReviewedToday(reviewLogs), [reviewLogs]);
	const activeWindow = period === "7d" ? summary.last7 : summary.last30;
	const maxPastCount = Math.max(1, ...summary.last7Days.map((day) => day.count));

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
				<div className="flex items-center justify-between gap-2">
					<div className="flex items-center gap-1.5">
						<p className="text-sm font-semibold text-slate-900">Báo cáo định kỳ</p>
						<InfoTip
							label="Báo cáo định kỳ"
							text="Tổng hợp từ nhật ký ôn FSRS trên máy (đã bỏ các lượt hoàn tác). Tỷ lệ nhớ là phần trăm lượt chấm từ Khó/Tốt/Dễ trở lên."
						/>
					</div>
					<div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
						<button
							type="button"
							onClick={() => setPeriod("7d")}
							aria-pressed={period === "7d"}
							className={`rounded-lg px-2.5 py-1 transition ${
								period === "7d" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
							}`}
						>
							7 ngày
						</button>
						<button
							type="button"
							onClick={() => setPeriod("30d")}
							aria-pressed={period === "30d"}
							className={`rounded-lg px-2.5 py-1 transition ${
								period === "30d" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
							}`}
						>
							30 ngày
						</button>
					</div>
				</div>

				<div className="mt-3 grid grid-cols-3 gap-2 text-center">
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-lg font-bold text-slate-900">
							{activeWindow.reviews.toLocaleString("vi-VN")}
						</p>
						<p className="text-[10px] text-slate-500">Lượt ôn SRS</p>
					</div>
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-lg font-bold text-emerald-700">
							{activeWindow.retentionPercent !== null ? `${activeWindow.retentionPercent}%` : "—"}
						</p>
						<p className="text-[10px] text-slate-500">Tỷ lệ nhớ</p>
					</div>
					<div className="rounded-xl bg-slate-50 px-2 py-2.5">
						<p className="text-lg font-bold text-brand-strong">
							{activeWindow.activeDays}/{period === "7d" ? 7 : 30}
						</p>
						<p className="text-[10px] text-slate-500">Ngày có ôn</p>
					</div>
				</div>

				<p className="mt-3 text-[11px] font-medium text-slate-500">Lượt ôn 7 ngày vừa qua</p>
				<div className="mt-2 flex h-20 items-end gap-1.5">
					{summary.last7Days.map((day, index) => {
						const parts = day.dayKey.split("-");
						const label =
							index === 6 ? "Nay" : parts.length === 3 ? `${parts[2]}/${parts[1]}` : day.dayKey;
						return (
							<div key={day.dayKey} className="flex min-w-0 flex-1 flex-col items-center gap-1">
								<span className="text-[10px] font-semibold text-slate-500">{day.count}</span>
								<div
									role="img"
									aria-label={`${label}: ${day.count} lượt ôn`}
									className={`w-full rounded-t-md ${
										day.count === 0
											? "bg-slate-100"
											: index === 6
												? "bg-emerald-500"
												: "bg-emerald-300"
									}`}
									style={{
										height: `${day.count === 0 ? 4 : Math.max(8, Math.round((day.count / maxPastCount) * 48))}px`,
									}}
								/>
								<span className="w-full truncate text-center text-[10px] text-slate-500">
									{label}
								</span>
							</div>
						);
					})}
				</div>
			</div>

			<div className="mt-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<div className="flex items-baseline justify-between gap-2">
					<p className="text-sm font-semibold text-slate-900">Tải ôn 7 ngày</p>
					<p className="text-[11px] text-slate-500">{forecastTotal} thẻ đến hạn</p>
				</div>
				{forecastTotal === 0 ? (
					<p className="mt-2 text-xs text-slate-500">Chưa có thẻ nào đến hạn trong 7 ngày tới.</p>
				) : (
					<div className="mt-3 flex h-24 items-end gap-1.5">
						{forecast.map((day, index) => {
							const label = formatForecastDayLabel(day.dayKey, index);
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

				<LoadReliefSection
					savedWords={savedWords}
					reviewedToday={reviewedToday}
					dueToday={dueToday}
					dailyReviewLimit={dailyReviewLimit}
					onChangeDailyReviewLimit={onChangeDailyReviewLimit}
					onRescheduleWords={onRescheduleWords}
				/>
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
