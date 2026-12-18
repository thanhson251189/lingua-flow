import type { PlacementLevel, PlacementResult, PlacementSkill } from "./placement";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

export interface PlacementRecord {
	level: PlacementLevel;
	score: number;
	skillProfile: Record<PlacementSkill, number>;
	completedAt: string;
	bankVersion: string;
}

const LEVELS = new Set<PlacementLevel>(["A1", "A2", "B1", "B2"]);

export function loadPlacementRecord(): PlacementRecord | null {
	const parsed = readJson<unknown>(STORAGE_KEYS.placement, null);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	const record = parsed as Record<string, unknown>;
	const level = record.level;
	const profile = record.skillProfile;
	if (typeof level !== "string" || !LEVELS.has(level as PlacementLevel)) return null;
	if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;
	const skills = profile as Record<string, unknown>;
	const pick = (key: PlacementSkill): number => {
		const value = Number(skills[key]);
		return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
	};
	return {
		level: level as PlacementLevel,
		score: Number.isFinite(Number(record.score))
			? Math.max(0, Math.min(1, Number(record.score)))
			: 0,
		skillProfile: {
			vocabulary: pick("vocabulary"),
			grammar: pick("grammar"),
			reading: pick("reading"),
		},
		completedAt:
			typeof record.completedAt === "string" && Number.isFinite(Date.parse(record.completedAt))
				? record.completedAt
				: new Date(0).toISOString(),
		bankVersion: typeof record.bankVersion === "string" ? record.bankVersion : "",
	};
}

export function savePlacementRecord(
	result: PlacementResult,
	now: Date = new Date(),
): PlacementRecord {
	const record: PlacementRecord = {
		level: result.level,
		score: result.score,
		skillProfile: result.skillProfile,
		completedAt: now.toISOString(),
		bankVersion: result.bankVersion,
	};
	writeJson(STORAGE_KEYS.placement, record);
	return record;
}
