// Supabase Edge Function: tra nghĩa từ vựng theo ngữ cảnh bằng Gemini API.
// Deploy: npx supabase functions deploy translate-word
// Secret: npx supabase secrets set GEMINI_API_KEY=...

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TranslateRequest {
	word: string;
	contextSentence: string;
	sourceLang?: string;
	targetLang?: string;
}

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

	try {
		const body = (await req.json()) as TranslateRequest;
		const word = body.word?.trim();
		const contextSentence = body.contextSentence?.trim() ?? "";
		const sourceLang = body.sourceLang ?? "en";
		const targetLang = body.targetLang ?? "vi";

		if (!word) {
			return new Response(JSON.stringify({ error: "Thiếu từ cần tra" }), {
				status: 400,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		}

		const normalizedWord = word.toLowerCase();
		const contextHash = await sha256Short(contextSentence.toLowerCase());

		const supabaseUrl = Deno.env.get("SUPABASE_URL");
		const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
		const supabase =
			supabaseUrl && serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey) : null;

		if (supabase) {
			const { data: cached } = await supabase
				.from("word_cache")
				.select("translation, ipa, part_of_speech, example")
				.eq("normalized_word", normalizedWord)
				.eq("context_hash", contextHash)
				.eq("source_lang", sourceLang)
				.eq("target_lang", targetLang)
				.maybeSingle();

			if (cached) {
				return new Response(
					JSON.stringify({
						word,
						translation: cached.translation,
						ipa: cached.ipa,
						partOfSpeech: cached.part_of_speech,
						example: cached.example,
						source: "cache",
					}),
					{ headers: { ...corsHeaders, "Content-Type": "application/json" } },
				);
			}
		}

		const apiKey = Deno.env.get("GEMINI_API_KEY");
		if (!apiKey) {
			return new Response(JSON.stringify({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }), {
				status: 500,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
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
							temperature: 0.2,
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
		const parsed = JSON.parse(rawText) as {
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

		if (supabase && result.translation) {
			await supabase.from("word_cache").upsert({
				normalized_word: normalizedWord,
				context_hash: contextHash,
				source_lang: sourceLang,
				target_lang: targetLang,
				translation: result.translation,
				ipa: result.ipa,
				part_of_speech: result.partOfSpeech,
				example: result.example,
			});
		}

		return new Response(JSON.stringify(result), {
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
