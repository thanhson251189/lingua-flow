import { fetchWithTimeout, readMaybeGzipText } from "./http";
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

/** Giữ tối đa vài gói chữ cái đã tải để không phình RAM trên máy yếu. */
const MAX_CACHED_CHUNKS = 6;
/** Timeout riêng cho gói từ điển: chậm quá thì thôi để còn gọi AI/nguồn khác. */
const DICTIONARY_TIMEOUT_MS = 8_000;

const chunks = new Map<string, Record<string, RawDictionaryEntry>>();
const pendingChunks = new Map<string, Promise<Record<string, RawDictionaryEntry> | null>>();
let audioElement: HTMLAudioElement | null = null;

function chunkFor(raw: string): string {
	const first = normalizeWord(raw)[0] ?? "";
	return /^[a-z]$/.test(first) ? first : "other";
}

function parseChunk(text: string): Record<string, RawDictionaryEntry> {
	const parsed: unknown = JSON.parse(text);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("Gói từ điển sai định dạng");
	}
	return parsed as Record<string, RawDictionaryEntry>;
}

function trimChunkCache(): void {
	while (chunks.size > MAX_CACHED_CHUNKS) {
		const oldest = chunks.keys().next().value;
		if (oldest === undefined) return;
		chunks.delete(oldest);
	}
}

async function loadChunk(letter: string): Promise<Record<string, RawDictionaryEntry> | null> {
	const cached = chunks.get(letter);
	if (cached) {
		return cached;
	}
	const pending = pendingChunks.get(letter);
	if (pending) {
		return pending;
	}

	const promise = (async () => {
		try {
			const signal =
				typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
					? AbortSignal.timeout(DICTIONARY_TIMEOUT_MS)
					: undefined;
			const response = await fetchWithTimeout(
				`${import.meta.env.BASE_URL}catalog/appewa/dictionary/${letter}.json.gz`,
				signal ? { signal } : undefined,
			);
			if (!response.ok) {
				return null;
			}
			const parsed = parseChunk(await readMaybeGzipText(response));
			chunks.set(letter, parsed);
			trimChunkCache();
			return parsed;
		} catch (error) {
			// Không cache lỗi: lần chạm từ sau sẽ thử tải lại.
			console.warn("Không tải được gói từ điển EWA:", error);
			return null;
		} finally {
			pendingChunks.delete(letter);
		}
	})();
	pendingChunks.set(letter, promise);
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

/** Phát file phát âm sẵn của EWA. Trả false nếu lỗi để UI chuyển sang TTS dự phòng. */
export async function playDictionaryAudio(url: string): Promise<boolean> {
	try {
		if (!audioElement) {
			audioElement = new Audio();
		}
		audioElement.pause();
		audioElement.src = url;
		await audioElement.play();
		return true;
	} catch {
		return false;
	}
}
