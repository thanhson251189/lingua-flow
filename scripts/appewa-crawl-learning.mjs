#!/usr/bin/env node
// Crawl khóa học EWA (lộ trình + toàn bộ bài học) để app dựng phần "Lộ trình học" thật.
//
// Nguồn:
//   GET /courses/v1/roadmap?included=texts,chatTests  → 19 section / unit / lesson (metadata)
//   GET /courses/v2/lessons/{lessonId}?nativeLanguage=vi → bài học + toàn bộ exercise
//
// Kết quả ghi vào data/appewa-full/learning/ (gitignore):
//   roadmap.json                     — nguyên bản API (đối chiếu khi cần)
//   lessons/{lessonId}.json.gz       — bài học đã chuẩn hoá (chỉ trường app dùng)
//   crawl-report.json                — thống kê + lỗi
//
// Dùng: node scripts/appewa-crawl-learning.mjs [all|roadmap|lessons] [--force] [--concurrency=5] [--limit=N]
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const API = "https://api.appewa.com";
const OUT_DIR = path.resolve("data/appewa-full/learning");
const LESSONS_DIR = path.join(OUT_DIR, "lessons");

/** Token theo cùng thứ tự với appewa-sync: env → %TEMP% → data/appewa-full (ổn định cho Task Scheduler). */
async function readToken() {
	const fromEnv = (process.env.APPEMA_TOKEN ?? "").trim();
	if (fromEnv) return fromEnv;
	const candidates = [
		path.join(process.env.TEMP || "/tmp", "appewa", "token.txt"),
		path.resolve("data/appewa-full/token.txt"),
	];
	for (const file of candidates) {
		const token = (await fs.readFile(file, "utf8").catch(() => "")).trim();
		if (token) return token;
	}
	return "";
}

const token = await readToken();
if (!token)
	throw new Error("Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)");

const HEADERS = {
	"X-Session-Id": token,
	"X-Client-Stack": "expo",
	"X-Application-Version": "26.1204.14344",
	"X-Platform-Id": "255c5893-e2a4-4860-83d8-c2e30433e9f6",
	"X-Timezone": "+0700",
	Accept: "application/json",
	// Khóa tiếng Anh: Accept-Language chọn khoá học đích, ?nativeLanguage chọn ngôn ngữ bản dịch.
	"Accept-Language": "en",
};

const ROADMAP_URL = `${API}/courses/v1/roadmap?included=texts,chatTests`;
const lessonUrl = (id) => `${API}/courses/v2/lessons/${id}?nativeLanguage=vi`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestJson(url, { retries = 5 } = {}) {
	for (let attempt = 1; attempt <= retries; attempt += 1) {
		try {
			const response = await fetch(url, { headers: HEADERS });
			if (response.status === 401 || response.status === 403) {
				throw new Error("TOKEN EWA HẾT HẠN hoặc không hợp lệ — đăng nhập lại app.appewa.com");
			}
			if (response.status === 429 || response.status >= 500) {
				await sleep(1200 * attempt);
				continue;
			}
			if (!response.ok) throw new Error(`HTTP ${response.status} ${url.slice(0, 110)}`);
			return await response.json();
		} catch (error) {
			if (attempt === retries) throw error;
			await sleep(700 * attempt);
		}
	}
	throw new Error(`Hết lượt thử: ${url.slice(0, 110)}`);
}

async function writeGzipJson(file, data) {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const json = Buffer.from(JSON.stringify(data), "utf8");
	await fs.writeFile(file, zlib.gzipSync(json, { level: 9 }));
	return json.length;
}

async function exists(file) {
	try {
		await fs.access(file);
		return true;
	} catch {
		return false;
	}
}

/**
 * Gộp `spans` (text + emphasis) của EWA thành một chuỗi, đánh dấu phần nhấn bằng `*...*`
 * để client render đơn giản mà vẫn giữ được chỗ EWA muốn làm nổi bật.
 */
function flattenRich(node) {
	if (!node) return "";
	if (typeof node.text === "string" && !node.spans) return node.text;
	const spans = Array.isArray(node.spans) ? node.spans : Array.isArray(node) ? node : [];
	let out = "";
	for (const span of spans) {
		const text = typeof span?.text === "string" ? span.text : "";
		if (!text) continue;
		out += span.emphasis && text.trim() ? `*${text}*` : text;
	}
	return out;
}

function mediaAudio(media) {
	const voice = Array.isArray(media?.voice) ? media.voice.find((item) => item?.url) : null;
	return voice?.url ?? null;
}

function mediaVideo(media) {
	const video = media?.video;
	if (!video) return { video: null, thumb: null };
	const url = video.sources?.vp9 ?? video.url ?? null;
	return { video: url, thumb: video.thumbnail ?? null };
}

function mediaImage(media) {
	const image = media?.image;
	if (!image) return null;
	return image.m ?? image.s ?? image.xl ?? null;
}

/** `parts` của blank có thể là âm tiết/ký tự cần ghép; đôi khi EWA gửi chuỗi thường. */
function normalizeSegments(answer) {
	const segments = Array.isArray(answer?.segments) ? answer.segments : [];
	return segments
		.map((segment) => {
			const text = typeof segment?.text === "string" ? segment.text : "";
			if (segment?.kind === "blank") {
				const parts = Array.isArray(segment.parts)
					? segment.parts.filter((part) => typeof part === "string" && part)
					: [text];
				return { blank: true, text, parts };
			}
			return { blank: false, text };
		})
		.filter((segment) => segment.text.length > 0);
}

function normalizeWords(words) {
	if (!Array.isArray(words)) return [];
	return words
		.filter((word) => typeof word?.origin === "string" && word.origin)
		.map((word) => ({
			word: word.origin,
			ipa: word.transcription ?? null,
			meanings: Array.isArray(word.meanings) ? word.meanings.slice(0, 4) : [],
			audio: word.audio ?? null,
			examples: (Array.isArray(word.examples) ? word.examples : []).slice(0, 2).map((text) => ({
				text,
				translation: null,
			})),
		}));
}

function normalizeExercises(exercises) {
	const out = [];
	for (const exercise of exercises ?? []) {
		const type = typeof exercise?.type === "string" ? exercise.type : "";
		const layout = exercise?.layout ?? {};
		const original = exercise?.original ?? {};
		const translation = exercise?.translation ?? null;
		const { video, thumb } = mediaVideo(exercise?.media);
		const audio = mediaAudio(exercise?.media);

		if (type === "explanationCardVideo") {
			out.push({
				kind: "explain",
				text: flattenRich(original.text),
				translation: flattenRich(translation?.text),
				description: original.description ? flattenRich(original.description) : "",
				descriptionTranslation: translation?.description
					? flattenRich(translation.description)
					: "",
				video,
				thumb,
				audio,
			});
			continue;
		}

		if (type === "wordCard") {
			const words = normalizeWords(exercise.words);
			if (words.length === 0) continue;
			out.push({ kind: "word", words });
			continue;
		}

		if (type === "passageCard" || type === "pickNativeFromPassage") {
			const passage = exercise?.passage ?? {};
			const content = typeof passage.content === "string" ? passage.content.trim() : "";
			if (type === "pickNativeFromPassage") {
				out.push({
					kind: "pick",
					prompt: flattenRich(original.question),
					answer: flattenRich(original.answer),
					options: [flattenRich(original.answer), ...(original.distractors?.options ?? [])],
					answerLanguage: layout.answerLanguage === "native" ? "native" : "studied",
					image: mediaImage(exercise?.media),
					audio,
				});
				continue;
			}
			if (!content) continue;
			const images = (Array.isArray(passage.layout) ? passage.layout : [])
				.filter((item) => item?.attribute === "image" && item.url)
				.map((item) => item.url);
			out.push({ kind: "passage", content, images });
			continue;
		}

		if (type.startsWith("pick")) {
			const answerLanguage = layout.answerLanguage === "native" ? "native" : "studied";
			const answerRich = flattenRich(original.answer);
			if (!answerRich) continue;
			const distractors = original.distractors?.options ?? [];
			// Với "pick...FromVideo/Text" câu hỏi nằm ở bản dịch (ngôn ngữ còn lại).
			const prompt =
				flattenRich(original.question) ||
				(answerLanguage === "studied" ? flattenRich(translation?.answer) : "");
			out.push({
				kind: "pick",
				prompt,
				answer: answerRich,
				options: [answerRich, ...distractors],
				answerLanguage,
				video: layout.stimulus === "video" ? video : null,
				thumb: layout.stimulus === "video" ? thumb : null,
				image: mediaImage(exercise?.media),
				audio,
			});
			continue;
		}

		if (type.startsWith("build")) {
			const segments = normalizeSegments(original.answer);
			if (segments.length === 0) continue;
			const tray = [
				...segments.filter((segment) => segment.blank).flatMap((segment) => segment.parts),
				...(original.distractors?.words ?? []),
			];
			out.push({
				kind: "build",
				segments,
				tray,
				translation: flattenRich(translation?.answer),
				audio,
				video: layout.stimulus === "video" ? video : null,
				thumb: layout.stimulus === "video" ? thumb : null,
			});
			continue;
		}

		if (type.startsWith("spell") || type.startsWith("fill")) {
			const segments = normalizeSegments(original.answer);
			if (segments.length === 0) continue;
			const letters = [
				...segments.filter((segment) => segment.blank).flatMap((segment) => segment.parts),
				...(original.distractors?.letters ?? []),
			];
			out.push({
				kind: "spell",
				segments,
				letters,
				translation: flattenRich(translation?.answer),
				audio,
				video: layout.stimulus === "video" ? video : null,
				thumb: layout.stimulus === "video" ? thumb : null,
			});
			continue;
		}

		if (type.startsWith("speak")) {
			const text = flattenRich(original.answer);
			if (!text) continue;
			out.push({
				kind: "speak",
				text,
				translation: flattenRich(translation?.answer),
				ipa: original.referenceIpa ?? "",
				audio,
			});
			continue;
		}

		if (type === "dialog" || type === "testChat") {
			const messages = Array.isArray(original.messages) ? original.messages : [];
			// testChat gắn video riêng cho từng lượt thoại (media.messages[i]), không phải một video chung.
			const perMessageMedia = exercise?.media?.messages ?? {};
			const lines = messages
				.map((message, messageIndex) => {
					const answer = flattenRich(message.answer);
					if (!answer) return null;
					const messageVideo = mediaVideo(perMessageMedia[String(messageIndex)]);
					return {
						prompt: flattenRich(message.prompt),
						hint: message.pedagogicalHint ? flattenRich(message.pedagogicalHint) : "",
						answer,
						options: [answer, ...(message.distractors?.options ?? [])],
						video: messageVideo.video,
						thumb: messageVideo.thumb,
					};
				})
				.filter(Boolean);
			if (lines.length === 0) continue;
			const partner = exercise?.media?.avatars?.partner?.s ?? null;
			out.push({
				kind: "dialog",
				lines,
				partnerAvatar: partner,
				audio,
				video: layout.stimulus === "video" ? video : null,
				thumb: layout.stimulus === "video" ? thumb : null,
			});
			continue;
		}

		// Kiểu lạ (EWA thêm sau): bỏ qua nhưng giữ dấu vết để lần sau bổ sung.
		out.push({ kind: "unsupported", type });
	}
	return out;
}

function normalizeLesson(payload) {
	const lesson = payload?.lesson ?? {};
	const exercises = normalizeExercises(payload?.exercises).filter(
		(exercise) => exercise.kind !== "unsupported",
	);
	const phrases = (Array.isArray(payload?.phrases) ? payload.phrases : [])
		.filter((phrase) => typeof phrase?.origin === "string" && phrase.origin)
		.map((phrase) => ({
			text: phrase.origin,
			translation: phrase.translation ?? "",
			audio: phrase.audio ?? null,
		}));
	return {
		id: lesson.id,
		title: lesson.title ?? "",
		kind: lesson.kind ?? "common",
		number: lesson.number ?? 0,
		unitId: lesson.unitId ?? null,
		unitNumber: lesson.unitNumber ?? 0,
		image: lesson.image ?? null,
		passScore: lesson.passScore ?? 0,
		phrases,
		exercises,
	};
}

async function getRoadmap(force = false) {
	const file = path.join(OUT_DIR, "roadmap.json");
	if (!force && (await exists(file))) {
		console.log("  roadmap.json đã có, dùng lại (--force để tải mới)");
		return JSON.parse(await fs.readFile(file, "utf8"));
	}
	const data = await requestJson(ROADMAP_URL);
	const content = data?.result?.content ?? [];
	if (!Array.isArray(content) || content.length === 0) {
		throw new Error("Roadmap rỗng — kiểm tra lại token/khóa học");
	}
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(file, JSON.stringify(data), "utf8");
	const lessons = content.flatMap((section) =>
		(section.units ?? []).flatMap((unit) => unit.lessons ?? []),
	);
	console.log(
		`  roadmap: ${content.length} section, ${lessons.length} bài, roadmapId=${data?.result?.roadmapId}`,
	);
	return data;
}

function collectLessons(roadmap) {
	const content = roadmap?.result?.content ?? [];
	const seen = new Set();
	const list = [];
	for (const section of content) {
		for (const unit of section.units ?? []) {
			for (const lesson of unit.lessons ?? []) {
				if (!lesson?._id || seen.has(lesson._id)) continue;
				seen.add(lesson._id);
				list.push(lesson);
			}
		}
	}
	return list;
}

async function crawlLessons(
	roadmap,
	{ force = false, concurrency = 5, limit = 0, kind = null } = {},
) {
	const all = collectLessons(roadmap);
	const lessons = kind ? all.filter((lesson) => lesson.kind === kind) : all;
	const targets = limit > 0 ? lessons.slice(0, limit) : lessons;
	console.log(`  bắt đầu tải ${targets.length} bài (concurrency=${concurrency})`);

	const failures = [];
	const stats = { crawled: 0, skipped: 0, exercises: 0, empty: 0, byKind: {} };
	let cursor = 0;
	let done = 0;

	async function worker() {
		while (true) {
			const index = cursor++;
			if (index >= targets.length) return;
			const lesson = targets[index];
			const file = path.join(LESSONS_DIR, `${lesson._id}.json.gz`);
			try {
				if (!force && (await exists(file))) {
					stats.skipped += 1;
				} else {
					const data = await requestJson(lessonUrl(lesson._id));
					const normalized = normalizeLesson(data?.result);
					if (!normalized.id) throw new Error("thiếu id bài học");
					if (normalized.exercises.length === 0) {
						stats.empty += 1;
						failures.push({ id: lesson._id, title: lesson.title, error: "không có exercise" });
					} else {
						stats.crawled += 1;
						stats.exercises += normalized.exercises.length;
						stats.byKind[lesson.kind] = (stats.byKind[lesson.kind] ?? 0) + 1;
						await writeGzipJson(file, normalized);
					}
				}
			} catch (error) {
				failures.push({ id: lesson._id, title: lesson.title, error: error.message });
			}
			done += 1;
			if (done % 100 === 0) {
				console.log(
					`  [${done}/${targets.length}] tải mới ${stats.crawled}, dùng lại ${stats.skipped}`,
				);
			}
			await sleep(120);
		}
	}

	await Promise.all(Array.from({ length: Math.max(1, Math.min(8, concurrency)) }, () => worker()));

	const report = {
		finishedAt: new Date().toISOString(),
		totalLessons: lessons.length,
		attempted: targets.length,
		stats,
		failures,
	};
	await fs.writeFile(
		path.join(OUT_DIR, "crawl-report.json"),
		JSON.stringify(report, null, 1),
		"utf8",
	);
	console.log(
		`  xong: tải mới ${stats.crawled}, dùng lại ${stats.skipped}, exercise ${stats.exercises}, lỗi ${failures.length}`,
	);
	if (failures.length > 0) {
		console.warn("  lỗi đầu tiên:", failures.slice(0, 5));
	}
	return report;
}

async function main() {
	const command = process.argv[2] ?? "all";
	const flags = process.argv.slice(3);
	const force = flags.includes("--force");
	const flagValue = (name) => {
		const hit = flags.find((flag) => flag.startsWith(`--${name}=`));
		return hit ? hit.split("=")[1] : null;
	};
	const concurrency = Number(flagValue("concurrency") ?? 5) || 5;
	const limit = Number(flagValue("limit") ?? 0) || 0;
	// Lọc theo kind để crawl lại một nhóm bài (ví dụ chatTests) mà không phải tải cả 1.600 bài.
	const kind = flagValue("kind");

	await fs.mkdir(OUT_DIR, { recursive: true });

	if (command === "roadmap") {
		await getRoadmap(force);
		return;
	}
	const roadmap = await getRoadmap(force && command === "all");
	if (command === "lessons") {
		await crawlLessons(roadmap, { force, concurrency, limit, kind });
		return;
	}
	if (command === "all") {
		await crawlLessons(roadmap, { force, concurrency, limit, kind });
		return;
	}
	throw new Error("Lệnh không hợp lệ: all | roadmap | lessons");
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
