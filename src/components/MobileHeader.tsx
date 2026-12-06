/** Thanh logo cho điện thoại (chỉ số nằm ở TopStats ngay dưới). */
export function MobileHeader() {
	return (
		<header className="sticky top-0 z-20 flex items-center justify-between border-slate-200/80 border-b bg-white/95 px-4 py-2 backdrop-blur lg:hidden">
			<p className="text-lg font-extrabold tracking-tight text-brand">linguaflow</p>
			<p className="text-[10px] font-medium text-slate-400">Học tiếng Anh mỗi ngày</p>
		</header>
	);
}
