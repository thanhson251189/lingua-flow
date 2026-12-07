import { ArrowLeft, BarChart3 } from "lucide-react";
import { buildStatCards, type ProfileSnapshot } from "../../lib/profile";

interface StatisticsViewProps {
	snapshot: ProfileSnapshot;
	onBack: () => void;
}

/** Thống kê học tập: mọi con số suy ra từ dữ liệu đã lưu trên máy. */
export function StatisticsView({ snapshot, onBack }: StatisticsViewProps) {
	const cards = buildStatCards(snapshot);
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
