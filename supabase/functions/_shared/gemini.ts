/**
 * Danh sách model Gemini dùng chung cho mọi Edge Function.
 * Đồng bộ với src/lib/geminiModels.ts. Có thể override bằng secret GEMINI_MODELS
 * (danh sách cách nhau bởi dấu phẩy) mà không cần deploy lại code.
 */
const DEFAULT_MODELS = [
	"gemini-3.6-flash",
	"gemini-3.8-flash",
	"gemini-3.5-flash-lite",
	"gemini-2.5-flash",
];

export const GEMINI_MODELS = (Deno.env.get("GEMINI_MODELS") ?? DEFAULT_MODELS.join(","))
	.split(",")
	.map((model) => model.trim())
	.filter(Boolean);

export type GeminiResult =
	| { ok: true; data: Record<string, unknown> }
	| { ok: false; status: number; message: string };

/** Gọi Gemini và trả JSON đã parse; tự thử model kế tiếp khi model bị gỡ/không tồn tại. */
export async function generateGeminiJson(
	apiKey: string,
	prompt: string,
	temperature: number,
): Promise<GeminiResult> {
	let lastError = "Gemini API không phản hồi.";

	for (const model of GEMINI_MODELS) {
		let response: Response;
		try {
			response = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					signal: AbortSignal.timeout(45_000),
					body: JSON.stringify({
						contents: [{ parts: [{ text: prompt }] }],
						generationConfig: {
							responseMimeType: "application/json",
							temperature,
						},
					}),
				},
			);
		} catch (error) {
			lastError = `Không kết nối được Gemini API: ${
				error instanceof Error ? error.message : "lỗi mạng"
			}`;
			continue;
		}

		if (response.ok) {
			try {
				const payload = (await response.json()) as {
					candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
				};
				const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
				if (!raw) {
					lastError = "Gemini API không trả về nội dung.";
					continue;
				}
				const parsed: unknown = JSON.parse(raw);
				if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
					lastError = "Gemini trả về JSON không đúng cấu trúc đối tượng.";
					continue;
				}
				return { ok: true, data: parsed as Record<string, unknown> };
			} catch (error) {
				lastError = `Gemini trả về JSON không hợp lệ: ${
					error instanceof Error ? error.message : "parse lỗi"
				}`;
				continue;
			}
		}

		let detail = "";
		try {
			const errBody = (await response.json()) as { error?: { message?: string } };
			detail = errBody.error?.message ?? "";
		} catch {
			// Body lỗi không phải JSON
		}
		lastError = detail
			? `Gemini API lỗi HTTP ${response.status}: ${detail}`
			: `Gemini API lỗi HTTP ${response.status}`;

		const isModelUnavailable =
			response.status === 404 ||
			/model.*not found|not found for api version|deprecated|retired|no longer available/i.test(
				detail,
			);
		if (!isModelUnavailable) {
			return { ok: false, status: 502, message: lastError };
		}
	}

	return { ok: false, status: 502, message: lastError };
}
