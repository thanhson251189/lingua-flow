import { useEffect, useState } from "react";
import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";
import { lemmatizeCandidates } from "./lemma";
import { normalizeWord } from "./text";

export interface WordFrequencyEntry {
	word: string;
	/** Điểm Zipf 0–8 (wordfreq); càng cao càng phổ biến. */
	zipf: number;
	rank: number;
}

export interface WordFrequencyData {
	entries: WordFrequencyEntry[];
	byWord: Map<string, WordFrequencyEntry>;
}

let frequencyPromise: Promise<WordFrequencyData | null> | null = null;

/** Chỉ dùng trong test để nạp lại asset. */
export function resetWordFrequencyCacheForTests(): void {
	frequencyPromise = null;
}

async function fetchWordFrequency(): Promise<WordFrequencyData | null> {
	try {
		const file = await fetchCatalogFile("frequency/en-top50k.json.gz", { timeoutMs: 8000 });
		if (!file) return null;
		const parsed = JSON.parse(await readMaybeGzipText(file.response)) as { words?: unknown };
		if (!Array.isArray(parsed.words)) return null;
		const entries: WordFrequencyEntry[] = [];
		const byWord = new Map<string, WordFrequencyEntry>();
		parsed.words.forEach((item, index) => {
			if (!Array.isArray(item)) return;
			const word = typeof item[0] === "string" ? normalizeWord(item[0]) : "";
			const zipf = Number(item[1]);
			if (!word || !Number.isFinite(zipf)) return;
			const entry: WordFrequencyEntry = { word, zipf, rank: index + 1 };
			if (!byWord.has(word)) byWord.set(word, entry);
			entries.push(entry);
		});
		return entries.length > 0 ? { entries, byWord } : null;
	} catch (error) {
		console.warn("Không tải được dữ liệu tần suất từ:", error);
		return null;
	}
}

/** Tải asset tần suất một lần (cache promise; lỗi thì trả null để UI ẩn phần tần suất). */
export function loadWordFrequency(): Promise<WordFrequencyData | null> {
	if (!frequencyPromise) {
		frequencyPromise = fetchWordFrequency();
	}
	return frequencyPromise;
}

/** Tra tần suất: exact trước, sau đó tới lemma ứng viên (studies → study). */
export function getWordFrequency(
	data: WordFrequencyData,
	rawWord: string,
): WordFrequencyEntry | null {
	const normalized = normalizeWord(rawWord);
	if (!normalized) return null;
	const direct = data.byWord.get(normalized);
	if (direct) return direct;
	for (const candidate of lemmatizeCandidates(normalized)) {
		const found = data.byWord.get(candidate);
		if (found) return found;
	}
	return null;
}

export type ZipfBand = "Rất phổ biến" | "Phổ biến" | "Trung bình" | "Hiếm";

export function zipfBand(zipf: number): ZipfBand {
	if (zipf >= 6) return "Rất phổ biến";
	if (zipf >= 4.5) return "Phổ biến";
	if (zipf >= 3) return "Trung bình";
	return "Hiếm";
}

/** Sắp từ theo tần suất giảm dần; từ không có dữ liệu xếp cuối, giữ thứ tự gốc. */
export function sortWordsByFrequency<T>(
	items: readonly T[],
	wordOf: (item: T) => string,
	data: WordFrequencyData,
): T[] {
	return items
		.map((item, index) => ({
			item,
			index,
			zipf: getWordFrequency(data, wordOf(item))?.zipf ?? Number.NEGATIVE_INFINITY,
		}))
		.sort((a, b) => {
			if (a.zipf !== b.zipf) return b.zipf - a.zipf;
			return a.index - b.index;
		})
		.map((entry) => entry.item);
}

/** Hook dùng chung: trả null khi chưa tải xong hoặc asset lỗi. */
export function useWordFrequency(): WordFrequencyData | null {
	const [data, setData] = useState<WordFrequencyData | null>(null);
	useEffect(() => {
		let cancelled = false;
		void loadWordFrequency().then((loaded) => {
			if (!cancelled) setData(loaded);
		});
		return () => {
			cancelled = true;
		};
	}, []);
	return data;
}
