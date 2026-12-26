import { authenticate, consumeQuota } from "../_shared/auth.ts";
import { generateGeminiJson, sanitizeLangCode, sanitizePromptLabel } from "../_shared/gemini.ts";
import { corsHeaders, jsonResponse, readJsonBody } from "../_shared/http.ts";

interface TranslateRequest {
	mode?: "word" | "explain";
	word?: string;
	contextSentence?: string;
	sentence?: string;
	translation?: string;
	sourceLang?: string;
	targetLang?: string;
}

const MAX_WORD_LENGTH = 80;
const MAX_CONTEXT_LENGTH = 600;
const MAX_REQUEST_BYTES = 16_000;
const DAILY_LIMIT = 500;

async function sha256Short(input: string): Promise<string> {
	const data = new TextEncoder().encode(input);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	const bytes = Array.from(new Uint8Array(hashBuffer));
	return bytes
		.slice(0, 8)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

Deno.serve(async (req) => {
	if (req.method === "OPTIONS") {
		return new Response("ok", { headers: corsHeaders });
	}
	if (req.method !== "POST") {
		return jsonResponse({ error: "Chỉ hỗ trợ phương thức POST" }, 405);
	}

	const auth = await authenticate(req);
	if ("response" in auth) {
		return auth.response;
	}
	const { caller } = auth;

	try {
		const parsedBody = await readJsonBody<TranslateRequest>(req, MAX_REQUEST_BYTES);
		if (!parsedBody.ok) {
			return parsedBody.response;
		}
		const body = parsedBody.data;
		const sourceLang = sanitizeLangCode(body.sourceLang, "en");
		const targetLang = sanitizeLangCode(body.targetLang, "vi");

		if (body.mode === "explain") {
			const rawSentence = typeof body.sentence === "string" ? body.sentence.trim() : "";
			const rawTranslation = typeof body.translation === "string" ? body.translation.trim() : "";
			if (!rawSentence) {
				return jsonResponse({ error: "Thiếu nội dung câu cần giải thích" }, 400);
			}
			if (rawSentence.length > MAX_CONTEXT_LENGTH || rawTranslation.length > MAX_CONTEXT_LENGTH) {
				return jsonResponse({ error: "Nội dung câu quá dài" }, 400);
			}
			const apiKey = Deno.env.get("GEMINI_API_KEY");
			if (!apiKey) {
				return jsonResponse({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }, 500);
			}
			const quotaResponse = await consumeQuota(caller.userClient, DAILY_LIMIT, "word");
			if (quotaResponse) {
				return quotaResponse;
			}
			const safeSentence = sanitizePromptLabel(rawSentence, MAX_CONTEXT_LENGTH);
			const safeTranslation = sanitizePromptLabel(rawTranslation, MAX_CONTEXT_LENGTH);
			const explainPrompt = [
				`Bạn là giáo viên tiếng Anh cho người Việt. Phân tích ngắn gọn câu tiếng ${sourceLang} sau để giải thích cho người học tiếng ${targetLang}:`,
				`Câu: "${safeSentence}"`,
				safeTranslation ? `Bản dịch tham khảo: "${safeTranslation}"` : "",
				`Yêu cầu:`,
				`- "translation": bản dịch tiếng Việt tự nhiên, sát nghĩa ngữ cảnh.`,
				`- "phrases": tối đa 5 cụm từ cố định, cụm động từ (phrasal verb), thành ngữ (idiom) hoặc cấu trúc hay gặp trong câu (nếu có). Mỗi mục gồm "phrase" (tiếng Anh), "meaning" (nghĩa tiếng Việt ngắn gọn), "type" (ví dụ: cụm động từ / thành ngữ / cấu trúc).`,
				`- "grammarPoints": 2–3 gạch đầu dòng ngắn gọn bằng tiếng Việt giải thích thì, mệnh đề hoặc lý do câu có nghĩa như trên.`,
				`Chỉ trả về JSON hợp lệ: {"translation": string, "phrases": [{"phrase": string, "meaning": string, "type": string}], "grammarPoints": string[]}.`,
			]
				.filter(Boolean)
				.join("\n");
			const gemini = await generateGeminiJson(apiKey, explainPrompt, 0.25);
			if (!gemini.ok) {
				return jsonResponse({ error: gemini.message }, gemini.status);
			}
			return jsonResponse({
				translation: typeof gemini.data.translation === "string" ? gemini.data.translation : "",
				phrases: Array.isArray(gemini.data.phrases) ? gemini.data.phrases : [],
				grammarPoints: Array.isArray(gemini.data.grammarPoints) ? gemini.data.grammarPoints : [],
				source: "ai",
			});
		}

		const rawWord = typeof body.word === "string" ? body.word.trim() : "";
		const rawContext = typeof body.contextSentence === "string" ? body.contextSentence.trim() : "";
		if (!rawWord) {
			return jsonResponse({ error: "Thiếu từ cần tra" }, 400);
		}
		if (rawWord.length > MAX_WORD_LENGTH || rawContext.length > MAX_CONTEXT_LENGTH) {
			return jsonResponse({ error: "Nội dung tra từ quá dài" }, 400);
		}

		const word = sanitizePromptLabel(rawWord, MAX_WORD_LENGTH);
		const contextSentence = sanitizePromptLabel(rawContext, MAX_CONTEXT_LENGTH);

		if (!word) {
			return jsonResponse({ error: "Thiếu từ cần tra" }, 400);
		}

		const normalizedWord = word.toLowerCase();
		const contextHash = await sha256Short(contextSentence.toLowerCase());
		const cacheClient = caller.serviceClient ?? caller.userClient;

		const { data: cached } = await cacheClient
			.from("word_cache")
			.select("translation, ipa, part_of_speech, example")
			.eq("normalized_word", normalizedWord)
			.eq("context_hash", contextHash)
			.eq("source_lang", sourceLang)
			.eq("target_lang", targetLang)
			.maybeSingle();

		if (cached) {
			return jsonResponse({
				word,
				translation: cached.translation,
				ipa: cached.ipa,
				partOfSpeech: cached.part_of_speech,
				example: cached.example,
				source: "cache",
			});
		}

		const apiKey = Deno.env.get("GEMINI_API_KEY");
		if (!apiKey) {
			return jsonResponse({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }, 500);
		}

		const quotaResponse = await consumeQuota(caller.userClient, DAILY_LIMIT, "word");
		if (quotaResponse) {
			return quotaResponse;
		}

		const prompt = [
			`Bạn là biên dịch viên và giáo viên ngôn ngữ xuất sắc. Giải nghĩa từ "${word}" từ ${sourceLang} sang ${targetLang} theo đúng sắc thái trong câu sau:`,
			`Câu ngữ cảnh: "${contextSentence}"`,
			`Yêu cầu:`,
			`- translation: nghĩa thuần Việt, tự nhiên, ngắn gọn (1-2 sắc thái sát câu nhất; nếu là cụm động từ/thành ngữ trong câu thì giải thích nghĩa cụm đó).`,
			`- ipa: phiên âm IPA chuẩn.`,
			`- partOfSpeech: từ loại bằng tiếng Việt gọn (vd: danh từ, động từ, tính từ, trạng từ, cụm động từ).`,
			`- example: 1 câu ví dụ ngắn bằng ${sourceLang} kèm nghĩa ${targetLang} tự nhiên trong ngoặc đơn.`,
			`Trả về DUY NHẤT JSON hợp lệ với đúng 4 khóa: {"translation": string, "ipa": string, "partOfSpeech": string, "example": string}.`,
		].join("\n");

		const gemini = await generateGeminiJson(apiKey, prompt, 0.2);
		if (!gemini.ok) {
			return jsonResponse({ error: gemini.message }, gemini.status);
		}

		const parsed = gemini.data as {
			translation?: string;
			ipa?: string;
			partOfSpeech?: string;
			example?: string;
		};
		const result = {
			word,
			translation: parsed.translation ?? "",
			ipa: parsed.ipa ?? "",
			partOfSpeech: parsed.partOfSpeech ?? "",
			example: parsed.example ?? "",
			source: "ai",
		};

		if (!result.translation) {
			return jsonResponse({ error: "Gemini API không trả về nghĩa của từ." }, 502);
		}

		if (caller.serviceClient) {
			const { error } = await caller.serviceClient.from("word_cache").upsert(
				{
					normalized_word: normalizedWord,
					context_hash: contextHash,
					source_lang: sourceLang,
					target_lang: targetLang,
					translation: result.translation,
					ipa: result.ipa,
					part_of_speech: result.partOfSpeech,
					example: result.example,
				},
				{
					onConflict: "normalized_word,context_hash,source_lang,target_lang",
					ignoreDuplicates: true,
				},
			);
			if (error) {
				console.error("Lưu word_cache thất bại:", error.message);
			}
		}

		return jsonResponse(result);
	} catch (error) {
		console.error("Lỗi translate-word:", error);
		return jsonResponse({ error: "Không thể xử lý yêu cầu tra từ lúc này." }, 500);
	}
});
