import { normalizeWord } from "./text";

/** Bản dịch/nghĩa chi tiết của một từ lấy từ từ điển EWA (đã xuất sẵn theo chữ cái). */
export interface DictionaryExample {
	text: string;
	translation: string | null;
}

export interface DictionaryMeaning {
	pos: string | null;
	definition: string | null;
	cefr: string | null;
	translations: string[];
	examples: DictionaryExample[];
	images: string[];
}

export interface DictionaryEntry {
	word: string;
	ipa: string;
	audioUrl: string | null;
	meanings: DictionaryMeaning[];
}

interface RawDictionaryEntry {
	word: string;
	ipa?: string;
	audioUrl?: string | null;
	meanings?: Array<{
		pos?: string | null;
		definition?: string | null;
		cefr?: string | null;
		translations?: string[];
		examples?: Array<{ text: string; translation?: string | null }>;
		images?: string[];
	}>;
}

const chunks = new Map<string, Promise<Record<string, RawDictionaryEntry> | null>>();
let audioElement: HTMLAudioElement | null = null;

async function readJsonPayload(response: Response): Promise<Record<string, RawDictionaryEntry>> {
	const buffer = await response.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
	if (!isGzip) {
		return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, RawDictionaryEntry>;
	}
	if (typeof DecompressionStream === "undefined") {
		throw new Error("Trình duyệt/WebView chưa hỗ trợ giải nén gzip.");
	}
	const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
	return JSON.parse(await new Response(stream).text()) as Record<string, RawDictionaryEntry>;
}

function chunkFor(raw: string): string {
	const first = normalizeWord(raw)[0] ?? "";
	return /^[a-z]$/.test(first) ? first : "other";
}

function loadChunk(letter: string): Promise<Record<string, RawDictionaryEntry> | null> {
	const cached = chunks.get(letter);
	if (cached) {
		return cached;
	}
	const promise = fetch(`${import.meta.env.BASE_URL}catalog/appewa/dictionary/${letter}.json.gz`)
		.then((response) => {
			if (!response.ok) {
				return null;
			}
			return readJsonPayload(response);
		})
		.catch((error: unknown) => {
			console.warn("Không tải được gói từ điển EWA:", error);
			return null;
		});
	chunks.set(letter, promise);
	return promise;
}

/**
 * Tra chi tiết một từ trong từ điển EWA đã xuất sẵn (nghĩa, định nghĩa, phiên âm,
 * file phát âm chuẩn, ảnh minh hoạ, ví dụ kèm bản dịch). Chỉ tải đúng gói chữ cái
 * của từ đó, có cache trong bộ nhớ nên tra nhiều lần không phải tải lại.
 */
export async function lookupDictionaryWord(raw: string): Promise<DictionaryEntry | null> {
	const normalized = normalizeWord(raw);
	if (!normalized) {
		return null;
	}
	const chunk = await loadChunk(chunkFor(normalized));
	const found = chunk?.[normalized];
	if (!found) {
		return null;
	}
	return {
		word: found.word,
		ipa: found.ipa ?? "",
		audioUrl: found.audioUrl ?? null,
		meanings: (found.meanings ?? []).map((meaning) => ({
			pos: meaning.pos ?? null,
			definition: meaning.definition ?? null,
			cefr: meaning.cefr ?? null,
			translations: meaning.translations ?? [],
			examples: (meaning.examples ?? []).map((example) => ({
				text: example.text,
				translation: example.translation ?? null,
			})),
			images: meaning.images ?? [],
		})),
	};
}

/** Phát file phát âm sẵn của EWA; lỗi mạng thì im lặng để UI tự chuyển sang TTS. */
export function playDictionaryAudio(url: string): void {
	try {
		if (!audioElement) {
			audioElement = new Audio();
		}
		audioElement.pause();
		audioElement.src = url;
		void audioElement.play().catch(() => {});
	} catch {
		// Bỏ qua: nơi gọi có thể dùng TTS dự phòng.
	}
}
