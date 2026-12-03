import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";

export interface SpeakOptions {
	text: string;
	lang?: string;
	rate?: number;
}

export function isNativePlatform(): boolean {
	return Capacitor.isNativePlatform();
}

export async function stopSpeaking(): Promise<void> {
	if (isNativePlatform()) {
		await TextToSpeech.stop();
		return;
	}

	if (typeof window !== "undefined" && "speechSynthesis" in window) {
		window.speechSynthesis.cancel();
	}
}

/**
 * Đọc văn bản bằng giọng bản xứ miễn phí:
 * - Trên Android APK: dùng native Google TTS engine qua Capacitor.
 * - Trên trình duyệt Web: dùng Web Speech API.
 */
export async function speakText({ text, lang = "en-US", rate = 1 }: SpeakOptions): Promise<void> {
	const cleaned = text.trim();
	if (!cleaned) {
		return;
	}

	if (isNativePlatform()) {
		await TextToSpeech.stop();
		await TextToSpeech.speak({
			text: cleaned,
			lang,
			rate,
			pitch: 1.0,
			volume: 1.0,
			category: "ambient",
		});
		return;
	}

	if (typeof window === "undefined" || !("speechSynthesis" in window)) {
		throw new Error("Trình duyệt hiện tại không hỗ trợ Text-to-Speech.");
	}

	const synth = window.speechSynthesis;
	synth.cancel();

	await new Promise<void>((resolve, reject) => {
		const utterance = new SpeechSynthesisUtterance(cleaned);
		utterance.lang = lang;
		utterance.rate = rate;

		const voices = synth.getVoices();
		const preferredVoice =
			voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
			voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
		if (preferredVoice) {
			utterance.voice = preferredVoice;
		}

		utterance.onend = () => resolve();
		utterance.onerror = (event) => {
			// "interrupted" và "canceled" xảy ra bình thường khi người dùng bấm dừng hoặc chuyển câu
			if (event.error === "interrupted" || event.error === "canceled") {
				resolve();
				return;
			}
			reject(new Error(`Lỗi phát âm TTS: ${event.error}`));
		};

		synth.speak(utterance);
	});
}
