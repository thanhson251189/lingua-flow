import { Coins, Gift, Lightbulb, ShieldCheck, Timer, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import {
	isXpBoostActive,
	SHOP_ITEMS,
	type ShopInventory,
	type ShopItem,
	xpBoostRemainingMinutes,
} from "../../lib/shop";
import type { UserStats } from "../../lib/userStats";

interface ShopViewProps {
	stats: UserStats;
	inventory: ShopInventory;
	/** Xử lý mua; trả thông báo thành công/thất bại để hiện cho người dùng. */
	onBuy: (item: ShopItem) => string;
	onExit: () => void;
}

const ICONS = {
	hint: Lightbulb,
	xpBoost: Zap,
	streakShield: ShieldCheck,
} as const;

/** Cửa hàng coin: đổi coin kiếm được khi học thành vật phẩm hỗ trợ học tập. */
export function ShopView({ stats, inventory, onBuy, onExit }: ShopViewProps) {
	const [notice, setNotice] = useState<string | null>(null);
	const [now, setNow] = useState(() => new Date());

	useEffect(() => {
		if (!inventory.xpBoostUntil) {
			return;
		}
		const timer = window.setInterval(() => setNow(new Date()), 30_000);
		return () => window.clearInterval(timer);
	}, [inventory.xpBoostUntil]);

	const boostActive = isXpBoostActive(inventory, now);
	const boostMinutes = xpBoostRemainingMinutes(inventory, now);

	return (
		<div>
			<div className="mb-4 flex items-center justify-between">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900">Cửa hàng coin</h1>
					<p className="mt-1 text-xs text-slate-500">
						Coin kiếm được khi đọc sách, ôn từ và hoàn thành lộ trình. Mua vật phẩm hỗ trợ, không
						mua bằng tiền thật.
					</p>
				</div>
				<button
					type="button"
					onClick={onExit}
					className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
				>
					Quay lại
				</button>
			</div>

			<div className="mb-4 flex items-center gap-3 rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 p-4 text-white shadow-sm">
				<Coins className="h-8 w-8" />
				<div>
					<p className="text-sm font-semibold">Ví coin</p>
					<p className="text-2xl font-bold">{stats.coins.toLocaleString("vi-VN")}</p>
				</div>
				<div className="ml-auto text-right text-xs text-white/90">
					<p>Gợi ý: {inventory.hintTokens}</p>
					<p>Khiên chuỗi: {stats.streakShields}</p>
					<p>{boostActive ? `XP ×2: ${boostMinutes} phút` : "XP ×2: chưa bật"}</p>
				</div>
			</div>

			{notice && (
				<p
					role="status"
					aria-live="polite"
					className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
				>
					{notice}
				</p>
			)}

			<div className="space-y-3">
				{SHOP_ITEMS.map((item) => {
					const Icon = ICONS[item.id];
					const affordable = stats.coins >= item.price;
					const owned =
						item.id === "hint"
							? `${inventory.hintTokens} lượt`
							: item.id === "streakShield"
								? `${stats.streakShields} khiên`
								: boostActive
									? `còn ${boostMinutes} phút`
									: "chưa kích hoạt";
					return (
						<div
							key={item.id}
							className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80"
						>
							<div className="flex items-start gap-3">
								<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-strong">
									<Icon className="h-5 w-5" />
								</div>
								<div className="min-w-0 flex-1">
									<div className="flex items-center justify-between gap-2">
										<p className="text-sm font-bold text-slate-900">{item.name}</p>
										<span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-600">
											<Coins className="h-3.5 w-3.5" /> {item.price}
										</span>
									</div>
									<p className="mt-1 text-xs text-slate-500">{item.description}</p>
									<div className="mt-2 flex items-center justify-between gap-2">
										<span className="text-[11px] text-slate-500">Đang có: {owned}</span>
										<button
											type="button"
											disabled={!affordable}
											onClick={() => setNotice(onBuy(item))}
											className="rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-40"
										>
											{affordable ? "Mua" : "Chưa đủ coin"}
										</button>
									</div>
								</div>
							</div>
						</div>
					);
				})}
			</div>

			<div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-white/60 p-4 text-xs text-slate-600">
				<p className="flex items-center gap-1.5 font-semibold text-slate-800">
					<Gift className="h-4 w-4 text-amber-500" /> Cách kiếm coin nhanh
				</p>
				<ul className="mt-2 space-y-1">
					<li>• Đọc sách: +1 coin mỗi phút (tối thiểu 1 phút/lần).</li>
					<li>• Hoàn thành chủ đề lộ trình: +15 đến +30 coin.</li>
					<li>• Thắng game đấu hoặc chơi game từ vựng: +1 đến +5 coin mỗi ván.</li>
				</ul>
				<p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
					<Timer className="h-3 w-3" /> Nhân đôi XP cộng dồn thời gian nếu mua tiếp khi đang bật.
				</p>
			</div>
		</div>
	);
}
