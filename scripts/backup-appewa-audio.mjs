/**
 * Tải toàn bộ audio sách EWA về ổ đĩa để BACKUP CÁ NHÂN.
 *
 * - Không đưa audio vào git/GitHub (dữ liệu có bản quyền EWA, ~27 GB).
 * - Dùng được khi URL EWA còn sống; chạy lại nhiều lần để resume.
 * - Chạy: node scripts/backup-appewa-audio.mjs
 * - Tuỳ chọn: --out=data/appewa-audio --concurrency=4 --retries=3 --limit=N
 * - Kết quả: <out>/<bookId>.mp3 (hoặc .m4a) + manifest.json (size + sha256)
 */
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	statSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = path.join(ROOT, "public", "catalog", "appewa", "index.json");
const arg = (name, fallback) => {
	const hit = process.argv.slice(2).find((value) => value.startsWith(`--${name}=`));
	return hit ? hit.slice(hit.indexOf("=") + 1) : fallback;
};
const OUT = path.resolve(ROOT, arg("out", "data/appewa-audio"));
const CONCURRENCY = Math.max(1, Math.min(8, Number(arg("concurrency", "4")) || 4));
const RETRIES = Math.max(1, Number(arg("retries", "3")) || 3);
const LIMIT = Number(arg("limit", "0")) || 0;
const MANIFEST_FILE = path.join(OUT, "manifest.json");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const index = JSON.parse(readFileSync(INDEX, "utf8"));
const targets = LIMIT > 0 ? index.slice(0, LIMIT) : index;
mkdirSync(OUT, { recursive: true });

let manifest = {
	version: 1,
	source: "public/catalog/appewa/index.json",
	generatedAt: new Date().toISOString(),
	total: index.length,
	books: {},
};
if (existsSync(MANIFEST_FILE)) {
	try {
		const old = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"));
		if (old?.books && typeof old.books === "object") manifest = old;
	} catch {
		console.warn("manifest.json cũ không đọc được — bỏ qua, sẽ tạo mới.");
	}
}

const existingByBase = new Map();
for (const name of existsSync(OUT) ? readdirSync(OUT) : []) {
	const matched = name.match(/^(appewa-[0-9a-f-]+)\.(mp3|m4a)$/i);
	if (matched) existingByBase.set(matched[1], name);
}

function recordFromDisk(id) {
	const file = existingByBase.get(id);
	if (!file) return null;
	try {
		const full = path.join(OUT, file);
		const size = statSync(full).size;
		if (size < 1024) return null;
		const buffer = readFileSync(full);
		return {
			file,
			bytes: size,
			sha256: createHash("sha256").update(buffer).digest("hex"),
			contentType: "",
			audioUrl: "",
			downloadedAt: new Date().toISOString(),
		};
	} catch {
		return null;
	}
}

function isDone(book) {
	const rec = manifest.books[book.id];
	if (!rec?.file) return false;
	const full = path.join(OUT, rec.file);
	return existsSync(full) && statSync(full).size === rec.bytes;
}

function extensionFor(buffer, contentType) {
	const head = buffer.subarray(0, 12).toString("latin1");
	if (head.startsWith("ID3") || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return ".mp3";
	if (head.slice(4, 8) === "ftyp") return ".m4a";
	if (/audio\/(mpeg|mp3)/i.test(contentType || "")) return ".mp3";
	return ".mp3";
}

async function downloadBook(book) {
	let lastError;
	for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
		try {
			const res = await fetch(book.audioUrl, {
				signal: AbortSignal.timeout(180000),
				headers: { Accept: "audio/*,*/*" },
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const buffer = Buffer.from(await res.arrayBuffer());
			if (buffer.length < 1024) throw new Error(`file quá nhỏ: ${buffer.length} byte`);
			const contentType = res.headers.get("content-type") || "";
			const ext = extensionFor(buffer, contentType);
			const file = book.id + ext;
			const tmp = path.join(OUT, `${file}.part`);
			writeFileSync(tmp, buffer);
			renameSync(tmp, path.join(OUT, file));
			return {
				file,
				bytes: buffer.length,
				sha256: createHash("sha256").update(buffer).digest("hex"),
				contentType,
				audioUrl: book.audioUrl,
				level: book.level,
				downloadedAt: new Date().toISOString(),
			};
		} catch (error) {
			lastError = error;
			if (attempt < RETRIES) await sleep(1000 * attempt);
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function saveManifest() {
	const records = Object.values(manifest.books);
	manifest.generatedAt = new Date().toISOString();
	manifest.total = index.length;
	manifest.downloaded = records.length;
	manifest.totalBytes = records.reduce((sum, rec) => sum + (rec.bytes || 0), 0);
	writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2));
}

function tsvCell(value) {
	return String(value ?? "")
		.replace(/[\t\r\n]+/g, " ")
		.trim();
}

/** Bảng tra cứu dễ đọc cho người: sách nào → file audio nào. Có BOM để Excel đọc tiếng Việt. */
function writeAudioIndex() {
	const rows = index
		.filter((book) => manifest.books[book.id])
		.map((book) => ({ book, rec: manifest.books[book.id] }))
		.sort((a, b) => {
			const byLevel = String(a.book.level || "").localeCompare(String(b.book.level || ""));
			if (byLevel !== 0) return byLevel;
			return String(a.book.title || "").localeCompare(String(b.book.title || ""), "vi");
		})
		.map(({ book, rec }) =>
			[book.title || "", book.level || "", book.id, rec.file, rec.bytes ?? "", rec.sha256 || ""]
				.map(tsvCell)
				.join("\t"),
		);
	const header = ["title", "level", "id", "file", "bytes", "sha256"].join("\t");
	writeFileSync(
		path.join(OUT, "audio-index.tsv"),
		`\uFEFF${[header, ...rows].join("\n")}\n`,
		"utf8",
	);
	console.log(`audio-index.tsv: ${rows.length} dòng`);
}

let cursor = 0;
let done = 0;
let skipped = 0;
let downloadedBytes = 0;
let failed = 0;
const failures = [];
const startedAt = Date.now();

function logProgress() {
	const seconds = Math.max(1, (Date.now() - startedAt) / 1000);
	const gb = downloadedBytes / 1e9;
	console.log(
		"progress " +
			done +
			"/" +
			targets.length +
			" · " +
			gb.toFixed(2) +
			" GB mới · " +
			(gb / (seconds / 3600)).toFixed(1) +
			" GB/h · skip " +
			skipped +
			" · fail " +
			failed,
	);
}

async function worker() {
	while (cursor < targets.length) {
		const book = targets[cursor++];
		if (isDone(book)) {
			skipped += 1;
			done += 1;
			if (done % 50 === 0) logProgress();
			continue;
		}
		const rec = recordFromDisk(book.id);
		if (rec && rec.bytes > 1024) {
			manifest.books[book.id] = { ...rec, level: book.level, audioUrl: book.audioUrl };
			skipped += 1;
			done += 1;
			continue;
		}
		try {
			const rec = await downloadBook(book);
			manifest.books[book.id] = rec;
			downloadedBytes += rec.bytes;
			existingByBase.set(book.id, rec.file);
		} catch (error) {
			failed += 1;
			failures.push({ id: book.id, title: book.title, error: String(error?.message || error) });
			console.error(`FAIL ${book.id}: ${error?.message || error}`);
		}
		done += 1;
		if (done % 10 === 0) saveManifest();
		if (done % 25 === 0) logProgress();
	}
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
saveManifest();
writeAudioIndex();
const summary = {
	processed: targets.length,
	failed,
	downloadedNow: done - skipped,
	skipped,
	totalFiles: Object.keys(manifest.books).length,
	totalBytes: Object.values(manifest.books).reduce((sum, rec) => sum + (rec.bytes || 0), 0),
	directory: OUT,
	seconds: Math.round((Date.now() - startedAt) / 1000),
	failures,
};
console.log(`DONE ${JSON.stringify(summary)}`);
if (failed > 0) process.exitCode = 1;
