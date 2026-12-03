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
						`Bạn là nhà văn và dịch giả văn học song ngữ giàu kinh nghiệm.`,
						`Viết một truyện ngắn cuốn hút trình độ ${body.level} bằng ngôn ngữ ${sourceLang} về chủ đề: "${body.topic ?? "Daily life"}".`,
						`Độ dài 8-12 câu tự nhiên, giàu hội thoại hoặc chi tiết đời thực phù hợp trình độ ${body.level}.`,
						`Khi dịch từng câu sang ${targetLang}, hãy đọc hiểu toàn bộ mạch truyện để:`,
						`- Dùng văn phong thuần Việt trôi chảy, giàu cảm xúc như người Việt kể chuyện/giao tiếp thật.`,
						`- Thống nhất đại từ xưng hô xuyên suốt cả bài (anh/cô ấy, tôi/cậu...).`,
						`- Dịch thoát ý, tránh dịch sát từng chữ hay câu bị động cứng nhắc kiểu dịch máy, nhưng vẫn tương ứng 1-1 với câu gốc.`,
						`Trả về DUY NHẤT JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
					].join("\n")
				: [
						`Bạn là dịch giả chuyên nghiệp. Đọc toàn bộ đoạn văn bản sau để nắm trọn mạch ý, giọng điệu và xưng hô, sau đó tách thành từng câu hoàn chỉnh và dịch từng câu sang ${targetLang}.`,
						`Yêu cầu bản dịch:`,
						`- Thuần Việt, tự nhiên, mượt mà như báo chí/văn học Việt Nam; tuyệt đối tránh lối dịch sát chữ, khô cứng.`,
						`- Giữ xưng hô và thuật ngữ nhất quán giữa các câu, đồng thời khớp 1-1 với câu gốc để người học đối chiếu song ngữ.`,
						`Văn bản gốc:\n"""${body.rawText ?? ""}"""`,
						`Trả về DUY NHẤT JSON: {"title": string, "description": string, "chapterTitle": string, "sentences": [{"original": string, "translation": string}]}`,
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
							temperature: body.mode === "topic" ? 0.7 : 0.2,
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

		const rawJson =
			(
				geminiJson as {
					candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
				}
			)?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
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
