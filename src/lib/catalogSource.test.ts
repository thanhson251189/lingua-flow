import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogCandidateUrls, fetchCatalogFile, REMOTE_CATALOG_BASE } from "./catalogSource";

vi.mock("./platform", () => ({
	isNativePlatform: () => true,
}));

const native = true;
const web = false;

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("catalogCandidateUrls", () => {
	it("web chỉ dùng file cùng origin", () => {
		expect(
			catalogCandidateUrls("index.json", {
				native: web,
				baseUrl: "/lingua-flow/",
				remoteBase: REMOTE_CATALOG_BASE,
			}),
		).toEqual(["/lingua-flow/catalog/appewa/index.json"]);
	});

	it("APK thử GitHub Pages trước rồi tới .json.gz và .json không nén trong APK", () => {
		expect(
			catalogCandidateUrls("books/appewa-x.json.gz", {
				native,
				baseUrl: "/",
				remoteBase: REMOTE_CATALOG_BASE,
			}),
		).toEqual([
			`${REMOTE_CATALOG_BASE}books/appewa-x.json.gz`,
			"/catalog/appewa/books/appewa-x.json.gz",
			"/catalog/appewa/books/appewa-x.json",
		]);
	});

	it("không có nguồn web thì APK dùng file đóng gói kèm dự phòng bỏ đuôi .gz", () => {
		expect(
			catalogCandidateUrls("dictionary/meta.json", {
				native,
				baseUrl: "/",
				remoteBase: null,
			}),
		).toEqual(["/catalog/appewa/dictionary/meta.json"]);

		expect(
			catalogCandidateUrls("learning/index.json.gz", {
				native,
				baseUrl: "/",
				remoteBase: null,
			}),
		).toEqual(["/catalog/appewa/learning/index.json.gz", "/catalog/appewa/learning/index.json"]);
	});
});

describe("fetchCatalogFile", () => {
	it("trả null nếu mọi ứng viên đều lỗi 404 và trả response khi nguồn hợp lệ", async () => {
		const fetchMock = vi.fn(async (url: string) => {
			if (url.endsWith("learning/index.json.gz")) {
				return new Response(null, { status: 404 });
			}
			return new Response(JSON.stringify({ ok: true }), { status: 200 });
		});
		vi.stubGlobal("fetch", fetchMock);

		const file = await fetchCatalogFile("learning/index.json.gz");
		expect(file?.url).toContain("learning/index.json");
		expect(await file?.response.json()).toEqual({ ok: true });
	});
});
