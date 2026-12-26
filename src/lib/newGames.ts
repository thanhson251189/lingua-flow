import type { GameDeckItem } from "./extras";
import { speakWithSettings } from "./tts";
import { shuffle } from "./wordBank";

export const GAME_CATEGORY_LABELS: Record<string, string> = {
	animals: "Động vật",
	arts: "Nghệ thuật",
	body: "Cơ thể",
	buildings: "Công trình",
	business: "Kinh doanh",
	city: "Thành phố",
	clothes: "Quần áo",
	communication: "Giao tiếp",
	crime: "Pháp luật & Tội phạm",
	devices: "Thiết bị",
	education: "Giáo dục",
	emotions: "Cảm xúc",
	entertainment: "Giải trí",
	environment: "Môi trường",
	events: "Sự kiện",
	family: "Gia đình",
	feelings: "Cảm xúc",
	food: "Ẩm thực",
	furniture: "Nội thất",
	government: "Chính phủ",
	health: "Sức khỏe",
	home: "Nhà cửa",
	household: "Đồ gia dụng",
	jobs: "Nghề nghiệp",
	kitchenware: "Đồ bếp",
	law: "Luật pháp",
	materials: "Chất liệu",
	measures: "Đo lường",
	media: "Truyền thông",
	money: "Tiền bạc",
	nature: "Thiên nhiên",
	people: "Con người",
	places: "Địa điểm",
	plants: "Thực vật",
	politics: "Chính trị",
	school: "Trường học",
	science: "Khoa học",
	shopping: "Mua sắm",
	society: "Xã hội",
	sport: "Thể thao",
	technology: "Công nghệ",
	time: "Thời gian",
	transport: "Giao thông",
	travel: "Du lịch",
	weather: "Thời tiết",
	work: "Công việc",
};

export function gameCategoryLabel(category: string | null | undefined): string {
	if (!category) return "Khác";
	return GAME_CATEGORY_LABELS[category] ?? category;
}

export interface ImposterRound {
	mainCategory: string;
	mainCategoryLabel: string;
	intruderId: string;
	cards: GameDeckItem[];
}

/** Sinh 1 vòng Imposter: 3 thẻ cùng 1 chủ đề + 1 thẻ lạc sang chủ đề khác. */
export function buildImposterRound(items: readonly GameDeckItem[]): ImposterRound | null {
	const byCategory = new Map<string, GameDeckItem[]>();
	for (const item of items) {
		if (!item.category) continue;
		const list = byCategory.get(item.category) ?? [];
		list.push(item);
		byCategory.set(item.category, list);
	}
	const mainCandidates = [...byCategory.entries()].filter(([, list]) => list.length >= 3);
	if (mainCandidates.length === 0) return null;
	const chosen =
		mainCandidates[Math.floor(Math.random() * mainCandidates.length)] ?? mainCandidates[0];
	if (!chosen) return null;
	const [mainCategory, mainPool] = chosen;
	const otherPool = items.filter((item) => item.category && item.category !== mainCategory);
	if (otherPool.length === 0) return null;

	const sameCards = shuffle([...mainPool]).slice(0, 3);
	const intruder = otherPool[Math.floor(Math.random() * otherPool.length)];
	if (!intruder || sameCards.length < 3) return null;

	return {
		mainCategory,
		mainCategoryLabel: gameCategoryLabel(mainCategory),
		intruderId: intruder.id,
		cards: shuffle([...sameCards, intruder]),
	};
}

export interface SorterRound {
	left: { key: string; label: string };
	right: { key: string; label: string };
	queue: Array<{ item: GameDeckItem; side: "left" | "right" }>;
}

/** Sinh 1 phiên Sorter: 2 chủ đề khác nhau và hàng đợi `count` thẻ trộn ngẫu nhiên. */
export function buildSorterRound(items: readonly GameDeckItem[], count = 10): SorterRound | null {
	const byCategory = new Map<string, GameDeckItem[]>();
	for (const item of items) {
		if (!item.category) continue;
		const list = byCategory.get(item.category) ?? [];
		list.push(item);
		byCategory.set(item.category, list);
	}
	const eligible = [...byCategory.entries()].filter(([, list]) => list.length >= 4);
	if (eligible.length < 2) return null;
	const [leftEntry, rightEntry] = shuffle(eligible).slice(0, 2);
	if (!leftEntry || !rightEntry) return null;

	const half = Math.max(2, Math.floor(count / 2));
	const leftItems = shuffle(leftEntry[1])
		.slice(0, half)
		.map((item) => ({ item, side: "left" as const }));
	const rightItems = shuffle(rightEntry[1])
		.slice(0, count - leftItems.length)
		.map((item) => ({ item, side: "right" as const }));
	const queue = shuffle([...leftItems, ...rightItems]);
	if (queue.length < 4) return null;

	return {
		left: { key: leftEntry[0], label: gameCategoryLabel(leftEntry[0]) },
		right: { key: rightEntry[0], label: gameCategoryLabel(rightEntry[0]) },
		queue,
	};
}

export interface BubblesRound {
	target: GameDeckItem;
	bubbles: GameDeckItem[];
}

/** Sinh 1 vòng Bubbles: 1 từ cần tìm + `count - 1` bong bóng gây nhiễu khác nghĩa và khác từ. */
export function buildBubblesRound(items: readonly GameDeckItem[], count = 6): BubblesRound | null {
	const picked: GameDeckItem[] = [];
	const usedTranslations = new Set<string>();
	const usedWords = new Set<string>();
	for (const candidate of shuffle([...items])) {
		const normWord = candidate.word.trim().toLowerCase();
		const normTranslation = candidate.translation.trim().toLowerCase();
		if (!normWord || !normTranslation) continue;
		if (usedWords.has(normWord) || usedTranslations.has(normTranslation)) continue;
		usedWords.add(normWord);
		usedTranslations.add(normTranslation);
		picked.push(candidate);
		if (picked.length >= count) break;
	}
	if (picked.length < count) return null;
	const target = picked[Math.floor(Math.random() * picked.length)];
	if (!target) return null;
	return { target, bubbles: shuffle(picked) };
}

export interface RhythmQuestion {
	item: GameDeckItem;
	options: string[];
	answer: string;
}

/** Sinh chuỗi câu hỏi cho Rhythm Words: mỗi câu gồm 1 từ + 3 lựa chọn nghĩa tiếng Việt không trùng. */
export function buildRhythmRound(items: readonly GameDeckItem[], rounds = 10): RhythmQuestion[] {
	if (items.length < 3) return [];
	const selected = shuffle([...items]).slice(0, Math.min(rounds, items.length));
	const questions: RhythmQuestion[] = [];
	for (const item of selected) {
		const distractors: string[] = [];
		const used = new Set([item.translation.trim().toLowerCase()]);
		for (const candidate of shuffle([...items])) {
			const norm = candidate.translation.trim().toLowerCase();
			if (!norm || used.has(norm)) continue;
			used.add(norm);
			distractors.push(candidate.translation);
			if (distractors.length >= 2) break;
		}
		if (distractors.length < 2) continue;
		questions.push({
			item,
			answer: item.translation,
			options: shuffle([item.translation, ...distractors]),
		});
	}
	return questions;
}

let activeGameAudio: HTMLAudioElement | null = null;

/** Dừng file audio từ vựng đang phát trong các mini-game. */
export function stopGameWordAudio(): void {
	if (!activeGameAudio) return;
	const current = activeGameAudio;
	activeGameAudio = null;
	current.pause();
}

/** Phát audio gốc của thẻ game; nếu lỗi mạng hoặc thiếu URL thì tự rơi về TTS. */
export function playGameWordAudio(
	audioUrl: string | null | undefined,
	word: string,
	voice: { voiceLang: string; voiceUri: string; speechRate: number },
	allowTtsFallback = true,
): void {
	stopGameWordAudio();
	if (audioUrl) {
		try {
			const audio = new Audio(audioUrl);
			activeGameAudio = audio;
			void audio.play().catch((error: unknown) => {
				// Khi bấm nhanh sang thẻ mới, audio cũ bị pause() sinh AbortError — không đọc đè TTS.
				const isAborted = error instanceof DOMException && error.name === "AbortError";
				if (activeGameAudio !== audio || isAborted) {
					return;
				}
				if (allowTtsFallback && word) {
					void speakWithSettings(word, voice);
				}
			});
			return;
		} catch {
			// rơi về TTS
		}
	}
	if (allowTtsFallback && word) {
		void speakWithSettings(word, voice);
	}
}
