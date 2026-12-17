import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupDictionaryWordDetailed } from "./dictionary";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function jsonResponse(body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status: 200,
		headers: { "Content-Type": "application/json" },
	});
}

describe("lookupDictionaryWordDetailed — lemma fallback", () => {
	it("went không có exact thì tìm go; exact match vẫn thắng khi có", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				if (url.endsWith("/dictionary/w.json.gz")) {
					return jsonResponse({
						went: { word: "went", meanings: [{ translations: ["đã đi"] }] },
					});
				}
				if (url.endsWith("/dictionary/g.json.gz")) {
					return jsonResponse({ go: { word: "go", meanings: [{ translations: ["đi"] }] } });
				}
				return jsonResponse({});
			}),
		);

		// Có exact: trả "went" (không nhảy sang go).
		const exact = await lookupDictionaryWordDetailed("went");
		expect(exact.status).toBe("found");
		if (exact.status === "found") expect(exact.entry.word).toBe("went");

		// Exact "running" không có trong chunk r: rơi về run (nếu có) — ở đây gói r rỗng,
		// nên dùng "studies" → gói s có study để kiểm tra thực sự đi qua lemma.
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: RequestInfo | URL) => {
				const url = String(input);
				if (url.endsWith("/dictionary/s.json.gz")) {
					return jsonResponse({
						study: { word: "study", meanings: [{ translations: ["học"] }] },
					});
				}
				return jsonResponse({});
			}),
		);
		const lemma = await lookupDictionaryWordDetailed("studies");
		expect(lemma.status).toBe("found");
		// exact "studies" không có → thử lemma study.
		if (lemma.status === "found") expect(lemma.entry.word).toBe("study");
	});
});
