import { Info, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface InfoTipProps {
	label: string;
	text: string;
	className?: string;
	/** "dark" dùng trên nền gradient tối (ví dụ thẻ game). */
	tone?: "light" | "dark";
}

export interface InfoTipPosition {
	top: number;
	left: number;
	width: number;
	placement: "bottom" | "top";
}

const POPOVER_MARGIN = 12;
const POPOVER_GAP = 8;
const POPOVER_MAX_WIDTH = 260;
const POPOVER_MIN_WIDTH = 180;
const FLIP_THRESHOLD = 150;

/**
 * Tính vị trí cố định (`position: fixed`) cho hộp giải thích `InfoTip` để không tràn mép
 * màn hình nhỏ và tự lật lên trên khi nút nằm gần đáy viewport.
 */
export function computeInfoTipPosition(
	rect: { top: number; bottom: number; left: number; width: number },
	viewport: { width: number; height: number },
): InfoTipPosition {
	const width = Math.min(POPOVER_MAX_WIDTH, Math.max(POPOVER_MIN_WIDTH, viewport.width - 24));
	const maxLeft = Math.max(POPOVER_MARGIN, viewport.width - width - POPOVER_MARGIN);
	const left = Math.min(Math.max(POPOVER_MARGIN, rect.left), maxLeft);
	const spaceBelow = viewport.height - rect.bottom;
	const placement: "bottom" | "top" =
		spaceBelow < FLIP_THRESHOLD && rect.top > FLIP_THRESHOLD ? "top" : "bottom";
	const top = placement === "top" ? rect.top - POPOVER_GAP : rect.bottom + POPOVER_GAP;
	return { top, left, width, placement };
}

/**
 * Nút `ⓘ` cạnh tên tính năng/game: bấm vào mới hiện giải thích ngắn gọn.
 * Render popover qua portal `document.body` để không bị thẻ `overflow-hidden` cắt mất.
 * Đặt làm phần tử anh em (không lồng bên trong `<button>` khác).
 */
export function InfoTip({ label, text, className = "", tone = "light" }: InfoTipProps) {
	const [open, setOpen] = useState(false);
	const [position, setPosition] = useState<InfoTipPosition | null>(null);
	const buttonRef = useRef<HTMLButtonElement | null>(null);
	const popoverRef = useRef<HTMLSpanElement | null>(null);

	useLayoutEffect(() => {
		if (!open || !buttonRef.current || typeof window === "undefined") {
			setPosition(null);
			return;
		}
		const rect = buttonRef.current.getBoundingClientRect();
		setPosition(
			computeInfoTipPosition(rect, { width: window.innerWidth, height: window.innerHeight }),
		);
	}, [open]);

	useEffect(() => {
		if (!open) return;

		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (buttonRef.current?.contains(target) || popoverRef.current?.contains(target)) {
				return;
			}
			setOpen(false);
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpen(false);
			}
		};
		const handleViewportChange = () => {
			setOpen(false);
		};

		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		window.addEventListener("scroll", handleViewportChange, true);
		window.addEventListener("resize", handleViewportChange);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("scroll", handleViewportChange, true);
			window.removeEventListener("resize", handleViewportChange);
		};
	}, [open]);

	const popover =
		open && position && typeof document !== "undefined"
			? createPortal(
					<span
						ref={popoverRef}
						role="tooltip"
						onClick={(event) => event.stopPropagation()}
						onKeyDown={(event) => event.stopPropagation()}
						style={{
							position: "fixed",
							top: position.top,
							left: position.left,
							width: position.width,
							transform: position.placement === "top" ? "translateY(-100%)" : undefined,
						}}
						className="z-50 rounded-2xl bg-slate-900 p-3 text-left text-[11px] leading-relaxed font-normal text-white normal-case shadow-xl ring-1 ring-white/10"
					>
						<span className="flex items-start justify-between gap-2">
							<span>{text}</span>
							<button
								type="button"
								aria-label="Đóng giải thích"
								onClick={(event) => {
									event.stopPropagation();
									setOpen(false);
								}}
								className="shrink-0 rounded-full p-0.5 text-white/70 hover:bg-white/10 hover:text-white"
							>
								<X className="h-3 w-3" />
							</button>
						</span>
					</span>,
					document.body,
				)
			: null;

	return (
		<span className={`relative inline-flex items-center ${className}`}>
			<button
				ref={buttonRef}
				type="button"
				aria-expanded={open}
				aria-label={`Giải thích ${label}`}
				onClick={(event) => {
					event.stopPropagation();
					setOpen((value) => !value);
				}}
				className={`inline-flex h-5 w-5 items-center justify-center rounded-full transition ${
					tone === "dark"
						? "bg-white/20 text-white hover:bg-white/30"
						: "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
				}`}
			>
				<Info className="h-3.5 w-3.5" />
			</button>
			{popover}
		</span>
	);
}
