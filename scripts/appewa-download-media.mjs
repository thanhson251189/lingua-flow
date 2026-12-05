#!/usr/bin/env node
// Tải toàn bộ file media EWA về máy để lưu trữ (KHÔNG commit, không đưa vào APK):
//   - audio sách MP3 (khoảng 24 GB cho 1.901 bản)
//   - bìa sách cỡ 504×800
//   - file phát âm + ảnh minh hoạ của từ điển
// Có resume (bỏ qua file đã tải đủ), chạy nền được.
// Dùng: node scripts/appewa-download-media.mjs [audio|covers|words|all] [--concurrency=4]
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve("data/appewa-full/media");
const INDEX = path.resolve("public/catalog/appewa/index.json");
const DICT = path.resolve("data/appewa-full/dictionary.json.gz");
const TMP = path.join(OUT_DIR, ".parts");

const args = process.argv.slice(2);
const command = args[0] ?? "all";
const flag = (name, fallback) => {
	const hit = args.find((arg) => arg.startsWith(`--${name}=`));
	return hit ? Number(hit.split("=")[1]) : fallback;
};
const CONCURRENCY = Math.max(1, Math.min(8, flag("concurrency", 4)));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ensureDir(dir) {
	await fs.mkdir(dir, { recursive: true });
}

async function existsWithSize(file, minBytes = 1024) {
	try {
		const stat = await fs.stat(file);
		return stat.size >= minBytes;
	} catch {
		return false;
	}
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

async function download(url, file, fallbackExt = "bin") {
	if (await existsWithSize(file)) return { skipped: true, bytes: 0 };
	for (let attempt = 1; attempt <= 4; attempt += 1) {
		try {
			const response = await fetch(url);
			if (response.status === 429 || response.status >= 500) {
				await sleep(1500 * attempt);
				continue;
			}
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const bytes = Buffer.from(await response.arrayBuffer());
			const ext = extensionFor(response.headers.get("content-type"), fallbackExt);
			const target = file.endsWith(".bin") ? `${file.slice(0, -4)}.${ext}` : file;
			await ensureDir(path.dirname(target));
			await fs.writeFile(target, bytes);
			return { skipped: false, bytes: bytes.length };
		} catch (error) {
			if (attempt === 4) return { error: error.message, bytes: 0 };
			await sleep(800 * attempt);
		}
	}
	return { error: "hết lượt thử", bytes: 0 };
}

async function runQueue(label, tasks) {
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
				const result = await download(task.url, task.file, task.ext);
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
				await sleep(40);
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
			file: path.join(OUT_DIR, "audio", `${item.id}.mp3`),
			ext: "mp3",
		}));
}

async function coverTasks() {
	const index = JSON.parse(await fs.readFile(INDEX, "utf8"));
	return index
		.filter((item) => item.coverUrlLarge || item.coverUrl)
		.map((item) => ({
			url: item.coverUrlLarge ?? item.coverUrl,
			file: path.join(OUT_DIR, "covers", `${item.id}.bin`),
			ext: "jpg",
		}));
}

async function wordTasks() {
	if (!(await existsWithSize(DICT, 1024))) return [];
	const dictionary = JSON.parse(zlib.gunzipSync(await fs.readFile(DICT)).toString("utf8"));
	const tasks = [];
	const seen = new Set();
	for (const entry of dictionary) {
		for (const meaning of entry.meanings ?? []) {
			if (meaning.audioUrl && !seen.has(meaning.audioUrl)) {
				seen.add(meaning.audioUrl);
				tasks.push({
					url: meaning.audioUrl,
					file: path.join(OUT_DIR, "words", "audio", `${meaning.audioUrl.split("/").pop()}.bin`),
					ext: "mp3",
				});
			}
			for (const imageUrl of meaning.images ?? []) {
				if (!imageUrl || seen.has(imageUrl)) continue;
				seen.add(imageUrl);
				tasks.push({
					url: imageUrl,
					file: path.join(OUT_DIR, "words", "images", `${imageUrl.split("/").pop()}.bin`),
					ext: "jpg",
				});
			}
		}
	}
	return tasks;
}

async function main() {
	await ensureDir(TMP);
	const report = { finishedAt: null, phases: [] };
	if (command === "audio" || command === "all") {
		console.log("Tải audio sách...");
		report.phases.push(await runQueue("audio", await audioTasks()));
	}
	if (command === "covers" || command === "all") {
		console.log("Tải bìa sách...");
		report.phases.push(await runQueue("covers", await coverTasks()));
	}
	if (command === "words" || command === "all") {
		console.log("Tải media từ điển...");
		report.phases.push(await runQueue("words", await wordTasks()));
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
