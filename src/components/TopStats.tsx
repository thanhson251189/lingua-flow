import { Coins, Flame, Zap } from "lucide-react";
import type { UserStats } from "../lib/userStats";

interface TopStatsProps {
	stats: UserStats;
}

/** Thanh chỉ số trên cùng kiểu EWA: ngôn ngữ đang học, XP, chuỗi ngày, coin. */
export function TopStats({ stats }: TopStatsProps) {
	return (
		<div className="flex items-center justify-center gap-5 py-2 text-sm font-bold">
			<span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-base">
				🇺🇸
			</span>
			<span className="inline-flex items-center gap-1 text-violet-600">
				<Zap className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
				{stats.xp}
			</span>
			<span className="inline-flex items-center gap-1 text-orange-500">
				<Flame className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
				{stats.streak}
			</span>
			<span className="inline-flex items-center gap-1 text-amber-600">
				<Coins className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
				{stats.coins}
			</span>
		</div>
	);
}
