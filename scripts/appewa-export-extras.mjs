#!/usr/bin/env node
// Xuất các phần nội dung phụ của EWA (đã crawl ở appewa-crawl-extras) thành catalog tĩnh:
//   public/catalog/appewa/extras/memento.json.gz     — 102 màn, mỗi thẻ có từ + nghĩa tiếng Việt
//   public/catalog/appewa/extras/chats.json.gz       — 105 hội thoại nhân vật
//   public/catalog/appewa/extras/tutor.json.gz       — 34 hội thoại AI (chủ đề + nhiệm vụ)
//   public/catalog/appewa/extras/game-decks.json.gz  — pool từ vựng của 8 game EWA
//   public/catalog/appewa/extras/ai-daily.json.gz    — câu thoại hằng ngày của AI Tutor
//
// Nghĩa tiếng Việt của thẻ memento lấy từ từ điển EWA đã crawl (dictionary.json.gz) theo wordId.
//
// Dùng: node scripts/appewa-export-extras.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { fileExists as exists, readGzipJson, writeGzipJson } from "./_appewa-common.mjs";

const DATA_DIR = path.resolve("data/appewa-full");
const EXTRAS_DIR = path.join(DATA_DIR, "extras");
const MEMENTO_DIR = path.join(EXTRAS_DIR, "memento");
const OUT_DIR = path.resolve("public/catalog/appewa/extras");

async function loadDictionaryMeanings() {
	const file = path.join(DATA_DIR, "dictionary.json.gz");
	if (!(await exists(file))) return { byId: new Map(), byWord: new Map() };
	const entries = await readGzipJson(file);
	const byId = new Map();
	const byWord = new Map();
	for (const entry of entries ?? []) {
		const translation =
			entry.meanings?.flatMap((meaning) => meaning.translations ?? []).find(Boolean) ?? "";
		const ipa = entry.meanings?.find((meaning) => meaning.transcription)?.transcription ?? "";
		const value = { translation, ipa };
		byId.set(entry.id, value);
		if (entry.word && translation) {
			byWord.set(String(entry.word).trim().toLowerCase(), value);
		}
	}
	return { byId, byWord };
}

const DIFFICULTY_LABELS = { 0: "Dễ", 1: "Vừa", 2: "Khó" };

async function exportMemento(meanings) {
	const levelsFile = path.join(EXTRAS_DIR, "memento-levels.json");
	if (!(await exists(levelsFile))) return null;
	const rawLevels = JSON.parse(await fs.readFile(levelsFile, "utf8"));
	const levels = [];
	for (const level of rawLevels) {
		const file = path.join(MEMENTO_DIR, `${level.levelId}.json.gz`);
		if (!(await exists(file))) continue;
		const payload = await readGzipJson(file);
		const translated = [];
		const illustrated = [];
		for (const card of payload.cards ?? []) {
			// wordId trỏ đúng bản ghi từ điển; nếu thiếu thì tra theo chính chữ đó.
			const extra =
				(card.wordId ? meanings.byId.get(card.wordId) : null) ??
				meanings.byWord.get(
					String(card.word ?? "")
						.trim()
						.toLowerCase(),
				) ??
				null;
			const translation = extra?.translation ?? "";
			if (!card.word) continue;
			const base = {
				word: card.word,
				translation,
				ipa: extra?.ipa ?? "",
				audio: card.audio ?? null,
				image: card.image ?? null,
			};
			if (translation) translated.push(base);
			if (card.image) illustrated.push(base);
		}
		// Màn chơi cần cặp ghép: ưu tiên từ ↔ nghĩa; thiếu nghĩa thì dùng ảnh minh hoạ
		// của EWA làm vế thứ hai, kể cả màn trộn vài thẻ đã có nghĩa (như EWA hiển thị).
		const useImage = translated.length < 4 && illustrated.length >= 4;
		const cards = useImage ? illustrated : translated;
		if (cards.length < 4) continue;
		levels.push({
			id: level.levelId,
			title: level.title ?? level.slug ?? "",
			difficulty: level.difficulty ?? 0,
			difficultyLabel: DIFFICULTY_LABELS[level.difficulty] ?? "Vừa",
			mode: useImage ? "image" : "text",
			cards,
		});
	}
	levels.sort((a, b) => a.difficulty - b.difficulty || a.title.localeCompare(b.title));
	return { version: 1, exportedAt: new Date().toISOString(), levels };
}

async function exportChats() {
	const file = path.join(EXTRAS_DIR, "chats.json");
	if (!(await exists(file))) return null;
	const raw = JSON.parse(await fs.readFile(file, "utf8"));
	const LEVEL_LABELS = { easy: "Dễ", medium: "Vừa", hard: "Khó" };
	const chats = [];
	for (const chat of raw) {
		const messages = (chat.messages ?? [])
			.map((message) => {
				const answer = message.answers?.correct;
				if (!message.question || !answer) return null;
				return {
					question: message.question,
					hint: message.hint ?? "",
					answer,
					options: [answer, ...(message.answers?.incorrect ?? [])],
					questionAudio: message.questionReplica ?? null,
					answerAudio: message.replica ?? null,
				};
			})
			.filter(Boolean);
		if (messages.length === 0) continue;
		chats.push({
			id: chat._id,
			character: chat.character ?? "",
			level: chat.level ?? "easy",
			levelLabel: LEVEL_LABELS[chat.level] ?? "Dễ",
			order: chat.order ?? 0,
			title: chat.title ?? "",
			body: chat.body ?? "",
			userImage: chat.userImage ?? null,
			characterImage: chat.characterImage ?? null,
			messages,
		});
	}
	chats.sort((a, b) => a.order - b.order);
	return { version: 1, exportedAt: new Date().toISOString(), chats };
}

async function exportTutor() {
	const file = path.join(EXTRAS_DIR, "tutor.json");
	if (!(await exists(file))) return null;
	const raw = JSON.parse(await fs.readFile(file, "utf8"));
	const LEVEL_LABELS = {
		initial: "Mới bắt đầu",
		beginner: "Cơ bản",
		elementary: "Sơ cấp",
		preIntermediate: "Sơ trung cấp",
		intermediate: "Trung cấp",
		upperIntermediate: "Trung cấp cao",
		advanced: "Nâng cao",
	};
	const courses = raw.map((course) => ({
		id: course.id,
		title: course.title,
		dialogues: (course.dialogues ?? []).map((dialogue) => ({
			id: dialogue.id,
			title: dialogue.title,
			description: dialogue.description,
			level: dialogue.level,
			levelLabel: LEVEL_LABELS[dialogue.level] ?? "Trung cấp",
			avatar: dialogue.avatar,
			image: dialogue.image,
			minutes: dialogue.minutes,
			tasks: dialogue.tasks,
		})),
	}));
	return { version: 1, exportedAt: new Date().toISOString(), courses };
}

async function exportGameDecks() {
	const file = path.join(EXTRAS_DIR, "game-decks.json.gz");
	if (!(await exists(file))) return null;
	const raw = await readGzipJson(file);
	const games = (raw.games ?? []).map((game) => {
		const levels = {};
		for (const [level, items] of Object.entries(game.levels ?? {})) {
			levels[level] = (items ?? []).map((item) => ({
				id: item.id,
				wordId: item.wordId ?? null,
				word: item.word ?? "",
				translation: item.translation ?? "",
				pos: item.pos ?? null,
				cefr: item.cefr ?? null,
				gse: item.gse ?? null,
				category: item.category ?? null,
				audio: item.audio ?? null,
				image: item.image ?? null,
			}));
		}
		return {
			id: game.id,
			categories: game.categories ?? [],
			levels,
		};
	});
	return { version: 1, exportedAt: new Date().toISOString(), games };
}

async function exportAiDaily() {
	const file = path.join(EXTRAS_DIR, "ai-daily.json");
	if (!(await exists(file))) return null;
	const raw = JSON.parse(await fs.readFile(file, "utf8"));
	const phrases = (raw.phrases ?? []).map((item) => ({
		source: item.source ?? "",
		step: item.step ?? "",
		text: item.text ?? "",
		translation: item.translation ?? "",
		audio: item.audio ?? null,
	}));
	return { version: 1, exportedAt: new Date().toISOString(), phrases };
}

async function main() {
	await fs.mkdir(OUT_DIR, { recursive: true });
	const meanings = await loadDictionaryMeanings();

	const memento = await exportMemento(meanings);
	const chats = await exportChats();
	const tutor = await exportTutor();
	const gameDecks = await exportGameDecks();
	const aiDaily = await exportAiDaily();

	let totalBytes = 0;
	if (memento) {
		totalBytes += await writeGzipJson(path.join(OUT_DIR, "memento.json.gz"), memento);
	}
	if (chats) {
		totalBytes += await writeGzipJson(path.join(OUT_DIR, "chats.json.gz"), chats);
	}
	if (tutor) {
		totalBytes += await writeGzipJson(path.join(OUT_DIR, "tutor.json.gz"), tutor);
	}
	if (gameDecks) {
		totalBytes += await writeGzipJson(path.join(OUT_DIR, "game-decks.json.gz"), gameDecks);
	}
	if (aiDaily) {
		totalBytes += await writeGzipJson(path.join(OUT_DIR, "ai-daily.json.gz"), aiDaily);
	}

	const mementoCards = memento?.levels.reduce((sum, level) => sum + level.cards.length, 0) ?? 0;
	const chatMessages = chats?.chats.reduce((sum, chat) => sum + chat.messages.length, 0) ?? 0;
	const dialogues = tutor?.courses.reduce((sum, course) => sum + course.dialogues.length, 0) ?? 0;
	const gameCards =
		gameDecks?.games.reduce(
			(sum, game) =>
				sum + Object.values(game.levels).reduce((lvlSum, items) => lvlSum + items.length, 0),
			0,
		) ?? 0;
	console.log(
		`  memento: ${memento?.levels.length ?? 0} màn / ${mementoCards} thẻ | ` +
			`chats: ${chats?.chats.length ?? 0} hội thoại / ${chatMessages} lượt | ` +
			`tutor: ${dialogues} hội thoại AI | ` +
			`games: ${gameDecks?.games.length ?? 0} game / ${gameCards} thẻ | ` +
			`ai-daily: ${aiDaily?.phrases.length ?? 0} câu | ` +
			`tổng ${(totalBytes / 1024).toFixed(0)} KB JSON nén`,
	);
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
