import { updateCloudChapter } from "./cloudSync";
import { fetchWithTimeout } from "./http";
import {
	getCachedSupabaseClient,
	getSupabaseClient,
	hasStoredSupabaseSession,
	isSupabaseConfigured,
} from "./supabase";

/**
 * Danh sách model Gemini dùng chung cho phía client.
 * Bản mirror phía Edge Functions nằm ở supabase/functions/_shared/gemini.ts.
 * Có thể override khi build bằng biến môi trường VITE_GEMINI_MODELS (cách nhau bởi dấu phẩy).
 */
const DEFAULT_GEMINI_MODELS = [
	"gemini-3.8-flash",
	"gemini-3.6-flash",
	"gemini-3.5-flash-lite",
	"gemini-2.5-flash",
];

const envModels = (import.meta.env as Record<string, string | undefined>).VITE_GEMINI_MODELS?.split(
	",",
)
	.map((model) => model.trim())
	.filter(Boolean);

const GEMINI_MODELS: readonly string[] =
	envModels && envModels.length > 0 ? envModels : DEFAULT_GEMINI_MODELS;

const GEMINI_TIMEOUT_MS = 45_000;
/** Giới hạn chờ Edge Function (ms): máy chủ im lặng thì ngắt để rơi về phương án dự phòng. */
export const EDGE_LOOKUP_TIMEOUT_MS = 20_000;
export const EDGE_STORY_TIMEOUT_MS = 45_000;
export const EDGE_CHAPTER_TIMEOUT_MS = 60_000;

interface EdgeInvokeResult<T> {
	data: T | null;
	errorMessage: string | null;
}

/**
 * Seam vận chuyển cho mọi tác vụ AI (Supabase Edge Function, Gemini REST API,
 * và cập nhật bản dịch chương cá nhân lên cloud). Tách riêng để kiểm thử
 * nghiệp vụ bằng adapter trong bộ nhớ thay vì mock global fetch/supabase.
 */
export interface AiTransport {
	canInvokeEdge(): Promise<boolean>;
	invokeEdge<T>(
		fnName: string,
		body: Record<string, unknown>,
		timeoutMs: number,
	): Promise<EdgeInvokeResult<T>>;
	callGeminiJson<T>(apiKey: string, prompt: string, temperature: number): Promise<T>;
	updateCloudChapterSentences?(
		chapterId: string,
		sentences: Array<{ id: string; original: string; translation: string }>,
	): Promise<void>;
}

/** Rút thông điệp lỗi tiếng Việt thực từ lỗi Edge Function (thay vì luôn đổ lỗi cho API key). */
async function extractEdgeError(error: unknown): Promise<string> {
	if (error && typeof error === "object" && "context" in error) {
		const context = (error as { context?: unknown }).context;
		if (context instanceof Response) {
			try {
				const body = (await context.clone().json()) as { error?: unknown };
				if (typeof body.error === "string" && body.error.trim()) {
					return body.error.trim();
				}
			} catch {
				// Body không phải JSON, rơi về message mặc định
			}
		}
	}
	return error instanceof Error && error.message ? error.message : "Máy chủ AI đang gặp lỗi.";
}

function friendlyGeminiError(status: number, detail: string): string {
	if (
		status === 401 ||
		status === 403 ||
		/api[\s_-]?key|invalid key|permission|unauth/i.test(detail)
	) {
		return "Gemini API Key chưa đúng hoặc không còn hiệu lực. Hãy kiểm tra lại trong Cài đặt.";
	}
	if (status === 400) {
		return "Yêu cầu gửi AI không hợp lệ hoặc văn bản quá dài. Hãy giảm số câu mỗi đợt dịch trong Cài đặt rồi thử lại.";
	}
	if (status === 429 || /quota|rate limit|resource exhausted/i.test(detail)) {
		return "Gemini API đang tạm hết lượt miễn phí. Hãy thử lại sau vài phút.";
	}
	if (status >= 500) {
		return "Dịch vụ AI đang tạm bận. Hãy thử lại sau ít phút.";
	}
	return "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.";
}

function isModelUnavailableError(status: number, detail: string): boolean {
	if (status === 404) {
		return true;
	}
	return /model.*not found|not found for api version|deprecated|retired|no longer available/i.test(
		detail,
	);
}

function supportsTemperature(model: string): boolean {
	return /^gemini-(?:1\.5|2\.)/i.test(model);
}

/**
 * Rút object JSON từ câu trả lời model: chấp nhận JSON thuần, fenced ```json,
 * hoặc JSON lẫn trong văn bản. Trả null nếu không có object hợp lệ.
 */
export function parseJsonObjectLoose(raw: string): Record<string, unknown> | null {
	const text = raw.trim();
	if (!text) return null;
	const candidates = [text];
	const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
	if (fence?.[1]) candidates.unshift(fence[1].trim());
	const first = text.indexOf("{");
	const last = text.lastIndexOf("}");
	if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
	for (const candidate of candidates) {
		try {
			const parsed: unknown = JSON.parse(candidate);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				return parsed as Record<string, unknown>;
			}
		} catch {
			// thử ứng viên kế tiếp
		}
	}
	return null;
}

/** Chuỗi an toàn từ JSON model: đúng kiểu string, cắt khoảng trắng và giới hạn độ dài. */
export function asTrimmedText(value: unknown, maxLength = 600): string {
	return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error ? error.message : fallback;
}

interface GeminiModelState {
	lastWorkingModel: string | null;
}

function getOrderedGeminiModels(modelState: GeminiModelState): readonly string[] {
	const last = modelState.lastWorkingModel;
	if (!last || !GEMINI_MODELS.includes(last)) {
		return GEMINI_MODELS;
	}
	return [last, ...GEMINI_MODELS.filter((m) => m !== last)];
}

async function callGeminiJsonWithState<T>(
	modelState: GeminiModelState,
	apiKey: string,
	prompt: string,
	temperature: number,
): Promise<T> {
	let lastError = "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.";

	for (const model of getOrderedGeminiModels(modelState)) {
		let response: Response;
		try {
			const generationConfig: Record<string, unknown> = {
				responseMimeType: "application/json",
			};
			if (supportsTemperature(model)) {
				generationConfig.temperature = temperature;
			}
			response = await fetchWithTimeout(
				`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"x-goog-api-key": apiKey,
					},
					body: JSON.stringify({
						contents: [{ parts: [{ text: prompt }] }],
						generationConfig,
					}),
				},
				GEMINI_TIMEOUT_MS,
			);
		} catch (error) {
			const isTimeout =
				error instanceof DOMException &&
				(error.name === "TimeoutError" || error.name === "AbortError");
			throw new Error(
				isTimeout
					? "Dịch vụ AI phản hồi quá chậm (quá 45 giây). Hãy giảm số câu mỗi đợt dịch trong Cài đặt rồi thử lại."
					: "Không kết nối được với dịch vụ AI. Kiểm tra kết nối mạng rồi thử lại.",
			);
		}

		if (response.ok) {
			try {
				const payload = (await response.json()) as {
					candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
				};
				const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
				if (!raw) {
					lastError = "AI không trả về nội dung. Hãy thử lại.";
					continue;
				}
				const parsed = parseJsonObjectLoose(raw);
				if (!parsed) {
					lastError = "AI trả về dữ liệu không đúng định dạng. Hãy thử lại.";
					continue;
				}
				modelState.lastWorkingModel = model;
				return parsed as T;
			} catch (error) {
				console.warn(`Phản hồi JSON từ Gemini (${model}) không hợp lệ:`, error);
				lastError = "AI trả về dữ liệu không đúng định dạng. Hãy thử lại.";
				continue;
			}
		}

		let detail = "";
		try {
			const errJson = (await response.json()) as { error?: { message?: string } };
			detail = errJson.error?.message ?? "";
		} catch {
			// Bỏ qua nếu body lỗi không phải JSON
		}

		lastError = friendlyGeminiError(response.status, detail);
		if (!isModelUnavailableError(response.status, detail)) {
			throw new Error(lastError);
		}
	}

	throw new Error(lastError);
}

/** Adapter mặc định: gọi Supabase Edge Functions khi đã đăng nhập, Gemini REST API cho khóa cá nhân. */
export function createDefaultAiTransport(): AiTransport {
	const modelState: GeminiModelState = { lastWorkingModel: null };

	return {
		async canInvokeEdge() {
			if (!isSupabaseConfigured || (!getCachedSupabaseClient() && !hasStoredSupabaseSession())) {
				return false;
			}
			const supabase = await getSupabaseClient();
			if (!supabase) {
				return false;
			}
			try {
				const { data } = await supabase.auth.getSession();
				return Boolean(data.session);
			} catch (error) {
				console.warn("Không kiểm tra được phiên Supabase cho Edge Function:", error);
				return false;
			}
		},
		async invokeEdge<T>(fnName: string, body: Record<string, unknown>, timeoutMs: number) {
			const supabase = await getSupabaseClient();
			if (!supabase) {
				return { data: null, errorMessage: "Chưa cấu hình máy chủ AI." };
			}
			const { data, error } = await supabase.functions.invoke<T>(fnName, {
				body,
				timeout: timeoutMs,
			});
			if (error) {
				return { data: null, errorMessage: await extractEdgeError(error) };
			}
			return { data: data ?? null, errorMessage: null };
		},
		callGeminiJson<T>(apiKey: string, prompt: string, temperature: number) {
			return callGeminiJsonWithState<T>(modelState, apiKey, prompt, temperature);
		},
		async updateCloudChapterSentences(chapterId, sentences) {
			await updateCloudChapter(chapterId, { sentences });
		},
	};
}

export const defaultAiTransport: AiTransport = createDefaultAiTransport();

/** Kiểm tra nhanh Gemini API Key có hoạt động không (dùng cho nút Kiểm tra trong Cài đặt). */
export async function verifyGeminiApiKey(
	apiKey: string,
	transport: AiTransport = defaultAiTransport,
): Promise<{ ok: boolean; message: string }> {
	const trimmed = apiKey.trim();
	if (!trimmed) {
		return { ok: false, message: "Hãy nhập Gemini API Key trước khi kiểm tra." };
	}
	try {
		await transport.callGeminiJson<{ ok?: boolean }>(
			trimmed,
			'Chỉ trả về JSON hợp lệ: {"ok": true}',
			0,
		);
		return { ok: true, message: "Khóa hợp lệ — bạn đã có thể dùng đầy đủ tính năng AI." };
	} catch (error) {
		return {
			ok: false,
			message: error instanceof Error ? error.message : "Không kiểm tra được khóa lúc này.",
		};
	}
}
