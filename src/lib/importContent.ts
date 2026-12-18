import { strFromU8, unzipSync } from "fflate";
import type { Book, CefrLevel, CoverAccent } from "../types/models";
import { splitRawTextToSentences } from "./text";

export type ImportFormat = "txt" | "srt" | "vtt" | "epub";

export interface ImportedSentence {
	original: string;
	audioStart?: number;
	audioEnd?: number;
}

export interface ImportedChapter {
	id: string;
	title: string;
	sentences: ImportedSentence[];
}

export interface ImportedDocument {
	format: ImportFormat;
	title: string;
	fileName: string;
	chapters: ImportedChapter[];
	warnings: string[];
	totalSentences: number;
}

export const IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_SENTENCES = 4000;
/** Chặn ZIP bomb: tổng và từng mục sau giải nén đều có trần. */
export const IMPORT_MAX_EPUB_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
const IMPORT_MAX_EPUB_ENTRY_BYTES = 32 * 1024 * 1024;
export const IMPORT_ACCEPT =
	".txt,.md,.srt,.vtt,.epub,text/plain,text/markdown,text/vtt,application/x-subrip,application/epub+zip";

const ACCENTS: CoverAccent[] = ["amber", "emerald", "indigo", "rose"];
const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	apos: "'",
	gt: ">",
	hellip: "…",
	laquo: "«",
	ldquo: "“",
	lsquo: "‘",
	lt: "<",
	mdash: "—",
	nbsp: " ",
	ndash: "–",
	quot: '"',
	raquo: "»",
	rdquo: "”",
	rsquo: "’",
};

function fileBaseName(fileName: string): string {
	const base = fileName.split(/[\\/]/).pop() ?? fileName;
	const withoutExt = base.replace(/\.[^.]+$/, "").trim();
	return withoutExt || "Bài đọc nhập";
}

export function decodeHtmlEntities(input: string): string {
	return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
		if (code.startsWith("#x") || code.startsWith("#X")) {
			const parsed = Number.parseInt(code.slice(2), 16);
			return Number.isFinite(parsed) && parsed > 0 && parsed <= 0x10ffff
				? String.fromCodePoint(parsed)
				: whole;
		}
		if (code.startsWith("#")) {
			const parsed = Number.parseInt(code.slice(1), 10);
			return Number.isFinite(parsed) && parsed > 0 && parsed <= 0x10ffff
				? String.fromCodePoint(parsed)
				: whole;
		}
		return NAMED_ENTITIES[code.toLowerCase()] ?? whole;
	});
}

export function htmlToPlainText(html: string): string {
	const withoutHidden = html
		.replace(/<!--[\s\S]*?-->/g, " ")
		.replace(/<(script|style|head|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
	const withBreaks = withoutHidden
		.replace(/<br\s*\/?>/gi, "\n\n")
		.replace(/<\/(?:p|div|section|article|li|h[1-6]|blockquote|tr)>/gi, "\n\n")
		.replace(/<hr\s*\/?>/gi, "\n\n");
	const stripped = withBreaks.replace(/<[^>]+>/g, "");
	return decodeHtmlEntities(stripped)
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

function cleanInlineMarkdown(line: string): string {
	return line
		.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/[*_~`>]+/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function finalizeDocument(
	format: ImportFormat,
	title: string,
	fileName: string,
	chapters: ImportedChapter[],
	warnings: string[],
): ImportedDocument {
	const totalSentences = chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
	if (totalSentences === 0) throw new Error("Không tìm thấy câu hợp lệ trong tệp này.");
	if (totalSentences > IMPORT_MAX_SENTENCES) {
		throw new Error(
			`Tệp có ${totalSentences} câu, vượt giới hạn ${IMPORT_MAX_SENTENCES} câu. Hãy chia nhỏ tệp rồi thử lại.`,
		);
	}
	return {
		format,
		title: title.trim() || fileBaseName(fileName),
		fileName,
		chapters,
		warnings,
		totalSentences,
	};
}

function sentencesFromBlocks(blocks: readonly string[]): string[] {
	const result: string[] = [];
	for (const block of blocks) {
		for (const sentence of splitRawTextToSentences(block)) {
			if (sentence.trim()) result.push(sentence.trim());
		}
	}
	return result;
}

/** TXT/MD: tách chương theo heading markdown (#, ##, ###), đoạn theo dòng trống. */
export function parsePlainText(rawText: string, fileName: string): ImportedDocument {
	const text = rawText
		.replace(/^\uFEFF/, "")
		.replace(/\r\n?/g, "\n")
		.trim();
	if (!text) throw new Error("Tệp văn bản đang trống.");
	const warnings: string[] = [];
	const chapters: ImportedChapter[] = [];
	let currentTitle: string | null = null;
	let buffer: string[] = [];
	let chapterIndex = 0;
	let sawHeading = false;

	const flushChapter = () => {
		const blocks = buffer
			.join("\n")
			.split(/\n\s*\n+/)
			.map((block) => block.trim())
			.filter(Boolean);
		const sentences = sentencesFromBlocks(blocks);
		if (sentences.length > 0) {
			chapterIndex += 1;
			chapters.push({
				id: `text-${chapterIndex}`,
				title:
					currentTitle ?? (chapterIndex === 1 ? fileBaseName(fileName) : `Chương ${chapterIndex}`),
				sentences: sentences.map((original) => ({ original })),
			});
		}
		buffer = [];
	};

	for (const rawLine of text.split("\n")) {
		const heading = rawLine.match(/^\s{0,3}#{1,3}\s+(.+?)\s*#*\s*$/);
		if (heading?.[1]) {
			flushChapter();
			currentTitle = cleanInlineMarkdown(heading[1]);
			sawHeading = true;
			continue;
		}
		buffer.push(cleanInlineMarkdown(rawLine));
	}
	flushChapter();
	if (chapters.length === 0) throw new Error("Không tìm thấy đoạn văn hợp lệ trong tệp.");
	if (chapters.length === 1 && !sawHeading)
		warnings.push("Không thấy tiêu đề chương — toàn bộ tệp được đưa vào một chương.");
	return finalizeDocument("txt", fileBaseName(fileName), fileName, chapters, warnings);
}

function parseTimestamp(raw: string): number {
	const parts = raw.trim().replace(",", ".").split(":").map(Number);
	if (parts.some((part) => !Number.isFinite(part))) return Number.NaN;
	let seconds = 0;
	for (const part of parts) seconds = seconds * 60 + part;
	return Math.round(seconds * 1000);
}

export interface TimedCue {
	startMs: number;
	endMs: number;
	text: string;
}

function cueTextToPlain(lines: readonly string[]): string {
	return htmlToPlainText(lines.join(" ")).replace(/\s+/g, " ").trim();
}

function parseTimedCues(rawText: string, format: "srt" | "vtt"): TimedCue[] {
	const text = rawText
		.replace(/^\uFEFF/, "")
		.replace(/\r\n?/g, "\n")
		.trim();
	const blocks = text.split(/\n\s*\n+/);
	const cues: TimedCue[] = [];
	for (const block of blocks) {
		let lines = block.split("\n").map((line) => line.trim());
		if (format === "vtt" && /^WEBVTT\b/i.test(lines[0] ?? "")) lines = lines.slice(1);
		const timingIndex = lines.findIndex((line) => line.includes("-->"));
		if (timingIndex < 0) continue;
		const timing = (lines[timingIndex] ?? "").match(
			/(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3})/,
		);
		if (!timing?.[1] || !timing[2]) continue;
		const startMs = parseTimestamp(timing[1]);
		const endMs = parseTimestamp(timing[2]);
		if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
		const cueText = cueTextToPlain(lines.slice(timingIndex + 1));
		if (cueText) cues.push({ startMs, endMs, text: cueText });
	}
	return cues;
}

/** SRT/VTT: mỗi cue giữ mốc thời gian và trở thành một câu; gộp dòng trong cue. */
export function parseSubtitle(
	rawText: string,
	fileName: string,
	format: "srt" | "vtt",
): ImportedDocument {
	const cues = parseTimedCues(rawText, format);
	if (cues.length === 0) {
		throw new Error(
			format === "srt"
				? "Không tìm thấy cue SRT hợp lệ. Kiểm tra mốc thời gian 00:00:01,000 --> 00:00:03,000."
				: "Không tìm thấy cue VTT hợp lệ. Kiểm tra khối WEBVTT và mốc 00:00:01.000 --> 00:00:03.000.",
		);
	}
	const warnings = [
		"V1 chưa gắn tệp audio: mốc thời gian được giữ để dùng khi có audio ở bản sau.",
	];
	const seen = new Set<string>();
	const sentences: ImportedSentence[] = [];
	for (const cue of cues) {
		const key = `${cue.startMs}-${cue.endMs}-${cue.text}`;
		if (seen.has(key)) continue;
		seen.add(key);
		sentences.push({ original: cue.text, audioStart: cue.startMs, audioEnd: cue.endMs });
	}
	return finalizeDocument(
		format,
		fileBaseName(fileName),
		fileName,
		[{ id: "subtitles-1", title: "Phụ đề", sentences }],
		warnings,
	);
}

function normalizeZipPath(path: string): string {
	const parts: string[] = [];
	for (const part of path.replace(/\\/g, "/").replace(/^\/+/, "").split("/")) {
		if (!part || part === ".") continue;
		if (part === "..") parts.pop();
		else parts.push(part);
	}
	return parts.join("/");
}

function attrsOf(tag: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	for (const match of tag.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
		const name = match[1]?.toLowerCase();
		if (name) attrs[name] = decodeHtmlEntities(match[2] ?? match[3] ?? "");
	}
	return attrs;
}

function dirname(path: string): string {
	const index = path.lastIndexOf("/");
	return index >= 0 ? path.slice(0, index) : "";
}

function resolveHref(baseFile: string, href: string): string {
	let cleaned = href.split("#")[0]?.split("?")[0] ?? "";
	try {
		cleaned = decodeURIComponent(cleaned);
	} catch {
		// giữ href gốc nếu chuỗi phần trăm hỏng
	}
	if (cleaned.startsWith("/")) return normalizeZipPath(cleaned);
	return normalizeZipPath(`${dirname(baseFile)}/${cleaned}`);
}

function firstHeading(html: string): string | null {
	const match = html.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i);
	const raw = match?.[1] ? htmlToPlainText(match[1]) : "";
	return raw.trim() || null;
}

function epubTitleFromOpf(opf: string): string | null {
	const match = opf.match(/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i);
	const raw = match?.[1] ? htmlToPlainText(match[1]) : "";
	return raw.trim() || null;
}

function parseEpubChapterXhtml(html: string): string[] {
	const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
	return htmlToPlainText(body)
		.split(/\n{2,}/)
		.map((block) => block.trim())
		.filter(Boolean);
}

/** EPUB (text-only): đọc container.xml → OPF → spine → XHTML; không dùng renderer. */
export function parseEpub(bytes: Uint8Array, fileName: string): ImportedDocument {
	let archive: Record<string, Uint8Array>;
	let totalUncompressed = 0;
	let tooLarge = false;
	try {
		archive = unzipSync(bytes, {
			filter(info) {
				totalUncompressed += info.originalSize;
				if (
					info.originalSize > IMPORT_MAX_EPUB_ENTRY_BYTES ||
					totalUncompressed > IMPORT_MAX_EPUB_UNCOMPRESSED_BYTES
				) {
					tooLarge = true;
					return false;
				}
				return true;
			},
		});
	} catch {
		throw new Error("Tệp EPUB không phải ZIP hợp lệ hoặc đã bị hỏng.");
	}
	if (tooLarge) {
		throw new Error("EPUB giải nén vượt giới hạn 64 MB — hãy dùng bản EPUB gọn hơn để nhập.");
	}
	const entries = new Map<string, Uint8Array>();
	const lowerEntries = new Map<string, Uint8Array>();
	for (const [path, data] of Object.entries(archive)) {
		const normalized = normalizeZipPath(path);
		if (!normalized) continue;
		entries.set(normalized, data);
		lowerEntries.set(normalized.toLowerCase(), data);
	}
	const readText = (path: string): string | null => {
		const fileBytes = entries.get(path) ?? lowerEntries.get(path.toLowerCase());
		return fileBytes ? strFromU8(fileBytes) : null;
	};
	const container = readText("META-INF/container.xml");
	if (!container)
		throw new Error("EPUB thiếu META-INF/container.xml — không thể xác định nội dung.");
	const rootPath = container.match(/<rootfile\b[^>]*full-path\s*=\s*["']([^"']+)["']/i)?.[1];
	if (!rootPath) throw new Error("EPUB thiếu rootfile trong container.xml.");
	const opfPath = normalizeZipPath(decodeHtmlEntities(rootPath));
	const opf = readText(opfPath);
	if (!opf) throw new Error("EPUB thiếu file OPF được chỉ định.");
	const manifest = new Map<string, string>();
	for (const match of opf.matchAll(/<item\b[^>]*>/gi)) {
		const attrs = attrsOf(match[0]);
		if (attrs.id && attrs.href) manifest.set(attrs.id, resolveHref(opfPath, attrs.href));
	}
	const spineIds: string[] = [];
	for (const match of opf.matchAll(/<itemref\b[^>]*>/gi)) {
		const attrs = attrsOf(match[0]);
		if (attrs.idref && attrs.linear !== "no") spineIds.push(attrs.idref);
	}
	if (spineIds.length === 0) throw new Error("EPUB không có mục nào trong spine.");
	const warnings: string[] = [];
	const chapters: ImportedChapter[] = [];
	for (const idref of spineIds) {
		const path = manifest.get(idref);
		if (!path) {
			warnings.push(`Bỏ qua spine idref "${idref}" vì thiếu trong manifest.`);
			continue;
		}
		const html = readText(path);
		if (!html) {
			warnings.push(`Bỏ qua chương thiếu tệp "${path}".`);
			continue;
		}
		const sentences = sentencesFromBlocks(parseEpubChapterXhtml(html));
		if (sentences.length === 0) continue;
		const title = firstHeading(html) ?? `Chương ${chapters.length + 1}`;
		chapters.push({
			id: `epub-${chapters.length + 1}`,
			title,
			sentences: sentences.map((original) => ({ original })),
		});
	}
	if (chapters.length === 0) throw new Error("Không đọc được chương nào có chữ từ EPUB này.");
	return finalizeDocument(
		"epub",
		epubTitleFromOpf(opf) ?? fileBaseName(fileName),
		fileName,
		chapters,
		warnings,
	);
}

export function importFormatForFileName(fileName: string): ImportFormat | null {
	const ext = fileName.toLowerCase().split(".").pop() ?? "";
	if (ext === "txt" || ext === "md") return "txt";
	if (ext === "srt") return "srt";
	if (ext === "vtt") return "vtt";
	if (ext === "epub") return "epub";
	return null;
}

/** Đọc bytes tệp người dùng chọn; mọi lỗi định dạng đều được đổi thành thông điệp tiếng Việt. */
export function parseImportedFile(fileName: string, bytes: Uint8Array): ImportedDocument {
	if (bytes.byteLength > IMPORT_MAX_FILE_BYTES) {
		throw new Error(
			`Tệp quá lớn (${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB). Giới hạn hiện tại là 10 MB.`,
		);
	}
	const format = importFormatForFileName(fileName);
	if (!format) throw new Error("Chỉ hỗ trợ TXT, MD, EPUB, SRT và VTT.");
	if (format === "epub") return parseEpub(bytes, fileName);
	const text = new TextDecoder("utf-8").decode(bytes);
	if (!text.trim()) throw new Error("Tệp đang trống.");
	if (format === "srt" || format === "vtt") return parseSubtitle(text, fileName, format);
	return parsePlainText(text, fileName);
}

function accentForTitle(title: string): CoverAccent {
	let sum = 0;
	for (const char of title) sum += char.codePointAt(0) ?? 0;
	return ACCENTS[sum % ACCENTS.length] ?? "amber";
}

/** Tạo Book custom từ tài liệu đã xem lại; không gọi AI, không tự đánh dấu từ đã biết. */
export function buildImportedBook(
	doc: ImportedDocument,
	options: { title: string; level: CefrLevel; chapterIds?: readonly string[]; now?: Date },
): Book {
	const selectedIds = options.chapterIds ? new Set(options.chapterIds) : null;
	const selected = doc.chapters.filter((chapter) => !selectedIds || selectedIds.has(chapter.id));
	if (selected.length === 0) throw new Error("Hãy chọn ít nhất một chương để tạo sách.");
	const title = options.title.trim() || doc.title;
	const now = options.now ?? new Date();
	return {
		id: `book-${crypto.randomUUID()}`,
		title,
		author: "Bài đọc của bạn",
		description: `Nhập từ ${doc.fileName} · ${doc.format.toUpperCase()} · ${doc.totalSentences} câu.`,
		level: options.level,
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: accentForTitle(title),
		createdAt: now.toISOString(),
		chapters: selected.map((chapter, chapterIndex) => ({
			id: `ch-${crypto.randomUUID()}`,
			orderIndex: chapterIndex,
			title: chapter.title,
			sentences: chapter.sentences.map((sentence, sentenceIndex) => ({
				id: `s-${chapterIndex + 1}-${sentenceIndex + 1}`,
				original: sentence.original,
				translation: "",
				...(sentence.audioStart !== undefined ? { audioStart: sentence.audioStart } : {}),
				...(sentence.audioEnd !== undefined ? { audioEnd: sentence.audioEnd } : {}),
			})),
		})),
	};
}
