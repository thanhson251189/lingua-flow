// Supabase Edge Function: dịch song ngữ toàn bộ 1 chương bằng Gemini AI
// và lưu vĩnh viễn vào story_translations (kho 500 truyện) hoặc chapters (sách riêng).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SentenceItem {
	id: string;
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
}

Deno.serve(async (req: Request) => {
	if (req.method === "OPTIONS") {
		return new Response("ok", { headers: corsHeaders });
	}

	try {
		const body = (await req.json()) as TranslateChapterRequest;
		const sentences = body.sentences ?? [];
		if (sentences.length === 0) {
			return new Response(JSON.stringify({ error: "Chương không có câu nào để dịch" }), {
				status: 400,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		}

		const sourceLang = body.sourceLang ?? "en";
		const targetLang = body.targetLang ?? "vi";

		const supabaseUrl = Deno.env.get("SUPABASE_URL");
		const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
		const supabase =
			supabaseUrl && serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey) : null;

		// Kiểm tra cache dùng chung trên Supabase trước khi gọi Gemini
		if (supabase && body.bookSlug && typeof body.chapterIndex === "number") {
			const { data: cached } = await supabase
				.from("story_translations")
				.select("sentences")
				.eq("book_slug", body.bookSlug)
				.eq("chapter_index", body.chapterIndex)
				.eq("target_lang", targetLang)
				.maybeSingle();

			if (cached?.sentences && Array.isArray(cached.sentences)) {
				return new Response(JSON.stringify({ sentences: cached.sentences, source: "cache" }), {
					headers: { ...corsHeaders, "Content-Type": "application/json" },
				});
			}
		}

		const apiKey = Deno.env.get("GEMINI_API_KEY");
		if (!apiKey) {
			return new Response(JSON.stringify({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }), {
				status: 500,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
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

		const models = [
			"gemini-3.6-flash",
			"gemini-3.8-flash",
			"gemini-3.5-flash-lite",
			"gemini-2.5-flash",
		];
		let geminiJson: Record<string, unknown> | null = null;
		let lastError = "Gemini API không phản hồi";

		for (const model of models) {
			const geminiRes = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						contents: [{ parts: [{ text: prompt }] }],
						generationConfig: {
							responseMimeType: "application/json",
							temperature: 0.3,
						},
					}),
				},
			);

			if (geminiRes.ok) {
				geminiJson = (await geminiRes.json()) as Record<string, unknown>;
				break;
			}

			let detail = "";
			try {
				const errBody = (await geminiRes.json()) as { error?: { message?: string } };
				detail = errBody.error?.message ?? "";
			} catch {
				// Ignore non-JSON error body
			}
			lastError = detail
				? `Gemini API lỗi HTTP ${geminiRes.status}: ${detail}`
				: `Gemini API lỗi HTTP ${geminiRes.status}`;
			if (
				geminiRes.status !== 404 &&
				!/model|not found|deprecated|retired|no longer available/i.test(detail)
			) {
				return new Response(JSON.stringify({ error: lastError }), {
					status: 502,
					headers: { ...corsHeaders, "Content-Type": "application/json" },
				});
			}
		}

		if (!geminiJson) {
			return new Response(JSON.stringify({ error: lastError }), {
				status: 502,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		}

		const rawText =
			(
				geminiJson as {
					candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
				}
			)?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
		const parsed = JSON.parse(rawText) as { translations?: string[] };
		const translations = parsed.translations ?? [];

		const updatedSentences = sentences.map((s, idx) => ({
			id: s.id,
			original: s.original,
			translation: translations[idx]?.trim() || s.translation || "",
		}));

		if (supabase) {
			if (body.bookSlug && typeof body.chapterIndex === "number") {
				const { error } = await supabase.from("story_translations").upsert({
					book_slug: body.bookSlug,
					chapter_index: body.chapterIndex,
					target_lang: targetLang,
					sentences: updatedSentences,
					updated_at: new Date().toISOString(),
				});
				if (error) {
					console.error("Lưu story_translations thất bại:", error.message);
				}
			} else if (body.chapterId) {
				const { error } = await supabase
					.from("chapters")
					.update({ sentences: updatedSentences })
					.eq("id", body.chapterId);
				if (error) {
					console.error("Lưu bản dịch chapters thất bại:", error.message);
				}
			}
		}

		return new Response(JSON.stringify({ sentences: updatedSentences, source: "ai" }), {
			headers: { ...corsHeaders, "Content-Type": "application/json" },
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Lỗi không xác định";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { ...corsHeaders, "Content-Type": "application/json" },
		});
	}
});
