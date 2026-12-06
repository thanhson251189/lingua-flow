import { BookOpen, Gamepad2, GraduationCap, MessageCircle, User } from "lucide-react";
import type { UserStats } from "../lib/userStats";

export type AppTab = "course" | "library" | "games" | "tutor" | "profile";

interface NavItem {
	id: AppTab;
	label: string;
	icon: typeof GraduationCap;
}

export const NAV_ITEMS: NavItem[] = [
	{ id: "course", label: "Hãy học", icon: GraduationCap },
	{ id: "library", label: "Hãy đọc", icon: BookOpen },
	{ id: "games", label: "Hãy chơi", icon: Gamepad2 },
	{ id: "tutor", label: "Gia sư AI", icon: MessageCircle },
	{ id: "profile", label: "Hồ sơ của tôi", icon: User },
];

interface SidebarProps {
	activeTab: AppTab;
	stats: UserStats;
	wordCount: number;
	userEmail: string | null;
	onSelectTab: (tab: AppTab) => void;
}

/** Sidebar kiểu EWA cho màn hình lớn: logo, 5 mục điều hướng và khối người dùng ở chân. */
export function Sidebar({ activeTab, stats, wordCount, userEmail, onSelectTab }: SidebarProps) {
	return (
		<aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-slate-200 border-r bg-white px-3 py-5 lg:flex">
			<div className="px-2">
				<p className="text-2xl font-extrabold tracking-tight text-brand">linguaflow</p>
				<p className="text-[10px] font-medium text-slate-400">Học tiếng Anh mỗi ngày</p>
			</div>

			<nav className="mt-5 space-y-1" aria-label="Điều hướng chính">
				{NAV_ITEMS.map(({ id, label, icon: Icon }) => {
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
							<Icon
								className={`h-5 w-5 ${active ? "text-brand" : "text-slate-400"}`}
								strokeWidth={active ? 2.4 : 1.9}
							/>
							{label}
						</button>
					);
				})}
			</nav>

			<div className="flex-1" />

			<div className="rounded-2xl bg-slate-50 p-3">
				<div className="flex items-center gap-2">
					<span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
						{(userEmail ?? "K").slice(0, 1).toUpperCase()}
					</span>
					<div className="min-w-0">
						<p className="truncate text-xs font-semibold text-slate-800">{userEmail ?? "Khách"}</p>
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
