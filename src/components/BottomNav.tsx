import { BookMarked, BookOpen, Settings } from "lucide-react";

export type AppTab = "library" | "vocabulary" | "settings";

interface BottomNavProps {
	activeTab: AppTab;
	wordCount: number;
	onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof BookOpen }> = [
	{ id: "library", label: "Thư viện", icon: BookOpen },
	{ id: "vocabulary", label: "Sổ từ", icon: BookMarked },
	{ id: "settings", label: "Cài đặt", icon: Settings },
];

export function BottomNav({ activeTab, wordCount, onSelectTab }: BottomNavProps) {
	return (
		<nav
			aria-label="Điều hướng chính"
			className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md"
		>
			<div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-2">
				{NAV_ITEMS.map(({ id, label, icon: Icon }) => {
					const active = activeTab === id;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onSelectTab(id)}
							className={`relative flex min-w-[84px] flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
								active ? "text-amber-600" : "text-slate-500 hover:text-slate-800"
							}`}
						>
							<Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
							<span>{label}</span>
							{id === "vocabulary" && wordCount > 0 && (
								<span className="absolute top-0.5 right-3 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">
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
