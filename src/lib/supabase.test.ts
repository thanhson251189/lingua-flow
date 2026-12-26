import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

function createFakeStorage(entries: Record<string, string>): Storage {
	const map = new Map(Object.entries(entries));
	return {
		get length() {
			return map.size;
		},
		clear: () => map.clear(),
		getItem: (key) => map.get(key) ?? null,
		key: (index) => [...map.keys()][index] ?? null,
		removeItem: (key) => map.delete(key),
		setItem: (key, value) => map.set(key, value),
	};
}

describe("supabase lazy loader", () => {
	it("trả null khi chưa cấu hình biến môi trường Supabase", async () => {
		vi.stubEnv("VITE_SUPABASE_URL", "");
		vi.stubEnv("VITE_SUPABASE_ANON_KEY", "");
		const mod = await import("./supabase");
		expect(mod.isSupabaseConfigured).toBe(false);
		expect(mod.hasStoredSupabaseSession()).toBe(false);
		expect(await mod.getSupabaseClient()).toBeNull();
		expect(mod.getCachedSupabaseClient()).toBeNull();
	});

	it("nhận diện đúng phiên lưu trong localStorage và URL callback", async () => {
		vi.stubEnv("VITE_SUPABASE_URL", "https://demo.supabase.co");
		vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon-test-key");

		vi.stubGlobal("window", {
			location: { search: "", hash: "" },
			localStorage: createFakeStorage({}),
		});
		let mod = await import("./supabase");
		expect(mod.isSupabaseConfigured).toBe(true);
		expect(mod.hasStoredSupabaseSession()).toBe(false);

		vi.stubGlobal("window", {
			location: { search: "", hash: "" },
			localStorage: createFakeStorage({ "sb-demo-auth-token": '{"access_token":"abc"}' }),
		});
		expect(mod.hasStoredSupabaseSession()).toBe(true);

		vi.stubGlobal("window", {
			location: { search: "", hash: "#access_token=xyz&type=recovery" },
			localStorage: createFakeStorage({}),
		});
		expect(mod.hasStoredSupabaseSession()).toBe(true);

		vi.resetModules();
		vi.stubGlobal("window", {
			location: { search: "?code=123", hash: "" },
			localStorage: createFakeStorage({}),
		});
		mod = await import("./supabase");
		expect(mod.hasStoredSupabaseSession()).toBe(true);
	});
});
