/** Bộ từ điển theo cấp CEFR (gom từ exercise `word` của khóa học EWA khi export). */

import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

export interface WordPackEntry {
	word: string;
	ipa: string;
	translation: string;
	audio: string | null;
}

export interface WordPack {
	cefr: string;
	label: string;
	words: WordPackEntry[];
}

let cache: WordPack[] | null = null;

export async function loadWordPacks(): Promise<WordPack[]> {
	if (cache) {
		return cache;
	}
	const file = await fetchCatalogFile("learning/word-packs.json.gz");
	if (!file) {
		return [];
	}
	try {
		const data = JSON.parse(await readMaybeGzipText(file.response)) as { packs?: WordPack[] };
		cache = Array.isArray(data.packs) ? data.packs : [];
		return cache;
	} catch (error) {
		console.warn("Không đọc được bộ từ điển:", error);
		return [];
	}
}
