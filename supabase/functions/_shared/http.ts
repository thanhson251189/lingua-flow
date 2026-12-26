export const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});
}

/**
 * Đọc và kiểm tra giới hạn kích thước JSON request body trước khi parse,
 * trả 413 nếu quá lớn và 400 nếu JSON lỗi cú pháp (tránh OOM / HTTP 500 giả).
 */
export async function readJsonBody<T>(
	req: Request,
	maxBytes: number,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
	const contentLength = Number(req.headers.get("content-length") ?? "0");
	if (Number.isFinite(contentLength) && contentLength > maxBytes) {
		return { ok: false, response: jsonResponse({ error: "Dữ liệu gửi lên quá lớn." }, 413) };
	}
	let raw: string;
	try {
		raw = await req.text();
	} catch {
		return {
			ok: false,
			response: jsonResponse({ error: "Không đọc được nội dung yêu cầu." }, 400),
		};
	}
	if (new TextEncoder().encode(raw).length > maxBytes) {
		return { ok: false, response: jsonResponse({ error: "Dữ liệu gửi lên quá lớn." }, 413) };
	}
	try {
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {
				ok: false,
				response: jsonResponse({ error: "Dữ liệu JSON phải là đối tượng." }, 400),
			};
		}
		return { ok: true, data: parsed as T };
	} catch {
		return { ok: false, response: jsonResponse({ error: "Dữ liệu JSON không hợp lệ." }, 400) };
	}
}
