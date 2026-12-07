import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse } from "./http.ts";

export interface AuthenticatedCaller {
	userId: string;
	userClient: SupabaseClient;
	serviceClient: SupabaseClient | null;
}

/**
 * Xác thực JWT của người dùng thật (không chấp nhận anon key).
 * Trả về userClient (kèm RLS của user) và serviceClient cho các bảng cache dùng chung.
 */
export async function authenticate(
	req: Request,
): Promise<{ caller: AuthenticatedCaller } | { response: Response }> {
	const authHeader = req.headers.get("Authorization") ?? "";
	if (!/^bearer\s+\S+/i.test(authHeader)) {
		return { response: jsonResponse({ error: "Cần đăng nhập để dùng tính năng AI." }, 401) };
	}

	const supabaseUrl = Deno.env.get("SUPABASE_URL");
	const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
	if (!supabaseUrl || !anonKey) {
		return {
			response: jsonResponse(
				{ error: "Edge Function thiếu cấu hình SUPABASE_URL/SUPABASE_ANON_KEY." },
				500,
			),
		};
	}

	const token = authHeader.replace(/^bearer\s+/i, "").trim();
	const userClient = createClient(supabaseUrl, anonKey, {
		global: { headers: { Authorization: authHeader } },
		auth: { persistSession: false, autoRefreshToken: false },
	});

	const { data, error } = await userClient.auth.getUser(token);
	if (error || !data.user) {
		return {
			response: jsonResponse({ error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." }, 401),
		};
	}

	const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
	const serviceClient = serviceRoleKey
		? createClient(supabaseUrl, serviceRoleKey, {
				auth: { persistSession: false, autoRefreshToken: false },
			})
		: null;

	return {
		caller: {
			userId: data.user.id,
			userClient,
			serviceClient,
		},
	};
}

/**
 * Trừ hạn mức AI trong ngày riêng theo từng tính năng (`word`, `chapter`, `story`) qua RPC
 * `consume_ai_quota_by_feature` (fallback về `consume_ai_quota` cũ nếu chưa chạy migration mới).
 */
export async function consumeQuota(
	userClient: SupabaseClient,
	limit: number,
	feature: "word" | "chapter" | "story" = "word",
): Promise<Response | null> {
	let { error } = await userClient.rpc("consume_ai_quota_by_feature", {
		p_feature: feature,
		p_limit: limit,
	});
	if (error && /does not exist|schema cache|PGRST202|could not find/i.test(error.message ?? "")) {
		const fallback = await userClient.rpc("consume_ai_quota", { p_limit: limit });
		error = fallback.error;
	}
	if (!error) {
		return null;
	}

	const message = error.message ?? "";
	if (/quota/i.test(message)) {
		return jsonResponse(
			{
				error:
					"Bạn đã dùng hết hạn mức AI hôm nay cho tính năng này. Vui lòng thử lại vào ngày mai.",
			},
			429,
		);
	}
	if (/does not exist|schema cache|PGRST202|could not find/i.test(message)) {
		console.warn("Chưa chạy migration ai_usage, từ chối gọi AI để bảo vệ hạn mức:", message);
		return jsonResponse({ error: "Hệ thống hạn mức AI chưa sẵn sàng. Vui lòng thử lại sau." }, 503);
	}
	console.error("Không kiểm tra được hạn mức AI:", message);
	return jsonResponse(
		{ error: "Không thể kiểm tra hạn mức AI lúc này. Vui lòng thử lại sau." },
		503,
	);
}
