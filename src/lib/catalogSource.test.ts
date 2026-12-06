import { describe, expect, it } from "vitest";
import { catalogCandidateUrls, REMOTE_CATALOG_BASE } from "./catalogSource";

const native = true;
const web = false;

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

	it("APK thử GitHub Pages trước rồi mới tới file trong APK", () => {
		expect(
			catalogCandidateUrls("books/appewa-x.json.gz", {
				native,
				baseUrl: "/",
				remoteBase: REMOTE_CATALOG_BASE,
			}),
		).toEqual([
			`${REMOTE_CATALOG_BASE}books/appewa-x.json.gz`,
			"/catalog/appewa/books/appewa-x.json.gz",
		]);
	});

	it("không có nguồn web thì APK dùng file đóng gói", () => {
		expect(
			catalogCandidateUrls("dictionary/meta.json", {
				native,
				baseUrl: "/",
				remoteBase: null,
			}),
		).toEqual(["/catalog/appewa/dictionary/meta.json"]);
	});
});
