#!/usr/bin/env node
// Crawl các phần nội dung còn lại của EWA mà app chưa dùng:
//   - Memento: 102 màn chơi (memento/v2/levels) + từng thẻ của màn (…/cards)
//   - Chats: 105 hội thoại theo nhân vật (bundle tĩnh trên storage EWA)
//   - Tutor: danh mục hội thoại AI (tutor/v1) + chi tiết từng hội thoại
//
// Kết quả: data/appewa-full/extras/ (không commit)
//   memento-levels.json, memento/<levelId>.json.gz, chats.json, tutor.json
//
// Dùng: node scripts/appewa-crawl-extras.mjs [all|memento|chats|tutor] [--force]
import fs from "node:fs/promises";
import path from "node:path";
import {
	APPEWA_API as API,
	buildAppewaHeaders,
	fileExists as exists,
	readAppewaToken,
	requestAppewaJson,
	sleep,
	writeGzipJson,
} from "./_appewa-common.mjs";

const OUT_DIR = path.resolve("data/appewa-full/extras");
const MEMENTO_DIR = path.join(OUT_DIR, "memento");
const CHATS_URL = "https://storage.appewa.com/api/v1/files/push:chats:en:vi";

const token = await readAppewaToken();
if (!token)
	throw new Error("Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)");

const HEADERS = buildAppewaHeaders(token, { acceptLanguage: "en" });
const requestJson = (url, opts = {}) =>
	requestAppewaJson(url, { headers: HEADERS, retries: 4, ...opts });

/** Mọi màn Memento + thẻ của từng màn; thẻ đã có từ/audio/ảnh, phần dịch ghép ở bước export. */
async function crawlMemento({ force = false } = {}) {
	const levelsFile = path.join(OUT_DIR, "memento-levels.json");
	let levels;
	if (!force && (await exists(levelsFile))) {
		levels = JSON.parse(await fs.readFile(levelsFile, "utf8"));
		console.log(`  dùng lại ${levels.length} màn memento`);
	} else {
		const data = await requestJson(`${API}/memento/v2/levels`);
		levels = data?.data ?? [];
		if (!Array.isArray(levels) || levels.length === 0) throw new Error("Memento levels rỗng");
		await fs.mkdir(OUT_DIR, { recursive: true });
		await fs.writeFile(levelsFile, JSON.stringify(levels), "utf8");
		console.log(`  ${levels.length} màn memento`);
	}

	let crawled = 0;
	let skipped = 0;
	const failures = [];
	for (const level of levels) {
		const file = path.join(MEMENTO_DIR, `${level.levelId}.json.gz`);
		try {
			if (!force && (await exists(file))) {
				skipped += 1;
				continue;
			}
			const data = await requestJson(`${API}/memento/v2/levels/${level.levelId}/cards`);
			const cards = (data?.data ?? []).map((card) => ({
				wordId: card.wordId ?? null,
				word: card.origin ?? card.title ?? "",
				audio: card.audio ?? null,
				image: card.image ?? null,
			}));
			if (cards.length === 0) {
				failures.push({ id: level.levelId, error: "không có thẻ" });
				continue;
			}
			await writeGzipJson(file, {
				id: level.levelId,
				slug: level.slug ?? "",
				title: level.title ?? "",
				difficulty: level.difficulty ?? 0,
				cards,
			});
			crawled += 1;
		} catch (error) {
			failures.push({ id: level.levelId, error: error.message });
		}
		await sleep(120);
	}
	console.log(`  memento: tải mới ${crawled}, dùng lại ${skipped}, lỗi ${failures.length}`);
	if (failures.length > 0) console.warn("  lỗi memento:", failures.slice(0, 5));
	return { levels: levels.length, crawled, skipped, failures };
}

/** 105 hội thoại theo nhân vật nằm trong một bundle JSON tĩnh trên storage. */
async function crawlChats({ force = false } = {}) {
	const file = path.join(OUT_DIR, "chats.json");
	if (!force && (await exists(file))) {
		const cached = JSON.parse(await fs.readFile(file, "utf8"));
		console.log(`  dùng lại ${cached.length} hội thoại`);
		return { chats: cached.length };
	}
	const response = await fetch(CHATS_URL, { headers: HEADERS });
	if (!response.ok) throw new Error(`HTTP ${response.status} khi tải chats`);
	const chats = await response.json();
	if (!Array.isArray(chats) || chats.length === 0) throw new Error("Chats rỗng");
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(file, JSON.stringify(chats), "utf8");
	const messages = chats.reduce((sum, chat) => sum + (chat.messages?.length ?? 0), 0);
	console.log(`  chats: ${chats.length} hội thoại, ${messages} lượt hỏi`);
	return { chats: chats.length, messages };
}

/** Danh mục hội thoại AI của gia sư EWA (chủ đề + nhiệm vụ, nội dung do AI sinh khi chạy). */
async function crawlTutor({ force = false } = {}) {
	const file = path.join(OUT_DIR, "tutor.json");
	if (!force && (await exists(file))) {
		const cached = JSON.parse(await fs.readFile(file, "utf8"));
		console.log(`  dùng lại ${cached.length} khoá hội thoại AI`);
		return { courses: cached.length };
	}
	const data = await requestJson(`${API}/tutor/v1`);
	const courses = data?.result?.list ?? [];
	if (!Array.isArray(courses) || courses.length === 0) throw new Error("Tutor rỗng");

	const normalized = [];
	for (const course of courses) {
		const dialogues = [];
		for (const dialogue of course.aiDialogues ?? []) {
			const detail = await requestJson(`${API}/tutor/v1/dialogues/${dialogue._id}`).catch(
				() => null,
			);
			const source = detail?.result ?? dialogue;
			dialogues.push({
				id: source._id ?? dialogue._id,
				title: source.title ?? dialogue.title ?? "",
				description: source.description ?? dialogue.description ?? "",
				level: source.languageLevel ?? dialogue.languageLevel ?? "",
				image: source.image ?? null,
				avatar: source.avatar ?? null,
				minutes: source.estimatedChatDuration ?? dialogue.estimatedChatDuration ?? 0,
				tasks: (source.dialogueTasks ?? dialogue.dialogueTasks ?? [])
					.map((task) => task?.task)
					.filter(Boolean),
			});
			await sleep(120);
		}
		normalized.push({
			id: course._id,
			number: course.number ?? 0,
			title: course.title ?? "",
			origin: course.origin ?? "",
			dialogues,
		});
	}
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(file, JSON.stringify(normalized), "utf8");
	const total = normalized.reduce((sum, course) => sum + course.dialogues.length, 0);
	console.log(`  tutor: ${normalized.length} khoá, ${total} hội thoại AI`);
	return { courses: normalized.length, dialogues: total };
}

async function main() {
	const command = process.argv[2] ?? "all";
	const force = process.argv.slice(3).includes("--force");
	await fs.mkdir(OUT_DIR, { recursive: true });

	if (command === "memento") {
		await crawlMemento({ force });
		return;
	}
	if (command === "chats") {
		await crawlChats({ force });
		return;
	}
	if (command === "tutor") {
		await crawlTutor({ force });
		return;
	}
	if (command === "all") {
		await crawlMemento({ force });
		await crawlChats({ force });
		await crawlTutor({ force });
		return;
	}
	throw new Error("Lệnh không hợp lệ: all | memento | chats | tutor");
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
