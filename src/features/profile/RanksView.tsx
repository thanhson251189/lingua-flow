import { ArrowLeft, Award, Crown } from "lucide-react";
import { rankForLevel, rankLadder } from "../../lib/profile";
import { levelForXp, type UserStats } from "../../lib/userStats";

interface RanksViewProps {
	stats: UserStats;
	onBack: () => void;
}

/** Xếp hạng: thang cấp bậc theo XP, hiện cấp hiện tại và mốc kế tiếp. */
export function RanksView({ stats, onBack }: RanksViewProps) {
	const level = levelForXp(stats.xp);
	const tiers = rankLadder(level.level);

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
				<Award className="h-5 w-5 text-accent" /> Xếp hạng
			</h1>
			<p className="mt-1 text-[11px] text-slate-500">
				Mỗi 100 XP lên 1 cấp. Cấp bậc đổi tên mỗi 5 cấp.
			</p>

			<div className="mt-3 space-y-2">
				{tiers.map((tier) => {
					const reached = level.level >= tier.level;
					const current = level.level === tier.level;
					const nextXp = tier.minXp + 100;
					return (
						<div
							key={tier.level}
							className={`flex items-center gap-3 rounded-2xl p-3 ring-1 ${
								current
									? "bg-brand-soft ring-brand"
									: reached
										? "bg-white ring-slate-200/80"
										: "bg-slate-50 ring-slate-100"
							}`}
						>
							<span
								className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${
									reached ? "bg-amber-100 text-amber-700" : "bg-slate-200 text-slate-500"
								}`}
							>
								{tier.level}
							</span>
							<div className="min-w-0 flex-1">
								<p className="flex items-center gap-1 text-sm font-semibold text-slate-900">
									{rankForLevel(tier.level).title}
									{current && <Crown className="h-3.5 w-3.5 text-amber-500" />}
								</p>
								<p className="text-[11px] text-slate-500">
									{tier.minXp.toLocaleString("vi-VN")} – {nextXp.toLocaleString("vi-VN")} XP
								</p>
							</div>
							{reached && (
								<span className="text-[11px] font-semibold text-emerald-600">Đã đạt</span>
							)}
						</div>
					);
				})}
			</div>

			<div className="mt-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
				<p className="text-sm font-semibold text-slate-900">
					Cấp {level.level} · {rankForLevel(level.level).title}
				</p>
				<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
					<div
						className="h-full rounded-full bg-brand"
						style={{ width: `${level.progressPercent}%` }}
					/>
				</div>
				<p className="mt-1.5 text-[11px] text-slate-500">
					{level.xpInLevel}/{level.xpForNextLevel} XP tới cấp {level.level + 1}
				</p>
			</div>
		</div>
	);
}
