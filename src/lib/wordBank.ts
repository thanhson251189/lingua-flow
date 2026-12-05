/** Bộ từ vựng EWA (3000 từ phổ biến, kèm nghĩa/IPA/từ loại) dùng cho ôn tập và trắc nghiệm. */

import { fetchWithTimeout } from "./http";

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
	const url = `${import.meta.env.BASE_URL}catalog/appewa/words.json`;
	try {
		const response = await fetchWithTimeout(url);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}`);
		}
		const rows = (await response.json()) as Array<[string, string, string, string]>;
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
