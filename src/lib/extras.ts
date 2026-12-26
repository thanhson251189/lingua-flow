/**
 * Nội dung phụ lấy từ EWA (catalog `catalog/appewa/extras/`):
 * - Memento: 102 màn chơi ghép cặp (từ ↔ nghĩa, hoặc từ ↔ ảnh với màn từ hiếm chưa có nghĩa).
 * - Chats: 105 hội thoại theo nhân vật (hỏi–đáp có audio, gợi ý và đáp án đúng/sai).
 * - Tutor: 34 chủ đề hội thoại AI của gia sư EWA (chỉ metadata + nhiệm vụ).
 *
 * Cùng cơ chế với sách/khóa học: một file JSON nén tải một lần rồi cache trong RAM.
 */

import type { CefrLevel } from "../types/models";
import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

interface MementoCard {
	word: string;
	translation: string;
	ipa: string;
	audio: string | null;
	image: string | null;
}

export interface MementoLevel {
	id: string;
	title: string;
	difficulty: number;
	difficultyLabel: string;
	/** "text": ghép từ với nghĩa; "image": ghép từ với ảnh minh hoạ của EWA. */
	mode: "text" | "image";
	cards: MementoCard[];
}

export interface ChatMessage {
	question: string;
	hint: string;
	answer: string;
	options: string[];
	questionAudio: string | null;
	answerAudio: string | null;
}

export interface ChatDialogue {
	id: string;
	character: string;
	level: string;
	levelLabel: string;
	order: number;
	title: string;
	body: string;
	userImage: string | null;
	characterImage: string | null;
	messages: ChatMessage[];
}

export interface TutorDialogue {
	id: string;
	title: string;
	description: string;
	level: string;
	levelLabel: string;
	avatar: string | null;
	image: string | null;
	minutes: number;
	tasks: string[];
}

export interface TutorCourse {
	id: string;
	title: string;
	dialogues: TutorDialogue[];
}

export interface GameDeckItem {
	id: string;
	wordId: string | null;
	word: string;
	translation: string;
	pos: string | null;
	cefr: string | null;
	gse: number | null;
	category: string | null;
	audio: string | null;
	image: string | null;
}

export interface GameDeck {
	id: string;
	categories: string[];
	levels: Record<string, GameDeckItem[]>;
}

export interface AiDailyPhrase {
	source: string;
	step: string;
	text: string;
	translation: string;
	audio: string | null;
}

let mementoCache: MementoLevel[] | null = null;
let chatsCache: ChatDialogue[] | null = null;
let tutorCache: TutorCourse[] | null = null;
let gameDecksCache: Map<string, GameDeck> | null = null;
let gameDecksPromise: Promise<Map<string, GameDeck>> | null = null;
let aiDailyCache: AiDailyPhrase[] | null = null;
let aiDailyPromise: Promise<AiDailyPhrase[]> | null = null;

async function loadJson<T>(path: string): Promise<T | null> {
	const file = await fetchCatalogFile(path);
	if (!file) {
		return null;
	}
	try {
		return JSON.parse(await readMaybeGzipText(file.response)) as T;
	} catch (error) {
		console.warn(`Không đọc được ${path}:`, error);
		return null;
	}
}

/** 102 màn Memento kèm thẻ đã có nghĩa tiếng Việt (ghép sẵn từ từ điển EWA). Không cache khi tải lỗi mạng. */
export async function loadMementoLevels(): Promise<MementoLevel[]> {
	if (mementoCache) {
		return mementoCache;
	}
	const data = await loadJson<{ levels?: MementoLevel[] }>("extras/memento.json.gz");
	if (!data || !Array.isArray(data.levels)) {
		return [];
	}
	mementoCache = data.levels.filter(
		(level) => Array.isArray(level.cards) && level.cards.length >= 4,
	);
	return mementoCache;
}

/** 105 hội thoại nhân vật, xếp theo thứ tự EWA đưa ra. Không cache khi tải lỗi mạng. */
export async function loadChats(): Promise<ChatDialogue[]> {
	if (chatsCache) {
		return chatsCache;
	}
	const data = await loadJson<{ chats?: ChatDialogue[] }>("extras/chats.json.gz");
	if (!data || !Array.isArray(data.chats)) {
		return [];
	}
	chatsCache = data.chats;
	return chatsCache;
}

/** Chủ đề hội thoại AI của EWA. Không cache khi tải lỗi mạng. */
export async function loadTutorCourses(): Promise<TutorCourse[]> {
	if (tutorCache) {
		return tutorCache;
	}
	const data = await loadJson<{ courses?: TutorCourse[] }>("extras/tutor.json.gz");
	if (!data || !Array.isArray(data.courses)) {
		return [];
	}
	tutorCache = data.courses;
	return tutorCache;
}

/** Nhóm hội thoại theo độ khó để hiển thị thành 3 tab. */
export function groupChatsByLevel(chats: ChatDialogue[]): Array<{
	level: string;
	label: string;
	items: ChatDialogue[];
}> {
	const order = ["easy", "medium", "hard"];
	const labels = new Map(chats.map((chat) => [chat.level, chat.levelLabel]));
	return order
		.filter((level) => chats.some((chat) => chat.level === level))
		.map((level) => ({
			level,
			label: labels.get(level) ?? level,
			items: chats.filter((chat) => chat.level === level),
		}));
}

/** Tải pool từ vựng của 8 game EWA (`extras/game-decks.json.gz`), cache RAM cả phiên. */
export async function loadGameDecks(): Promise<Map<string, GameDeck>> {
	if (gameDecksCache) return gameDecksCache;
	if (gameDecksPromise) return gameDecksPromise;
	gameDecksPromise = (async () => {
		const data = await loadJson<{ games?: GameDeck[] }>("extras/game-decks.json.gz");
		if (!data || !Array.isArray(data.games)) return new Map();
		const map = new Map<string, GameDeck>();
		for (const game of data.games) {
			if (!game?.id || !game.levels) continue;
			map.set(game.id, game);
		}
		gameDecksCache = map;
		return map;
	})().finally(() => {
		gameDecksPromise = null;
	});
	return gameDecksPromise;
}

const LEVEL_FALLBACK_ORDER: Record<string, string[]> = {
	A1: ["A1", "A2", "B1", "B2", "C1", "C2"],
	A2: ["A2", "A1", "B1", "B2", "C1", "C2"],
	B1: ["B1", "A2", "B2", "A1", "C1", "C2"],
	B2: ["B2", "B1", "C1", "A2", "C2", "A1"],
	C1: ["C1", "B2", "C2", "B1", "A2", "A1"],
	C2: ["C2", "C1", "B2", "B1", "A2", "A1"],
};

/**
 * Rút danh sách thẻ từ game theo cấp độ và (tùy chọn) chủ đề, chống trùng theo từ gốc.
 * Nếu cấp đang chọn chưa đủ `minCount` thì tự bổ sung từ các cấp liền kề.
 */
export function pickGameDeckItems(
	deck: GameDeck | undefined,
	level: CefrLevel | "C2",
	options: { category?: string | null; minCount?: number } = {},
): GameDeckItem[] {
	if (!deck) return [];
	const category = options.category?.trim() || null;
	const minCount = options.minCount ?? 0;
	const order = LEVEL_FALLBACK_ORDER[level] ?? ["A1", "A2", "B1", "B2", "C1", "C2"];
	const seen = new Set<string>();
	const result: GameDeckItem[] = [];

	const collect = (lvl: string, filterCategory: string | null) => {
		for (const item of deck.levels[lvl] ?? []) {
			if (!item?.word || !item.translation) continue;
			if (filterCategory && item.category !== filterCategory) continue;
			const key = item.word.trim().toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			result.push(item);
		}
	};

	collect(order[0] ?? level, category);
	if (result.length < minCount) {
		for (const lvl of order.slice(1)) {
			collect(lvl, category);
			if (result.length >= minCount) break;
		}
	}
	// Nếu lọc 1 chủ đề hiếm vẫn thiếu thẻ thì mở rộng sang mọi chủ đề cùng cấp.
	if (category && result.length < minCount) {
		for (const lvl of order) {
			collect(lvl, null);
			if (result.length >= minCount) break;
		}
	}
	return result;
}

/** Tải 9 câu thoại hằng ngày của AI Tutor (`extras/ai-daily.json.gz`). */
export async function loadAiDailyPhrases(): Promise<AiDailyPhrase[]> {
	if (aiDailyCache) return aiDailyCache;
	if (aiDailyPromise) return aiDailyPromise;
	aiDailyPromise = (async () => {
		const data = await loadJson<{ phrases?: AiDailyPhrase[] }>("extras/ai-daily.json.gz");
		if (!data || !Array.isArray(data.phrases)) return [];
		aiDailyCache = data.phrases.filter((item) => Boolean(item?.text));
		return aiDailyCache;
	})().finally(() => {
		aiDailyPromise = null;
	});
	return aiDailyPromise;
}

/** Chọn ngẫu nhiên 1 câu theo giai đoạn (chào, lên kế hoạch, khen, tạm biệt). */
export function pickAiDailyPhrase(
	phrases: readonly AiDailyPhrase[],
	step: "greeting" | "planning" | "praising" | "farewell",
): AiDailyPhrase | null {
	const matching = phrases.filter((item) => item.step === step);
	if (matching.length === 0) return null;
	return matching[Math.floor(Math.random() * matching.length)] ?? null;
}
