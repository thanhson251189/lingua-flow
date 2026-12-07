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

export const GEMINI_MODELS: readonly string[] =
	envModels && envModels.length > 0 ? envModels : DEFAULT_GEMINI_MODELS;
