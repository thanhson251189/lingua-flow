import { BUILTIN_DICTIONARY } from "../data/builtinDictionary";
import type {
	Book,
	CefrLevel,
	CoverAccent,
	PhraseBreakdown,
	SentenceExplanation,
	WordLookupResult,
} from "../types/models";
import {
	type AiTransport,
	asTrimmedText,
	defaultAiTransport,
	EDGE_LOOKUP_TIMEOUT_MS,
	EDGE_STORY_TIMEOUT_MS,
	errorMessage,
} from "./aiTransport";
import { readJson, STORAGE_KEYS, trimCacheRecord, writeJson } from "./storage";
import { normalizeWord, splitRawTextToSentences } from "./text";

export { type TranslateChapterOptions, translateChapterSentences } from "./aiChapterTranslate";
export {
	type AiTransport,
	parseJsonObjectLoose,
	verifyGeminiApiKey,
} from "./aiTransport";
export {
	normalizeTutorReview,
	reviewTutorAnswer,
	type TutorCorrection,
	type TutorCorrectionType,
	type TutorReview,
	type TutorReviewOptions,
	type TutorReviewOutcome,
	type TutorUsedWord,
} from "./aiTutor";

interface LookupOptions {
	word: string;
	contextSentence: string;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
	transport?: AiTransport;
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
	transport?: AiTransport;
}

const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];
const MAX_WORD_CACHE_ENTRIES = 400;
const MAX_EXPLAIN_CACHE_ENTRIES = 120;

function readPlainCache<T>(key: string): Record<string, T> {
	const value = readJson<unknown>(key, {});
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return {};
	}
	return value as Record<string, T>;
}

function getCachedWordLookup(cacheKey: string): WordLookupResult | null {
	const cache = readPlainCache<WordLookupResult>(STORAGE_KEYS.wordCache);
	return Object.hasOwn(cache, cacheKey) ? (cache[cacheKey] ?? null) : null;
}

function setCachedWordLookup(cacheKey: string, result: WordLookupResult): void {
	const cache = readPlainCache<WordLookupResult>(STORAGE_KEYS.wordCache);
	// Xóa rồi chèn lại để từ vừa tra được coi là mới nhất khi cắt bớt cache.
	delete cache[cacheKey];
	trimCacheRecord(cache, MAX_WORD_CACHE_ENTRIES - 1);
	cache[cacheKey] = result;
	writeJson(STORAGE_KEYS.wordCache, cache);
}

function getCachedSentenceExplanation(cacheKey: string): SentenceExplanation | null {
	const cache = readPlainCache<SentenceExplanation>(STORAGE_KEYS.sentenceExplainCache);
	return Object.hasOwn(cache, cacheKey) ? (cache[cacheKey] ?? null) : null;
}

function setCachedSentenceExplanation(cacheKey: string, result: SentenceExplanation): void {
	const cache = readPlainCache<SentenceExplanation>(STORAGE_KEYS.sentenceExplainCache);
	delete cache[cacheKey];
	trimCacheRecord(cache, MAX_EXPLAIN_CACHE_ENTRIES - 1);
	cache[cacheKey] = result;
	writeJson(STORAGE_KEYS.sentenceExplainCache, cache);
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
	transport = defaultAiTransport,
}: LookupOptions): Promise<WordLookupResult> {
	const normalized = normalizeWord(word);
	const cacheKey = `${sourceLang}:${targetLang}:${normalized}:${contextSentence.slice(0, 60)}`;
	const useEdge = await transport.canInvokeEdge();
	const hasAiAvailable = useEdge || Boolean(geminiApiKey?.trim());
	const cached = getCachedWordLookup(cacheKey);
	// Nếu người dùng đã bật AI (đăng nhập hoặc có API key), không dùng lại bản offline cũ trong cache.
	if (cached && (cached.source !== "dictionary" || !hasAiAvailable)) {
		return { ...cached, source: "cache" };
	}

	if (useEdge) {
		const { data, errorMessage: edgeError } = await transport.invokeEdge<WordLookupResult>(
			"translate-word",
			{ word: normalized, contextSentence, sourceLang, targetLang },
			EDGE_LOOKUP_TIMEOUT_MS,
		);
		if (!edgeError && data?.translation) {
			setCachedWordLookup(cacheKey, data);
			return data;
		}
		if (edgeError) {
			console.warn(
				"Edge Function translate-word chưa sẵn sàng, chuyển sang phương án dự phòng:",
				edgeError,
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
			const parsed = await transport.callGeminiJson<{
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
	transport = defaultAiTransport,
}: CreateStoryOptions): Promise<Book> {
	let generated: GeneratedStoryPayload | null = null;
	let aiError: string | null = null;
	const reviewWords = [
		...new Set((focusWords ?? []).map((word) => word.trim()).filter(Boolean)),
	].slice(0, 8);

	if (mode === "review" && reviewWords.length === 0) {
		throw new Error("Chưa có từ nào đến hạn để viết truyện ôn từ. Hãy học thêm và quay lại nhé.");
	}

	if (await transport.canInvokeEdge()) {
		const { data, errorMessage: edgeError } = await transport.invokeEdge<GeneratedStoryPayload>(
			"generate-story",
			{
				mode,
				topic,
				rawText,
				focusWords: mode === "review" ? reviewWords : undefined,
				level,
				sourceLang,
				targetLang,
			},
			EDGE_STORY_TIMEOUT_MS,
		);
		if (!edgeError && data?.sentences?.length) {
			generated = data;
		} else if (edgeError) {
			aiError = edgeError;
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
			generated = await transport.callGeminiJson<GeneratedStoryPayload>(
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
	transport = defaultAiTransport,
}: {
	sentence: string;
	translation?: string;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
	transport?: AiTransport;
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

	let parsed: {
		translation?: unknown;
		grammarPoints?: unknown;
		phrases?: unknown;
	} | null = null;
	let edgeError: string | null = null;

	if (await transport.canInvokeEdge()) {
		const edgeResult = await transport.invokeEdge<{
			translation?: unknown;
			grammarPoints?: unknown;
			phrases?: unknown;
		}>(
			"translate-word",
			{
				mode: "explain",
				sentence: cleanedSentence,
				translation: translation.trim(),
				sourceLang,
				targetLang,
			},
			EDGE_STORY_TIMEOUT_MS,
		);
		if (!edgeResult.errorMessage && edgeResult.data) {
			parsed = edgeResult.data;
		} else if (edgeResult.errorMessage) {
			edgeError = edgeResult.errorMessage;
			console.warn("Edge Function translate-word (explain) lỗi:", edgeError);
		}
	}

	if (!parsed) {
		const apiKey = geminiApiKey?.trim() ?? "";
		if (!apiKey) {
			throw new Error(
				edgeError ??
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

		parsed = await transport.callGeminiJson<{
			translation?: unknown;
			grammarPoints?: unknown;
			phrases?: unknown;
		}>(apiKey, prompt, 0.25);
	}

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
