#!/usr/bin/env node
// Xuất khóa học EWA đã crawl (data/appewa-full/learning) thành catalog tĩnh cho app:
//   public/catalog/appewa/learning/index.json.gz            — 19 section / unit / bài (metadata)
//   public/catalog/appewa/learning/lessons/<lessonId>.json.gz — từng bài, tải lười khi mở
// App không cần server: tiến độ lưu localStorage, nội dung bài học tải từ catalog này.
//
// Dùng: node scripts/appewa-export-learning.mjs
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const IN_DIR = path.resolve("data/appewa-full/learning");
const IN_LESSONS = path.join(IN_DIR, "lessons");
const OUT_DIR = path.resolve("public/catalog/appewa/learning");
const OUT_LESSONS = path.join(OUT_DIR, "lessons");

/** EWA gọi cấp độ theo tên riêng; đổi sang nhãn tiếng Việt + CEFR gần đúng để app hiển thị. */
const LEVELS = {
	initial: { label: "Mới bắt đầu", cefr: "A1" },
	beginner: { label: "Cơ bản", cefr: "A2" },
	intermediate: { label: "Trung cấp", cefr: "B1" },
	advanced: { label: "Nâng cao", cefr: "B2" },
};

async function exists(file) {
	try {
		await fs.access(file);
		return true;
	} catch {
		return false;
	}
}

async function writeGzipJson(file, data) {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const json = Buffer.from(JSON.stringify(data), "utf8");
	await fs.writeFile(file, zlib.gzipSync(json, { level: 9 }));
	return json.length;
}

function pickImage(value) {
	return typeof value === "string" && value.length > 0 ? value : null;
}

function buildIndex(rawRoadmap, available) {
	const content = rawRoadmap?.result?.content ?? [];
	const sections = [];
	for (const section of content) {
		const level = LEVELS[section.languageLevel] ?? { label: "Khóa học", cefr: "A1" };
		const units = [];
		for (const unit of section.units ?? []) {
			// Bài chưa crawl được (thường là bài AI không có exercise tĩnh) không đưa vào
			// index để người học không mở phải màn trống.
			const lessons = (unit.lessons ?? [])
				.filter((lesson) => lesson?.id && available.has(lesson.id))
				.map((lesson) => ({
					id: lesson.id,
					title: lesson.title ?? "",
					kind: lesson.kind ?? "common",
					number: lesson.number ?? 0,
					passScore: lesson.passScore ?? 0,
					exerciseCount: lesson.totalExercisesV2 ?? lesson.totalExercises ?? 0,
					// Ảnh nhân vật của từng bài: app vẽ thành bong bóng trên lộ trình kiểu EWA.
					image: pickImage(lesson.avatar ?? lesson.image),
				}));
			if (lessons.length === 0) continue;
			units.push({
				id: unit.id,
				number: unit.number ?? units.length + 1,
				title: unit.title ?? "",
				image: pickImage(unit.image),
				backgroundImage: pickImage(unit.backgroundImage),
				lessons,
			});
		}
		if (units.length === 0) continue;
		sections.push({
			id: section.id,
			number: section.number ?? sections.length,
			title: section.title ?? "",
			description: section.description ?? "",
			goal: section.goalDescription ?? "",
			level: section.languageLevel ?? "initial",
			levelLabel: level.label,
			cefr: level.cefr,
			image: pickImage(section.image),
			units,
		});
	}
	return {
		version: 1,
		roadmapId: rawRoadmap?.result?.roadmapId ?? null,
		exportedAt: new Date().toISOString(),
		sections,
	};
}

async function readGzipJson(file) {
	return JSON.parse(zlib.gunzipSync(await fs.readFile(file)).toString("utf8"));
}

/**
 * Gom thẻ từ vựng (exercise `word`) của từng bài thành bộ từ theo cấp CEFR —
 * dùng cho màn "Học từ điển" (chọn cấp, thêm cả bộ hoặc luyện ngay).
 */
function collectWordPacks(index, lessonsById) {
	const packs = new Map();
	const MAX_PER_LEVEL = 400;
	for (const section of index.sections) {
		for (const unit of section.units) {
			for (const lesson of unit.lessons) {
				const content = lessonsById.get(lesson.id);
				if (!content) continue;
				const bucket = packs.get(section.cefr) ?? new Map();
				for (const exercise of content.exercises ?? []) {
					if (exercise.kind !== "word") continue;
					for (const word of exercise.words ?? []) {
						if (!word?.word || bucket.size >= MAX_PER_LEVEL) continue;
						const key = String(word.word).toLowerCase();
						if (bucket.has(key)) continue;
						const translation = word.meanings?.[0] ?? "";
						if (!translation) continue;
						bucket.set(key, {
							word: word.word,
							ipa: word.ipa ?? "",
							translation,
							audio: word.audio ?? null,
						});
					}
				}
				packs.set(section.cefr, bucket);
			}
		}
	}
	const labels = { A1: "Mới bắt đầu", A2: "Cơ bản", B1: "Trung cấp", B2: "Nâng cao" };
	return {
		version: 1,
		exportedAt: new Date().toISOString(),
		packs: ["A1", "A2", "B1", "B2"]
			.filter((level) => (packs.get(level)?.size ?? 0) > 0)
			.map((level) => ({
				cefr: level,
				label: labels[level] ?? level,
				words: [...(packs.get(level)?.values() ?? [])],
			})),
	};
}

async function main() {
	const roadmapFile = path.join(IN_DIR, "roadmap.json");
	if (!(await exists(roadmapFile))) {
		throw new Error("Chưa có data/appewa-full/learning/roadmap.json — chạy crawl learning trước");
	}
	const rawRoadmap = JSON.parse(await fs.readFile(roadmapFile, "utf8"));
	const available = new Set(
		(await fs.readdir(IN_LESSONS).catch(() => []))
			.filter((file) => file.endsWith(".json.gz"))
			.map((file) => file.replace(/\.json\.gz$/, "")),
	);
	const index = buildIndex(rawRoadmap, available);

	await fs.mkdir(OUT_LESSONS, { recursive: true });

	const missing = [];
	const copied = [];
	const lessonsById = new Map();
	let totalBytes = 0;
	for (const section of index.sections) {
		for (const unit of section.units) {
			for (const lesson of unit.lessons) {
				const source = path.join(IN_LESSONS, `${lesson.id}.json.gz`);
				if (!(await exists(source))) {
					missing.push({ id: lesson.id, title: lesson.title });
					continue;
				}
				const target = path.join(OUT_LESSONS, `${lesson.id}.json.gz`);
				await fs.copyFile(source, target);
				lessonsById.set(lesson.id, await readGzipJson(source).catch(() => null));
				const stat = await fs.stat(target);
				totalBytes += stat.size;
				copied.push(lesson.id);
			}
		}
	}

	const wordPacks = collectWordPacks(index, lessonsById);
	await writeGzipJson(path.join(OUT_DIR, "word-packs.json.gz"), wordPacks);
	const indexBytes = await writeGzipJson(path.join(OUT_DIR, "index.json.gz"), index);
	const lessonCount = index.sections.reduce(
		(sum, section) =>
			sum + section.units.reduce((unitSum, unit) => unitSum + unit.lessons.length, 0),
		0,
	);
	const packSummary = wordPacks.packs.map((pack) => `${pack.cefr}:${pack.words.length}`).join(" ");
	console.log(
		`  ${index.sections.length} section, ${lessonCount} bài, xuất ${copied.length} bài ` +
			`(${(totalBytes / 1024 / 1024).toFixed(1)} MB nén), index ${(indexBytes / 1024).toFixed(0)} KB, ` +
			`bộ từ ${packSummary}`,
	);
	if (missing.length > 0) {
		console.warn(`  thiếu ${missing.length} bài chưa crawl, ví dụ:`, missing.slice(0, 5));
		await fs.writeFile(
			path.join(IN_DIR, "export-missing.json"),
			JSON.stringify(missing, null, 1),
			"utf8",
		);
	}
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
