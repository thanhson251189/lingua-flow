/** Bộ từ vựng EWA (3000 từ phổ biến, kèm nghĩa/IPA/từ loại) dùng cho ôn tập và trắc nghiệm. */

import { fetchCatalogFile } from "./catalogSource";

export interface WordEntry {
	word: string;
	pos: string;
	translation: string;
	ipa: string;
}

let cache: WordEntry[] | null = null;

export async function loadWordBank(): Promise<WordEntry[]> {
	if (cache) {
		return cache;
	}
	const url = "words.json";
	try {
		const file = await fetchCatalogFile(url);
		if (!file) {
			throw new Error("không tải được file");
		}
		const rows = (await file.response.json()) as Array<[string, string, string, string]>;
		if (!Array.isArray(rows)) {
			throw new Error("dữ liệu từ vựng sai định dạng");
		}
		cache = rows
			.filter((row) => Array.isArray(row) && row[0] && row[2])
			.map(([word, pos, translation, ipa]) => ({ word, pos, translation, ipa }));
		return cache;
	} catch (error) {
		console.warn("Không tải được bộ từ vựng EWA:", error);
		return [];
	}
}

export interface QuizQuestion {
	word: string;
	ipa: string;
	correctTranslation: string;
	options: string[];
}

/** Trộn ngẫu nhiên một mảng (không sửa mảng gốc). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i -= 1) {
		const j = Math.floor(random() * (i + 1));
		const a = copy[i];
		const b = copy[j];
		if (a !== undefined && b !== undefined) {
			copy[i] = b;
			copy[j] = a;
		}
	}
	return copy;
}

/** Chọn ngẫu nhiên `count` cặp từ-nghĩa không trùng từ và không trùng nghĩa để tránh chấm oan. */
export function pickUniqueWordEntries(bank: WordEntry[], count: number): WordEntry[] {
	const pool = bank.filter((entry) => entry.word.trim() && entry.translation.trim());
	const seenWords = new Set<string>();
	const seenTranslations = new Set<string>();
	const picks: WordEntry[] = [];
	for (const entry of shuffle(pool)) {
		const wordKey = entry.word.toLowerCase();
		const translationKey = entry.translation.toLowerCase();
		if (seenWords.has(wordKey) || seenTranslations.has(translationKey)) {
			continue;
		}
		seenWords.add(wordKey);
		seenTranslations.add(translationKey);
		picks.push(entry);
		if (picks.length === count) {
			break;
		}
	}
	return picks;
}

/** Tạo câu hỏi trắc nghiệm: 1 nghĩa đúng + 3 nghĩa nhiễu khác nhau. */
export function buildQuizQuestion(
	bank: WordEntry[],
	random: () => number = Math.random,
): QuizQuestion | null {
	if (bank.length < 4) {
		return null;
	}
	const source = bank[Math.floor(random() * bank.length)];
	if (!source?.translation) {
		return null;
	}
	const options = new Set<string>([source.translation]);
	let guard = 0;
	while (options.size < 4 && guard < 200) {
		guard += 1;
		const candidate = bank[Math.floor(random() * bank.length)];
		if (candidate?.translation) {
			options.add(candidate.translation);
		}
	}
	if (options.size < 4) {
		return null;
	}
	return {
		word: source.word,
		ipa: source.ipa,
		correctTranslation: source.translation,
		options: shuffle([...options], random),
	};
}
