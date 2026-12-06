import { BookOpen, Gamepad2, GraduationCap, MessageCircle, User } from "lucide-react";
import type { UserStats } from "../lib/userStats";

export type AppTab = "course" | "library" | "games" | "tutor" | "profile";

interface NavItem {
	id: AppTab;
	label: string;
	icon: typeof GraduationCap;
	/** Màu icon giống EWA (mỗi mục một màu riêng). */
	iconClass: string;
	iconBg: string;
}

export const NAV_ITEMS: NavItem[] = [
	{
		id: "course",
		label: "Hãy học",
		icon: GraduationCap,
		iconClass: "text-white",
		iconBg: "bg-purple-500",
	},
	{
		id: "library",
		label: "Hãy đọc",
		icon: BookOpen,
		iconClass: "text-white",
		iconBg: "bg-amber-700",
	},
	{
		id: "games",
		label: "Hãy chơi",
		icon: Gamepad2,
		iconClass: "text-white",
		iconBg: "bg-orange-500",
	},
	{
		id: "tutor",
		label: "Gia sư AI",
		icon: MessageCircle,
		iconClass: "text-white",
		iconBg: "bg-gradient-to-br from-indigo-500 to-violet-600",
	},
	{
		id: "profile",
		label: "Hồ sơ của tôi",
		icon: User,
		iconClass: "text-white",
		iconBg: "bg-sky-500",
	},
];

interface SidebarProps {
	activeTab: AppTab;
	stats: UserStats;
	wordCount: number;
	name: string;
	emoji: string;
	onSelectTab: (tab: AppTab) => void;
}

/** Sidebar kiểu EWA cho màn hình lớn: logo, 5 mục điều hướng và khối người dùng ở chân. */
export function Sidebar({ activeTab, stats, wordCount, name, emoji, onSelectTab }: SidebarProps) {
	return (
		<aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-slate-200 border-r bg-white px-3 py-5 lg:flex">
			<div className="px-2">
				<p className="text-2xl font-extrabold tracking-tight text-brand">linguaflow</p>
				<p className="text-[10px] font-medium text-slate-400">Học tiếng Anh mỗi ngày</p>
			</div>

			<nav className="mt-5 space-y-1" aria-label="Điều hướng chính">
				{NAV_ITEMS.map(({ id, label, icon: Icon, iconClass, iconBg }) => {
					const active = activeTab === id;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onSelectTab(id)}
							className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
								active
									? "bg-slate-100 text-slate-900"
									: "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
							}`}
						>
							<span className={`flex h-8 w-8 items-center justify-center rounded-xl ${iconBg}`}>
								<Icon className={`h-4 w-4 ${iconClass}`} strokeWidth={2.2} />
							</span>
							{label}
						</button>
					);
				})}
			</nav>

			<div className="flex-1" />

			<div className="rounded-2xl bg-slate-50 p-3">
				<div className="flex items-center gap-2">
					<span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft text-lg">
						{emoji}
					</span>
					<div className="min-w-0">
						<p className="truncate text-xs font-semibold text-slate-800">{name || "Khách"}</p>
						<p className="text-[10px] text-slate-500">
							{stats.streak} ngày · {stats.coins} coin
						</p>
					</div>
				</div>
				<p className="mt-2 text-[10px] text-slate-500">
					{stats.xp} XP · {wordCount} từ đã lưu
				</p>
			</div>
		</aside>
	);
}
