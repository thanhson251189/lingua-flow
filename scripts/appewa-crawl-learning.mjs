#!/usr/bin/env node
// Crawl khóa học EWA (lộ trình + toàn bộ bài học + AI lessons + grammar cards) để app dựng phần "Lộ trình học" thật.
//
// Nguồn:
//   GET /courses/v1/roadmap?included=texts,chatTests          → 19 section / unit / lesson (metadata)
//   GET /courses/v2/lessons/{lessonId}?nativeLanguage=vi      → bài học + toàn bộ exercise (lưu cả raw)
//   GET /api/v29/lessons/{lessonId}                           → metadata đầy đủ cho 66 bài aiLesson
//   GET /courses/v1/sections/{sectionId}/materials            → phrases + grammarCardIds theo section
//   GET /courses/v1/grammar-cards?nativeLanguage=vi&...       → thẻ ngữ pháp (khi EWA bật)
//
// Kết quả ghi vào data/appewa-full/learning/ (gitignore):
//   roadmap.json                     — nguyên bản API (đối chiếu khi cần)
//   raw-lessons/{lessonId}.json.gz   — dữ liệu thô API (v2 cho bài thường, v1 cho aiLesson)
//   lessons/{lessonId}.json.gz       — bài học đã chuẩn hoá (exercises + extraExercises + wordIds)
//   ai-lessons/{lessonId}.json.gz    — metadata đầy đủ 66 bài Luyện tập với AI
//   word-ids.json.gz                 — toàn bộ wordId gom từ khóa học để nạp vào từ điển
//   section-materials.json.gz        — phrases & grammarCardIds của 19 section
//   grammar-cards.json.gz            — thẻ ngữ pháp (nếu server có dữ liệu)
//   crawl-report.json                — thống kê + lỗi
//
// Dùng: node scripts/appewa-crawl-learning.mjs [all|roadmap|lessons|grammar] [--force] [--cached-roadmap] [--concurrency=5] [--limit=N]
import fs from "node:fs/promises";
import path from "node:path";
import {
	APPEWA_API as API,
	buildAppewaHeaders,
	fileExists as exists,
	readAppewaToken,
	readGzipJson,
	requestAppewaJson,
	sleep,
	writeGzipJson,
} from "./_appewa-common.mjs";

const OUT_DIR = path.resolve("data/appewa-full/learning");
const LESSONS_DIR = path.join(OUT_DIR, "lessons");
const RAW_LESSONS_DIR = path.join(OUT_DIR, "raw-lessons");
const AI_LESSONS_DIR = path.join(OUT_DIR, "ai-lessons");
const SUPPORTED_KINDS = new Set([
	"explain",
	"word",
	"passage",
	"pick",
	"build",
	"spell",
	"speak",
	"dialog",
]);
const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

const token = await readAppewaToken();
if (!token)
	throw new Error("Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)");

// Khóa tiếng Anh: Accept-Language chọn khoá học đích, ?nativeLanguage chọn ngôn ngữ bản dịch.
const HEADERS = buildAppewaHeaders(token, { acceptLanguage: "en" });
const HEADERS_VI = buildAppewaHeaders(token, { acceptLanguage: "vi" });

const ROADMAP_URL = `${API}/courses/v1/roadmap?included=texts,chatTests`;
const lessonUrl = (id) => `${API}/courses/v2/lessons/${id}?nativeLanguage=vi`;
const aiLessonUrl = (id) => `${API}/api/v29/lessons/${id}`;

const requestJson = (url, opts = {}) => requestAppewaJson(url, { headers: HEADERS, ...opts });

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
			id: word.id ?? word._id ?? null,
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

function collectLessonWordIds(payload) {
	const ids = new Set();
	for (const word of payload?.words ?? []) {
		const id = word?.id ?? word?._id;
		if (typeof id === "string" && id) ids.add(id);
	}
	for (const exercise of payload?.exercises ?? []) {
		for (const word of exercise?.words ?? []) {
			const id = word?.id ?? word?._id;
			if (typeof id === "string" && id) ids.add(id);
		}
	}
	return [...ids];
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

		if (
			type === "explanationCardVideo" ||
			type === "explanationCard" ||
			type === "explanationCardImage"
		) {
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
				image: mediaImage(exercise?.media),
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
					prompt: flattenRich(original.question) || flattenRich(original.passage),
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
			// pick...FromContext không có question: câu ngữ cảnh nằm ở original.passage.text.
			const prompt =
				flattenRich(original.question) ||
				flattenRich(original.passage) ||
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

		if (type === "judgeFromPassage") {
			const passage = exercise?.passage ?? {};
			out.push({
				kind: "judge",
				type,
				statement: flattenRich(original.statement),
				translation: flattenRich(translation?.statement),
				isCorrect: Boolean(original.isCorrect),
				bookId: original.bookId ?? passage.bookId ?? null,
				passageTitle: passage.title ?? "",
				passageContent: typeof passage.content === "string" ? passage.content.trim() : "",
				audio,
				image: mediaImage(exercise?.media),
			});
			continue;
		}

		if (type.startsWith("write")) {
			out.push({
				kind: "write",
				type,
				prompt:
					flattenRich(original.question) ||
					flattenRich(original.prompt) ||
					flattenRich(translation?.answer),
				answer: flattenRich(original.answer),
				translation: flattenRich(translation?.answer),
				audio,
				video: layout.stimulus === "video" ? video : null,
				thumb: layout.stimulus === "video" ? thumb : null,
				image: mediaImage(exercise?.media),
				rawOriginal: original,
			});
			continue;
		}

		// Kiểu lạ (EWA thêm sau): giữ nguyên bản raw trong extraExercises để lần sau bổ sung UI.
		out.push({ kind: "unsupported", type, raw: exercise });
	}
	return out;
}

function normalizeLesson(payload) {
	const lesson = payload?.lesson ?? {};
	const allExercises = normalizeExercises(payload?.exercises);
	const exercises = allExercises.filter((exercise) => SUPPORTED_KINDS.has(exercise.kind));
	const extraExercises = allExercises.filter((exercise) => !SUPPORTED_KINDS.has(exercise.kind));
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
		wordIds: collectLessonWordIds(payload),
		exercises,
		extraExercises,
	};
}

function normalizeAiLesson(payload, fallback = {}) {
	const lesson = payload?.lesson ?? {};
	const tasks = Array.isArray(lesson.dialogueTasks)
		? lesson.dialogueTasks
				.map((item) => ({
					id: item?.id ?? null,
					task: typeof item?.task === "string" ? item.task : "",
				}))
				.filter((item) => item.task)
		: [];
	return {
		id: lesson._id ?? lesson.id ?? fallback._id ?? fallback.id,
		title: lesson.title ?? fallback.title ?? "",
		origin: lesson.origin ?? fallback.origin ?? "",
		description: lesson.description ?? "",
		languageLevel: lesson.languageLevel ?? "",
		unitId: lesson.unitId ?? fallback.unitId ?? null,
		unitNumber: lesson.unitNumber ?? 0,
		courseId: lesson.courseId ?? null,
		estimatedChatDuration: lesson.estimatedChatDuration ?? 0,
		image: lesson.image ?? fallback.image ?? null,
		avatar: lesson.avatar ?? fallback.avatar ?? null,
		dialogueTasks: tasks,
	};
}

async function getRoadmap(useCached = false) {
	const file = path.join(OUT_DIR, "roadmap.json");
	if (useCached && (await exists(file))) {
		console.log("  roadmap.json dùng lại bản cache (--cached-roadmap)");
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

	await fs.mkdir(RAW_LESSONS_DIR, { recursive: true });
	await fs.mkdir(AI_LESSONS_DIR, { recursive: true });
	await fs.mkdir(LESSONS_DIR, { recursive: true });

	const failures = [];
	const wordIds = new Set();
	const stats = {
		crawled: 0,
		aiCrawled: 0,
		skipped: 0,
		exercises: 0,
		extraExercises: 0,
		extraByKind: {},
		empty: 0,
		byKind: {},
	};
	let cursor = 0;
	let done = 0;

	async function worker() {
		while (true) {
			const index = cursor++;
			if (index >= targets.length) return;
			const lesson = targets[index];
			const rawFile = path.join(RAW_LESSONS_DIR, `${lesson._id}.json.gz`);

			if (lesson.kind === "aiLesson") {
				const aiFile = path.join(AI_LESSONS_DIR, `${lesson._id}.json.gz`);
				try {
					if (!force && (await exists(rawFile)) && (await exists(aiFile))) {
						stats.skipped += 1;
					} else {
						const data = await requestAppewaJson(aiLessonUrl(lesson._id), {
							headers: HEADERS_VI,
						});
						const result = data?.result ?? {};
						const normalized = normalizeAiLesson(result, lesson);
						if (!normalized.id) throw new Error("thiếu id bài AI");
						await writeGzipJson(rawFile, result);
						await writeGzipJson(aiFile, normalized);
						stats.aiCrawled += 1;
						stats.byKind.aiLesson = (stats.byKind.aiLesson ?? 0) + 1;
					}
				} catch (error) {
					failures.push({ id: lesson._id, title: lesson.title, error: error.message });
				}
				done += 1;
				if (done % 100 === 0) {
					console.log(
						`  [${done}/${targets.length}] tải mới ${stats.crawled}, AI ${stats.aiCrawled}, dùng lại ${stats.skipped}`,
					);
				}
				await sleep(100);
				continue;
			}

			const file = path.join(LESSONS_DIR, `${lesson._id}.json.gz`);
			try {
				if (!force && (await exists(rawFile)) && (await exists(file))) {
					const cached = await readGzipJson(file).catch(() => null);
					for (const id of cached?.wordIds ?? []) wordIds.add(id);
					for (const extra of cached?.extraExercises ?? []) {
						stats.extraExercises += 1;
						const key = extra.kind === "unsupported" ? `unsupported:${extra.type}` : extra.kind;
						stats.extraByKind[key] = (stats.extraByKind[key] ?? 0) + 1;
					}
					stats.skipped += 1;
				} else {
					const data = await requestJson(lessonUrl(lesson._id));
					const result = data?.result ?? {};
					const normalized = normalizeLesson(result);
					if (!normalized.id) throw new Error("thiếu id bài học");
					await writeGzipJson(rawFile, result);
					if (normalized.exercises.length === 0 && normalized.extraExercises.length === 0) {
						stats.empty += 1;
						failures.push({ id: lesson._id, title: lesson.title, error: "không có exercise" });
					} else {
						stats.crawled += 1;
						stats.exercises += normalized.exercises.length;
						stats.extraExercises += normalized.extraExercises.length;
						for (const extra of normalized.extraExercises) {
							const key = extra.kind === "unsupported" ? `unsupported:${extra.type}` : extra.kind;
							stats.extraByKind[key] = (stats.extraByKind[key] ?? 0) + 1;
						}
						for (const id of normalized.wordIds) wordIds.add(id);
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
					`  [${done}/${targets.length}] tải mới ${stats.crawled}, AI ${stats.aiCrawled}, dùng lại ${stats.skipped}`,
				);
			}
			await sleep(100);
		}
	}

	await Promise.all(Array.from({ length: Math.max(1, Math.min(8, concurrency)) }, () => worker()));

	// Gom đầy đủ wordId từ toàn bộ file bài học trên đĩa (phòng khi chạy với --kind hoặc --limit).
	for (const file of (await fs.readdir(LESSONS_DIR).catch(() => [])).filter((name) =>
		name.endsWith(".json.gz"),
	)) {
		const lessonData = await readGzipJson(path.join(LESSONS_DIR, file)).catch(() => null);
		for (const id of lessonData?.wordIds ?? []) wordIds.add(id);
	}
	await writeGzipJson(path.join(OUT_DIR, "word-ids.json.gz"), [...wordIds].sort());

	const report = {
		finishedAt: new Date().toISOString(),
		totalLessons: lessons.length,
		attempted: targets.length,
		wordIds: wordIds.size,
		stats,
		failures,
	};
	await fs.writeFile(
		path.join(OUT_DIR, "crawl-report.json"),
		JSON.stringify(report, null, 1),
		"utf8",
	);
	console.log(
		`  xong: tải mới ${stats.crawled}, AI ${stats.aiCrawled}, dùng lại ${stats.skipped}, ` +
			`exercise ${stats.exercises}, extra ${stats.extraExercises} ${JSON.stringify(stats.extraByKind)}, ` +
			`wordIds ${wordIds.size}, lỗi ${failures.length}`,
	);
	if (failures.length > 0) {
		console.warn("  lỗi đầu tiên:", failures.slice(0, 5));
	}
	return report;
}

/**
 * Quét materials của 19 section và thẻ ngữ pháp (grammar-cards) khi EWA phát hành.
 * Hiện server có thể trả cards rỗng; vẫn lưu file chuẩn để lần sync sau tự đón dữ liệu mới.
 */
async function crawlGrammarCards(roadmap) {
	const sections = roadmap?.result?.content ?? [];
	const sectionMaterials = [];
	const grammarIds = new Set();

	for (const section of sections) {
		if (!section?.id) continue;
		try {
			const data = await requestJson(
				`${API}/courses/v1/sections/${section.id}/materials?included=texts,chatTests`,
			);
			const result = data?.result ?? {};
			sectionMaterials.push({ sectionId: section.id, lessons: result.lessons ?? [] });
			for (const lesson of result.lessons ?? []) {
				for (const gid of lesson.grammarCardIds ?? []) if (gid) grammarIds.add(gid);
			}
		} catch (error) {
			console.warn(`  lỗi section materials ${section.id}: ${error.message}`);
		}
		await sleep(100);
	}
	await writeGzipJson(path.join(OUT_DIR, "section-materials.json.gz"), {
		fetchedAt: new Date().toISOString(),
		sections: sectionMaterials,
	});

	const cardsById = new Map();
	for (const level of CEFR_LEVELS) {
		try {
			const data = await requestJson(
				`${API}/courses/v1/grammar-cards?nativeLanguage=vi&level=${level}`,
			);
			for (const card of data?.result?.cards ?? []) {
				if (card?.id) cardsById.set(card.id, card);
			}
		} catch (error) {
			console.warn(`  lỗi grammar-cards level=${level}: ${error.message}`);
		}
		await sleep(100);
	}

	const idList = [...grammarIds].filter((id) => !cardsById.has(id));
	for (let i = 0; i < idList.length; i += 50) {
		const chunk = idList.slice(i, i + 50).join(",");
		try {
			const data = await requestJson(
				`${API}/courses/v1/grammar-cards?nativeLanguage=vi&ids=${encodeURIComponent(chunk)}`,
			);
			for (const card of data?.result?.cards ?? []) {
				if (card?.id) cardsById.set(card.id, card);
			}
		} catch (error) {
			console.warn(`  lỗi grammar-cards ids batch ${i}: ${error.message}`);
		}
		await sleep(100);
	}

	const cards = [...cardsById.values()];
	await writeGzipJson(path.join(OUT_DIR, "grammar-cards.json.gz"), {
		fetchedAt: new Date().toISOString(),
		grammarCardIds: [...grammarIds].sort(),
		cards,
	});
	console.log(
		`  grammar-cards: ${sectionMaterials.length} section materials, ${grammarIds.size} grammarCardIds, ${cards.length} thẻ`,
	);
	return {
		sections: sectionMaterials.length,
		grammarCardIds: grammarIds.size,
		cards: cards.length,
	};
}

async function main() {
	const command = process.argv[2] ?? "all";
	const flags = process.argv.slice(3);
	const force = flags.includes("--force");
	const cachedRoadmap = flags.includes("--cached-roadmap");
	const flagValue = (name) => {
		const hit = flags.find((flag) => flag.startsWith(`--${name}=`));
		return hit ? hit.split("=")[1] : null;
	};
	const concurrency = Number(flagValue("concurrency") ?? 5) || 5;
	const limit = Number(flagValue("limit") ?? 0) || 0;
	// Lọc theo kind để crawl lại một nhóm bài (ví dụ chatTests) mà không phải tải cả 1.600 bài.
	const kind = flagValue("kind");

	await fs.mkdir(OUT_DIR, { recursive: true });

	const roadmap = await getRoadmap(cachedRoadmap && !force);
	if (command === "roadmap") {
		return;
	}
	if (command === "grammar") {
		await crawlGrammarCards(roadmap);
		return;
	}
	if (command === "lessons") {
		await crawlLessons(roadmap, { force, concurrency, limit, kind });
		return;
	}
	if (command === "all") {
		await crawlLessons(roadmap, { force, concurrency, limit, kind });
		await crawlGrammarCards(roadmap);
		return;
	}
	throw new Error("Lệnh không hợp lệ: all | roadmap | lessons | grammar");
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
