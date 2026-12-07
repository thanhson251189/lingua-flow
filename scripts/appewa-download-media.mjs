#!/usr/bin/env node
// Tải toàn bộ file media EWA về máy để lưu trữ (KHÔNG commit, không đưa vào APK):
//   - audio sách MP3 (khoảng 24 GB cho 1.901 bản)
//   - bìa sách cỡ 504×800
//   - file phát âm + ảnh minh hoạ của từ điển
// Có resume thật: mỗi lần chạy chỉ tải file còn thiếu (audio mới, từ điển mới), không tải lại.
// Dùng: node scripts/appewa-download-media.mjs [audio|covers|words|all] [--concurrency=4]
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { safeFilenameFromUrl, sleep } from "./_appewa-common.mjs";

const OUT_DIR = path.resolve("data/appewa-full/media");
const INDEX = path.resolve("public/catalog/appewa/index.json");
const DICT = path.resolve("data/appewa-full/dictionary.json.gz");

const args = process.argv.slice(2);
const command = args[0] ?? "all";
const flag = (name, fallback) => {
	const hit = args.find((arg) => arg.startsWith(`--${name}=`));
	return hit ? Number(hit.split("=")[1]) : fallback;
};
const CONCURRENCY = Math.max(1, Math.min(8, flag("concurrency", 4)));
const MIN_BYTES = 1024;

async function ensureDir(dir) {
	await fs.mkdir(dir, { recursive: true });
}

async function existsWithSize(file, minBytes = MIN_BYTES) {
	try {
		const stat = await fs.stat(file);
		return stat.size >= minBytes;
	} catch {
		return false;
	}
}

/**
 * Quét sẵn tên file (bỏ đuôi) đã tải đủ trong thư mục đích. URL EWA có thể trả
 * jpg/png/mp3 tuỳ file nên phải so theo tên gốc chứ không theo đuôi cố định.
 */
async function loadExisting(dir) {
	const existing = new Map();
	let entries = [];
	try {
		entries = await fs.readdir(dir, { withFileTypes: true });
	} catch {
		return existing;
	}
	for (const entry of entries) {
		if (!entry.isFile()) continue;
		const extension = path.extname(entry.name);
		const base = extension ? entry.name.slice(0, -extension.length) : entry.name;
		try {
			const stat = await fs.stat(path.join(dir, entry.name));
			if (stat.size >= MIN_BYTES) existing.set(base, entry.name);
		} catch {
			// file biến mất giữa lúc quét: bỏ qua
		}
	}
	return existing;
}

function extensionFor(contentType, fallback = "bin") {
	const value = String(contentType ?? "").toLowerCase();
	if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
	if (value.includes("m4a") || value.includes("mp4")) return "m4a";
	if (value.includes("png")) return "png";
	if (value.includes("webp")) return "webp";
	if (value.includes("gif")) return "gif";
	if (value.includes("jpeg") || value.includes("jpg")) return "jpg";
	return fallback;
}

/** Tải một media; `file` là đường dẫn không đuôi (đuôi lấy theo Content-Type của file). */
async function download(url, file, fallbackExt, existing) {
	if (existing.has(path.basename(file))) return { skipped: true, bytes: 0 };
	for (let attempt = 1; attempt <= 4; attempt += 1) {
		const tempFile = `${file}.part`;
		try {
			const response = await fetch(url);
			if (response.status === 429 || response.status >= 500) {
				await sleep(1500 * attempt);
				continue;
			}
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const bytes = Buffer.from(await response.arrayBuffer());
			if (bytes.length < MIN_BYTES) throw new Error(`file rỗng (${bytes.length} byte)`);
			const ext = extensionFor(response.headers.get("content-type"), fallbackExt);
			const target = `${file}.${ext}`;
			await ensureDir(path.dirname(target));
			await fs.writeFile(tempFile, bytes);
			await fs.rename(tempFile, target);
			existing.set(path.basename(file), path.basename(target));
			return { skipped: false, bytes: bytes.length };
		} catch (error) {
			await fs.rm(tempFile, { force: true }).catch(() => {});
			if (attempt === 4) return { error: error.message, bytes: 0 };
			await sleep(800 * attempt);
		}
	}
	return { error: "hết lượt thử", bytes: 0 };
}

async function runQueue(label, tasks, existing) {
	let cursor = 0;
	let done = 0;
	let failed = 0;
	let skipped = 0;
	let bytes = 0;
	const errors = [];
	await Promise.all(
		Array.from({ length: CONCURRENCY }, async () => {
			while (true) {
				const index = cursor++;
				if (index >= tasks.length) return;
				const task = tasks[index];
				const result = await download(task.url, task.file, task.ext, existing);
				if (result.error) {
					failed += 1;
					if (errors.length < 10) errors.push({ ...task, error: result.error });
				} else if (result.skipped) {
					skipped += 1;
				} else {
					bytes += result.bytes;
				}
				done += 1;
				if (done % 50 === 0 || done === tasks.length) {
					console.log(
						`  ${label}: ${done}/${tasks.length} (mới ${done - skipped - failed}, bỏ qua ${skipped}, lỗi ${failed}, tải ${(bytes / 1073741824).toFixed(2)} GB)`,
					);
				}
				// Chỉ giãn nhịp khi thực sự tải mạng; file đã có thì đi tiếp ngay.
				if (!result.skipped) await sleep(40);
			}
		}),
	);
	if (errors.length) console.warn(`${label} lỗi mẫu:`, errors);
	return { label, total: tasks.length, done, failed, skipped, bytes };
}

async function audioTasks() {
	// audioUrl nằm trong index.json (từ v0.20 không còn audio.json riêng).
	const books = JSON.parse(await fs.readFile(INDEX, "utf8"));
	return books
		.filter((item) => item.audioUrl)
		.map((item) => ({
			url: item.audioUrl,
			file: path.join(OUT_DIR, "audio", `${item.id}`),
			ext: "mp3",
		}));
}

async function coverTasks() {
	const index = JSON.parse(await fs.readFile(INDEX, "utf8"));
	return index
		.filter((item) => item.coverUrlLarge || item.coverUrl)
		.map((item) => ({
			url: item.coverUrlLarge ?? item.coverUrl,
			file: path.join(OUT_DIR, "covers", `${item.id}`),
			ext: "jpg",
		}));
}

async function wordTasks() {
	const audio = [];
	const images = [];
	if (!(await existsWithSize(DICT))) return { audio, images };
	const dictionary = JSON.parse(zlib.gunzipSync(await fs.readFile(DICT)).toString("utf8"));
	const seen = new Set();
	for (const entry of dictionary) {
		for (const meaning of entry.meanings ?? []) {
			if (meaning.audioUrl && !seen.has(meaning.audioUrl)) {
				seen.add(meaning.audioUrl);
				audio.push({
					url: meaning.audioUrl,
					file: path.join(
						OUT_DIR,
						"words",
						"audio",
						safeFilenameFromUrl(meaning.audioUrl, "audio"),
					),
					ext: "mp3",
				});
			}
			for (const imageUrl of meaning.images ?? []) {
				if (!imageUrl || seen.has(imageUrl)) continue;
				seen.add(imageUrl);
				images.push({
					url: imageUrl,
					file: path.join(OUT_DIR, "words", "images", safeFilenameFromUrl(imageUrl, "image")),
					ext: "jpg",
				});
			}
		}
	}
	return { audio, images };
}

async function runPhase(label, dir, tasks) {
	console.log(`Tải ${label}...`);
	const existing = await loadExisting(dir);
	return runQueue(label, tasks, existing);
}

async function main() {
	await ensureDir(OUT_DIR);
	const report = { finishedAt: null, phases: [] };
	if (command === "audio" || command === "all") {
		report.phases.push(await runPhase("audio", path.join(OUT_DIR, "audio"), await audioTasks()));
	}
	if (command === "covers" || command === "all") {
		report.phases.push(await runPhase("covers", path.join(OUT_DIR, "covers"), await coverTasks()));
	}
	if (command === "words" || command === "all") {
		const words = await wordTasks();
		report.phases.push(
			await runPhase("words audio", path.join(OUT_DIR, "words", "audio"), words.audio),
		);
		report.phases.push(
			await runPhase("words images", path.join(OUT_DIR, "words", "images"), words.images),
		);
	}
	report.finishedAt = new Date().toISOString();
	await fs.writeFile(
		path.join(OUT_DIR, "download-report.json"),
		JSON.stringify(report, null, 1),
		"utf8",
	);
	console.log("XONG:", JSON.stringify(report, null, 1));
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
