/**
 * Nội dung phụ lấy từ EWA (catalog `catalog/appewa/extras/`):
 * - Memento: 100 màn chơi ghép cặp (từ ↔ nghĩa, hoặc từ ↔ ảnh với màn từ hiếm chưa có nghĩa).
 * - Chats: 105 hội thoại theo nhân vật (hỏi–đáp có audio, gợi ý và đáp án đúng/sai).
 * - Tutor: 34 chủ đề hội thoại AI của gia sư EWA (chỉ metadata + nhiệm vụ).
 *
 * Cùng cơ chế với sách/khóa học: một file JSON nén tải một lần rồi cache trong RAM.
 */

import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

export interface MementoCard {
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

let mementoCache: MementoLevel[] | null = null;
let chatsCache: ChatDialogue[] | null = null;
let tutorCache: TutorCourse[] | null = null;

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

/** 100 màn Memento kèm thẻ đã có nghĩa tiếng Việt (ghép sẵn từ từ điển EWA). Không cache khi tải lỗi mạng. */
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
