import { BookMarked, BookOpen, Home, Settings } from "lucide-react";

export type AppTab = "home" | "library" | "vocabulary" | "settings";

interface BottomNavProps {
	activeTab: AppTab;
	wordCount: number;
	onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
	{ id: "home", label: "Trang chủ", icon: Home },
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
			<div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-1.5">
				{NAV_ITEMS.map(({ id, label, icon: Icon }) => {
					const active = activeTab === id;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onSelectTab(id)}
							className={`relative flex min-w-[72px] flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors ${
								active ? "text-blue-600" : "text-slate-500 hover:text-slate-800"
							}`}
						>
							<Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
							<span>{label}</span>
							{id === "vocabulary" && wordCount > 0 && (
								<span className="absolute top-0 right-2 rounded-full bg-blue-500 px-1.5 text-[10px] font-semibold text-white">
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
