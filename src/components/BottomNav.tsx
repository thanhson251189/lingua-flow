import { NAV_ITEMS } from "./Sidebar";

export type { AppTab } from "./Sidebar";

import type { AppTab } from "./Sidebar";

interface BottomNavProps {
	activeTab: AppTab;
	wordCount: number;
	onSelectTab: (tab: AppTab) => void;
}

/** Điều hướng đáy cho điện thoại — cùng 5 mục như sidebar của EWA. */
export function BottomNav({ activeTab, wordCount, onSelectTab }: BottomNavProps) {
	return (
		<nav
			aria-label="Điều hướng chính"
			className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-slate-200/80 border-t bg-white/95 backdrop-blur-md lg:hidden"
		>
			<div className="mx-auto flex max-w-2xl items-center justify-around px-1 py-1.5">
				{NAV_ITEMS.map(({ id, label, icon: Icon }) => {
					const active = activeTab === id;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onSelectTab(id)}
							className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors ${
								active ? "text-brand-strong" : "text-slate-500 hover:text-slate-800"
							}`}
						>
							<Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
							<span className="truncate">{label}</span>
							{id === "profile" && wordCount > 0 && (
								<span className="absolute top-0 right-1 rounded-full bg-brand px-1.5 text-[9px] font-semibold text-white">
									{wordCount > 99 ? "99+" : wordCount}
								</span>
							)}
						</button>
					);
				})}
			</div>
		</nav>
	);
}
