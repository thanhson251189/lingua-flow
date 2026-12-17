import { useEffect, useState } from "react";
import type { CefrLevel } from "../types/models";
import { fetchCatalogFile } from "./catalogSource";
import { readMaybeGzipText } from "./http";

export interface BookCoverageStats {
	"2k": number;
	"3k": number;
	"5k": number;
	"10k": number;
}

export interface BookStatsEntry {
	tokens: number;
	types: number;
	sentences: number;
	avgSentenceLength: number;
	syllablesPerWord: number;
	fleschKincaid: number;
	fleschReadingEase: number;
	coverage: BookCoverageStats;
}

export interface BookStatsData {
	entries: Record<string, BookStatsEntry>;
}

type CoverageKey = keyof BookCoverageStats;

/** Mốc "từ đã biết" giả định theo cấp: A1 top 3k, A2/B1 top 5k, B2/C1 top 10k. */
export function baselineKeyForLevel(level: CefrLevel): CoverageKey {
	if (level === "A1") return "3k";
	if (level === "A2" || level === "B1") return "5k";
	return "10k";
}

export function baselineRankForLevel(level: CefrLevel): number {
	if (level === "A1") return 3000;
	if (level === "A2" || level === "B1") return 5000;
	return 10000;
}

export function coverageForLevel(entry: BookStatsEntry, level: CefrLevel): number | null {
	const value = entry.coverage[baselineKeyForLevel(level)];
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export type StudyBand = "Dễ" | "Vừa sức" | "Khó";

/** Dải i+1: 95–98% từ thuộc top tần suất của cấp; ≥95 Dễ, ≥85 Vừa sức, còn lại Khó. */
export function studyBand(coverage: number): StudyBand {
	if (coverage > 98) return "Dễ";
	if (coverage >= 95) return "Vừa sức";
	return "Khó";
}

export function isComfortableBook(entry: BookStatsEntry, level: CefrLevel): boolean {
	const coverage = coverageForLevel(entry, level);
	return coverage !== null && coverage >= 95 && coverage <= 98;
}

export function i1Distance(entry: BookStatsEntry, level: CefrLevel): number {
	const coverage = coverageForLevel(entry, level);
	return coverage === null ? Number.POSITIVE_INFINITY : Math.abs(coverage - 96.5);
}

/** Ước lượng số từ mới / 1000 token dựa trên coverage top-N. */
export function estimatedNewWordsPer1000(entry: BookStatsEntry, level: CefrLevel): number | null {
	const coverage = coverageForLevel(entry, level);
	if (coverage === null) return null;
	return Math.max(0, Math.round((100 - coverage) * 10));
}

let statsPromise: Promise<BookStatsData | null> | null = null;

export function resetBookStatsCacheForTests(): void {
	statsPromise = null;
}

async function fetchBookStats(): Promise<BookStatsData | null> {
	try {
		const file = await fetchCatalogFile("book-stats.json.gz", { timeoutMs: 8000 });
		if (!file) return null;
		const parsed = JSON.parse(await readMaybeGzipText(file.response)) as {
			books?: unknown;
		};
		if (!parsed.books || typeof parsed.books !== "object" || Array.isArray(parsed.books)) {
			return null;
		}
		return { entries: parsed.books as Record<string, BookStatsEntry> };
	} catch (error) {
		console.warn("Không tải được book-stats:", error);
		return null;
	}
}

export function loadBookStats(): Promise<BookStatsData | null> {
	if (!statsPromise) {
		statsPromise = fetchBookStats();
	}
	return statsPromise;
}

export function useBookStats(): BookStatsData | null {
	const [data, setData] = useState<BookStatsData | null>(null);
	useEffect(() => {
		let cancelled = false;
		void loadBookStats().then((loaded) => {
			if (!cancelled) setData(loaded);
		});
		return () => {
			cancelled = true;
		};
	}, []);
	return data;
}
