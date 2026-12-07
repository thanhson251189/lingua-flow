import { authenticate, consumeQuota } from "../_shared/auth.ts";
import { generateGeminiJson } from "../_shared/gemini.ts";
import { corsHeaders, jsonResponse } from "../_shared/http.ts";

interface SentenceItem {
	id?: string;
	original: string;
	translation?: string;
}

interface TranslateChapterRequest {
	chapterId?: string;
	bookSlug?: string;
	chapterIndex?: number;
	sentences: SentenceItem[];
	bookTitle?: string;
	sourceLang?: string;
	targetLang?: string;
	/** True khi client chia chương dài thành nhiều đợt dịch nhỏ (không ghi đè cache toàn chương). */
	partial?: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^gutenberg-[a-z0-9-]{1,120}$/;
// Danh mục hiện tại chỉ có sách EWA với id "appewa-<uuid>"; "gutenberg-" giữ cho dữ liệu cũ.
const APPEMA_SLUG_PATTERN =
	/^appewa-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SENTENCES = 120;
const MAX_SENTENCE_LENGTH = 3000;
const DAILY_LIMIT = 200;

Deno.serve(async (req: Request) => {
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
		const body = (await req.json()) as TranslateChapterRequest;
		const rawSentences = Array.isArray(body.sentences) ? body.sentences : [];
		if (rawSentences.length === 0) {
			return jsonResponse({ error: "Chương không có câu nào để dịch" }, 400);
		}
		if (rawSentences.length > MAX_SENTENCES) {
			return jsonResponse({ error: `Mỗi đợt dịch chỉ hỗ trợ tối đa ${MAX_SENTENCES} câu` }, 400);
		}
		const sentences = rawSentences.map((item, index) => ({
			id: String(item?.id ?? `s-${index + 1}`),
			original: typeof item?.original === "string" ? item.original.trim() : "",
			translation: typeof item?.translation === "string" ? item.translation : "",
		}));
		if (sentences.some((item) => item.original.length === 0)) {
			return jsonResponse({ error: "Có câu rỗng trong danh sách cần dịch" }, 400);
		}
		if (sentences.some((item) => item.original.length > MAX_SENTENCE_LENGTH)) {
			return jsonResponse({ error: "Có câu quá dài để dịch an toàn" }, 400);
		}

		const sourceLang = body.sourceLang ?? "en";
		const targetLang = body.targetLang ?? "vi";
		const isPartial = body.partial === true;

		const bookSlug =
			typeof body.bookSlug === "string" && body.bookSlug.length > 0
				? body.bookSlug
				: undefined;
		if (bookSlug && !SLUG_PATTERN.test(bookSlug) && !APPEMA_SLUG_PATTERN.test(bookSlug)) {
			return jsonResponse({ error: "bookSlug không hợp lệ" }, 400);
		}
		const chapterIndex =
			Number.isInteger(body.chapterIndex) && Number(body.chapterIndex) >= 0
				? Number(body.chapterIndex)
				: undefined;
		if (bookSlug && chapterIndex === undefined) {
			return jsonResponse({ error: "Thiếu chapterIndex hợp lệ" }, 400);
		}
		const chapterId =
			typeof body.chapterId === "string" && UUID_PATTERN.test(body.chapterId)
				? body.chapterId
				: undefined;

		const cacheClient = caller.serviceClient ?? caller.userClient;
		if (!isPartial && bookSlug && chapterIndex !== undefined) {
			const { data: cached } = await cacheClient
				.from("story_translations")
				.select("sentences")
				.eq("book_slug", bookSlug)
				.eq("chapter_index", chapterIndex)
				.eq("target_lang", targetLang)
				.maybeSingle();

			if (
				Array.isArray(cached?.sentences) &&
				cached.sentences.length === sentences.length &&
				cached.sentences.every(
					(item: unknown) =>
						item &&
						typeof item === "object" &&
						typeof (item as { translation?: unknown }).translation === "string" &&
						((item as { translation: string }).translation.trim().length > 0),
				)
			) {
				return jsonResponse({ sentences: cached.sentences, source: "cache" });
			}
		}

		// Chỉ chủ sở hữu sách mới được ghi đè bản dịch chương cá nhân.
		if (chapterId) {
			const { data: chapter, error: chapterError } = await caller.userClient
				.from("chapters")
				.select("id, book_id")
				.eq("id", chapterId)
				.maybeSingle();
			if (chapterError || !chapter) {
				return jsonResponse({ error: "Không tìm thấy chương cần dịch" }, 404);
			}
			const { data: book } = await caller.userClient
				.from("books")
				.select("user_id")
				.eq("id", chapter.book_id)
				.maybeSingle();
			if (!book || book.user_id !== caller.userId) {
				return jsonResponse({ error: "Bạn không có quyền dịch chương này" }, 403);
			}
		}

		const apiKey = Deno.env.get("GEMINI_API_KEY");
		if (!apiKey) {
			return jsonResponse({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }, 500);
		}

		const quotaResponse = await consumeQuota(caller.userClient, DAILY_LIMIT, "chapter");
		if (quotaResponse) {
			return quotaResponse;
		}

		const numbered = sentences.map((s, idx) => `${idx + 1}. ${s.original}`).join("\n");
		const prompt = [
			`Bạn là dịch giả văn học chuyên nghiệp. Hãy đọc toàn bộ chương truyện "${body.bookTitle ?? ""}" dưới đây để nắm mạch truyện, giọng điệu và xưng hô, sau đó dịch từng câu từ ${sourceLang} sang ${targetLang}.`,
			`Yêu cầu:`,
			`- Văn phong thuần Việt tự nhiên, mượt mà, giàu cảm xúc; tránh dịch sát chữ khô cứng.`,
			`- Thống nhất đại từ xưng hô xuyên suốt cả chương.`,
			`- Giữ ĐÚNG số lượng ${sentences.length} câu theo đúng thứ tự đầu vào.`,
			`Danh sách câu gốc:\n${numbered}`,
			`Trả về DUY NHẤT JSON hợp lệ: {"translations": string[]} (mảng đúng ${sentences.length} phần tử).`,
		].join("\n");

		const gemini = await generateGeminiJson(apiKey, prompt, 0.3);
		if (!gemini.ok) {
			return jsonResponse({ error: gemini.message }, gemini.status);
		}

		const rawTranslations = (gemini.data as { translations?: unknown }).translations;
		const translations = Array.isArray(rawTranslations)
			? rawTranslations.map((item) => (typeof item === "string" ? item.trim() : ""))
			: [];
		if (translations.length !== sentences.length || translations.some((item) => item.length === 0)) {
			return jsonResponse(
				{ error: "Gemini API không trả về đủ bản dịch cho đợt này. Hãy thử lại." },
				502,
			);
		}

		const updatedSentences = sentences.map((s, idx) => ({
			id: s.id,
			original: s.original,
			translation: translations[idx] || s.translation || "",
		}));

		if (!isPartial && bookSlug && chapterIndex !== undefined && caller.serviceClient) {
			const { error } = await caller.serviceClient.from("story_translations").upsert(
				{
					book_slug: bookSlug,
					chapter_index: chapterIndex,
					target_lang: targetLang,
					sentences: updatedSentences,
					updated_at: new Date().toISOString(),
				},
				{ onConflict: "book_slug,chapter_index,target_lang" },
			);
			if (error) {
				console.error("Lưu story_translations thất bại:", error.message);
			}
		}

		if (chapterId) {
			const { error } = await caller.userClient
				.from("chapters")
				.update({ sentences: updatedSentences })
				.eq("id", chapterId);
			if (error) {
				console.error("Lưu bản dịch chapters thất bại:", error.message);
			}
		}

		return jsonResponse({ sentences: updatedSentences, source: "ai" });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Lỗi không xác định";
		return jsonResponse({ error: message }, 500);
	}
});
