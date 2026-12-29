import { flushSync } from "react-dom";

/** Hướng chuyển màn hình: mở sâu, quay lại, hoặc đổi tab. */
export type NavDirection = "forward" | "back" | "fade";

interface ViewTransitionHandle {
	finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
	startViewTransition?: (update: () => void) => ViewTransitionHandle;
};

let activeViewTransition: ViewTransitionHandle | null = null;

/**
 * Chuyển màn hình kiểu EWA: mở sách/trình đọc thì trượt sang trái, quay lại thì trượt
 * về phải, đổi tab thì mờ dần. Máy không hỗ trợ View Transitions hoặc người dùng bật
 * "giảm chuyển động" thì đổi ngay như trước — không ảnh hưởng dữ liệu hay thao tác.
 */
export function navigateWithTransition(direction: NavDirection, update: () => void) {
	const doc = document as DocumentWithViewTransition;
	const canAnimate =
		typeof doc.startViewTransition === "function" &&
		!window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
		!document.hidden &&
		activeViewTransition === null;
	if (!canAnimate) {
		update();
		return;
	}

	const root = document.documentElement;
	root.dataset.nav = direction;
	const transition = doc.startViewTransition?.(() => {
		flushSync(update);
	});
	if (!transition) {
		delete root.dataset.nav;
		update();
		return;
	}
	activeViewTransition = transition;
	transition.finished
		.catch(() => {})
		.finally(() => {
			activeViewTransition = null;
			delete root.dataset.nav;
		});
}
