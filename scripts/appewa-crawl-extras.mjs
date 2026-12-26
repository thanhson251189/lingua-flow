#!/usr/bin/env node
// Crawl các phần nội dung còn lại của EWA mà app chưa dùng:
//   - Memento: 102 màn chơi (memento/v2/levels) + từng thẻ của màn (…/cards)
//   - Chats: 105 hội thoại theo nhân vật (bundle tĩnh trên storage EWA)
//   - Tutor: danh mục hội thoại AI (tutor/v1) + chi tiết từng hội thoại
//   - Games: deck từ vựng theo chủ đề của 8 game (words/api/v2/dict/games/{id}/words)
//   - AI Daily: câu thoại hằng ngày từ tutor/v1/ai-daily và api/v29/tutor/ai-daily
//
// Kết quả: data/appewa-full/extras/ (không commit)
//   memento-levels.json, memento/<levelId>.json.gz, chats.json, tutor.json,
//   game-decks.json.gz, ai-daily.json
//
// Dùng: node scripts/appewa-crawl-extras.mjs [all|memento|chats|tutor|games|ai-daily] [--force]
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

const OUT_DIR = path.resolve("data/appewa-full/extras");
const MEMENTO_DIR = path.join(OUT_DIR, "memento");
const CHATS_URL = "https://storage.appewa.com/api/v1/files/push:chats:en:vi";
const GAME_IDS = [
	"bubbles",
	"casino",
	"impostor",
	"rhythm",
	"snake",
	"sorter",
	"pop-loud",
	"runner",
];
const GAME_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const C2_FALLBACK_GAMES = new Set(["impostor", "sorter"]);
const GAME_MAX_POLLS_PER_LEVEL = 15;
const GAME_STALE_POLLS_LIMIT = 2;

const token = await readAppewaToken();
if (!token)
	throw new Error("Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)");

const HEADERS = buildAppewaHeaders(token, { acceptLanguage: "en" });
const HEADERS_VI = buildAppewaHeaders(token, { acceptLanguage: "vi" });
const requestJson = (url, opts = {}) =>
	requestAppewaJson(url, { headers: HEADERS, retries: 4, ...opts });

/** Mọi màn Memento + thẻ của từng màn; luôn làm mới danh mục màn khi chạy sync. */
async function crawlMemento({ force = false } = {}) {
	const levelsFile = path.join(OUT_DIR, "memento-levels.json");
	const data = await requestJson(`${API}/memento/v2/levels`);
	const levels = data?.data ?? [];
	if (!Array.isArray(levels) || levels.length === 0) throw new Error("Memento levels rỗng");
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(levelsFile, JSON.stringify(levels), "utf8");
	console.log(`  ${levels.length} màn memento`);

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

/** 105 hội thoại theo nhân vật nằm trong một bundle JSON tĩnh trên storage; luôn tải mới để không sót câu chuyện mới. */
async function crawlChats() {
	const file = path.join(OUT_DIR, "chats.json");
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

/** Danh mục hội thoại AI của gia sư EWA (chủ đề + nhiệm vụ, nội dung do AI sinh khi chạy); luôn làm mới danh mục. */
async function crawlTutor() {
	const file = path.join(OUT_DIR, "tutor.json");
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

function normalizeGameItem(item) {
	const id = item?.meaningId ?? null;
	if (!id) return null;
	const image =
		Array.isArray(item.images) && item.images.length > 0
			? (item.images.find((entry) => entry?.purpose === "word")?.url ?? item.images[0]?.url ?? null)
			: null;
	return {
		id,
		wordId: item.wordId ?? null,
		translationId: item.translationId ?? null,
		word: item.origin ?? "",
		translation: item.translation ?? "",
		pos: item.pos ?? null,
		cefr: item.cefr ?? null,
		gse: typeof item.gse === "number" ? item.gse : null,
		slot: item.slot ?? null,
		category: item.category ?? null,
		audio: item.audio?.url ?? null,
		image,
	};
}

/**
 * Thu thập pool từ vựng của 8 game EWA. Endpoint trả mẫu xoay vòng mỗi lần gọi nên lặp
 * cho tới khi 2 lần liên tiếp không có meaningId mới (tối đa GAME_MAX_POLLS_PER_LEVEL lần),
 * rồi quét thêm từng category phát hiện được để lấy trọn pool.
 */
async function crawlGameDecks({ force = false } = {}) {
	const file = path.join(OUT_DIR, "game-decks.json.gz");
	const previous =
		!force && (await exists(file)) ? await readGzipJson(file).catch(() => null) : null;
	const gamesMap = new Map();
	for (const game of previous?.games ?? []) {
		const levels = {};
		for (const lvl of GAME_LEVELS) {
			levels[lvl] = new Map((game.levels?.[lvl] ?? []).map((item) => [item.id, item]));
		}
		gamesMap.set(game.id, {
			categories: new Set(game.categories ?? []),
			levels,
		});
	}

	const allWordIds = new Set();
	for (const game of gamesMap.values()) {
		for (const lvlMap of Object.values(game.levels)) {
			for (const item of lvlMap.values()) if (item.wordId) allWordIds.add(item.wordId);
		}
	}

	const fetchDeck = async (gameId, level, category = null) => {
		const useLevel = level === "C2" && C2_FALLBACK_GAMES.has(gameId) ? "C1" : level;
		const params = new URLSearchParams({
			level: useLevel,
			learningLanguage: "en",
			sourceLanguage: "vi",
		});
		if (category) params.append("categories", category);
		const url = `${API}/words/api/v2/dict/games/${gameId}/words?${params.toString()}`;
		const data = await requestJson(url);
		return data?.result ?? {};
	};

	const failures = [];
	let newItemsTotal = 0;

	for (const gameId of GAME_IDS) {
		if (!gamesMap.has(gameId)) {
			const levels = {};
			for (const lvl of GAME_LEVELS) levels[lvl] = new Map();
			gamesMap.set(gameId, { categories: new Set(), levels });
		}
		const bucket = gamesMap.get(gameId);
		let gameNew = 0;

		for (const level of GAME_LEVELS) {
			const levelMap = bucket.levels[level];
			let stalePolls = 0;
			const levelCategories = new Set();

			for (let poll = 0; poll < GAME_MAX_POLLS_PER_LEVEL; poll += 1) {
				try {
					const result = await fetchDeck(gameId, level);
					let added = 0;
					for (const cat of result.categories ?? []) {
						if (cat) {
							bucket.categories.add(cat);
							levelCategories.add(cat);
						}
					}
					for (const rawItem of result.items ?? []) {
						const item = normalizeGameItem(rawItem);
						if (!item) continue;
						if (item.category) {
							bucket.categories.add(item.category);
							levelCategories.add(item.category);
						}
						if (!levelMap.has(item.id)) {
							levelMap.set(item.id, item);
							added += 1;
							gameNew += 1;
							newItemsTotal += 1;
							if (item.wordId) allWordIds.add(item.wordId);
						}
					}
					if (added === 0) {
						stalePolls += 1;
						if (stalePolls >= GAME_STALE_POLLS_LIMIT) break;
					} else {
						stalePolls = 0;
					}
				} catch (error) {
					failures.push({ gameId, level, error: error.message });
					break;
				}
				await sleep(120);
			}

			// Quét thêm theo từng category phát hiện được ở level này.
			for (const category of levelCategories) {
				try {
					const result = await fetchDeck(gameId, level, category);
					for (const rawItem of result.items ?? []) {
						const item = normalizeGameItem(rawItem);
						if (!item) continue;
						if (!levelMap.has(item.id)) {
							levelMap.set(item.id, item);
							gameNew += 1;
							newItemsTotal += 1;
							if (item.wordId) allWordIds.add(item.wordId);
						}
					}
				} catch (error) {
					failures.push({ gameId, level, category, error: error.message });
				}
				await sleep(120);
			}
		}

		const gameTotal = Object.values(bucket.levels).reduce((sum, map) => sum + map.size, 0);
		console.log(
			`  game ${gameId}: ${gameTotal} thẻ (mới +${gameNew}, ${bucket.categories.size} chủ đề)`,
		);
	}

	const games = GAME_IDS.map((gameId) => {
		const bucket = gamesMap.get(gameId);
		const levels = {};
		for (const level of GAME_LEVELS) {
			levels[level] = [...(bucket?.levels[level]?.values() ?? [])].sort((a, b) =>
				a.word.localeCompare(b.word),
			);
		}
		return {
			id: gameId,
			categories: [...(bucket?.categories ?? [])].sort(),
			levels,
		};
	});

	const wordIds = [...allWordIds].sort();
	await writeGzipJson(file, {
		fetchedAt: new Date().toISOString(),
		wordIds,
		games,
	});
	console.log(
		`  games tổng: ${games.length} game, ${wordIds.length} wordId duy nhất (+${newItemsTotal} thẻ mới), lỗi ${failures.length}`,
	);
	if (failures.length > 0) console.warn("  lỗi games:", failures.slice(0, 5));
	return { games: games.length, wordIds: wordIds.length, newItemsTotal, failures };
}

/**
 * Thu thập câu thoại hằng ngày của AI Tutor từ cả 2 endpoint (v1 và v29).
 * Gọi lặp 5 lần mỗi endpoint để gom đủ biến thể nếu server xoay vòng.
 */
async function crawlAiDaily({ force = false } = {}) {
	const file = path.join(OUT_DIR, "ai-daily.json");
	const previous =
		!force && (await exists(file))
			? (JSON.parse(await fs.readFile(file, "utf8")).phrases ?? [])
			: [];
	const byKey = new Map();
	const addPhrase = (source, item) => {
		if (!item?.text) return;
		const entry = {
			source,
			step: item.step ?? "",
			text: String(item.text),
			translation: String(item.translation ?? ""),
			audio: item.audio ?? null,
		};
		const key = `${entry.source}|${entry.step}|${entry.text}|${entry.audio ?? ""}`;
		if (!byKey.has(key)) byKey.set(key, entry);
	};
	for (const prev of previous) addPhrase(prev.source ?? "unknown", prev);

	const endpoints = [
		{ source: "tutor-v1", url: `${API}/tutor/v1/ai-daily`, headers: HEADERS },
		{ source: "api-v29", url: `${API}/api/v29/tutor/ai-daily`, headers: HEADERS_VI },
	];
	for (const endpoint of endpoints) {
		for (let i = 0; i < 5; i += 1) {
			try {
				const data = await requestAppewaJson(endpoint.url, {
					headers: endpoint.headers,
					retries: 3,
				});
				for (const item of data?.result ?? []) addPhrase(endpoint.source, item);
			} catch (error) {
				console.warn(`  lỗi ai-daily (${endpoint.source}): ${error.message}`);
				break;
			}
			await sleep(150);
		}
	}

	const phrases = [...byKey.values()];
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(
		file,
		JSON.stringify({ fetchedAt: new Date().toISOString(), phrases }, null, 1),
		"utf8",
	);
	console.log(`  ai-daily: ${phrases.length} câu thoại`);
	return { phrases: phrases.length };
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
		await crawlChats();
		return;
	}
	if (command === "tutor") {
		await crawlTutor();
		return;
	}
	if (command === "games") {
		await crawlGameDecks({ force });
		return;
	}
	if (command === "ai-daily") {
		await crawlAiDaily({ force });
		return;
	}
	if (command === "all") {
		await crawlMemento({ force });
		await crawlChats();
		await crawlTutor();
		await crawlGameDecks({ force });
		await crawlAiDaily({ force });
		return;
	}
	throw new Error("Lệnh không hợp lệ: all | memento | chats | tutor | games | ai-daily");
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
