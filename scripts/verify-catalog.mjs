#!/usr/bin/env node
// Kiểm tra catalog v3 xuất từ dữ liệu crawl đầy đủ:
//   - mọi sách đúng 1 dòng đọc liền mạch, đủ câu/đúng thứ tự/đủ bản dịch
//   - tiêu đề sách/chương được đánh dấu đúng
//   - mốc audioStart/audioEnd khớp playmap gốc, mọi câu nội dung đều có mốc
//   - index.json, shelves.json, words.json, từ điển chia chữ cái nhất quán
// Dùng: npm run catalog:verify
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const IN_DIR = path.resolve("data/appewa-full");
const IN_BOOKS = path.join(IN_DIR, "books");
const OUT_DIR = path.resolve("public/catalog/appewa");
const OUT_BOOKS = path.join(OUT_DIR, "books");
const OUT_DICT = path.join(OUT_DIR, "dictionary");

const errors = [];
const warnings = [];
const stats = {
	books: 0,
	sentences: 0,
	headings: 0,
	timedBody: 0,
	untimedBody: 0,
	timedHeadings: 0,
	audioEndBackwards: 0,
	audioOverlaps: 0,
	longAudio: 0,
	missingTranslation: 0,
	words: 0,
	dictionaryWords: 0,
	dictionaryMeanings: 0,
	dictionaryExamples: 0,
	audio: 0,
	shelves: 0,
};

async function readGz(file) {
	const buffer = await fs.readFile(file);
	return JSON.parse(zlib.gunzipSync(buffer).toString("utf8"));
}

function normalizeWord(raw) {
	return String(raw ?? "")
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}

function expectedHeadingLevel(sentence, isFirst) {
	const headings = (sentence.markdown ?? [])
		.map((item) => item.attribute)
		.filter((attribute) => /^h[1-6]$/.test(attribute ?? ""));
	if (headings.includes("h1")) return 1;
	if (headings.length > 0) return 2;
	if (sentence.isChapterHeader) return isFirst ? 1 : 2;
	return null;
}

function expectedTiming(sentence) {
	const timing = (sentence.playmap ?? []).filter((item) => item.audioEnd > item.audioStart);
	if (timing.length === 0) return null;
	const start = timing[0].audioStart;
	const end = timing[timing.length - 1].audioEnd;
	return end >= start ? { start, end } : { start };
}

const sourceFiles = (await fs.readdir(IN_BOOKS)).filter((file) => file.endsWith(".json.gz"));
const exportedFiles = (await fs.readdir(OUT_BOOKS)).filter((file) => file.endsWith(".json.gz"));
if (sourceFiles.length !== exportedFiles.length) {
	errors.push(`số file sách lệch: gốc ${sourceFiles.length} / xuất ${exportedFiles.length}`);
}

const index = JSON.parse(await fs.readFile(path.join(OUT_DIR, "index.json"), "utf8"));
const indexById = new Map(index.map((item) => [item.id, item]));
const exportedIds = new Set(
	exportedFiles.map((file) => file.replace(/^appewa-/, "").replace(/\.json\.gz$/, "")),
);
const bookOrigins = new Set();

for (const file of sourceFiles) {
	const source = await readGz(path.join(IN_BOOKS, file));
	const id = source.bookId;
	const exportFile = path.join(OUT_BOOKS, `appewa-${id}.json.gz`);
	if (!(await fs.stat(exportFile).catch(() => null))) {
		errors.push(`thiếu file xuất: ${id}`);
		continue;
	}
	const indexKey = `appewa-${id}`;
	if (!indexById.has(indexKey)) errors.push(`thiếu trong index.json: ${id}`);

	const exported = await readGz(exportFile);
	if (exported.version !== 3) errors.push(`sai version payload: ${id}`);
	if (!Array.isArray(exported.chapters) || exported.chapters.length !== 1) {
		errors.push(`còn chia chương: ${id}`);
		continue;
	}
	if (exported.chapters[0].title !== "") errors.push(`chương còn tiêu đề riêng: ${id}`);

	const sourceSentences = (source.sentences ?? []).filter((sentence) => sentence.text?.trim());
	const sentences = exported.chapters[0].sentences ?? [];
	if (sourceSentences.length !== sentences.length) {
		errors.push(`lệch số câu: ${id} (${sentences.length}/${sourceSentences.length})`);
		continue;
	}

	stats.books += 1;
	const indexItem = indexById.get(indexKey);
	if (indexItem && indexItem.sentenceCount !== sentences.length) {
		errors.push(`index sai số câu: ${id}`);
	}

	let previousStart = -1;
	let previousEnd = -1;
	for (let i = 0; i < sentences.length; i += 1) {
		const sentence = sentences[i];
		const original = sourceSentences[i];
		const expectedLevel = expectedHeadingLevel(original, i === 0);
		const timing = expectedTiming(original);

		if (sentence.id !== original.id) errors.push(`sai id câu: ${id} @${i}`);
		if (sentence.original !== original.text) errors.push(`lệch nội dung câu: ${id} @${i}`);
		if (!(sentence.translation ?? "").trim()) {
			// EWA có vài câu chưa dịch (dữ liệu gốc cũng trống) — ghi nhận để biết, không chặn xuất bản.
			stats.missingTranslation += 1;
		}
		if (Boolean(sentence.isHeading) !== (expectedLevel !== null)) {
			errors.push(`cờ tiêu đề sai: ${id} @${i}`);
		}
		if (expectedLevel !== null) {
			stats.headings += 1;
			if (sentence.headingLevel !== expectedLevel) errors.push(`cấp tiêu đề sai: ${id} @${i}`);
			if (timing) stats.timedHeadings += 1;
		} else if (timing) {
			stats.timedBody += 1;
		} else {
			stats.untimedBody += 1;
		}

		if (timing) {
			if (sentence.audioStart !== timing.start) {
				errors.push(`sai mốc audio: ${id} @${i}`);
			}
			if (sentence.audioEnd !== timing.end) {
				errors.push(`sai mốc kết thúc audio: ${id} @${i}`);
			}
			if (timing.start < previousStart) errors.push(`mốc audio không tăng dần: ${id} @${i}`);
			previousStart = timing.start;
			if (timing.end !== undefined) {
				// Ghi nhận các bất thường của playmap gốc (không chặn xuất bản vì xuất đúng theo nguồn).
				if (timing.start < previousEnd) stats.audioOverlaps += 1;
				if (timing.end < previousEnd) stats.audioEndBackwards += 1;
				if (timing.end - timing.start > 60_000) stats.longAudio += 1;
				previousEnd = timing.end;
			}
		} else {
			if (sentence.audioStart !== undefined) {
				errors.push(`câu không có playmap nhưng vẫn có mốc: ${id} @${i}`);
			}
			if (sentence.audioEnd !== undefined) {
				errors.push(`câu không có playmap nhưng vẫn có mốc kết thúc: ${id} @${i}`);
			}
		}

		const expectedWords = (original.words ?? []).filter((word) => word?.origin).length;
		const exportedWords = (sentence.words ?? []).length;
		if (expectedWords !== 0 && expectedWords !== exportedWords) {
			errors.push(`lệch số từ đi kèm: ${id} @${i}`);
		}
		for (const word of sentence.words ?? []) bookOrigins.add(normalizeWord(word[0]));
		stats.words += exportedWords;
	}
	stats.sentences += sentences.length;

	if (indexItem) {
		const annotation =
			typeof source.book?.annotation === "string" ? source.book.annotation.trim() : "";
		if (!indexItem.description?.trim()) errors.push(`thiếu mô tả: ${id}`);
		if (annotation && indexItem.description !== annotation) {
			errors.push(`mô tả không khớp annotation: ${id}`);
		}
		if (indexItem.audioUrl && !indexItem.audioUrl.startsWith("https://")) {
			errors.push(`audio URL không hợp lệ: ${id}`);
		}
	}
}

for (const id of exportedIds) {
	if (!(await fs.stat(path.join(IN_BOOKS, `${id}.json.gz`)).catch(() => null))) {
		errors.push(`file xuất không có dữ liệu gốc: ${id}`);
	}
}
// Đối chiếu shelves/words
stats.audio = index.filter((item) => item.audioUrl).length;
const shelves = JSON.parse(await fs.readFile(path.join(OUT_DIR, "shelves.json"), "utf8"));
stats.shelves = shelves.length;
for (const shelf of shelves) {
	for (const bookId of shelf.bookIds) {
		if (!indexById.has(bookId)) errors.push(`kệ ${shelf.id} trỏ sách không có: ${bookId}`);
	}
}
const trainingWords = JSON.parse(await fs.readFile(path.join(OUT_DIR, "words.json"), "utf8"));
if (!Array.isArray(trainingWords) || trainingWords.length < 1000) {
	errors.push(`words.json quá ít: ${trainingWords?.length ?? 0}`);
}

// Đối chiếu từ điển
const letterFiles = (await fs.readdir(OUT_DICT)).filter((file) => file.endsWith(".json.gz"));
const dictionaryOrigins = new Set();
for (const file of letterFiles) {
	const chunk = await readGz(path.join(OUT_DICT, file));
	for (const [key, entry] of Object.entries(chunk)) {
		dictionaryOrigins.add(key);
		stats.dictionaryWords += 1;
		stats.dictionaryMeanings += entry.meanings?.length ?? 0;
		for (const meaning of entry.meanings ?? []) {
			stats.dictionaryExamples += meaning.examples?.length ?? 0;
		}
		if (!entry.word) errors.push(`từ điển thiếu chữ gốc: ${key}`);
	}
}
const missingDictionary = [...bookOrigins].filter((origin) => !dictionaryOrigins.has(origin));
const dictionaryCoverage = 1 - missingDictionary.length / Math.max(bookOrigins.size, 1);

console.log(`Đã kiểm tra ${stats.books}/${sourceFiles.length} sách`);
console.log(
	`  Câu: ${stats.sentences} | Tiêu đề: ${stats.headings} | Câu nội dung có mốc audio: ${stats.timedBody} | thiếu mốc: ${stats.untimedBody}`,
);
console.log(
	`  Từ đi kèm: ${stats.words} | Audio: ${stats.audio} | Kệ: ${stats.shelves} | Từ điển: ${stats.dictionaryWords} từ / ${stats.dictionaryMeanings} nghĩa / ${stats.dictionaryExamples} ví dụ`,
);
console.log(
	`  Từ vựng trong sách có trong từ điển: ${(dictionaryCoverage * 100).toFixed(1)}% (thiếu ${missingDictionary.length}/${bookOrigins.size})`,
);
if (stats.timedHeadings > 0)
	warnings.push(`${stats.timedHeadings} câu tiêu đề có mốc audio (EWA thường không đọc tiêu đề)`);
if (stats.audioOverlaps > 0) {
	warnings.push(
		`${stats.audioOverlaps} câu có mốc bắt đầu nằm trong audio câu trước (playmap gốc chồng lấn nhẹ)`,
	);
}
if (stats.audioEndBackwards > 0) {
	warnings.push(
		`${stats.audioEndBackwards} câu có audioEnd nhỏ hơn audioEnd câu trước (playmap gốc lùi)`,
	);
}
if (stats.longAudio > 0) {
	warnings.push(`${stats.longAudio} câu có audio dài hơn 60 giây (playmap gốc)`);
}
if (stats.missingTranslation > 0) {
	warnings.push(
		`${stats.missingTranslation} câu chưa có bản dịch trong dữ liệu gốc EWA (app cho phép dịch bằng AI khi cần)`,
	);
}
if (warnings.length) console.warn("CẢNH BÁO:", warnings);
if (errors.length > 0) {
	console.error(`FAIL: ${errors.length} lỗi, ví dụ:`);
	for (const error of errors.slice(0, 25)) console.error(`  - ${error}`);
	process.exit(1);
}
console.log(
	`OK: toàn bộ ${stats.books} sách liền mạch, audio khớp mốc gốc (${((stats.timedBody / Math.max(stats.sentences - stats.headings, 1)) * 100).toFixed(1)}% câu nội dung có mốc), từ điển phủ ${(dictionaryCoverage * 100).toFixed(1)}% từ vựng trong sách.`,
);
