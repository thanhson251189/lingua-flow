import { ArrowLeft, CheckCircle2, Lock, Trophy } from "lucide-react";
import { buildAchievements, type ProfileSnapshot } from "../../lib/profile";

interface AchievementsViewProps {
	snapshot: ProfileSnapshot;
	onBack: () => void;
}

/** Thành tích: suy ra từ dữ liệu thật nên mở khoá đúng thời điểm, không cần lưu cờ riêng. */
export function AchievementsView({ snapshot, onBack }: AchievementsViewProps) {
	const achievements = buildAchievements(snapshot);
	const unlocked = achievements.filter((item) => item.unlocked).length;

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Hồ sơ
			</button>

			<div className="flex items-center justify-between">
				<h1 className="inline-flex items-center gap-2 text-xl font-bold text-slate-900">
					<Trophy className="h-5 w-5 text-amber-500" /> Thành tích
				</h1>
				<span className="text-xs font-semibold text-slate-500">
					{unlocked}/{achievements.length}
				</span>
			</div>

			<div className="mt-3 space-y-2">
				{achievements.map((item) => (
					<div
						key={item.id}
						className={`rounded-2xl p-3 ring-1 ${
							item.unlocked ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200/80"
						}`}
					>
						<div className="flex items-center gap-2">
							{item.unlocked ? (
								<CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
							) : (
								<Lock className="h-4 w-4 shrink-0 text-slate-400" />
							)}
							<div className="min-w-0 flex-1">
								<p
									className={`text-sm font-semibold ${
										item.unlocked ? "text-emerald-800" : "text-slate-900"
									}`}
								>
									{item.title}
								</p>
								<p className="text-[11px] text-slate-500">{item.description}</p>
							</div>
							<span className="shrink-0 text-[11px] font-semibold text-slate-500">
								{item.progress}/{item.target}
							</span>
						</div>
						{!item.unlocked && (
							<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
								<div
									className="h-full rounded-full bg-brand"
									style={{ width: `${Math.round((item.progress / item.target) * 100)}%` }}
								/>
							</div>
						)}
					</div>
				))}
			</div>
		</div>
	);
}
