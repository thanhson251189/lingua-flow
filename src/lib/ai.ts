import { BUILTIN_DICTIONARY } from "../data/builtinDictionary";
import { normalizeWord, splitRawTextToSentences } from "../features/reader/tokenizer";
import type { Book, CefrLevel, CoverAccent, WordLookupResult } from "../types/models";
import { getCachedWordLookup, setCachedWordLookup } from "./storage";
import { supabase } from "./supabase";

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
	mode: "topic" | "import";
	topic?: string;
	rawText?: string;
	level: CefrLevel;
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
}

const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];
// Thứ tự ưu tiên model Flash hiện hành (gemini-2.0-flash đã ngừng hoạt động từ 06/2026)
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash"] as const;

async function callGeminiJson<T>(apiKey: string, prompt: string, temperature: number): Promise<T> {
	let lastError = "Không gọi được Gemini API.";

	for (const model of GEMINI_MODELS) {
		const response = await fetch(
			`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					contents: [{ parts: [{ text: prompt }] }],
					generationConfig: {
						responseMimeType: "application/json",
						temperature,
					},
				}),
			},
		);

		if (response.ok) {
			const payload = (await response.json()) as {
				candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
			};
			const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
			if (!raw) {
				throw new Error("Gemini API không trả về nội dung.");
			}
			return JSON.parse(raw) as T;
		}

		let detail = "";
		try {
			const errJson = (await response.json()) as { error?: { message?: string } };
			detail = errJson.error?.message ?? "";
		} catch {
			// Bỏ qua nếu body lỗi không phải JSON
		}

		lastError = detail
			? `Gemini API lỗi HTTP ${response.status}: ${detail}`
			: `Gemini API phản hồi lỗi HTTP ${response.status}`;

		const isModelUnavailable =
			response.status === 404 ||
			/model|not found|deprecated|retired|no longer available/i.test(detail);
		if (!isModelUnavailable) {
			throw new Error(lastError);
		}
	}

	throw new Error(lastError);
}

/**
 * Tra nghĩa từ theo ngữ cảnh câu với chuỗi ưu tiên:
 * Cache cục bộ -> Supabase Edge Function -> Gemini API cá nhân -> Từ điển offline -> Thông báo fallback.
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
	const cached = getCachedWordLookup(cacheKey);
	if (cached) {
		return { ...cached, source: "cache" };
	}

	if (supabase) {
		const { data, error } = await supabase.functions.invoke<WordLookupResult>("translate-word", {
			body: { word: normalized, contextSentence, sourceLang, targetLang },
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
			`Bạn là từ điển học ngoại ngữ chính xác. Dịch từ "${word}" từ ${sourceLang} sang ${targetLang} theo ngữ cảnh câu sau:`,
			`Câu: "${contextSentence}"`,
			`Chỉ trả về JSON hợp lệ gồm đúng các khóa: {"translation": string, "ipa": string, "partOfSpeech": string, "example": string}.`,
		].join("\n");

		const parsed = await callGeminiJson<{
			translation?: string;
			ipa?: string;
			partOfSpeech?: string;
			example?: string;
		}>(geminiApiKey.trim(), prompt, 0.2);

		if (parsed.translation) {
			const result: WordLookupResult = {
				word,
				translation: parsed.translation,
				ipa: parsed.ipa ?? "",
				partOfSpeech: parsed.partOfSpeech ?? "",
				example: parsed.example ?? "",
				source: "ai",
			};
			setCachedWordLookup(cacheKey, result);
			return result;
		}
	}

	const dictEntry = BUILTIN_DICTIONARY[normalized];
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
		translation:
			"Chưa có trong từ điển offline — thêm Gemini API key ở Cài đặt để dịch mọi từ theo ngữ cảnh.",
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
	level,
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
}: CreateStoryOptions): Promise<Book> {
	let generated: GeneratedStoryPayload | null = null;

	if (supabase) {
		const { data, error } = await supabase.functions.invoke<GeneratedStoryPayload>(
			"generate-story",
			{
				body: { mode, topic, rawText, level, sourceLang, targetLang },
			},
		);
		if (!error && data?.sentences?.length) {
			generated = data;
		} else if (error) {
			console.warn(
				"Edge Function generate-story chưa sẵn sàng, chuyển sang phương án dự phòng:",
				error.message,
			);
		}
	}

	if (!generated && geminiApiKey?.trim()) {
		const prompt =
			mode === "topic"
				? [
						`Viết một truyện ngắn trình độ ${level} bằng ngôn ngữ ${sourceLang} về chủ đề: "${topic ?? "Daily conversation"}".`,
						`Độ dài 7-10 câu tự nhiên kèm bản dịch sang ${targetLang} cho từng câu.`,
						`Chỉ trả về JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n")
				: [
						`Tách đoạn văn bản sau thành từng câu và dịch sang ${targetLang} tự nhiên.`,
						`Văn bản gốc:\n"""${rawText ?? ""}"""`,
						`Chỉ trả về JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n");

		generated = await callGeminiJson<GeneratedStoryPayload>(
			geminiApiKey.trim(),
			prompt,
			mode === "topic" ? 0.7 : 0.2,
		);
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
				translation: "(Thêm Gemini API key trong Cài đặt để AI tự dịch song ngữ câu này)",
			})),
		};
	}

	if (!generated?.sentences?.length) {
		throw new Error(
			"Cần cấu hình Supabase Edge Function hoặc nhập Gemini API key miễn phí trong mục Cài đặt để AI tạo truyện từ chủ đề.",
		);
	}

	const bookId = `book-${crypto.randomUUID()}`;
	const accent = ACCENTS[Math.floor(Math.random() * ACCENTS.length)] ?? "amber";

	return {
		id: bookId,
		title: generated.title || topic || "Truyện song ngữ mới",
		author: mode === "topic" ? "AI Storyteller" : "Bài đọc của bạn",
		description: generated.description || "Bài đọc song ngữ tạo riêng cho lộ trình học của bạn.",
		level,
		sourceLang,
		targetLang,
		coverAccent: accent,
		createdAt: new Date().toISOString(),
		chapters: [
			{
				id: `ch-${crypto.randomUUID()}`,
				orderIndex: 0,
				title: generated.chapterTitle || "Chapter 1",
				sentences: generated.sentences.map((item, idx) => ({
					id: `s-${idx + 1}`,
					original: item.original,
					translation: item.translation,
				})),
			},
		],
	};
}
