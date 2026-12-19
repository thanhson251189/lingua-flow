import { BUILTIN_DICTIONARY } from "../data/builtinDictionary";
import type {
	Book,
	CefrLevel,
	CoverAccent,
	PhraseBreakdown,
	Sentence,
	SentenceExplanation,
	WordLookupResult,
} from "../types/models";
import { mergeSentenceTranslations, saveLocalChapterTranslation } from "./catalog";
import { isCloudId } from "./cloudSync";
import { GEMINI_MODELS } from "./geminiModels";
import { fetchWithTimeout } from "./http";
import { lemmatizeCandidates } from "./lemma";
import {
	getCachedSentenceExplanation,
	getCachedWordLookup,
	setCachedSentenceExplanation,
	setCachedWordLookup,
	TRANSLATE_BATCH_RANGE,
} from "./storage";
import { supabase } from "./supabase";
import { normalizeWord, splitRawTextToSentences } from "./text";
import type { TutorFocusWord } from "./tutorEvidence";

const GEMINI_TIMEOUT_MS = 45_000;
/** Giới hạn chờ Edge Function (ms): máy chủ im lặng thì ngắt để rơi về phương án dự phòng. */
const EDGE_LOOKUP_TIMEOUT_MS = 20_000;
const EDGE_STORY_TIMEOUT_MS = 45_000;
const EDGE_CHAPTER_TIMEOUT_MS = 60_000;

/** Trả true khi người dùng đã đăng nhập Supabase để tránh Guest gọi Edge Function chỉ để nhận 401. */
async function canInvokeEdgeFunction(): Promise<boolean> {
	if (!supabase) {
		return false;
	}
	try {
		const { data } = await supabase.auth.getSession();
		return Boolean(data.session);
	} catch {
		return false;
	}
}

/** Rút thông điệp lỗi tiếng Việt thực từ lỗi Edge Function (thay vì luôn đổ lỗi cho API key). */
async function extractEdgeError(error: unknown): Promise<string> {
	if (error && typeof error === "object" && "context" in error) {
		const context = (error as { context?: unknown }).context;
		if (context instanceof Response) {
			try {
				const body = (await context.clone().json()) as { error?: unknown };
				if (typeof body.error === "string" && body.error.trim()) {
					return body.error.trim();
				}
			} catch {
				// Body không phải JSON, rơi về message mặc định
			}
		}
	}
	return error instanceof Error && error.message ? error.message : "Máy chủ AI đang gặp lỗi.";
}

interface LookupOptions {
	word: string;
	contextSentence: string;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
}

interface GeneratedStoryPayload {
	title: string;
	description: string;
	chapterTitle: string;
	sentences: Array<{ original: string; translation: string }>;
}

interface CreateStoryOptions {
	mode: "topic" | "import" | "review";
	topic?: string;
	rawText?: string;
	/** Từ mục tiêu (đang đến hạn) cho chế độ truyện ôn từ. */
	focusWords?: readonly string[];
	level: CefrLevel;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
}

const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];

function friendlyGeminiError(status: number, detail: string): string {
	if (
		status === 401 ||
		status === 403 ||
		/api[\s_-]?key|invalid key|permission|unauth/i.test(detail)
	) {
		return "Gemini API Key chưa đúng hoặc không còn hiệu lực. Hãy kiểm tra lại trong Cài đặt.";
	}
	if (status === 400) {
		return "Yêu cầu gửi AI không hợp lệ hoặc văn bản quá dài. Hãy giảm số câu mỗi đợt dịch trong Cài đặt rồi thử lại.";
	}
	if (status === 429 || /quota|rate limit|resource exhausted/i.test(detail)) {
		return "Gemini API đang tạm hết lượt miễn phí. Hãy thử lại sau vài phút.";
	}
	if (status >= 500) {
		return "Dịch vụ AI đang tạm bận. Hãy thử lại sau ít phút.";
	}
	return "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.";
}

function isModelUnavailableError(status: number, detail: string): boolean {
	if (status === 404) {
		return true;
	}
	return /model.*not found|not found for api version|deprecated|retired|no longer available/i.test(
		detail,
	);
}

function supportsTemperature(model: string): boolean {
	return /^gemini-(?:1\.5|2\.)/i.test(model);
}

let lastWorkingModel: string | null = null;

function orderedModels(): readonly string[] {
	if (!lastWorkingModel || !GEMINI_MODELS.includes(lastWorkingModel)) {
		return GEMINI_MODELS;
	}
	return [lastWorkingModel, ...GEMINI_MODELS.filter((m) => m !== lastWorkingModel)];
}

export function resetWorkingModelCacheForTests(): void {
	lastWorkingModel = null;
}

/**
 * Rút object JSON từ câu trả lời model: chấp nhận JSON thuần, fenced ```json,
 * hoặc JSON lẫn trong văn bản. Trả null nếu không có object hợp lệ.
 */
export function parseJsonObjectLoose(raw: string): Record<string, unknown> | null {
	const text = raw.trim();
	if (!text) return null;
	const candidates = [text];
	const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
	if (fence?.[1]) candidates.unshift(fence[1].trim());
	const first = text.indexOf("{");
	const last = text.lastIndexOf("}");
	if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
	for (const candidate of candidates) {
		try {
			const parsed: unknown = JSON.parse(candidate);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				return parsed as Record<string, unknown>;
			}
		} catch {
			// thử ứng viên kế tiếp
		}
	}
	return null;
}

/** Chuỗi an toàn từ JSON model: đúng kiểu string, cắt khoảng trắng và giới hạn độ dài. */
export function asTrimmedText(value: unknown, maxLength = 600): string {
	return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

async function callGeminiJson<T>(apiKey: string, prompt: string, temperature: number): Promise<T> {
	let lastError = "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.";

	for (const model of orderedModels()) {
		let response: Response;
		try {
			const generationConfig: Record<string, unknown> = {
				responseMimeType: "application/json",
			};
			if (supportsTemperature(model)) {
				generationConfig.temperature = temperature;
			}
			response = await fetchWithTimeout(
				`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"x-goog-api-key": apiKey,
					},
					body: JSON.stringify({
						contents: [{ parts: [{ text: prompt }] }],
						generationConfig,
					}),
				},
				GEMINI_TIMEOUT_MS,
			);
		} catch (error) {
			const isTimeout =
				error instanceof DOMException &&
				(error.name === "TimeoutError" || error.name === "AbortError");
			throw new Error(
				isTimeout
					? "Dịch vụ AI phản hồi quá chậm (quá 45 giây). Hãy giảm số câu mỗi đợt dịch trong Cài đặt rồi thử lại."
					: "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.",
			);
		}

		if (response.ok) {
			try {
				const payload = (await response.json()) as {
					candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
				};
				const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
				if (!raw) {
					lastError = "AI không trả về nội dung. Hãy thử lại.";
					continue;
				}
				const parsed = parseJsonObjectLoose(raw);
				if (!parsed) {
					lastError = "AI trả về dữ liệu không đúng định dạng. Hãy thử lại.";
					continue;
				}
				lastWorkingModel = model;
				return parsed as T;
			} catch {
				lastError = "AI trả về dữ liệu không đúng định dạng. Hãy thử lại.";
				continue;
			}
		}

		let detail = "";
		try {
			const errJson = (await response.json()) as { error?: { message?: string } };
			detail = errJson.error?.message ?? "";
		} catch {
			// Bỏ qua nếu body lỗi không phải JSON
		}

		lastError = friendlyGeminiError(response.status, detail);
		if (!isModelUnavailableError(response.status, detail)) {
			throw new Error(lastError);
		}
	}

	throw new Error(lastError);
}

/** Kiểm tra nhanh Gemini API Key có hoạt động không (dùng cho nút Kiểm tra trong Cài đặt). */
export async function verifyGeminiApiKey(
	apiKey: string,
): Promise<{ ok: boolean; message: string }> {
	const trimmed = apiKey.trim();
	if (!trimmed) {
		return { ok: false, message: "Hãy nhập Gemini API Key trước khi kiểm tra." };
	}
	try {
		await callGeminiJson<{ ok?: boolean }>(trimmed, 'Chỉ trả về JSON hợp lệ: {"ok": true}', 0);
		return { ok: true, message: "Khóa hợp lệ — bạn đã có thể dùng đầy đủ tính năng AI." };
	} catch (error) {
		return {
			ok: false,
			message: error instanceof Error ? error.message : "Không kiểm tra được khóa lúc này.",
		};
	}
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error ? error.message : fallback;
}

/**
 * Tra nghĩa từ theo ngữ cảnh câu với chuỗi ưu tiên:
 * Cache cục bộ -> Supabase Edge Function -> Gemini API cá nhân -> Từ điển offline -> Thông báo fallback.
 * Lỗi AI không được chặn người dùng: luôn rơi tiếp xuống từ điển offline nếu có.
 */
export async function lookupWordInContext({
	word,
	contextSentence,
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
}: LookupOptions): Promise<WordLookupResult> {
	const normalized = normalizeWord(word);
	const cacheKey = `${sourceLang}:${targetLang}:${normalized}:${contextSentence.slice(0, 60)}`;
	const useEdge = await canInvokeEdgeFunction();
	const hasAiAvailable = useEdge || Boolean(geminiApiKey?.trim());
	const cached = getCachedWordLookup(cacheKey);
	// Nếu người dùng đã bật AI (đăng nhập hoặc có API key), không dùng lại bản offline cũ trong cache.
	if (cached && (cached.source !== "dictionary" || !hasAiAvailable)) {
		return { ...cached, source: "cache" };
	}

	if (supabase && useEdge) {
		const { data, error } = await supabase.functions.invoke<WordLookupResult>("translate-word", {
			body: { word: normalized, contextSentence, sourceLang, targetLang },
			timeout: EDGE_LOOKUP_TIMEOUT_MS,
		});
		if (!error && data?.translation) {
			setCachedWordLookup(cacheKey, data);
			return data;
		}
		if (error) {
			console.warn(
				"Edge Function translate-word chưa sẵn sàng, chuyển sang phương án dự phòng:",
				error.message,
			);
		}
	}

	if (geminiApiKey?.trim()) {
		const prompt = [
			`Bạn là biên dịch viên và giáo viên ngôn ngữ xuất sắc. Giải nghĩa từ "${word}" từ ${sourceLang} sang ${targetLang} theo đúng sắc thái trong câu sau:`,
			`Câu ngữ cảnh: "${contextSentence}"`,
			`Yêu cầu:`,
			`- translation: nghĩa thuần Việt, tự nhiên, ngắn gọn (1-2 sắc thái sát câu nhất; nếu là cụm động từ/thành ngữ trong câu thì giải thích nghĩa cụm đó).`,
			`- ipa: phiên âm IPA chuẩn.`,
			`- partOfSpeech: từ loại bằng tiếng Việt gọn (vd: danh từ, động từ, tính từ, trạng từ, cụm động từ).`,
			`- example: 1 câu ví dụ ngắn bằng ${sourceLang} kèm nghĩa ${targetLang} tự nhiên trong ngoặc đơn.`,
			`Chỉ trả về JSON hợp lệ gồm đúng 4 khóa: {"translation": string, "ipa": string, "partOfSpeech": string, "example": string}.`,
		].join("\n");

		try {
			const parsed = await callGeminiJson<{
				translation?: string;
				ipa?: string;
				partOfSpeech?: string;
				example?: string;
			}>(geminiApiKey.trim(), prompt, 0.2);

			const translation = asTrimmedText(parsed.translation, 500);
			if (translation) {
				const result: WordLookupResult = {
					word,
					translation,
					ipa: asTrimmedText(parsed.ipa, 120),
					partOfSpeech: asTrimmedText(parsed.partOfSpeech, 120),
					example: asTrimmedText(parsed.example, 500),
					source: "ai",
				};
				setCachedWordLookup(cacheKey, result);
				return result;
			}
		} catch (error) {
			console.warn(
				"Gemini API cá nhân lỗi, chuyển sang từ điển offline:",
				errorMessage(error, "lỗi không xác định"),
			);
		}
	}

	const dictEntry = Object.hasOwn(BUILTIN_DICTIONARY, normalized)
		? BUILTIN_DICTIONARY[normalized]
		: undefined;
	if (dictEntry) {
		const result: WordLookupResult = {
			word,
			...dictEntry,
			source: "dictionary",
		};
		setCachedWordLookup(cacheKey, result);
		return result;
	}

	return {
		word,
		translation: "",
		ipa: "",
		partOfSpeech: "",
		example: "",
		source: "fallback",
	};
}

/**
 * Tạo bài đọc song ngữ mới từ chủ đề (AI) hoặc từ đoạn văn bản người dùng dán vào.
 */
export async function createStoryBook({
	mode,
	topic,
	rawText,
	focusWords,
	level,
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
}: CreateStoryOptions): Promise<Book> {
	let generated: GeneratedStoryPayload | null = null;
	let aiError: string | null = null;
	const reviewWords = [
		...new Set((focusWords ?? []).map((word) => word.trim()).filter(Boolean)),
	].slice(0, 8);

	if (mode === "review" && reviewWords.length === 0) {
		throw new Error("Chưa có từ nào đến hạn để viết truyện ôn từ. Hãy học thêm và quay lại nhé.");
	}

	if (mode !== "review" && supabase && (await canInvokeEdgeFunction())) {
		const { data, error } = await supabase.functions.invoke<GeneratedStoryPayload>(
			"generate-story",
			{
				body: { mode, topic, rawText, level, sourceLang, targetLang },
				timeout: EDGE_STORY_TIMEOUT_MS,
			},
		);
		if (!error && data?.sentences?.length) {
			generated = data;
		} else if (error) {
			aiError = await extractEdgeError(error);
			console.warn(
				"Edge Function generate-story chưa sẵn sàng, chuyển sang phương án dự phòng:",
				aiError,
			);
		}
	}

	if (!generated && geminiApiKey?.trim()) {
		const prompt =
			mode === "review"
				? [
						`Bạn là nhà văn và dịch giả văn học song ngữ giàu kinh nghiệm.`,
						`Viết một truyện ngắn cuốn hút trình độ ${level} bằng ngôn ngữ ${sourceLang} về khung cảnh: "${topic?.trim() || "một ngày bình thường"}".`,
						`Bắt buộc dùng tự nhiên các từ người học đang đến hạn, mỗi từ ít nhất một lần: ${reviewWords.map((word) => JSON.stringify(word)).join(", ")}.`,
						`Độ dài 8-12 câu tự nhiên, giàu hội thoại hoặc chi tiết đời thực phù hợp trình độ ${level}; không liệt kê từ như một danh sách từ vựng.`,
						`Dịch từng câu sang ${targetLang} trôi chảy, nhất quán xưng hô và tương ứng 1-1 với câu gốc.`,
						`Chỉ trả về JSON hợp lệ: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n")
				: mode === "topic"
					? [
							`Bạn là nhà văn và dịch giả văn học song ngữ giàu kinh nghiệm.`,
							`Viết một truyện ngắn cuốn hút trình độ ${level} bằng ngôn ngữ ${sourceLang} về chủ đề: "${topic ?? "Daily conversation"}".`,
							`Độ dài 8-12 câu tự nhiên, giàu hội thoại hoặc chi tiết đời thực phù hợp trình độ ${level}.`,
							`Khi dịch từng câu sang ${targetLang}, hãy đọc hiểu toàn bộ mạch truyện để:`,
							`- Dùng văn phong thuần Việt trôi chảy, giàu cảm xúc như người Việt kể chuyện/giao tiếp thật.`,
							`- Thống nhất đại từ xưng hô xuyên suốt cả bài (anh/cô ấy, tôi/cậu...).`,
							`- Dịch thoát ý, tránh dịch sát từng chữ hay câu bị động cứng nhắc kiểu dịch máy, nhưng vẫn tương ứng 1-1 với câu gốc.`,
							`Chỉ trả về JSON hợp lệ: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
						].join("\n")
					: [
							`Bạn là dịch giả chuyên nghiệp. Đọc toàn bộ đoạn văn bản sau để nắm trọn mạch ý, giọng điệu và xưng hô, sau đó tách thành từng câu hoàn chỉnh và dịch từng câu sang ${targetLang}.`,
							`Yêu cầu bản dịch:`,
							`- Thuần Việt, tự nhiên, mượt mà như báo chí/văn học Việt Nam; tuyệt đối tránh lối dịch sát chữ, khô cứng.`,
							`- Giữ xưng hô và thuật ngữ nhất quán giữa các câu, đồng thời khớp 1-1 với câu gốc để người học đối chiếu song ngữ.`,
							`Văn bản gốc:\n"""${rawText ?? ""}"""`,
							`Chỉ trả về JSON hợp lệ: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
						].join("\n");

		try {
			generated = await callGeminiJson<GeneratedStoryPayload>(
				geminiApiKey.trim(),
				prompt,
				mode === "topic" ? 0.7 : 0.2,
			);
		} catch (error) {
			aiError = errorMessage(error, "Gemini API không phản hồi.");
			if (mode === "topic") {
				throw new Error(aiError);
			}
		}
	}

	if (!generated && mode === "import" && rawText?.trim()) {
		const sentences = splitRawTextToSentences(rawText);
		if (sentences.length === 0) {
			throw new Error("Không tìm thấy câu hợp lệ trong văn bản bạn nhập.");
		}
		generated = {
			title: topic?.trim() || "Bài đọc nhập thủ công",
			description:
				"Bài đọc cá nhân (nhập ngoại tuyến — có thể chạm từ để tra nghĩa và nghe đọc TTS).",
			chapterTitle: "Chapter 1",
			sentences: sentences.map((original) => ({
				original,
				translation: "",
			})),
		};
	}

	const cleanSentences = (generated?.sentences ?? [])
		.filter((item) => item && typeof item.original === "string" && item.original.trim().length > 0)
		.map((item, idx) => ({
			id: `s-${idx + 1}`,
			original: item.original.trim(),
			translation: typeof item.translation === "string" ? item.translation.trim() : "",
		}));

	if (cleanSentences.length === 0) {
		throw new Error(
			aiError
				? `${aiError} Hoặc chuyển sang tab "Dán văn bản" để tự nhập bài đọc không cần AI.`
				: 'Chưa có Gemini API Key. Hãy thêm khóa miễn phí trong Cài đặt để AI tạo truyện, hoặc dùng tab "Dán văn bản".',
		);
	}

	const bookId = `book-${crypto.randomUUID()}`;
	const accent = ACCENTS[Math.floor(Math.random() * ACCENTS.length)] ?? "amber";

	return {
		id: bookId,
		title:
			(typeof generated?.title === "string" && generated.title.trim()) ||
			topic ||
			"Truyện song ngữ mới",
		author: mode === "import" ? "Bài đọc của bạn" : "AI Storyteller",
		description: `${
			(typeof generated?.description === "string" && generated.description.trim()) ||
			"Bài đọc song ngữ tạo riêng cho lộ trình học của bạn."
		}${mode === "review" ? ` · Từ mục tiêu: ${reviewWords.join(", ")}` : ""}`,
		level,
		sourceLang,
		targetLang,
		coverAccent: accent,
		createdAt: new Date().toISOString(),
		chapters: [
			{
				id: `ch-${crypto.randomUUID()}`,
				orderIndex: 0,
				title:
					(typeof generated?.chapterTitle === "string" && generated.chapterTitle.trim()) ||
					"Chapter 1",
				sentences: cleanSentences,
			},
		],
	};
}

interface TranslateChapterOptions {
	bookId: string;
	bookTitle: string;
	chapterId?: string;
	isCatalog?: boolean;
	chapterIndex: number;
	sentences: Sentence[];
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
	/** Số câu tối đa mỗi đợt dịch (20–120, cấu hình trong Cài đặt). */
	batchSize?: number;
	/** Gọi sau mỗi đợt dịch xong để UI cập nhật tiến độ và hiển thị ngay bản dịch đã có. */
	onProgress?: (progress: {
		completedBatches: number;
		totalBatches: number;
		translatedSentences: number;
		totalSentences: number;
		sentences: Sentence[];
	}) => void;
}

export type TutorCorrectionType = "grammar" | "vocabulary" | "spelling" | "naturalness";

export interface TutorCorrection {
	/** Cụm nguyên văn trong câu trả lời của học viên (đã kiểm tra là chuỗi con). */
	original: string;
	correction: string;
	explanation: string;
	type: TutorCorrectionType;
}

export interface TutorUsedWord {
	/** Từ mục tiêu (hiển thị) mà LLM cho rằng người học đã dùng đúng. */
	word: string;
	normalizedWord: string;
	/** Cụm nguyên văn trong câu trả lời, đã được kiểm tra là chuỗi con. */
	quote: string;
	/** false khi từ vừa xuất hiện trong câu hỏi/câu mẫu hoặc người học đang mở gợi ý. */
	independent: boolean;
}

export interface TutorReviewOptions {
	focusWords?: readonly TutorFocusWord[];
	/** Văn bản trợ lý đã nói/gợi ý trong lượt này; dùng để hạ bằng chứng xuống assisted. */
	assistedText?: string;
}

export interface TutorReview {
	score: number;
	feedback: string;
	improved: string;
	/** Tối đa 1 lỗi chính theo hợp đồng; có thể rỗng nếu câu đã ổn. */
	corrections: TutorCorrection[];
	note?: string;
	/** Từ đến hạn người học đã dùng; chỉ có khi có focusWords và LLM trả bằng chứng hợp lệ. */
	usedWords?: TutorUsedWord[];
}

export interface TutorReviewOutcome {
	review: TutorReview | null;
	error?: string;
}

const TUTOR_CORRECTION_TYPES: readonly TutorCorrectionType[] = [
	"grammar",
	"vocabulary",
	"spelling",
	"naturalness",
];

/**
 * Validate phản hồi tutor từ JSON model: clamp điểm, cắt chuỗi dài, chỉ giữ
 * correction thực sự là chuỗi con trong câu trả lời để UI không tô sai chỗ.
 */
export function normalizeTutorReview(
	raw: Record<string, unknown>,
	answer: string,
	options: TutorReviewOptions = {},
): TutorReview | null {
	const feedback = asTrimmedText(raw.feedback, 600);
	if (!feedback) return null;
	const numericScore = Number(raw.score);
	const score = Number.isFinite(numericScore)
		? Math.max(0, Math.min(10, Math.round(numericScore)))
		: 0;
	const improved = asTrimmedText(raw.improved, 500) || answer.trim();
	const corrections: TutorCorrection[] = [];
	if (Array.isArray(raw.corrections)) {
		for (const item of raw.corrections) {
			if (!item || typeof item !== "object" || Array.isArray(item)) continue;
			const rec = item as Record<string, unknown>;
			const original = asTrimmedText(rec.original, 200);
			const correction = asTrimmedText(rec.correction, 200);
			const explanation = asTrimmedText(rec.explanation, 400);
			if (!original || !correction || original === correction) continue;
			if (!answer.toLowerCase().includes(original.toLowerCase())) continue;
			const type = TUTOR_CORRECTION_TYPES.includes(rec.type as TutorCorrectionType)
				? (rec.type as TutorCorrectionType)
				: "grammar";
			corrections.push({ original, correction, explanation, type });
			if (corrections.length >= 3) break;
		}
	}
	const note = asTrimmedText(raw.note, 240);
	const usedWords = normalizeUsedWords(raw.usedWords, answer, options);
	return {
		score,
		feedback,
		improved,
		corrections,
		...(note ? { note } : {}),
		...(usedWords.length > 0 ? { usedWords } : {}),
	};
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Quote phải chứa đúng từ mục tiêu (kể cả biến thể như went→go, studied→study), không khớp chuỗi con. */
function quoteContainsFocusWord(quote: string, rawTarget: string): boolean {
	const target = normalizeWord(rawTarget);
	if (!target) return false;
	const lowered = quote.replaceAll("’", "'").toLowerCase();
	const boundary = new RegExp(`(^|[^a-z0-9])${escapeRegExp(target)}(?=$|[^a-z0-9])`, "i");
	if (boundary.test(lowered)) return true;
	if (target.includes(" ")) return false;
	const tokens = lowered.match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
	return tokens.some(
		(token) =>
			lemmatizeCandidates(token).includes(target) || lemmatizeCandidates(target).includes(token),
	);
}

/** Kiểm tra bằng chứng dùng từ của LLM; không tin quote nếu không có trong câu người học. */
function normalizeUsedWords(
	raw: unknown,
	answer: string,
	options: TutorReviewOptions,
): TutorUsedWord[] {
	if (!Array.isArray(raw) || !options.focusWords || options.focusWords.length === 0) {
		return [];
	}
	const focusByKey = new Map(
		options.focusWords.map((item) => [item.normalizedWord.toLowerCase(), item] as const),
	);
	const answerLower = answer.toLowerCase();
	const assistedLower = (options.assistedText ?? "").toLowerCase();
	const result: TutorUsedWord[] = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const rec = item as Record<string, unknown>;
		const key = asTrimmedText(rec.word, 80).toLowerCase();
		const focus = focusByKey.get(key);
		const quote = asTrimmedText(rec.quote, 240);
		if (!focus || quote.length < 2 || !answerLower.includes(quote.toLowerCase())) continue;
		if (!quoteContainsFocusWord(quote, focus.normalizedWord || focus.word)) continue;
		if (result.some((entry) => entry.normalizedWord === focus.normalizedWord)) continue;
		// Câu hỏi, câu mẫu hoặc gợi ý có từ mục tiêu → người học đang được hỗ trợ, không phải tự nhớ.
		const assisted =
			assistedLower.includes(focus.word.toLowerCase()) ||
			assistedLower.includes(focus.normalizedWord.toLowerCase());
		result.push({
			word: focus.word,
			normalizedWord: focus.normalizedWord,
			quote,
			independent: !assisted,
		});
		if (result.length >= 3) break;
	}
	return result;
}

/**
 * Nhận xét câu trả lời của người học trong hội thoại với gia sư AI.
 * Hợp đồng: CEFR/register giữ đúng trình độ; trả lời trước — sửa tối đa 1 lỗi chính;
 * correction tách khỏi câu trả lời, chỉ giữ nếu "original" xuất hiện đúng trong câu.
 * Trả kèm thông điệp lỗi nếu có API key nhưng gọi AI thất bại để UI báo người dùng
 * thay vì âm thầm chấm offline.
 */
export async function reviewTutorAnswer({
	question,
	answer,
	level = "B1",
	geminiApiKey,
	focusWords,
	assistedText,
}: {
	question: string;
	answer: string;
	level?: string;
	geminiApiKey?: string;
	focusWords?: readonly TutorFocusWord[];
	assistedText?: string;
}): Promise<TutorReviewOutcome> {
	const key = geminiApiKey?.trim();
	if (!key || !answer.trim()) {
		return { review: null };
	}

	const focus = (focusWords ?? []).slice(0, 5);
	const focusLines =
		focus.length > 0
			? [
					"Từ người học đang đến hạn (chỉ gợi ý dùng khi tự nhiên, không đổi chủ đề, không liệt kê đáp án): " +
						focus.map((item) => JSON.stringify(item.word)).join(", ") +
						".",
					"- usedWords: tối đa 3 mục {word, quote}; word phải thuộc danh sách trên; quote là cụm NGUYÊN VĂN có trong câu trả lời của học viên và chứa đúng từ đó. Không bịa; không dùng thì [].",
				]
			: ["- usedWords: [] (không có từ mục tiêu trong lượt này)."];
	const prompt = [
		"Bạn là gia sư tiếng Anh thân thiện cho người Việt.",
		"Trình độ người học: " +
			level +
			". Giữ từ vựng và cấu trúc vừa sức trình độ này; khích lệ, không chê giọng/địa phương.",
		`Câu hỏi của gia sư: ${JSON.stringify(question)}`,
		`Câu trả lời của học viên: ${JSON.stringify(answer)}`,
		...focusLines,
		"Hợp đồng phản hồi (bắt buộc):",
		"- Trả lời điều người học vừa nói trước, không lặp lại nguyên câu hỏi.",
		"- feedback: 1–2 câu tiếng Việt, nêu điều làm tốt và điều cần sửa (nếu có).",
		"- corrections: tối đa 1 lỗi quan trọng nhất; câu đã tự nhiên thì []. Mỗi lỗi gồm original (cụm NGUYÊN VĂN có trong câu trả lời), correction (bản sửa), explanation (tiếng Việt ngắn), type (grammar|vocabulary|spelling|naturalness). Không bịa lỗi không có trong câu.",
		"- improved: một câu tiếng Anh hoàn chỉnh, tự nhiên hơn; nếu đã ổn thì giữ nguyên câu trả lời.",
		"- note: mẹo ngắn tiếng Việt (tuỳ chọn, bỏ nếu không cần).",
		"- score: số 0–10.",
		'Chỉ trả về JSON hợp lệ: {"score": number, "feedback": string, "improved": string, "corrections":[{"original": string, "correction": string, "explanation": string, "type": "grammar"|"vocabulary"|"spelling"|"naturalness"}], "note": string, "usedWords":[{"word": string, "quote": string}]}',
	].join("\n");

	try {
		let parsed = await callGeminiJson<Record<string, unknown>>(key, prompt, 0.4);
		let review = normalizeTutorReview(parsed, answer, { focusWords, assistedText });
		if (!review) {
			// Một lần thử lại với nhắc định dạng rõ hơn; lỗi JSON hoàn toàn đã được callGeminiJson thử model khác.
			parsed = await callGeminiJson<Record<string, unknown>>(
				key,
				prompt +
					"\nLần trước JSON thiếu feedback hoặc sai cấu trúc. Hãy trả lại đúng JSON đã mô tả.",
				0.2,
			);
			review = normalizeTutorReview(parsed, answer, { focusWords, assistedText });
		}
		if (!review) {
			return {
				review: null,
				error: "AI không trả về nhận xét hợp lệ, đang dùng đánh giá cơ bản.",
			};
		}
		return { review };
	} catch (error) {
		const message = errorMessage(error, "Không kết nối được với dịch vụ AI.");
		console.warn("Gemini không nhận xét được câu trả lời, dùng nhận xét offline:", message);
		return { review: null, error: `${message} Đang tạm dùng nhận xét cơ bản.` };
	}
}

/**
 * Phân tích cấu trúc ngữ pháp ngắn gọn và trích xuất cụm động từ/thành ngữ trong một câu bằng Gemini AI.
 * Lưu cache cục bộ theo câu để mở lại không tốn quota.
 */
export async function explainSentenceInContext({
	sentence,
	translation = "",
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
}: {
	sentence: string;
	translation?: string;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
}): Promise<SentenceExplanation> {
	const cleanedSentence = sentence.trim();
	if (!cleanedSentence) {
		throw new Error("Không có nội dung câu để giải thích.");
	}

	const cacheKey = `${sourceLang}:${targetLang}:${cleanedSentence}`;
	const cached = getCachedSentenceExplanation(cacheKey);
	if (cached) {
		return { ...cached, source: "cache" };
	}

	const apiKey = geminiApiKey?.trim() ?? "";
	if (!apiKey) {
		throw new Error(
			"Chưa có Gemini API Key. Hãy thêm khóa miễn phí trong Cài đặt để AI phân tích ngữ pháp và cụm từ.",
		);
	}

	const prompt = [
		`Bạn là giáo viên tiếng Anh cho người Việt. Phân tích ngắn gọn câu tiếng ${sourceLang} sau để giải thích cho người học tiếng ${targetLang}:`,
		`Câu: "${cleanedSentence}"`,
		translation.trim() ? `Bản dịch tham khảo: "${translation.trim()}"` : "",
		`Yêu cầu:`,
		`- "translation": bản dịch tiếng Việt tự nhiên, sát nghĩa ngữ cảnh.`,
		`- "phrases": tối đa 5 cụm từ cố định, cụm động từ (phrasal verb), thành ngữ (idiom) hoặc cấu trúc hay gặp trong câu (nếu có). Mỗi mục gồm "phrase" (tiếng Anh), "meaning" (nghĩa tiếng Việt ngắn gọn), "type" (ví dụ: cụm động từ / thành ngữ / cấu trúc).`,
		`- "grammarPoints": 2–3 gạch đầu dòng ngắn gọn bằng tiếng Việt giải thích thì, mệnh đề hoặc lý do câu có nghĩa như trên.`,
		`Chỉ trả về JSON hợp lệ: {"translation": string, "phrases": [{"phrase": string, "meaning": string, "type": string}], "grammarPoints": string[]}.`,
	]
		.filter(Boolean)
		.join("\n");

	const parsed = await callGeminiJson<{
		translation?: unknown;
		grammarPoints?: unknown;
		phrases?: unknown;
	}>(apiKey, prompt, 0.25);

	const grammarPoints = Array.isArray(parsed.grammarPoints)
		? parsed.grammarPoints
				.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
				.map((item) => item.trim())
				.slice(0, 4)
		: [];

	const phrases: PhraseBreakdown[] = Array.isArray(parsed.phrases)
		? parsed.phrases
				.map((item): PhraseBreakdown | null => {
					if (!item || typeof item !== "object") {
						return null;
					}
					const rec = item as Record<string, unknown>;
					const phrase = typeof rec.phrase === "string" ? rec.phrase.trim() : "";
					const meaning = typeof rec.meaning === "string" ? rec.meaning.trim() : "";
					const type = typeof rec.type === "string" ? rec.type.trim() : "cụm từ";
					if (!phrase || !meaning) {
						return null;
					}
					return { phrase, meaning, type: type || "cụm từ" };
				})
				.filter((item): item is PhraseBreakdown => item !== null)
				.slice(0, 6)
		: [];

	const resolvedTranslation =
		typeof parsed.translation === "string" && parsed.translation.trim()
			? parsed.translation.trim()
			: translation.trim();

	const result: SentenceExplanation = {
		translation: resolvedTranslation,
		grammarPoints,
		phrases,
		source: "ai",
	};
	setCachedSentenceExplanation(cacheKey, result);
	return result;
}

function clampBatchSize(value: number | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return TRANSLATE_BATCH_RANGE.defaultValue;
	}
	return Math.max(
		TRANSLATE_BATCH_RANGE.min,
		Math.min(TRANSLATE_BATCH_RANGE.max, Math.round(value)),
	);
}

async function translateBatchViaGemini(
	apiKey: string,
	bookTitle: string,
	batch: Sentence[],
	sourceLang: string,
	targetLang: string,
): Promise<Sentence[]> {
	const numbered = batch.map((s, idx) => `${idx + 1}. ${s.original}`).join("\n");
	const prompt = [
		`Bạn là dịch giả văn học chuyên nghiệp. Đọc toàn bộ đoạn truyện "${bookTitle}" dưới đây để nắm mạch truyện, giọng điệu và xưng hô, sau đó dịch từng câu từ ${sourceLang} sang ${targetLang}.`,
		`Yêu cầu:`,
		`- Văn phong thuần Việt tự nhiên, mượt mà, giàu cảm xúc; tránh dịch sát chữ khô cứng.`,
		`- Thống nhất đại từ xưng hô xuyên suốt cả đoạn.`,
		`- Giữ ĐÚNG số lượng ${batch.length} câu theo đúng thứ tự đầu vào.`,
		`Danh sách câu gốc:\n${numbered}`,
		`Chỉ trả về JSON hợp lệ: {"translations": string[]} (mảng đúng ${batch.length} phần tử).`,
	].join("\n");

	const parsed = await callGeminiJson<{ translations?: unknown }>(apiKey, prompt, 0.3);
	const rawTranslations = Array.isArray(parsed.translations) ? parsed.translations : [];
	if (rawTranslations.length !== batch.length) {
		throw new Error("Gemini API không trả về đủ bản dịch cho chương này.");
	}

	return batch.map((s, idx) => {
		const item = rawTranslations[idx];
		const text = typeof item === "string" ? item.trim() : "";
		return {
			...s,
			translation: text || s.translation || "",
		};
	});
}

/**
 * Dịch song ngữ trọn vẹn 1 chương theo từng đợt (số câu/đợt cấu hình trong Cài đặt),
 * ưu tiên Supabase Edge Function, fallback sang Gemini API cá nhân.
 * Lưu tiến độ cục bộ sau mỗi đợt để lỡ mất mạng giữa chừng không mất công đã dịch.
 */
export async function translateChapterSentences({
	bookId,
	bookTitle,
	chapterId,
	isCatalog = false,
	chapterIndex,
	sentences,
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
	batchSize,
	onProgress,
}: TranslateChapterOptions): Promise<Sentence[]> {
	if (sentences.length === 0) {
		return [];
	}

	const size = clampBatchSize(batchSize);
	const bookSlug = isCatalog ? bookId : undefined;
	const cloudChapterId = !isCatalog && chapterId && isCloudId(chapterId) ? chapterId : undefined;
	const useEdge = Boolean(
		supabase && (bookSlug || cloudChapterId) && (await canInvokeEdgeFunction()),
	);
	const apiKey = geminiApiKey?.trim() ?? "";

	if (!useEdge && !apiKey) {
		throw new Error(
			"Chưa có Gemini API Key. Hãy thêm khóa miễn phí trong Cài đặt hoặc đăng nhập tài khoản để dịch chương này.",
		);
	}

	// Chỉ dịch các câu chưa có bản dịch (nhưng vẫn giữ nguyên thứ tự gốc khi ghép lại).
	const pendingIndices: number[] = [];
	for (let idx = 0; idx < sentences.length; idx += 1) {
		if (!sentences[idx]?.translation?.trim()) {
			pendingIndices.push(idx);
		}
	}
	if (pendingIndices.length === 0) {
		return sentences;
	}

	const isSingleFullChapter =
		pendingIndices.length === sentences.length && sentences.length <= size;
	const batches: number[][] = [];
	for (let start = 0; start < pendingIndices.length; start += size) {
		batches.push(pendingIndices.slice(start, start + size));
	}

	const working: Sentence[] = sentences.map((sentence) => ({ ...sentence }));

	for (let batchIdx = 0; batchIdx < batches.length; batchIdx += 1) {
		const indexGroup = batches[batchIdx] ?? [];
		const batchSentences = indexGroup
			.map((idx) => working[idx])
			.filter((item): item is Sentence => item !== undefined);

		let translatedBatch: Sentence[] | null = null;
		let edgeErrorMessage: string | null = null;

		if (supabase && useEdge) {
			const { data, error } = await supabase.functions.invoke<{ sentences?: Sentence[] }>(
				"translate-chapter",
				{
					body: {
						bookSlug,
						chapterId: isSingleFullChapter ? cloudChapterId : undefined,
						chapterIndex,
						bookTitle,
						sentences: batchSentences.map((s) => ({
							id: s.id,
							original: s.original,
							translation: s.translation,
						})),
						sourceLang,
						targetLang,
						partial: !isSingleFullChapter,
					},
					timeout: EDGE_CHAPTER_TIMEOUT_MS,
				},
			);

			if (!error && data?.sentences?.length === batchSentences.length) {
				translatedBatch = mergeSentenceTranslations(batchSentences, data.sentences);
			} else if (error) {
				edgeErrorMessage = await extractEdgeError(error);
				console.warn(
					`Edge Function translate-chapter lỗi ở đợt ${batchIdx + 1}/${batches.length}:`,
					edgeErrorMessage,
				);
			}
		}

		if (!translatedBatch) {
			if (!apiKey) {
				throw new Error(
					edgeErrorMessage ??
						"Không thể dịch chương qua máy chủ AI. Hãy thử lại sau hoặc thêm Gemini API Key trong Cài đặt.",
				);
			}
			translatedBatch = await translateBatchViaGemini(
				apiKey,
				bookTitle,
				batchSentences,
				sourceLang,
				targetLang,
			);
		}

		for (let pos = 0; pos < indexGroup.length; pos += 1) {
			const targetIdx = indexGroup[pos];
			const nextSentence = translatedBatch[pos];
			if (targetIdx !== undefined && nextSentence) {
				working[targetIdx] = nextSentence;
			}
		}

		saveLocalChapterTranslation(
			bookId,
			chapterIndex,
			working.map((sentence) => ({
				id: sentence.id,
				original: sentence.original,
				translation: sentence.translation,
			})),
		);

		const translatedCount = working.filter((s) => s.translation.trim().length > 0).length;
		onProgress?.({
			completedBatches: batchIdx + 1,
			totalBatches: batches.length,
			translatedSentences: translatedCount,
			totalSentences: working.length,
			sentences: mergeSentenceTranslations(sentences, working),
		});
	}

	// Với sách cá nhân nhiều đợt đã đồng bộ cloud, ghi nốt bản dịch đầy đủ lên bảng chapters.
	if (supabase && cloudChapterId && !isSingleFullChapter) {
		const { error } = await supabase
			.from("chapters")
			.update({
				sentences: working.map((s) => ({
					id: s.id,
					original: s.original,
					translation: s.translation,
				})),
			})
			.eq("id", cloudChapterId);
		if (error) {
			console.warn("Lưu bản dịch đầy đủ chương cá nhân lên Supabase thất bại:", error.message);
		}
	}

	return mergeSentenceTranslations(sentences, working);
}
