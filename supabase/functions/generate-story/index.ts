// Supabase Edge Function: tạo truyện song ngữ từ chủ đề hoặc dịch đoạn văn bản người dùng dán vào.
// Deploy: npx supabase functions deploy generate-story

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface GenerateStoryRequest {
	mode: "topic" | "import";
	topic?: string;
	rawText?: string;
	level: "A1" | "A2" | "B1" | "B2" | "C1";
	sourceLang?: string;
	targetLang?: string;
}

Deno.serve(async (req) => {
	if (req.method === "OPTIONS") {
		return new Response("ok", { headers: corsHeaders });
	}

	try {
		const body = (await req.json()) as GenerateStoryRequest;
		const apiKey = Deno.env.get("GEMINI_API_KEY");
		if (!apiKey) {
			return new Response(JSON.stringify({ error: "Chưa cấu hình GEMINI_API_KEY trên server" }), {
				status: 500,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		}

		const sourceLang = body.sourceLang ?? "en";
		const targetLang = body.targetLang ?? "vi";

		const prompt =
			body.mode === "topic"
				? [
						`Viết một truyện ngắn hấp dẫn trình độ ${body.level} bằng ngôn ngữ ${sourceLang} về chủ đề: "${body.topic ?? "Daily life"}".`,
						`Độ dài 8-12 câu tự nhiên, dùng từ vựng phù hợp trình độ ${body.level}, kèm bản dịch tự nhiên sang ${targetLang} cho từng câu.`,
						`Trả về DUY NHẤT JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n")
				: [
						`Tách đoạn văn bản sau thành từng câu hoàn chỉnh và dịch từng câu sang ${targetLang} tự nhiên, chính xác.`,
						`Văn bản gốc:\n"""${body.rawText ?? ""}"""`,
						`Trả về DUY NHẤT JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n");

		const geminiRes = await fetch(
			`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					contents: [{ parts: [{ text: prompt }] }],
					generationConfig: {
						responseMimeType: "application/json",
						temperature: body.mode === "topic" ? 0.7 : 0.2,
					},
				}),
			},
		);

		if (!geminiRes.ok) {
			return new Response(JSON.stringify({ error: `Gemini API lỗi HTTP ${geminiRes.status}` }), {
				status: 502,
				headers: { ...corsHeaders, "Content-Type": "application/json" },
			});
		}

		const geminiJson = await geminiRes.json();
		const rawJson = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
		const parsed = JSON.parse(rawJson);

		return new Response(JSON.stringify(parsed), {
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
