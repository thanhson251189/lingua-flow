/**
 * Danh sách model Gemini dùng chung cho mọi Edge Function.
 * Đồng bộ với src/lib/aiTransport.ts. Có thể override bằng secret GEMINI_MODELS
 * (danh sách cách nhau bởi dấu phẩy) mà không cần deploy lại code.
 */
const DEFAULT_MODELS = [
	"gemini-3.8-flash",
	"gemini-3.6-flash",
	"gemini-3.5-flash-lite",
	"gemini-2.5-flash",
];

const rawEnvModels = Deno.env
	.get("GEMINI_MODELS")
	?.split(",")
	.map((model) => model.trim())
	.filter(Boolean);

export const GEMINI_MODELS =
	rawEnvModels && rawEnvModels.length > 0 ? rawEnvModels : DEFAULT_MODELS;

const LANG_CODE_PATTERN = /^[a-z]{2,5}(?:-[a-z0-9]{2,8})?$/i;

/** Chuẩn hóa mã ngôn ngữ để tránh chèn chỉ thị lạ vào prompt. */
export function sanitizeLangCode(raw: unknown, fallback: string): string {
	if (typeof raw !== "string") {
		return fallback;
	}
	const trimmed = raw.trim();
	return LANG_CODE_PATTERN.test(trimmed) ? trimmed : fallback;
}

/** Làm sạch chuỗi metadata ngắn (tên sách, chủ đề) trước khi nhúng vào prompt. */
export function sanitizePromptLabel(raw: unknown, maxLength: number): string {
	if (typeof raw !== "string") {
		return "";
	}
	let cleaned = "";
	for (const ch of raw) {
		const code = ch.charCodeAt(0);
		cleaned += code < 0x20 || code === 0x7f ? " " : ch;
	}
	return cleaned
		.replace(/["`\\]/g, "'")
		.trim()
		.slice(0, maxLength);
}

/** Chỉ truyền `temperature` cho dòng 1.5/2.x; dòng Gemini 3.5+ đã bỏ tham số này. */
function supportsTemperature(model: string): boolean {
	return /^gemini-(?:1\.5|2\.)/i.test(model);
}

let lastWorkingModel: string | null = null;

function orderedModels(): string[] {
	if (!lastWorkingModel || !GEMINI_MODELS.includes(lastWorkingModel)) {
		return GEMINI_MODELS;
	}
	return [lastWorkingModel, ...GEMINI_MODELS.filter((m) => m !== lastWorkingModel)];
}

export type GeminiResult =
	| { ok: true; data: Record<string, unknown> }
	| { ok: false; status: number; message: string };

/** Gỡ markdown fence (```json ... ```) và cắt đối tượng JSON đầu tiên nếu model bọc chữ phụ. */
function parseJsonObjectLoose(raw: string): Record<string, unknown> | null {
	const trimmed = raw.trim();
	const stripped = trimmed
		.replace(/^```(?:json)?\s*/i, "")
		.replace(/\s*```$/i, "")
		.trim();
	const candidates = [trimmed, stripped];
	const firstBrace = stripped.indexOf("{");
	const lastBrace = stripped.lastIndexOf("}");
	if (firstBrace >= 0 && lastBrace > firstBrace) {
		candidates.push(stripped.slice(firstBrace, lastBrace + 1));
	}
	for (const candidate of candidates) {
		if (!candidate) continue;
		try {
			const parsed: unknown = JSON.parse(candidate);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				return parsed as Record<string, unknown>;
			}
		} catch {
			// Thử ứng viên tiếp theo
		}
	}
	return null;
}

/** Gọi Gemini và trả JSON đã parse; tự thử model kế tiếp khi model bị gỡ/không tồn tại. */
export async function generateGeminiJson(
	apiKey: string,
	prompt: string,
	temperature: number,
): Promise<GeminiResult> {
	let lastError = "Gemini API không phản hồi.";

	for (const model of orderedModels()) {
		let response: Response;
		try {
			const generationConfig: Record<string, unknown> = {
				responseMimeType: "application/json",
			};
			if (supportsTemperature(model)) {
				generationConfig.temperature = temperature;
			}
			response = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"x-goog-api-key": apiKey,
					},
					signal: AbortSignal.timeout(45_000),
					body: JSON.stringify({
						contents: [{ parts: [{ text: prompt }] }],
						generationConfig,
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
				const parsed = parseJsonObjectLoose(raw);
				if (!parsed) {
					lastError = "Gemini trả về JSON không đúng cấu trúc đối tượng.";
					continue;
				}
				lastWorkingModel = model;
				return { ok: true, data: parsed };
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
		if (detail) {
			console.error(`Gemini API lỗi HTTP ${response.status} (model ${model}):`, detail);
		}
		lastError = `Gemini API tạm thời gặp lỗi (HTTP ${response.status}).`;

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
