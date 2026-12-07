import {
	Award,
	BarChart3,
	BookMarked,
	ChevronRight,
	Coins,
	Flame,
	GraduationCap,
	Languages,
	Library,
	Settings,
	Sparkles,
	Trophy,
} from "lucide-react";
import type { ProfileSnapshot } from "../../lib/profile";
import { rankForLevel } from "../../lib/profile";
import { isSupabaseConfigured } from "../../lib/supabase";
import { dailyGoalPercent, levelForXp, type UserStats } from "../../lib/userStats";

export type ProfileScreen =
	| "stats"
	| "achievements"
	| "ranks"
	| "dictionary"
	| "dictionaryLearning"
	| "vocabulary"
	| "shop"
	| "settings";

interface ProfileViewProps {
	stats: UserStats;
	name: string;
	emoji: string;
	snapshot: ProfileSnapshot;
	onOpen: (screen: ProfileScreen) => void;
}

/** Hồ sơ kiểu EWA: cấp bậc, chỉ số nhanh và các mục con (thống kê, thành tích, xếp hạng, từ điển…). */
export function ProfileView({ stats, name, emoji, snapshot, onOpen }: ProfileViewProps) {
	const level = levelForXp(stats.xp);
	const rank = rankForLevel(level.level);
	const goalPercent = dailyGoalPercent(stats);
	const unlockedAchievements = snapshot.achievementsUnlocked ?? 0;

	const items: Array<{
		id: ProfileScreen;
		label: string;
		hint: string;
		icon: typeof BarChart3;
		badge?: string;
	}> = [
		{
			id: "stats",
			label: "Thống kê",
			hint: "XP, phút học, sách, từ vựng, khóa học",
			icon: BarChart3,
		},
		{
			id: "achievements",
			label: "Thành tích",
			hint: "Mốc đã đạt và mục tiêu tiếp theo",
			icon: Trophy,
			badge: `${unlockedAchievements}`,
		},
		{ id: "ranks", label: "Xếp hạng", hint: "Cấp bậc theo XP", icon: Award },
		{
			id: "vocabulary",
			label: "Sổ từ",
			hint: `${snapshot.wordCount} từ đã lưu`,
			icon: BookMarked,
		},
		{ id: "dictionary", label: "Từ điển", hint: "Tra nghĩa, IPA, ví dụ, ảnh", icon: Languages },
		{
			id: "dictionaryLearning",
			label: "Học từ điển",
			hint: "Bộ từ theo cấp A1–B2, luyện ngay",
			icon: GraduationCap,
		},
		{ id: "shop", label: "Cửa hàng coin", hint: `Đang có ${stats.coins} coin`, icon: Coins },
		{ id: "settings", label: "Cài đặt", hint: "Tài khoản, giọng đọc, giao diện", icon: Settings },
	];

	return (
		<div className="mx-auto max-w-2xl px-4 pt-5 pb-28">
			<h1 className="text-2xl font-bold tracking-tight text-slate-900">Hồ sơ của tôi</h1>

			<div className="mt-3 rounded-3xl bg-gradient-to-br from-brand to-accent p-4 text-white shadow-sm">
				<div className="flex items-center gap-3">
					<div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl">
						{emoji}
					</div>
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-bold">{name || "Khách"}</p>
						<p className="text-[11px] text-white/80">
							Cấp {level.level} · {rank.title}
						</p>
					</div>
					<div className="shrink-0 rounded-2xl bg-white/20 px-3 py-1.5 text-center">
						<p className="text-sm font-bold">{stats.xp}</p>
						<p className="text-[10px] text-white/80">XP</p>
					</div>
				</div>

				<div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
					<div
						className="h-full rounded-full bg-white"
						style={{ width: `${level.progressPercent}%` }}
					/>
				</div>
				<p className="mt-1 text-[10px] text-white/80">
					{level.xpInLevel}/{level.xpForNextLevel} XP tới cấp {level.level + 1} · mục tiêu hôm nay{" "}
					{goalPercent}%
				</p>

				<div className="mt-3 grid grid-cols-3 gap-2 text-center">
					<div className="rounded-xl bg-white/15 py-2">
						<p className="inline-flex items-center gap-1 text-sm font-bold">
							<Flame className="h-3.5 w-3.5" /> {stats.streak}
						</p>
						<p className="text-[10px] text-white/80">chuỗi ngày</p>
					</div>
					<div className="rounded-xl bg-white/15 py-2">
						<p className="inline-flex items-center gap-1 text-sm font-bold">
							<Coins className="h-3.5 w-3.5" /> {stats.coins}
						</p>
						<p className="text-[10px] text-white/80">coin</p>
					</div>
					<div className="rounded-xl bg-white/15 py-2">
						<p className="inline-flex items-center gap-1 text-sm font-bold">
							<BookMarked className="h-3.5 w-3.5" /> {snapshot.wordCount}
						</p>
						<p className="text-[10px] text-white/80">từ đã lưu</p>
					</div>
				</div>
			</div>

			<div className="mt-4 overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80">
				{items.map((item) => {
					const Icon = item.icon;
					return (
						<button
							key={item.id}
							type="button"
							onClick={() => onOpen(item.id)}
							className="flex w-full items-center gap-3 border-slate-100 border-b px-4 py-3 text-left transition last:border-0 hover:bg-slate-50"
						>
							<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft">
								<Icon className="h-4 w-4 text-brand-strong" />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block text-sm font-semibold text-slate-900">{item.label}</span>
								<span className="block truncate text-[11px] text-slate-500">{item.hint}</span>
							</span>
							{item.badge && (
								<span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
									{item.badge}
								</span>
							)}
							<ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
						</button>
					);
				})}
			</div>

			<div className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-[11px] text-amber-800 ring-1 ring-amber-200">
				<Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
				<span>
					{isSupabaseConfigured
						? "Dữ liệu học tập đang lưu trên máy này. Vào Cài đặt để đăng nhập và đồng bộ giữa các thiết bị."
						: "Dữ liệu học tập được lưu trực tiếp trên thiết bị này."}
				</span>
			</div>

			<button
				type="button"
				onClick={() => onOpen("settings")}
				className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"
			>
				<Library className="h-3.5 w-3.5" /> Mở cài đặt tài khoản
			</button>
		</div>
	);
}
