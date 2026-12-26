import { ArrowLeft, Award, CheckCircle2, Lock, Trophy } from "lucide-react";
import { useState } from "react";
import { InfoTip } from "../../components/InfoTip";
import {
	ACHIEVEMENT_TIER_LABELS,
	type AchievementTier,
	buildAchievementChains,
	buildAchievements,
	type ProfileSnapshot,
} from "../../lib/profile";

interface AchievementsViewProps {
	snapshot: ProfileSnapshot;
	onBack: () => void;
}

const TIER_STYLES: Record<AchievementTier, string> = {
	none: "bg-slate-100 text-slate-500",
	bronze: "bg-amber-100 text-amber-800",
	silver: "bg-slate-200 text-slate-700",
	gold: "bg-yellow-100 text-yellow-800 ring-1 ring-yellow-300",
	diamond: "bg-sky-100 text-sky-800 ring-1 ring-sky-300",
};

/** Thành tích: gồm 7 chuỗi 4 bậc (Đồng → Kim cương) và 14 mốc đơn, suy ra từ dữ liệu thật. */
export function AchievementsView({ snapshot, onBack }: AchievementsViewProps) {
	const [tab, setTab] = useState<"chains" | "single">("chains");
	const chains = buildAchievementChains(snapshot);
	const achievements = buildAchievements(snapshot);
	const unlockedSingle = achievements.filter((item) => item.unlocked).length;
	const unlockedTiers = chains.reduce((sum, chain) => sum + chain.tierIndex, 0);
	const totalTiers = chains.reduce((sum, chain) => sum + chain.tiers.length, 0);

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<button
				type="button"
				onClick={onBack}
				className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
			>
				<ArrowLeft className="h-4 w-4" /> Hồ sơ
			</button>

			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-1.5">
					<h1 className="inline-flex items-center gap-2 text-xl font-bold text-slate-900">
						<Trophy className="h-5 w-5 text-amber-500" /> Thành tích
					</h1>
					<InfoTip
						label="Thành tích nhiều bậc"
						text="Mỗi chuỗi có 4 bậc: Đồng, Bạc, Vàng và Kim cương. Tiến độ tự tính từ sổ từ, sách đã đọc, bài học và chuỗi ngày học thật của bạn."
					/>
				</div>
				<span className="text-xs font-semibold text-slate-500">
					{tab === "chains"
						? `${unlockedTiers}/${totalTiers} bậc`
						: `${unlockedSingle}/${achievements.length} mốc`}
				</span>
			</div>

			<div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
				<button
					type="button"
					onClick={() => setTab("chains")}
					aria-pressed={tab === "chains"}
					className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
						tab === "chains" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
					}`}
				>
					Chuỗi nhiều bậc ({chains.length})
				</button>
				<button
					type="button"
					onClick={() => setTab("single")}
					aria-pressed={tab === "single"}
					className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
						tab === "single" ? "bg-white text-brand-strong shadow-xs" : "text-slate-500"
					}`}
				>
					Mốc đơn ({achievements.length})
				</button>
			</div>

			{tab === "chains" ? (
				<div className="mt-3 space-y-2.5">
					{chains.map((chain) => (
						<div
							key={chain.id}
							className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80"
						>
							<div className="flex items-start justify-between gap-2">
								<div className="flex min-w-0 items-center gap-2">
									<Award
										className={`h-5 w-5 shrink-0 ${
											chain.currentTier === "diamond"
												? "text-sky-500"
												: chain.currentTier === "gold"
													? "text-amber-500"
													: chain.currentTier === "silver"
														? "text-slate-400"
														: chain.currentTier === "bronze"
															? "text-amber-700"
															: "text-slate-300"
										}`}
									/>
									<div className="min-w-0">
										<p className="truncate text-sm font-bold text-slate-900">{chain.title}</p>
										<p className="truncate text-[11px] text-slate-500">{chain.description}</p>
									</div>
								</div>
								<span
									className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${TIER_STYLES[chain.currentTier]}`}
								>
									{ACHIEVEMENT_TIER_LABELS[chain.currentTier]}
								</span>
							</div>

							<div className="mt-2.5 flex items-center gap-1.5">
								{chain.tiers.map((threshold, idx) => {
									const reached = chain.progress >= threshold;
									return (
										<span
											key={threshold}
											className={`flex-1 rounded-lg px-1.5 py-1 text-center text-[10px] font-semibold ${
												reached ? "bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-400"
											}`}
										>
											B{idx + 1}: {threshold}
										</span>
									);
								})}
							</div>

							<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
								<div
									className={`h-full rounded-full transition-all ${
										chain.nextTarget === null ? "bg-sky-500" : "bg-brand"
									}`}
									style={{ width: `${chain.percentToNext}%` }}
								/>
							</div>
							<p className="mt-1 text-right text-[10px] font-medium text-slate-500">
								{chain.nextTarget === null
									? `Đã đạt tối đa (${chain.progress.toLocaleString("vi-VN")} ${chain.unit})`
									: `${chain.progress.toLocaleString("vi-VN")} / ${chain.nextTarget.toLocaleString("vi-VN")} ${chain.unit}`}
							</p>
						</div>
					))}
				</div>
			) : (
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
			)}
		</div>
	);
}
