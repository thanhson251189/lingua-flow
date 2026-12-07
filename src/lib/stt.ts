import { Capacitor, type PluginListenerHandle, registerPlugin } from "@capacitor/core";
import { stopSpeaking } from "./tts";

interface NativeSpeechRecognizerPlugin {
	isAvailable(): Promise<{ available: boolean }>;
	startListening(options?: { lang?: string }): Promise<{ text: string; matches?: string[] }>;
	stopListening(): Promise<void>;
	addListener(
		event: "partialResult",
		listener: (data: { text: string }) => void,
	): Promise<PluginListenerHandle>;
}

const NativeSpeechRecognizer = registerPlugin<NativeSpeechRecognizerPlugin>("SpeechRecognizer");

interface WebSpeechRecognitionAlternative {
	transcript: string;
}

interface WebSpeechRecognitionResult {
	isFinal: boolean;
	length: number;
	[index: number]: WebSpeechRecognitionAlternative | undefined;
}

interface WebSpeechRecognitionEvent {
	resultIndex: number;
	results: {
		length: number;
		[index: number]: WebSpeechRecognitionResult | undefined;
	};
}

interface WebSpeechRecognitionErrorEvent {
	error: string;
}

interface WebSpeechRecognitionInstance {
	lang: string;
	interimResults: boolean;
	maxAlternatives: number;
	continuous: boolean;
	onresult: ((event: WebSpeechRecognitionEvent) => void) | null;
	onerror: ((event: WebSpeechRecognitionErrorEvent) => void) | null;
	onend: (() => void) | null;
	start(): void;
	stop(): void;
	abort(): void;
}

type WebSpeechRecognitionCtor = new () => WebSpeechRecognitionInstance;

interface WindowWithSpeech {
	SpeechRecognition?: WebSpeechRecognitionCtor;
	webkitSpeechRecognition?: WebSpeechRecognitionCtor;
}

function getWebSpeechCtor(): WebSpeechRecognitionCtor | null {
	if (typeof window === "undefined") {
		return null;
	}
	const win = window as unknown as WindowWithSpeech;
	return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function isNativeSpeechAvailable(): boolean {
	return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("SpeechRecognizer");
}

/** Trả true khi thiết bị hỗ trợ nhận diện giọng nói (Android native hoặc Web Speech API). */
export function isSpeechRecognitionSupported(): boolean {
	return isNativeSpeechAvailable() || getWebSpeechCtor() !== null;
}

export interface SpeechRecognitionHandle {
	promise: Promise<string>;
	stop: () => void;
}

const DEFAULT_TIMEOUT_MS = 12_000;

function mapWebSpeechError(code: string): string {
	switch (code) {
		case "not-allowed":
		case "service-not-allowed":
			return "Trình duyệt chưa được cấp quyền micro.";
		case "audio-capture":
			return "Không tìm thấy micro trên thiết bị.";
		case "network":
			return "Cần kết nối mạng để nhận diện giọng nói.";
		case "no-speech":
			return "Chưa nghe thấy giọng nói, hãy thử lại.";
		default:
			return "Không nhận diện được giọng nói lúc này.";
	}
}

/**
 * Bắt đầu nghe micro và trả về handle gồm `promise` kết quả chữ tiếng Anh và hàm `stop()`.
 * Tự dừng TTS đang phát trước khi mở micro để không thu ngược âm thanh máy.
 */
export function startSpeechRecognition(options?: {
	lang?: string;
	onPartial?: (text: string) => void;
	timeoutMs?: number;
}): SpeechRecognitionHandle {
	const lang = options?.lang?.trim() || "en-US";
	const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	let stopped = false;
	let cleanup: () => void = () => {};

	const promise = (async (): Promise<string> => {
		try {
			await stopSpeaking();
		} catch (error) {
			console.warn("Không dừng được TTS trước khi bật micro:", error);
		}
		if (stopped) {
			throw new Error("Đã hủy thu âm.");
		}

		if (isNativeSpeechAvailable()) {
			let listener: PluginListenerHandle | null = null;
			let timer: ReturnType<typeof setTimeout> | null = null;

			const finishNative = () => {
				if (timer !== null) {
					clearTimeout(timer);
					timer = null;
				}
				if (listener) {
					void listener.remove();
					listener = null;
				}
			};

			cleanup = () => {
				finishNative();
				void NativeSpeechRecognizer.stopListening().catch(() => {});
			};

			if (options?.onPartial) {
				const onPartial = options.onPartial;
				listener = await NativeSpeechRecognizer.addListener("partialResult", (data) => {
					if (!stopped && data.text) {
						onPartial(data.text);
					}
				});
			}

			try {
				const nativeTask = NativeSpeechRecognizer.startListening({ lang });
				const timeoutTask = new Promise<never>((_, reject) => {
					timer = setTimeout(() => {
						void NativeSpeechRecognizer.stopListening().catch(() => {});
						reject(new Error("Hết thời gian chờ giọng nói, hãy thử lại."));
					}, timeoutMs);
				});
				const res = await Promise.race([nativeTask, timeoutTask]);
				return res.text.trim();
			} finally {
				finishNative();
			}
		}

		const SpeechCtor = getWebSpeechCtor();
		if (!SpeechCtor) {
			throw new Error("Trình duyệt này chưa hỗ trợ nhận diện giọng nói.");
		}

		return await new Promise<string>((resolve, reject) => {
			const recognition = new SpeechCtor();
			recognition.lang = lang;
			recognition.interimResults = true;
			recognition.maxAlternatives = 3;
			recognition.continuous = false;

			let settled = false;
			let latestTranscript = "";
			let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
				if (!settled) {
					try {
						recognition.stop();
					} catch {
						// Bỏ qua nếu đã dừng
					}
					if (!latestTranscript.trim()) {
						done(() => reject(new Error("Hết thời gian chờ giọng nói, hãy thử lại.")));
					}
				}
			}, timeoutMs);

			const done = (action: () => void) => {
				if (settled) {
					return;
				}
				settled = true;
				if (timer !== null) {
					clearTimeout(timer);
					timer = null;
				}
				action();
			};

			cleanup = () => {
				if (!settled) {
					try {
						recognition.abort();
					} catch {
						// Bỏ qua khi đã đóng
					}
					done(() => reject(new Error("Đã dừng thu âm.")));
				}
			};

			recognition.onresult = (event) => {
				let combined = "";
				let hasFinal = false;
				for (let idx = 0; idx < event.results.length; idx += 1) {
					const item = event.results[idx];
					const alt = item?.[0]?.transcript ?? "";
					combined += `${alt} `;
					if (item?.isFinal) {
						hasFinal = true;
					}
				}
				const trimmed = combined.trim();
				if (trimmed) {
					latestTranscript = trimmed;
					options?.onPartial?.(trimmed);
				}
				if (hasFinal && trimmed) {
					done(() => resolve(trimmed));
				}
			};

			recognition.onerror = (event) => {
				if (event.error === "aborted" && stopped) {
					done(() => reject(new Error("Đã dừng thu âm.")));
					return;
				}
				done(() => reject(new Error(mapWebSpeechError(event.error))));
			};

			recognition.onend = () => {
				if (latestTranscript.trim()) {
					done(() => resolve(latestTranscript.trim()));
				} else {
					done(() => reject(new Error("Chưa nghe rõ, hãy thử nói lại.")));
				}
			};

			try {
				recognition.start();
			} catch (err) {
				done(() =>
					reject(err instanceof Error ? err : new Error("Không khởi động được micro lúc này.")),
				);
			}
		});
	})();

	return {
		promise,
		stop: () => {
			stopped = true;
			cleanup();
		},
	};
}

export interface SpokenWordCheck {
	word: string;
	matched: boolean;
}

export interface SpeechMatchResult {
	score: number;
	passed: boolean;
	words: SpokenWordCheck[];
}

function stripRichTags(raw: string): string {
	return raw.replace(/<[^>]+>/g, " ");
}

function tokenizeComparableWords(raw: string): Array<{ display: string; norm: string }> {
	const plain = stripRichTags(raw);
	const parts = plain.match(/[A-Za-z0-9'’]+/g) ?? [];
	const items: Array<{ display: string; norm: string }> = [];
	for (const part of parts) {
		const norm = part.replaceAll("’", "'").replaceAll("'", "").toLowerCase();
		if (norm) {
			items.push({ display: part, norm });
		}
	}
	return items;
}

function isOneEditAway(a: string, b: string): boolean {
	if (a === b) {
		return true;
	}
	if (Math.abs(a.length - b.length) > 1) {
		return false;
	}
	if (a.length < 4 || b.length < 4) {
		return false;
	}
	let i = 0;
	let j = 0;
	let edits = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			i += 1;
			j += 1;
			continue;
		}
		edits += 1;
		if (edits > 1) {
			return false;
		}
		if (a.length > b.length) {
			i += 1;
		} else if (b.length > a.length) {
			j += 1;
		} else {
			i += 1;
			j += 1;
		}
	}
	if (i < a.length || j < b.length) {
		edits += 1;
	}
	return edits <= 1;
}

/**
 * Chấm độ khớp câu nói của người học so với câu mẫu (bỏ thẻ RichText, dấu câu, hoa thường;
 * dùng LCS và cho phép sai 1 ký tự với từ từ 4 ký tự trở lên).
 */
export function evaluateSpokenSentence(
	expected: string,
	spoken: string,
	passThreshold = 70,
): SpeechMatchResult {
	const targetWords = tokenizeComparableWords(expected);
	const spokenWords = tokenizeComparableWords(spoken);

	if (targetWords.length === 0) {
		return { score: 100, passed: true, words: [] };
	}
	if (spokenWords.length === 0) {
		return {
			score: 0,
			passed: false,
			words: targetWords.map((item) => ({ word: item.display, matched: false })),
		};
	}

	const m = targetWords.length;
	const n = spokenWords.length;
	const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

	for (let i = 1; i <= m; i += 1) {
		for (let j = 1; j <= n; j += 1) {
			const targetItem = targetWords[i - 1];
			const spokenItem = spokenWords[j - 1];
			const row = dp[i];
			const prevRow = dp[i - 1];
			if (!row || !prevRow) continue;
			if (targetItem && spokenItem && isOneEditAway(targetItem.norm, spokenItem.norm)) {
				row[j] = (prevRow[j - 1] ?? 0) + 1;
			} else {
				row[j] = Math.max(prevRow[j] ?? 0, row[j - 1] ?? 0);
			}
		}
	}

	const matchedFlags = Array<boolean>(m).fill(false);
	let i = m;
	let j = n;
	while (i > 0 && j > 0) {
		const targetItem = targetWords[i - 1];
		const spokenItem = spokenWords[j - 1];
		const diag = dp[i - 1]?.[j - 1] ?? 0;
		const curr = dp[i]?.[j] ?? 0;
		if (
			targetItem &&
			spokenItem &&
			isOneEditAway(targetItem.norm, spokenItem.norm) &&
			curr === diag + 1
		) {
			matchedFlags[i - 1] = true;
			i -= 1;
			j -= 1;
		} else if ((dp[i - 1]?.[j] ?? 0) >= (dp[i]?.[j - 1] ?? 0)) {
			i -= 1;
		} else {
			j -= 1;
		}
	}

	const matchedCount = matchedFlags.filter(Boolean).length;
	const score = Math.round((matchedCount / m) * 100);
	return {
		score,
		passed: score >= passThreshold,
		words: targetWords.map((item, idx) => ({
			word: item.display,
			matched: matchedFlags[idx] ?? false,
		})),
	};
}
