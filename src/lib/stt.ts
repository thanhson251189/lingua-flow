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
			let rejectCancel: ((reason: Error) => void) | null = null;
			const cancelTask = new Promise<never>((_, reject) => {
				rejectCancel = reject;
			});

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
				rejectCancel?.(new Error("Đã hủy thu âm."));
			};

			if (options?.onPartial) {
				const onPartial = options.onPartial;
				listener = await NativeSpeechRecognizer.addListener("partialResult", (data) => {
					if (!stopped && data.text) {
						onPartial(data.text);
					}
				});
			}

			if (stopped) {
				finishNative();
				throw new Error("Đã hủy thu âm.");
			}

			try {
				const nativeTask = NativeSpeechRecognizer.startListening({ lang });
				const timeoutTask = new Promise<never>((_, reject) => {
					timer = setTimeout(() => {
						void NativeSpeechRecognizer.stopListening().catch(() => {});
						reject(new Error("Hết thời gian chờ giọng nói, hãy thử lại."));
					}, timeoutMs);
				});
				const res = await Promise.race([nativeTask, timeoutTask, cancelTask]);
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
			let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
			let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
				if (!settled) {
					try {
						recognition.stop();
					} catch {
						// Bỏ qua nếu đã dừng
					}
					const transcript = latestTranscript.trim();
					if (!transcript) {
						done(() => reject(new Error("Hết thời gian chờ giọng nói, hãy thử lại.")));
					} else {
						// Một số bản WebView không bắn onend sau stop(): chốt interim transcript sau 1.5s.
						fallbackTimer = setTimeout(() => {
							done(() => resolve(transcript));
						}, 1500);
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
				if (fallbackTimer !== null) {
					clearTimeout(fallbackTimer);
					fallbackTimer = null;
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

export type SpeechPaceLabel = "chậm" | "vừa" | "nhanh";

export interface SpeechMatchResult {
	score: number;
	passed: boolean;
	words: SpokenWordCheck[];
	/** Tỉ lệ từ mẫu khớp được (cho phép sai 1 ký tự với từ dài) — trùng với score. */
	completeness: number;
	/** Độ chuẩn từ: khớp đúng hoàn toàn = 1, gần đúng (1 ký tự) = 0,7. Không phải điểm âm vị. */
	pronunciation: number;
	/** Tỉ lệ từ khớp trên tổng số từ đã nói (giảm khi nói thừa/lặp). */
	fluency: number;
	/** Tốc độ nói so với nhịp tự nhiên ~150 từ/phút; null nếu không đo được thời lượng. */
	paceRatio: number | null;
	wordsPerMinute: number | null;
	paceLabel: SpeechPaceLabel | null;
	/** Điểm tổng cho báo cáo shadowing (0–100), ước lượng theo từ nhận dạng được. */
	overall: number;
	weakWords: string[];
	extraWords: string[];
}

export interface SpeechEvaluationOptions {
	/** Thời gian từ lúc bắt đầu thu tới khi có kết quả nhận dạng (ms). */
	durationMs?: number;
}

const NATURAL_WPM = 150;
const PACE_GOOD_MIN = 0.75;
const PACE_GOOD_MAX = 1.35;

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
 * Chấm câu nói theo báo cáo shadowing: bỏ thẻ RichText, dấu câu, hoa thường;
 * LCS cho phép sai 1 ký tự với từ từ 4 ký tự. Trả thêm completeness (đủ từ),
 * pronunciation (chuẩn từ), fluency (nói thừa/lặp), pace (tốc độ) và weakWords.
 * Đây là ước lượng theo từ nhận dạng được — không phải điểm âm vị.
 */
export function evaluateSpokenSentence(
	expected: string,
	spoken: string,
	passThreshold = 70,
	options?: SpeechEvaluationOptions,
): SpeechMatchResult {
	const targetWords = tokenizeComparableWords(expected);
	const spokenWords = tokenizeComparableWords(spoken);

	if (targetWords.length === 0) {
		return {
			score: 100,
			passed: true,
			words: [],
			completeness: 100,
			pronunciation: 100,
			fluency: 100,
			paceRatio: null,
			wordsPerMinute: null,
			paceLabel: null,
			overall: 100,
			weakWords: [],
			extraWords: [],
		};
	}
	if (spokenWords.length === 0) {
		return {
			score: 0,
			passed: false,
			words: targetWords.map((item) => ({ word: item.display, matched: false })),
			completeness: 0,
			pronunciation: 0,
			fluency: 0,
			paceRatio: null,
			wordsPerMinute: null,
			paceLabel: null,
			overall: 0,
			weakWords: targetWords.map((item) => item.display),
			extraWords: [],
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
	const spokenMatchedFlags = Array<boolean>(n).fill(false);
	let exactCount = 0;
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
			spokenMatchedFlags[j - 1] = true;
			if (targetItem.norm === spokenItem.norm) exactCount += 1;
			i -= 1;
			j -= 1;
		} else if ((dp[i - 1]?.[j] ?? 0) >= (dp[i]?.[j - 1] ?? 0)) {
			i -= 1;
		} else {
			j -= 1;
		}
	}

	const matchedCount = matchedFlags.filter(Boolean).length;
	const spokenMatchedCount = spokenMatchedFlags.filter(Boolean).length;
	const extraCount = n - spokenMatchedCount;
	const score = Math.round((matchedCount / m) * 100);
	const nearMatchedCount = matchedCount - exactCount;
	const pronunciation = Math.round(((exactCount + nearMatchedCount * 0.7) / m) * 100);
	const fluency =
		matchedCount + extraCount > 0
			? Math.round((matchedCount / (matchedCount + extraCount)) * 100)
			: 0;

	let paceRatio: number | null = null;
	let wordsPerMinute: number | null = null;
	let paceLabel: SpeechPaceLabel | null = null;
	let paceScore: number | null = null;
	if (options?.durationMs && options.durationMs > 0) {
		const minutes = options.durationMs / 60_000;
		wordsPerMinute = Math.round(spokenWords.length / minutes);
		paceRatio = Number((wordsPerMinute / NATURAL_WPM).toFixed(2));
		paceLabel = paceRatio < PACE_GOOD_MIN ? "chậm" : paceRatio > PACE_GOOD_MAX ? "nhanh" : "vừa";
		paceScore =
			paceLabel === "vừa" ? 100 : Math.max(0, Math.round(100 - Math.abs(paceRatio - 1) * 100));
	}

	const weighted =
		0.4 * pronunciation +
		0.25 * score +
		0.2 * fluency +
		(paceScore !== null ? 0.15 * paceScore : 0);
	const overall = Math.round(weighted / (paceScore !== null ? 1 : 0.85));

	return {
		score,
		passed: score >= passThreshold,
		words: targetWords.map((item, idx) => ({
			word: item.display,
			matched: matchedFlags[idx] ?? false,
		})),
		completeness: score,
		pronunciation,
		fluency,
		paceRatio,
		wordsPerMinute,
		paceLabel,
		overall,
		weakWords: targetWords.filter((_, idx) => !matchedFlags[idx]).map((item) => item.display),
		extraWords: spokenWords
			.filter((_, idx) => !spokenMatchedFlags[idx])
			.map((item) => item.display),
	};
}
