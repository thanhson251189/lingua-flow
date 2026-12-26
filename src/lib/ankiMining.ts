import { formatDayKey } from "./dayKey";
import { readJson, STORAGE_KEYS, writeJson } from "./storage";

/** Cột TSV mà Anki sẽ đọc; cột 1 là mặt trước, cột 6 là Tags. */
const ANKI_COLUMNS = [
	"Word",
	"IPA",
	"Part of speech",
	"Meaning",
	"Context sentence",
	"Tags",
] as const;

export interface AnkiExportItem {
	word: string;
	ipa?: string;
	partOfSpeech?: string;
	meaning: string;
	sentence?: string;
	tags?: string;
}

export interface MinedRecord {
	minedAt: string;
}

export type MinedMap = Record<string, MinedRecord>;

/** Một ô TSV an toàn: bỏ tab/xuống dòng (Anki coi là phân cột/dòng), gộp khoảng trắng. */
function escapeAnkiField(value: unknown): string {
	return String(value ?? "")
		.replace(/[\t\r\n]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Sinh nội dung TSV cho Anki (UTF-8):
 * - directive chuẩn: separator, html:false, columns, tags column:6
 * - 6 cột: Word, IPA, Part of speech, Meaning, Context sentence, Tags
 * - sửa tab/xuống dòng để không làm lệch cột; không gọi mạng, không cần server.
 */
export function buildAnkiTsv(items: readonly AnkiExportItem[]): string {
	const header = [
		"#separator:Tab",
		"#html:false",
		`#columns:${ANKI_COLUMNS.join("\t")}`,
		"#tags column:6",
	].join("\n");
	const rows = items.map((item) =>
		[
			escapeAnkiField(item.word),
			escapeAnkiField(item.ipa),
			escapeAnkiField(item.partOfSpeech),
			escapeAnkiField(item.meaning),
			escapeAnkiField(item.sentence),
			escapeAnkiField(item.tags),
		].join("\t"),
	);
	return `${[header, ...rows].join("\n")}\n`;
}

/** Cột 1 rỗng hoặc nghĩa rỗng không nên đưa sang Anki. */
export function isValidAnkiItem(item: AnkiExportItem): boolean {
	return Boolean(escapeAnkiField(item.word) && escapeAnkiField(item.meaning));
}

export function ankiFilename(date: Date = new Date()): string {
	return `linguaflow-anki-${formatDayKey(date)}.tsv`;
}

function validIso(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return Number.isNaN(new Date(value).getTime()) ? null : value;
}

/** Bản đồ từ đã xuất Anki; bỏ mục hỏng để không làm hỏng cả dialog. */
function normalizeMinedMap(raw: unknown): MinedMap {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const map: MinedMap = {};
	for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
		if (!key.trim() || !value || typeof value !== "object" || Array.isArray(value)) continue;
		const minedAt = validIso((value as { minedAt?: unknown }).minedAt);
		if (minedAt) map[key] = { minedAt };
	}
	return map;
}

export function loadMinedMap(): MinedMap {
	return normalizeMinedMap(readJson<unknown>(STORAGE_KEYS.mined, {}));
}

export function saveMinedMap(map: MinedMap): void {
	writeJson(STORAGE_KEYS.mined, map);
}

/** Đánh dấu các từ vừa xuất Anki (khoá normalizedWord); trả map mới. */
export function markWordsMined(
	map: MinedMap,
	keys: readonly string[],
	nowIso: string = new Date().toISOString(),
): MinedMap {
	if (keys.length === 0) return map;
	const next = { ...map };
	for (const key of keys) {
		if (key) next[key] = { minedAt: nowIso };
	}
	return next;
}
