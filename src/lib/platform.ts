import { Capacitor } from "@capacitor/core";

/** True khi đang chạy trong app native (Capacitor Android/iOS), false trên trình duyệt web. */
export function isNativePlatform(): boolean {
	return Capacitor.isNativePlatform();
}
