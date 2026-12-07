import { type ReactNode, useEffect, useRef } from "react";

interface BottomSheetProps {
	label: string;
	onClose: () => void;
	/** Lớp z-index của overlay (mặc định z-50). */
	zIndexClass?: string;
	/** Cho phép căn giữa trên màn hình rộng (sm:items-center sm:rounded-3xl). */
	centerOnDesktop?: boolean;
	/** Khung nội dung tùy chỉnh độ rộng/padding. */
	panelClassName?: string;
	/** Hiện thanh kéo nhỏ phía trên sheet. */
	showHandle?: boolean;
	children: ReactNode;
}

/**
 * Cửa sổ trượt từ dưới lên dùng chung: đồng nhất `role="dialog"`, đóng bằng bấm nền ngoài,
 * đóng bằng phím Escape và tự chừa vùng an toàn cho thanh cử chỉ dưới đáy điện thoại.
 */
export function BottomSheet({
	label,
	onClose,
	zIndexClass = "z-50",
	centerOnDesktop = false,
	panelClassName = "max-w-2xl bg-white p-5 text-slate-900",
	showHandle = false,
	children,
}: BottomSheetProps) {
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				onCloseRef.current();
			}
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, []);

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label={label}
			className={`fixed inset-0 ${zIndexClass} flex items-end justify-center bg-slate-950/40 backdrop-blur-[2px] ${
				centerOnDesktop ? "sm:items-center sm:p-4" : ""
			}`}
		>
			<button
				type="button"
				aria-label={`Đóng ${label}`}
				onClick={onClose}
				className="absolute inset-0 cursor-default"
			/>
			<div
				className={`relative z-10 max-h-[86dvh] w-full overflow-y-auto rounded-t-3xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl ${
					centerOnDesktop ? "sm:rounded-3xl" : ""
				} ${panelClassName}`}
			>
				{showHandle && <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" />}
				{children}
			</div>
		</div>
	);
}
