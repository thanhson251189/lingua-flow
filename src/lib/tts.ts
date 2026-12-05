import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";

interface SpeakOptions {
	text: string;
	lang?: string;
	rate?: number;
	/** voiceURI của Web Speech API; bỏ trống thì tự chọn giọng tự nhiên nhất. */
	voiceUri?: string;
}

/** Một giọng đọc lấy được từ trình duyệt, đã xếp hạng theo độ tự nhiên ước lượng. */
export interface VoiceOption {
	id: string;
	name: string;
	lang: string;
	quality: number;
}

export function isNativePlatform(): boolean {
	return Capacitor.isNativePlatform();
}

/**
 * Web Speech API không công bố chất lượng giọng, nên điểm được suy ra từ tên:
 * engine neural/natural nghe tự nhiên hơn hẳn giọng SAPI cũ, còn các giọng
 * "compact"/"desktop" thường là bản rút gọn của Linux/Windows cũ.
 */
function scoreVoice(voice: SpeechSynthesisVoice): number {
	const name = voice.name.toLowerCase();
	let score = 0;
	if (
		name.includes("natural") ||
		name.includes("neural") ||
		name.includes("premium") ||
		name.includes("enhanced")
	) {
		score += 100;
	}
	if (name.includes("google")) {
		score += 60;
	}
	if (name.includes("microsoft")) {
		score += 30;
	}
	if (voice.localService) {
		score += 10;
	}
	if (name.includes("compact") || name.includes("espeak") || name.includes("desktop")) {
		score -= 40;
	}
	return score;
}

function getSynth(): SpeechSynthesis | null {
	if (typeof window === "undefined" || !("speechSynthesis" in window)) {
		return null;
	}
	return window.speechSynthesis;
}

/** Chrome nạp giọng bất đồng bộ: chờ sự kiện voiceschanged thay vì đọc rỗng. */
function waitForVoices(synth: SpeechSynthesis, timeoutMs: number): Promise<void> {
	return new Promise((resolve) => {
		let settled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const finish = () => {
			if (settled) {
				return;
			}
			settled = true;
			synth.removeEventListener("voiceschanged", finish);
			if (timer !== undefined) {
				clearTimeout(timer);
			}
			resolve();
		};

		timer = setTimeout(finish, timeoutMs);
		synth.addEventListener("voiceschanged", finish);
	});
}

function browserVoices(): SpeechSynthesisVoice[] {
	return getSynth()?.getVoices() ?? [];
}

/** Danh sách giọng đọc của trình duyệt, tự nhiên nhất trước. Android dùng engine hệ thống nên trả về rỗng. */
export async function listVoices(timeoutMs = 1500): Promise<VoiceOption[]> {
	const synth = getSynth();
	if (!synth) {
		return [];
	}
	if (synth.getVoices().length === 0) {
		await waitForVoices(synth, timeoutMs);
	}

	return [...browserVoices()]
		.map((voice) => ({
			id: voice.voiceURI,
			name: voice.name,
			lang: voice.lang,
			quality: scoreVoice(voice),
		}))
		.sort((a, b) => b.quality - a.quality || a.name.localeCompare(b.name));
}

function pickVoice(lang: string, voiceUri?: string): SpeechSynthesisVoice | null {
	const voices = browserVoices();
	if (voices.length === 0) {
		return null;
	}

	if (voiceUri) {
		const exact = voices.find((voice) => voice.voiceURI === voiceUri);
		if (exact) {
			return exact;
		}
	}

	const target = lang.toLowerCase();
	const exactLang = voices.filter((voice) => voice.lang.toLowerCase() === target);
	const pool =
		exactLang.length > 0
			? exactLang
			: voices.filter((voice) => voice.lang.toLowerCase().startsWith(target.slice(0, 2)));

	const [best] = [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a));
	return best ?? null;
}

export async function stopSpeaking(): Promise<void> {
	if (isNativePlatform()) {
		await TextToSpeech.stop();
		return;
	}

	getSynth()?.cancel();
}

/**
 * Web Speech API có thể không bao giờ bắn onend/onerror (engine treo, tab bị ẩn…),
 * nên chờ tối đa theo độ dài câu: 1,2s + 90ms/ký tự, trong khoảng 5s–120s.
 */
function speechTimeoutMs(text: string): number {
	return Math.min(120_000, Math.max(5_000, 1_200 + text.length * 90));
}

/**
 * Đọc văn bản bằng giọng bản xứ miễn phí:
 * - Trên Android APK: dùng native Google TTS engine qua Capacitor.
 * - Trên trình duyệt Web: dùng Web Speech API, ưu tiên giọng nghe tự nhiên nhất.
 */
export async function speakText({
	text,
	lang = "en-US",
	rate = 1,
	voiceUri,
}: SpeakOptions): Promise<void> {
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

	const synth = getSynth();
	if (!synth) {
		throw new Error("Trình duyệt hiện tại không hỗ trợ Text-to-Speech.");
	}

	synth.cancel();

	await new Promise<void>((resolve, reject) => {
		let settled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const finish = (action: () => void) => {
			if (settled) {
				return;
			}
			settled = true;
			if (timer !== undefined) {
				clearTimeout(timer);
			}
			action();
		};

		// Hết thời gian chờ thì dừng hàng đợi và coi như đọc xong để UI không treo.
		timer = setTimeout(() => {
			synth.cancel();
			finish(resolve);
		}, speechTimeoutMs(cleaned));

		const utterance = new SpeechSynthesisUtterance(cleaned);
		utterance.lang = lang;
		utterance.rate = rate;

		const voice = pickVoice(lang, voiceUri);
		if (voice) {
			utterance.voice = voice;
			utterance.lang = voice.lang;
		}

		utterance.onend = () => finish(resolve);
		utterance.onerror = (event) => {
			// "interrupted" và "canceled" xảy ra bình thường khi người dùng bấm dừng hoặc chuyển câu
			if (event.error === "interrupted" || event.error === "canceled") {
				finish(resolve);
				return;
			}
			finish(() => reject(new Error(`Lỗi phát âm TTS: ${event.error}`)));
		};

		synth.speak(utterance);
	});
}

/** Đọc text theo đúng cài đặt giọng của người dùng (gom 1 chỗ để features không phải lặp). */
export function speakWithSettings(
	text: string,
	settings: { voiceLang: string; speechRate: number; voiceUri: string },
): Promise<void> {
	return speakText({
		text,
		lang: settings.voiceLang,
		rate: settings.speechRate,
		voiceUri: settings.voiceUri,
	});
}
