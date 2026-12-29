#!/usr/bin/env node
// Tải toàn bộ file media EWA về máy để lưu trữ (KHÔNG commit, không đưa vào APK):
//   - audio sách MP3 (khoảng 24 GB cho 2.093 bản)
//   - bìa sách cỡ 504×800
//   - file phát âm + ảnh minh hoạ + audio câu ví dụ của từ điển
//   - media khóa học (video, thumbnail, audio, ảnh)
//   - media nội dung phụ (memento, chats, tutor, ai-daily, game decks, compilations)
// Có resume thật: mỗi lần chạy chỉ tải file còn thiếu, không tải lại.
// Dùng: node scripts/appewa-download-media.mjs [audio|covers|words|learning|extras|all] [--concurrency=6]
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { safeFilenameFromUrl, sleep } from "./_appewa-common.mjs";

const DATA_DIR = path.resolve("data/appewa-full");
const OUT_DIR = path.join(DATA_DIR, "media");
const PUBLIC_DIR = path.resolve("public/catalog/appewa");
const INDEX = path.join(PUBLIC_DIR, "index.json");
const DICT = path.join(DATA_DIR, "dictionary.json.gz");

const args = process.argv.slice(2);
const command = args[0] ?? "all";
const flag = (name, fallback) => {
	const hit = args.find((arg) => arg.startsWith(`--${name}=`));
	return hit ? Number(hit.split("=")[1]) : fallback;
};
const CONCURRENCY = Math.max(1, Math.min(16, flag("concurrency", 6)));
const BOOK_AUDIO_MIN_BYTES = 1024;
const SMALL_MEDIA_MIN_BYTES = 128;
const REQUEST_TIMEOUT_MS = 45_000;
const KNOWN_MEDIA_EXT_RE = /\.(mp3|m4a|wav|ogg|webm|mp4|jpg|jpeg|png|webp|gif|svg)$/i;

async function ensureDir(dir) {
	await fs.mkdir(dir, { recursive: true });
}

async function existsWithSize(file, minBytes = SMALL_MEDIA_MIN_BYTES) {
	try {
		const stat = await fs.stat(file);
		return stat.size >= minBytes;
	} catch {
		return false;
	}
}

async function readGzipJsonSafe(file) {
	try {
		const raw = await fs.readFile(file);
		return JSON.parse(zlib.gunzipSync(raw).toString("utf8"));
	} catch {
		return null;
	}
}

async function readJsonSafe(file) {
	try {
		return JSON.parse(await fs.readFile(file, "utf8"));
	} catch {
		return null;
	}
}

/**
 * Quét sẵn tên file (bỏ đuôi) đã tải đủ trong thư mục đích. URL EWA có thể trả
 * jpg/png/mp3/webm tuỳ file nên phải so theo tên gốc chứ không theo đuôi cố định.
 */
async function loadExisting(dir, minBytes = SMALL_MEDIA_MIN_BYTES) {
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
			if (stat.size >= minBytes) existing.set(base, entry.name);
		} catch {
			// file biến mất giữa lúc quét: bỏ qua
		}
	}
	return existing;
}

/**
 * Tên file gốc cho các phase MỚI: bỏ sẵn đuôi media phổ biến để khi gắn đuôi theo
 * Content-Type không tạo tên kép kiểu `.webm.webm` hay `.mp3.mp3`.
 */
function mediaBaseName(rawUrl, fallback = "file") {
	const name = safeFilenameFromUrl(rawUrl, fallback);
	const stripped = name.replace(KNOWN_MEDIA_EXT_RE, "");
	return stripped.trim() || fallback;
}

/** Đuôi dự phòng suy ra từ URL nếu Content-Type chung chung (application/octet-stream). */
function fallbackExtFromUrl(rawUrl, fallback) {
	try {
		const match = new URL(rawUrl).pathname.match(KNOWN_MEDIA_EXT_RE);
		if (match) return match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
	} catch {
		// bỏ qua
	}
	return fallback;
}

function extensionFor(contentType, fallback = "bin") {
	const value = String(contentType ?? "").toLowerCase();
	if (value.includes("video/webm")) return "webm";
	if (value.includes("video/mp4")) return "mp4";
	if (
		value.includes("audio/wav") ||
		value.includes("audio/x-wav") ||
		value.includes("audio/wave")
	) {
		return "wav";
	}
	if (value.includes("audio/ogg") || value.includes("application/ogg")) return "ogg";
	if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
	if (value.includes("m4a") || value.includes("mp4")) return "m4a";
	if (value.includes("svg")) return "svg";
	if (value.includes("png")) return "png";
	if (value.includes("webp")) return "webp";
	if (value.includes("gif")) return "gif";
	if (value.includes("jpeg") || value.includes("jpg")) return "jpg";
	return fallback;
}

/** Gom URL ảnh trùng base UUID: ưu tiên bản gốc không có `?size=` hoặc kích thước lớn nhất. */
function pickBetterImageUrl(current, candidate) {
	if (!current) return candidate;
	const sizeScore = (url) => {
		try {
			const size = new URL(url).searchParams.get("size");
			if (!size) return Number.MAX_SAFE_INTEGER;
			const [w, h] = size.split("x").map(Number);
			return Number.isFinite(w) && Number.isFinite(h) ? w * h : 0;
		} catch {
			return 0;
		}
	};
	return sizeScore(candidate) > sizeScore(current) ? candidate : current;
}

function addImageUrl(map, url) {
	if (typeof url !== "string" || !url.startsWith("http")) return;
	const key = mediaBaseName(url, url);
	map.set(key, pickBetterImageUrl(map.get(key), url));
}

function addMediaUrl(map, url) {
	if (typeof url !== "string" || !url.startsWith("http")) return;
	const key = mediaBaseName(url, url);
	if (!map.has(key)) map.set(key, url);
}

/** Bỏ query `?size=` khỏi URL ảnh CDN khi dịch vụ resize trả 502/404 để rơi về bản gốc. */
function stripSizeParam(rawUrl) {
	try {
		const parsed = new URL(rawUrl);
		if (!parsed.searchParams.has("size")) return null;
		parsed.searchParams.delete("size");
		return parsed.toString();
	} catch {
		return null;
	}
}

/** Tải một media; `file` là đường dẫn không đuôi (đuôi lấy theo Content-Type của file). */
async function download(url, file, fallbackExt, existing, minBytes = SMALL_MEDIA_MIN_BYTES) {
	if (existing.has(path.basename(file))) return { skipped: true, bytes: 0 };
	const fallbackUrl = stripSizeParam(url);
	const candidates = fallbackUrl ? [url, fallbackUrl] : [url];
	let lastError = "hết lượt thử";
	let sawNotFound = false;
	let sawOtherError = false;
	for (const candidateUrl of candidates) {
		for (let attempt = 1; attempt <= 4; attempt += 1) {
			const tempFile = `${file}.part`;
			try {
				const response = await fetch(candidateUrl, {
					signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
				});
				if (response.status === 429 || response.status >= 500) {
					sawOtherError = true;
					lastError = `HTTP ${response.status}`;
					await sleep(1000 * attempt);
					continue;
				}
				if (response.status === 404 || response.status === 410) {
					sawNotFound = true;
					lastError = `HTTP ${response.status}`;
					break;
				}
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const bytes = Buffer.from(await response.arrayBuffer());
				if (bytes.length < minBytes) throw new Error(`file rỗng (${bytes.length} byte)`);
				const ext = extensionFor(response.headers.get("content-type"), fallbackExt);
				const target = `${file}.${ext}`;
				await ensureDir(path.dirname(target));
				await fs.writeFile(tempFile, bytes);
				await fs.rename(tempFile, target);
				existing.set(path.basename(file), path.basename(target));
				return { skipped: false, bytes: bytes.length };
			} catch (error) {
				await fs.rm(tempFile, { force: true }).catch(() => {});
				sawOtherError = true;
				lastError = error.message;
				if (attempt < 4) await sleep(600 * attempt);
			}
		}
	}
	return { error: lastError, notFound: sawNotFound && !sawOtherError, bytes: 0 };
}

async function runQueue(label, tasks, existing, minBytes = SMALL_MEDIA_MIN_BYTES) {
	// Khử trùng theo đích ghi file để 2 URL khác nhau cùng basename không đụng tệp `.part`.
	const uniqueTasks = [];
	const seenFiles = new Set();
	for (const task of tasks) {
		const key = path.resolve(task.file);
		if (seenFiles.has(key)) continue;
		seenFiles.add(key);
		uniqueTasks.push(task);
	}
	tasks = uniqueTasks;
	let cursor = 0;
	let done = 0;
	let failed = 0;
	let notFound = 0;
	let skipped = 0;
	let bytes = 0;
	const errors = [];
	const notFoundErrors = [];
	const logStep = tasks.length > 5000 ? 500 : tasks.length > 500 ? 200 : 50;
	await Promise.all(
		Array.from({ length: CONCURRENCY }, async () => {
			while (true) {
				const index = cursor++;
				if (index >= tasks.length) return;
				const task = tasks[index];
				const result = await download(task.url, task.file, task.ext, existing, minBytes);
				if (result.notFound) {
					notFound += 1;
					if (notFoundErrors.length < 15) {
						notFoundErrors.push({ url: task.url, error: result.error });
					}
				} else if (result.error) {
					failed += 1;
					if (errors.length < 15) errors.push({ url: task.url, error: result.error });
				} else if (result.skipped) {
					skipped += 1;
				} else {
					bytes += result.bytes;
				}
				done += 1;
				if (done % logStep === 0 || done === tasks.length) {
					console.log(
						`  ${label}: ${done}/${tasks.length} (mới ${done - skipped - failed - notFound}, bỏ qua ${skipped}${notFound > 0 ? `, 404 ${notFound}` : ""}, lỗi ${failed}, tải ${(bytes / 1073741824).toFixed(2)} GB)`,
					);
				}
				// Chỉ giãn nhịp khi thực sự tải mạng; file đã có thì đi tiếp ngay.
				if (!result.skipped) await sleep(20);
			}
		}),
	);
	if (errors.length) console.warn(`${label} lỗi mẫu:`, errors);
	if (notFoundErrors.length) {
		console.warn(`${label} 404/410 từ CDN (bỏ qua):`, notFoundErrors);
	}
	return {
		label,
		total: tasks.length,
		done,
		failed,
		notFound,
		skipped,
		bytes,
		errors,
		notFoundErrors,
	};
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
	const exampleAudioMap = new Map();
	if (!(await existsWithSize(DICT))) return { audio, images, exampleAudio: [] };
	const dictionary = await readGzipJsonSafe(DICT);
	const seen = new Set();
	for (const entry of dictionary ?? []) {
		for (const meaning of entry.meanings ?? []) {
			if (meaning.audioUrl && !seen.has(meaning.audioUrl)) {
				seen.add(meaning.audioUrl);
				// Giữ nguyên tên file của phase cũ để resume 100% file đã tải.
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
			for (const example of meaning.examples ?? []) {
				if (example?.audioUrl) addMediaUrl(exampleAudioMap, example.audioUrl);
			}
		}
	}
	const exampleAudio = [...exampleAudioMap.entries()].map(([base, url]) => ({
		url,
		file: path.join(OUT_DIR, "words", "example-audio", base),
		ext: fallbackExtFromUrl(url, "mp3"),
	}));
	return { audio, images, exampleAudio };
}

async function learningTasks() {
	const videos = new Map();
	const thumbs = new Map();
	const audios = new Map();
	const images = new Map();
	const learnDir = path.join(DATA_DIR, "learning");

	const roadmap = await readJsonSafe(path.join(learnDir, "roadmap.json"));
	for (const section of roadmap?.result?.content ?? []) {
		addImageUrl(images, section.image);
		for (const unit of section.units ?? []) {
			addImageUrl(images, unit.image);
			addImageUrl(images, unit.backgroundImage);
			for (const lesson of unit.lessons ?? []) {
				addImageUrl(images, lesson.image);
				addImageUrl(images, lesson.avatar);
			}
		}
	}

	const lessonFiles = (await fs.readdir(path.join(learnDir, "lessons")).catch(() => [])).filter(
		(name) => name.endsWith(".json.gz"),
	);
	for (const name of lessonFiles) {
		const lesson = await readGzipJsonSafe(path.join(learnDir, "lessons", name));
		if (!lesson) continue;
		addImageUrl(images, lesson.image);
		for (const phrase of lesson.phrases ?? []) addMediaUrl(audios, phrase.audio);
		for (const exercise of [...(lesson.exercises ?? []), ...(lesson.extraExercises ?? [])]) {
			addMediaUrl(videos, exercise.video);
			addImageUrl(thumbs, exercise.thumb);
			addMediaUrl(audios, exercise.audio);
			addImageUrl(images, exercise.image);
			addImageUrl(images, exercise.partnerAvatar);
			for (const img of exercise.images ?? []) addImageUrl(images, img);
			for (const word of exercise.words ?? []) addMediaUrl(audios, word.audio);
			for (const line of exercise.lines ?? []) {
				addMediaUrl(videos, line.video);
				addImageUrl(thumbs, line.thumb);
			}
		}
	}

	const aiFiles = (await fs.readdir(path.join(learnDir, "ai-lessons")).catch(() => [])).filter(
		(name) => name.endsWith(".json.gz"),
	);
	for (const name of aiFiles) {
		const lesson = await readGzipJsonSafe(path.join(learnDir, "ai-lessons", name));
		if (!lesson) continue;
		addImageUrl(images, lesson.image);
		addImageUrl(images, lesson.avatar);
	}

	const secMaterials = await readGzipJsonSafe(path.join(learnDir, "section-materials.json.gz"));
	for (const section of secMaterials?.sections ?? []) {
		for (const lesson of section.lessons ?? []) {
			for (const phrase of lesson.phrases ?? []) addMediaUrl(audios, phrase.audio);
		}
	}

	const toTasks = (map, subDir, fallbackExt) =>
		[...map.entries()].map(([base, url]) => ({
			url,
			file: path.join(OUT_DIR, "learning", subDir, base),
			ext: fallbackExtFromUrl(url, fallbackExt),
		}));

	return {
		videos: toTasks(videos, "videos", "webm"),
		thumbs: toTasks(thumbs, "thumbs", "jpg"),
		audios: toTasks(audios, "audios", "mp3"),
		images: toTasks(images, "images", "jpg"),
	};
}

async function extrasTasks() {
	const mementoAudios = new Map();
	const mementoImages = new Map();
	const memento = await readGzipJsonSafe(path.join(PUBLIC_DIR, "extras", "memento.json.gz"));
	for (const level of memento?.levels ?? []) {
		for (const card of level.cards ?? []) {
			addMediaUrl(mementoAudios, card.audio);
			addImageUrl(mementoImages, card.image);
		}
	}

	const chatAudios = new Map();
	const chatImages = new Map();
	const chats = await readGzipJsonSafe(path.join(PUBLIC_DIR, "extras", "chats.json.gz"));
	for (const chat of chats?.chats ?? []) {
		addImageUrl(chatImages, chat.userImage);
		addImageUrl(chatImages, chat.characterImage);
		for (const message of chat.messages ?? []) {
			addMediaUrl(chatAudios, message.questionAudio);
			addMediaUrl(chatAudios, message.answerAudio);
		}
	}

	const tutorMedia = new Map();
	const tutor = await readGzipJsonSafe(path.join(PUBLIC_DIR, "extras", "tutor.json.gz"));
	for (const course of tutor?.courses ?? []) {
		for (const dialogue of course.dialogues ?? []) {
			addMediaUrl(tutorMedia, dialogue.image);
			addMediaUrl(tutorMedia, dialogue.avatar);
		}
	}

	const aiDailyAudios = new Map();
	const aiDaily = await readGzipJsonSafe(path.join(PUBLIC_DIR, "extras", "ai-daily.json.gz"));
	for (const phrase of aiDaily?.phrases ?? []) addMediaUrl(aiDailyAudios, phrase.audio);

	const gameAudios = new Map();
	const gameImages = new Map();
	const gameDecks = await readGzipJsonSafe(path.join(PUBLIC_DIR, "extras", "game-decks.json.gz"));
	for (const game of gameDecks?.games ?? []) {
		for (const items of Object.values(game.levels ?? {})) {
			for (const item of items ?? []) {
				addMediaUrl(gameAudios, item.audio);
				addImageUrl(gameImages, item.image);
			}
		}
	}

	const compilationImages = new Map();
	const compilations = await readJsonSafe(path.join(PUBLIC_DIR, "compilations.json"));
	for (const comp of compilations ?? []) addImageUrl(compilationImages, comp.image);

	const toTasks = (map, parts, fallbackExt) =>
		[...map.entries()].map(([base, url]) => ({
			url,
			file: path.join(OUT_DIR, "extras", ...parts, base),
			ext: fallbackExtFromUrl(url, fallbackExt),
		}));

	return {
		mementoAudios: toTasks(mementoAudios, ["memento", "audios"], "mp3"),
		mementoImages: toTasks(mementoImages, ["memento", "images"], "jpg"),
		chatAudios: toTasks(chatAudios, ["chats", "audios"], "mp3"),
		chatImages: toTasks(chatImages, ["chats", "images"], "jpg"),
		tutorMedia: toTasks(tutorMedia, ["tutor", "images"], "bin"),
		aiDailyAudios: toTasks(aiDailyAudios, ["ai-daily", "audios"], "mp3"),
		gameAudios: toTasks(gameAudios, ["games", "audios"], "mp3"),
		gameImages: toTasks(gameImages, ["games", "images"], "jpg"),
		compilationImages: toTasks(compilationImages, ["compilations"], "jpg"),
	};
}

async function runPhase(label, dir, tasks, minBytes = SMALL_MEDIA_MIN_BYTES) {
	console.log(`Tải ${label} (${tasks.length} mục)...`);
	const existing = await loadExisting(dir, minBytes);
	return runQueue(label, tasks, existing, minBytes);
}

async function main() {
	await ensureDir(OUT_DIR);
	const report = { finishedAt: null, command, concurrency: CONCURRENCY, phases: [] };
	if (command === "audio" || command === "all") {
		report.phases.push(
			await runPhase(
				"audio",
				path.join(OUT_DIR, "audio"),
				await audioTasks(),
				BOOK_AUDIO_MIN_BYTES,
			),
		);
	}
	if (command === "covers" || command === "all") {
		report.phases.push(
			await runPhase(
				"covers",
				path.join(OUT_DIR, "covers"),
				await coverTasks(),
				BOOK_AUDIO_MIN_BYTES,
			),
		);
	}
	if (command === "words" || command === "all") {
		const words = await wordTasks();
		report.phases.push(
			await runPhase(
				"words audio",
				path.join(OUT_DIR, "words", "audio"),
				words.audio,
				BOOK_AUDIO_MIN_BYTES,
			),
		);
		report.phases.push(
			await runPhase(
				"words images",
				path.join(OUT_DIR, "words", "images"),
				words.images,
				BOOK_AUDIO_MIN_BYTES,
			),
		);
		report.phases.push(
			await runPhase(
				"words example audio",
				path.join(OUT_DIR, "words", "example-audio"),
				words.exampleAudio,
				SMALL_MEDIA_MIN_BYTES,
			),
		);
	}
	if (command === "extras" || command === "all") {
		const extras = await extrasTasks();
		report.phases.push(
			await runPhase(
				"extras memento audios",
				path.join(OUT_DIR, "extras", "memento", "audios"),
				extras.mementoAudios,
			),
		);
		report.phases.push(
			await runPhase(
				"extras memento images",
				path.join(OUT_DIR, "extras", "memento", "images"),
				extras.mementoImages,
			),
		);
		report.phases.push(
			await runPhase(
				"extras chats audios",
				path.join(OUT_DIR, "extras", "chats", "audios"),
				extras.chatAudios,
			),
		);
		report.phases.push(
			await runPhase(
				"extras chats images",
				path.join(OUT_DIR, "extras", "chats", "images"),
				extras.chatImages,
			),
		);
		report.phases.push(
			await runPhase(
				"extras tutor media",
				path.join(OUT_DIR, "extras", "tutor", "images"),
				extras.tutorMedia,
			),
		);
		report.phases.push(
			await runPhase(
				"extras ai-daily audios",
				path.join(OUT_DIR, "extras", "ai-daily", "audios"),
				extras.aiDailyAudios,
			),
		);
		report.phases.push(
			await runPhase(
				"extras games audios",
				path.join(OUT_DIR, "extras", "games", "audios"),
				extras.gameAudios,
			),
		);
		report.phases.push(
			await runPhase(
				"extras games images",
				path.join(OUT_DIR, "extras", "games", "images"),
				extras.gameImages,
			),
		);
		report.phases.push(
			await runPhase(
				"extras compilations images",
				path.join(OUT_DIR, "extras", "compilations"),
				extras.compilationImages,
			),
		);
	}
	if (command === "learning" || command === "all") {
		const learning = await learningTasks();
		report.phases.push(
			await runPhase("learning audios", path.join(OUT_DIR, "learning", "audios"), learning.audios),
		);
		report.phases.push(
			await runPhase("learning images", path.join(OUT_DIR, "learning", "images"), learning.images),
		);
		report.phases.push(
			await runPhase("learning thumbs", path.join(OUT_DIR, "learning", "thumbs"), learning.thumbs),
		);
		report.phases.push(
			await runPhase("learning videos", path.join(OUT_DIR, "learning", "videos"), learning.videos),
		);
	}
	report.finishedAt = new Date().toISOString();
	await fs.writeFile(
		path.join(OUT_DIR, "download-report.json"),
		JSON.stringify(
			{
				...report,
				phases: report.phases.map(({ errors: _e, notFoundErrors: _nf, ...rest }) => ({
					...rest,
					sampleErrors: (_e ?? []).slice(0, 5),
					sampleNotFound: (_nf ?? []).slice(0, 5),
				})),
			},
			null,
			1,
		),
		"utf8",
	);
	console.log(
		"XONG:",
		JSON.stringify(
			report.phases.map(({ errors: _e, notFoundErrors: _nf, ...rest }) => rest),
			null,
			1,
		),
	);
	const totalFailed = report.phases.reduce((sum, phase) => sum + (phase.failed ?? 0), 0);
	if (totalFailed > 0) {
		process.exitCode = 1;
	}
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
