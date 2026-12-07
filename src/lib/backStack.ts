import { useEffect, useRef } from "react";

type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

/**
 * Đăng ký handler xử lý nút Back cứng Android (LIFO — lớp mở sau cùng được ưu tiên đóng trước).
 * Handler trả `true` nếu đã xử lý (đóng modal/màn con), trả `false` để nhường cho tầng dưới.
 */
export function registerBackHandler(handler: BackHandler): () => void {
	handlers.push(handler);
	return () => {
		const idx = handlers.lastIndexOf(handler);
		if (idx >= 0) {
			handlers.splice(idx, 1);
		}
	};
}

/** Chạy tầng Back cao nhất đã đăng ký. Trả true nếu có lớp con đã nhận xử lý. */
export function dispatchBackAction(): boolean {
	for (let i = handlers.length - 1; i >= 0; i -= 1) {
		const handler = handlers[i];
		if (handler?.()) {
			return true;
		}
	}
	return false;
}

/**
 * Hook React giúp modal/bottom-sheet/màn con tự chặn nút Back Android khi đang mở.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
	const onBackRef = useRef(onBack);
	onBackRef.current = onBack;

	useEffect(() => {
		if (!active) {
			return;
		}
		return registerBackHandler(() => {
			onBackRef.current();
			return true;
		});
	}, [active]);
}
