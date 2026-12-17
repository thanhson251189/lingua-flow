import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";
import { lemmatizeCandidates } from "./lemma";
import { normalizeWord } from "./text";

/** Bản dịch/nghĩa chi tiết của một từ lấy từ từ điển EWA (đã xuất sẵn theo chữ cái). */
interface DictionaryExample {
	text: string;
	translation: string | null;
}

interface DictionaryMeaning {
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
let audioPlaySeq = 0;

/** Trả null nếu ký tự đầu không thuộc a–z (bộ từ điển chỉ có 26 gói a..z, tránh 404 lặp). */
function chunkFor(raw: string): string | null {
	const first = normalizeWord(raw)[0] ?? "";
	return /^[a-z]$/.test(first) ? first : null;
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
			// Truyền timeoutMs riêng cho từng nguồn thay vì dùng chung 1 AbortSignal,
			// tránh web treo 8s làm hủy luôn file offline đóng gói trong APK.
			const file = await fetchCatalogFile(`dictionary/${letter}.json.gz`, {
				timeoutMs: DICTIONARY_TIMEOUT_MS,
			});
			if (!file) {
				return null;
			}
			const parsed = parseChunk(await readMaybeGzipText(file.response));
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

type DictionaryLookupOutcome =
	| { status: "found"; entry: DictionaryEntry }
	| { status: "not_found" }
	| { status: "network_error" };

/** Tra đúng một khoá (đã chuẩn hoá) trong gói chữ cái tương ứng. */
async function lookupExactWord(normalized: string): Promise<DictionaryLookupOutcome> {
	const letter = chunkFor(normalized);
	if (!letter) {
		return { status: "not_found" };
	}
	const chunk = await loadChunk(letter);
	if (!chunk) {
		return { status: "network_error" };
	}
	// Dùng Object.hasOwn để từ như "constructor" không lấy nhầm thuộc tính của Object.prototype.
	if (!Object.hasOwn(chunk, normalized)) {
		return { status: "not_found" };
	}
	const found = chunk[normalized];
	if (!found || typeof found !== "object" || typeof found.word !== "string") {
		return { status: "not_found" };
	}
	return {
		status: "found",
		entry: {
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
		},
	};
}

/**
 * Tra từ kèm trạng thái rõ ràng để UI phân biệt giữa "không có trong từ điển" và "mất mạng".
 * Thử exact match trước (nhanh, đúng nghĩa gốc), rồi mới tới các lemma ứng viên:
 * went → go, studies → study, running → run, better → good...
 */
export async function lookupDictionaryWordDetailed(raw: string): Promise<DictionaryLookupOutcome> {
	const normalized = normalizeWord(raw);
	if (!normalized) {
		return { status: "not_found" };
	}
	const exact = await lookupExactWord(normalized);
	if (exact.status !== "not_found") {
		return exact;
	}

	let networkError = false;
	for (const candidate of lemmatizeCandidates(normalized)) {
		const outcome = await lookupExactWord(candidate);
		if (outcome.status === "found") {
			return outcome;
		}
		if (outcome.status === "network_error") {
			networkError = true;
		}
	}
	return networkError ? { status: "network_error" } : { status: "not_found" };
}

/**
 * Tra chi tiết một từ trong từ điển EWA đã xuất sẵn (nghĩa, định nghĩa, phiên âm,
 * file phát âm chuẩn, ảnh minh hoạ, ví dụ kèm bản dịch). Chỉ tải đúng gói chữ cái
 * của từ đó, có cache trong bộ nhớ nên tra nhiều lần không phải tải lại.
 */
export async function lookupDictionaryWord(raw: string): Promise<DictionaryEntry | null> {
	const outcome = await lookupDictionaryWordDetailed(raw);
	return outcome.status === "found" ? outcome.entry : null;
}

/** Phát file phát âm sẵn của EWA. Trả false nếu lỗi để UI chuyển sang TTS dự phòng. */
export async function playDictionaryAudio(url: string): Promise<boolean> {
	const seq = ++audioPlaySeq;
	try {
		if (!audioElement) {
			audioElement = new Audio();
		}
		audioElement.pause();
		audioElement.src = url;
		await audioElement.play();
		return true;
	} catch (error) {
		// Bấm nhanh 2 lần: lượt phát cũ bị hủy bởi lượt mới — không coi là lỗi để tránh bật thêm TTS.
		if (seq !== audioPlaySeq || (error instanceof DOMException && error.name === "AbortError")) {
			return true;
		}
		return false;
	}
}
