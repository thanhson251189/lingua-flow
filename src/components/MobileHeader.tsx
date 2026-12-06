import { Coins, Flame } from "lucide-react";

interface MobileHeaderProps {
	streak: number;
	coins: number;
}

/** Thanh đầu trang cho điện thoại: logo + chuỗi ngày + coin (bản desktop đã có sidebar). */
export function MobileHeader({ streak, coins }: MobileHeaderProps) {
	return (
		<header className="sticky top-0 z-20 flex items-center justify-between border-slate-200/80 border-b bg-white/95 px-4 py-2 backdrop-blur lg:hidden">
			<p className="text-lg font-extrabold tracking-tight text-brand">linguaflow</p>
			<div className="flex items-center gap-3 text-xs font-bold">
				<span className="inline-flex items-center gap-1 text-orange-500">
					<Flame className="h-4 w-4" /> {streak}
				</span>
				<span className="inline-flex items-center gap-1 text-amber-600">
					<Coins className="h-4 w-4" /> {coins}
				</span>
			</div>
		</header>
	);
}
