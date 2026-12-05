import { BUILTIN_DICTIONARY } from "../data/builtinDictionary";
import { normalizeWord, splitRawTextToSentences } from "../features/reader/tokenizer";
import type { Book, CefrLevel, CoverAccent, Sentence, WordLookupResult } from "../types/models";
import { saveLocalChapterTranslation } from "./catalog";
import { isCloudId } from "./cloudSync";
import { GEMINI_MODELS } from "./geminiModels";
import { fetchWithTimeout } from "./http";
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

async function callGeminiJson<T>(apiKey: string, prompt: string, temperature: number): Promise<T> {
	let lastError = "Không gọi được Gemini API.";

	for (const model of GEMINI_MODELS) {
		const response = await fetchWithTimeout(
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
		} catch (error) {
			console.warn(
				"Gemini API cá nhân lỗi, chuyển sang từ điển offline:",
				errorMessage(error, "lỗi không xác định"),
			);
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
	let aiError: string | null = null;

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
				translation: "(Thêm Gemini API key trong Cài đặt để AI tự dịch song ngữ câu này)",
			})),
		};
	}

	if (!generated?.sentences?.length) {
		throw new Error(
			aiError
				? `${aiError} Hãy thử lại hoặc dùng chế độ "Dán văn bản" để tách câu ngoại tuyến.`
				: "Cần cấu hình Supabase Edge Function hoặc nhập Gemini API key miễn phí trong mục Cài đặt để AI tạo truyện từ chủ đề.",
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
}

interface TutorReview {
	score: number;
	feedback: string;
	improved: string;
}

/**
 * Nhận xét câu trả lời của người học trong hội thoại với gia sư AI.
 * Trả null khi chưa có Gemini key hoặc API lỗi để UI dùng nhận xét offline.
 */
export async function reviewTutorAnswer({
	question,
	answer,
	level = "B1",
	geminiApiKey,
}: {
	question: string;
	answer: string;
	level?: string;
	geminiApiKey?: string;
}): Promise<TutorReview | null> {
	const key = geminiApiKey?.trim();
	if (!key || !answer.trim()) {
		return null;
	}

	const prompt = [
		`Bạn là gia sư tiếng Anh thân thiện cho người Việt ở trình độ ${level}.`,
		`Câu hỏi của gia sư: "${question}"`,
		`Câu trả lời của học viên: "${answer}"`,
		`Hãy đánh giá ngắn gọn bằng tiếng Việt: ngữ pháp, từ vựng, độ tự nhiên.`,
		`Chỉ trả về JSON hợp lệ: {"score": number (0-10), "feedback": string (1-2 câu tiếng Việt), "improved": string (câu tiếng Anh tự nhiên hơn)}.`,
	].join("\n");

	try {
		const parsed = await callGeminiJson<{
			score?: number;
			feedback?: string;
			improved?: string;
		}>(key, prompt, 0.4);
		const feedback = parsed.feedback?.trim();
		if (!feedback) {
			return null;
		}
		const score = Math.max(0, Math.min(10, Math.round(parsed.score ?? 0)));
		return { score, feedback, improved: parsed.improved?.trim() ?? "" };
	} catch (error) {
		console.warn("Gemini không nhận xét được câu trả lời, dùng nhận xét offline:", error);
		return null;
	}
}

/**
 * Dịch song ngữ trọn vẹn 1 chương (nắm toàn mạch truyện), ưu tiên gọi Supabase Edge Function
 * để lưu vĩnh viễn dùng chung, fallback sang Gemini API cá nhân + cache cục bộ.
 */
/**
 * Ghép bản dịch trả về vào đúng câu gốc, giữ nguyên `words` (từ điển/IPA theo vị trí)
 * của sách — nếu thay nguyên mảng thì tra từ trong trình đọc sẽ mất gợi ý ngay sau khi dịch.
 */
function mergeTranslations(original: Sentence[], translated: Sentence[]): Sentence[] {
	return original.map((sentence, index) => {
		const translation = translated[index]?.translation?.trim();
		return translation ? { ...sentence, translation } : sentence;
	});
}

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
}: TranslateChapterOptions): Promise<Sentence[]> {
	if (sentences.length === 0) {
		return [];
	}

	// Sách catalog dùng book_slug + chapter_index; sách cá nhân đã sync dùng chapterId thật
	// để cập nhật đúng bảng chapters. Sách chỉ lưu cục bộ đi thẳng vào Gemini BYOK.
	const bookSlug = isCatalog ? bookId : undefined;
	const cloudChapterId = !isCatalog && chapterId && isCloudId(chapterId) ? chapterId : undefined;

	if (supabase && (bookSlug || cloudChapterId)) {
		const { data, error } = await supabase.functions.invoke<{ sentences?: Sentence[] }>(
			"translate-chapter",
			{
				body: {
					bookSlug,
					chapterId: cloudChapterId,
					chapterIndex,
					bookTitle,
					sentences,
					sourceLang,
					targetLang,
				},
			},
		);

		if (!error && data?.sentences?.length === sentences.length) {
			saveLocalChapterTranslation(
				bookId,
				chapterIndex,
				data.sentences.map((sentence) => ({
					id: sentence.id,
					original: sentence.original,
					translation: sentence.translation,
				})),
			);
			return mergeTranslations(sentences, data.sentences);
		}
		if (error) {
			console.warn(
				"Edge Function translate-chapter chưa sẵn sàng, chuyển sang Gemini key cá nhân:",
				error.message,
			);
		}
	}

	if (!geminiApiKey?.trim()) {
		throw new Error(
			"Để dịch song ngữ chương này, hãy đăng nhập tài khoản (khi Supabase đã cấu hình GEMINI_API_KEY) hoặc nhập Gemini API key miễn phí ở tab Cài đặt.",
		);
	}

	const numbered = sentences.map((s, idx) => `${idx + 1}. ${s.original}`).join("\n");
	const prompt = [
		`Bạn là dịch giả văn học chuyên nghiệp. Đọc toàn bộ chương truyện "${bookTitle}" dưới đây để nắm mạch truyện, giọng điệu và xưng hô, sau đó dịch từng câu từ ${sourceLang} sang ${targetLang}.`,
		`Yêu cầu:`,
		`- Văn phong thuần Việt tự nhiên, mượt mà, giàu cảm xúc; tránh dịch sát chữ khô cứng.`,
		`- Thống nhất đại từ xưng hô xuyên suốt cả chương.`,
		`- Giữ ĐÚNG số lượng ${sentences.length} câu theo đúng thứ tự đầu vào.`,
		`Danh sách câu gốc:\n${numbered}`,
		`Chỉ trả về JSON hợp lệ: {"translations": string[]} (mảng đúng ${sentences.length} phần tử).`,
	].join("\n");

	const parsed = await callGeminiJson<{ translations?: string[] }>(
		geminiApiKey.trim(),
		prompt,
		0.3,
	);
	const translations = parsed.translations ?? [];
	if (translations.length !== sentences.length) {
		throw new Error("Gemini API không trả về đủ bản dịch cho chương này.");
	}

	const updated: Sentence[] = sentences.map((s, idx) => ({
		id: s.id,
		original: s.original,
		translation: translations[idx]?.trim() || s.translation || "",
	}));

	saveLocalChapterTranslation(bookId, chapterIndex, updated);
	return mergeTranslations(sentences, updated);
}
