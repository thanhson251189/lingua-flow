#!/usr/bin/env node
// Kiểm tra NHANH catalog đã commit trong public/ (không cần data crawl, chạy được ở CI):
// index ↔ file sách ↔ từ điển ↔ kệ sách ↔ words.json nhất quán; mọi câu nội dung có mốc audio.
// Dùng: npm run catalog:verify:public
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve("public/catalog/appewa");
const BOOKS_DIR = path.join(OUT_DIR, "books");
const DICT_DIR = path.join(OUT_DIR, "dictionary");

const errors = [];
const warnings = [];
const stats = { books: 0, sentences: 0, headings: 0, timedBody: 0, untimedBody: 0, words: 0 };
const readGz = async (file) =>
	JSON.parse(zlib.gunzipSync(await fs.readFile(file)).toString("utf8"));

if (await fs.stat(path.join(OUT_DIR, "audio.json")).catch(() => null)) {
	errors.push("audio.json cũ vẫn còn trong catalog (audioUrl đã nằm trong index.json)");
}

const index = JSON.parse(await fs.readFile(path.join(OUT_DIR, "index.json"), "utf8"));
if (!Array.isArray(index) || index.length === 0) {
	errors.push("index.json rỗng hoặc sai định dạng");
	process.exit(1);
}
const indexById = new Map();
for (const item of index) {
	if (!item?.id || indexById.has(item.id)) {
		errors.push(`id sách trùng/thiếu: ${item?.id}`);
		continue;
	}
	indexById.set(item.id, item);
	if (!item.title?.trim()) errors.push(`sách thiếu tiêu đề: ${item.id}`);
	if (!item.audioUrl) errors.push(`sách thiếu audioUrl: ${item.id}`);
	if (Number.isNaN(new Date(item.createdAt).getTime())) {
		errors.push(`createdAt không hợp lệ: ${item.id}`);
	}
}

const bookFiles = (await fs.readdir(BOOKS_DIR)).filter((file) => file.endsWith(".json.gz"));
const exportedIds = new Set(bookFiles.map((file) => file.replace(/\.json\.gz$/, "")));
if (exportedIds.size !== index.length) {
	errors.push(`số file sách (${exportedIds.size}) khác index (${index.length})`);
}
for (const id of indexById.keys()) {
	if (!exportedIds.has(id)) errors.push(`thiếu file nội dung: ${id}`);
}
for (const id of exportedIds) {
	if (!indexById.has(id)) errors.push(`file nội dung thừa: ${id}`);
	stats.books += 1;
	const payload = await readGz(path.join(BOOKS_DIR, `${id}.json.gz`));
	if (payload.version !== 3) errors.push(`sai version payload: ${id}`);
	const chapters = Array.isArray(payload.chapters) ? payload.chapters : [];
	if (chapters.length !== 1) {
		errors.push(`không đúng 1 chương: ${id}`);
		continue;
	}
	if (chapters[0].title !== "") errors.push(`chương còn tiêu đề: ${id}`);
	const sentences = chapters[0].sentences ?? [];
	if (sentences.length === 0) errors.push(`sách không có câu: ${id}`);
	if (indexById.get(id)?.sentenceCount !== sentences.length) {
		errors.push(`index sai sentenceCount: ${id}`);
	}
	let previousStart = -1;
	for (const sentence of sentences) {
		stats.sentences += 1;
		if (!sentence.original?.trim()) errors.push(`câu rỗng: ${id}`);
		if (sentence.isHeading) {
			stats.headings += 1;
		} else if (Number.isFinite(sentence.audioStart) && sentence.audioStart >= 0) {
			stats.timedBody += 1;
			if (sentence.audioStart < previousStart) errors.push(`mốc audio không tăng dần: ${id}`);
			previousStart = sentence.audioStart;
		} else {
			stats.untimedBody += 1;
		}
		for (const word of sentence.words ?? []) {
			if (Array.isArray(word)) stats.words += 1;
			else errors.push(`words sai định dạng: ${id}`);
		}
	}
}
if (stats.untimedBody > 0) errors.push(`${stats.untimedBody} câu nội dung thiếu mốc audio`);

// Từ điển
const dictMeta = JSON.parse(await fs.readFile(path.join(DICT_DIR, "meta.json"), "utf8"));
const dictFiles = (await fs.readdir(DICT_DIR)).filter((file) => file.endsWith(".json.gz"));
if (dictFiles.length !== dictMeta.chunks?.length) {
	errors.push("số file từ điển khác meta.json");
}
let dictionaryWords = 0;
for (const file of dictFiles) {
	const chunk = await readGz(path.join(DICT_DIR, file));
	for (const [key, entry] of Object.entries(chunk)) {
		dictionaryWords += 1;
		if (!entry?.word) errors.push(`từ điển thiếu chữ gốc: ${file}/${key}`);
		if (!Array.isArray(entry.meanings) || entry.meanings.length === 0) {
			errors.push(`từ điển thiếu nghĩa: ${file}/${key}`);
		}
	}
}
if (dictionaryWords !== dictMeta.words) {
	errors.push(`số từ điển (${dictionaryWords}) khác meta (${dictMeta.words})`);
}

// Kệ sách + bộ từ luyện
const shelves = JSON.parse(await fs.readFile(path.join(OUT_DIR, "shelves.json"), "utf8"));
for (const shelf of shelves) {
	for (const bookId of shelf.bookIds ?? []) {
		if (!indexById.has(bookId)) errors.push(`kệ ${shelf.id} trỏ sách không tồn tại: ${bookId}`);
	}
}
const trainingWords = JSON.parse(await fs.readFile(path.join(OUT_DIR, "words.json"), "utf8"));
if (!Array.isArray(trainingWords) || trainingWords.length < 1000) {
	errors.push(`words.json quá ít: ${trainingWords?.length ?? 0}`);
}

// Tên lệnh npm trong tài liệu/comment không được trỏ tới script đã xoá.
const packageJson = JSON.parse(await fs.readFile("package.json", "utf8"));
for (const name of ["catalog:crawl", "catalog:export", "catalog:verify"]) {
	if (!packageJson.scripts?.[name]) errors.push(`thiếu npm script ${name}`);
}

console.log(`Đã kiểm tra ${stats.books} sách trong public/catalog/appewa`);
console.log(
	`  Câu: ${stats.sentences} | Tiêu đề: ${stats.headings} | Câu nội dung có mốc audio: ${stats.timedBody} | Từ đi kèm: ${stats.words}`,
);
console.log(
	`  Từ điển: ${dictionaryWords} từ / ${dictFiles.length} gói | Kệ sách: ${shelves.length} | Bộ từ luyện: ${trainingWords.length}`,
);
if (warnings.length) console.warn("CẢNH BÁO:", warnings);
if (errors.length > 0) {
	console.error(`FAIL: ${errors.length} lỗi, ví dụ:`);
	for (const error of errors.slice(0, 25)) console.error(`  - ${error}`);
	process.exit(1);
}
console.log("OK: catalog public nhất quán, đủ dữ liệu để phát hành.");
