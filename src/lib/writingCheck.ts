import type { Dialect, LocalLinter } from "harper.js";

const HARPER_VERSION =
	typeof __HARPER_VERSION__ === "string" && __HARPER_VERSION__.trim()
		? __HARPER_VERSION__.trim()
		: "3.2.0";

export const HARPER_WASM_URL = `https://cdn.jsdelivr.net/npm/harper.js@${HARPER_VERSION}/dist/harper_wasm_bg.wasm`;
const HARPER_CACHE_NAME = "linguaflow-harper-wasm-v1";
export const HARPER_MAX_TEXT_LENGTH = 2500;

export type HarperPackState = "cached" | "missing";

export interface WritingSuggestion {
	label: string;
	kind: "replace" | "remove" | "insert";
}

export interface WritingIssue {
	start: number;
	end: number;
	original: string;
	message: string;
	kind: string;
	suggestions: WritingSuggestion[];
}

interface RawHarperLint {
	span(): { start: number; end: number };
	get_problem_text(): string;
	message(): string;
	lint_kind(): string;
	suggestions(): Array<{ get_replacement_text(): string; kind(): number }>;
	free?: () => void;
}

// Chỉ hiện các nhóm lỗi cơ học dễ hành động; bỏ qua gợi ý phong cách/đọc hiểu dễ gây nhiễu.
const FOCUS_KINDS = new Set([
	"Agreement",
	"Capitalization",
	"Grammar",
	"Nonstandard",
	"Punctuation",
	"Spelling",
	"Typo",
	"Usage",
	"WordChoice",
	"WordOrder",
]);

let linterPromise: Promise<LocalLinter> | null = null;
let linterDialect: string | null = null;
let cachedObjectUrl: string | null = null;

function isCacheAvailable(): boolean {
	return typeof caches !== "undefined";
}

export async function getHarperPackState(): Promise<HarperPackState> {
	if (!isCacheAvailable()) return "missing";
	try {
		const cache = await caches.open(HARPER_CACHE_NAME);
		return (await cache.match(HARPER_WASM_URL)) ? "cached" : "missing";
	} catch (error) {
		console.warn("Không đọc được cache gói kiểm tra viết:", error);
		return "missing";
	}
}

async function fetchWasmResponse(): Promise<Response> {
	if (isCacheAvailable()) {
		const cache = await caches.open(HARPER_CACHE_NAME);
		const hit = await cache.match(HARPER_WASM_URL);
		if (hit) return hit;
		const response = await fetch(HARPER_WASM_URL, { cache: "no-store" });
		if (!response.ok) throw new Error(`Không tải được gói kiểm tra viết (${response.status}).`);
		await cache.put(HARPER_WASM_URL, response.clone());
		return response;
	}
	const response = await fetch(HARPER_WASM_URL);
	if (!response.ok) throw new Error(`Không tải được gói kiểm tra viết (${response.status}).`);
	return response;
}

/** Tải gói WASM về Cache Storage (nếu có) để lần sau dùng offline. */
export async function downloadHarperPack(): Promise<void> {
	const response = await fetchWasmResponse();
	if (!response.ok) throw new Error("Không tải được gói kiểm tra viết.");
}

export async function removeHarperPack(): Promise<void> {
	if (linterPromise) {
		const old = linterPromise;
		linterPromise = null;
		linterDialect = null;
		try {
			(await old).dispose();
		} catch (error) {
			console.warn("Không giải phóng được bộ kiểm tra viết cũ:", error);
		}
	}
	if (cachedObjectUrl) {
		URL.revokeObjectURL(cachedObjectUrl);
		cachedObjectUrl = null;
	}
	if (isCacheAvailable()) {
		const cache = await caches.open(HARPER_CACHE_NAME);
		await cache.delete(HARPER_WASM_URL);
	}
}

async function getWasmObjectUrl(): Promise<string> {
	if (cachedObjectUrl) return cachedObjectUrl;
	const response = await fetchWasmResponse();
	const bytes = await response.arrayBuffer();
	cachedObjectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/wasm" }));
	return cachedObjectUrl;
}

async function getLinter(dialectKey: string): Promise<LocalLinter> {
	if (linterPromise && linterDialect === dialectKey) return linterPromise;
	if (linterPromise) {
		const old = linterPromise;
		linterPromise = null;
		try {
			(await old).dispose();
		} catch {
			// Bỏ qua lỗi giải phóng bộ kiểm tra cũ; instance mới vẫn dùng được.
		}
	}
	const created = (async () => {
		const harper = await import("harper.js");
		const binary = harper.createBinaryModuleFromUrl(await getWasmObjectUrl(), "full");
		const dialect: Dialect =
			dialectKey === "en-GB"
				? harper.Dialect.British
				: dialectKey === "en-AU"
					? harper.Dialect.Australian
					: harper.Dialect.American;
		const linter = new harper.LocalLinter({ binary, dialect });
		await linter.setup();
		return linter;
	})();
	linterDialect = dialectKey;
	linterPromise = created;
	try {
		return await created;
	} catch (error) {
		if (linterPromise === created) {
			linterPromise = null;
			linterDialect = null;
		}
		throw error;
	}
}

function suggestionKind(kind: number): WritingSuggestion["kind"] {
	if (kind === 1) return "remove";
	if (kind === 2) return "insert";
	return "replace";
}

export function toWritingIssues(lints: readonly RawHarperLint[]): WritingIssue[] {
	const issues: WritingIssue[] = [];
	for (const lint of lints) {
		const kind = lint.lint_kind();
		if (!FOCUS_KINDS.has(kind)) continue;
		const span = lint.span();
		const original = lint.get_problem_text();
		const suggestions = lint.suggestions().map((item) => ({
			label: item.get_replacement_text(),
			kind: suggestionKind(item.kind()),
		}));
		issues.push({
			start: span.start,
			end: span.end,
			original,
			message: lint.message(),
			kind,
			suggestions,
		});
	}
	return issues.sort((a, b) => a.start - b.start || a.end - b.end).slice(0, 5);
}

/**
 * Thay một gợi ý vào câu theo đúng span.
 * insert: chèn sau span; remove: xoá span; replace: thay span bằng chữ gợi ý.
 */
export function applyWritingSuggestion(
	text: string,
	issue: Pick<WritingIssue, "start" | "end">,
	suggestion: WritingSuggestion,
): string {
	// Harper span tính theo Unicode scalar (code point), còn String.slice tính UTF-16 code unit.
	// Emoji trước lỗi sẽ làm lệch chỉ số nếu cắt trực tiếp; quy đổi qua Array.from trước.
	const chars = Array.from(text);
	if (issue.start < 0 || issue.end < issue.start || issue.end > chars.length) return text;
	if (suggestion.kind === "insert") {
		return chars.slice(0, issue.end).join("") + suggestion.label + chars.slice(issue.end).join("");
	}
	const replacement = suggestion.kind === "remove" ? "" : suggestion.label;
	return chars.slice(0, issue.start).join("") + replacement + chars.slice(issue.end).join("");
}

export async function checkWritingWithHarper(
	text: string,
	dialectKey = "en-US",
): Promise<WritingIssue[]> {
	if (text.length > HARPER_MAX_TEXT_LENGTH) {
		throw new Error(`Chỉ kiểm tra nhanh câu tối đa ${HARPER_MAX_TEXT_LENGTH} ký tự.`);
	}
	if (!text.trim()) return [];
	const linter = await getLinter(dialectKey);
	const lints = (await linter.lint(text, { language: "plaintext" })) as unknown as RawHarperLint[];
	const issues = toWritingIssues(lints);
	for (const lint of lints) {
		try {
			lint.free?.();
		} catch {
			// Đã đọc xong dữ liệu; free chỉ để giải phóng bộ nhớ WASM.
		}
	}
	return issues;
}
