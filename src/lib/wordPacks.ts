/** Bộ từ điển theo cấp CEFR (gom từ exercise `word` của khóa học EWA khi export). */

import { createCachedLoader, fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

interface WordPackEntry {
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

const loadWordPacksNullable = createCachedLoader<WordPack[] | null>(async () => {
	const file = await fetchCatalogFile("learning/word-packs.json.gz");
	if (!file) {
		return null;
	}
	try {
		const data = JSON.parse(await readMaybeGzipText(file.response)) as { packs?: WordPack[] };
		return Array.isArray(data.packs) ? data.packs : null;
	} catch (error) {
		console.warn("Không đọc được bộ từ điển:", error);
		return null;
	}
});

export async function loadWordPacks(): Promise<WordPack[]> {
	return (await loadWordPacksNullable()) ?? [];
}
