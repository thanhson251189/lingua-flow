/** Cột TSV mà Anki sẽ đọc; cột 1 là mặt trước, cột 6 là Tags. */
export const ANKI_COLUMNS = [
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

/** Một ô TSV an toàn: bỏ tab/xuống dòng (Anki coi là phân cột/dòng), gộp khoảng trắng. */
export function escapeAnkiField(value: unknown): string {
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
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `linguaflow-anki-${year}-${month}-${day}.tsv`;
}
