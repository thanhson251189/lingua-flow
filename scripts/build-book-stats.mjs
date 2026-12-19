/**
 * Sinh book-stats.json.gz cho toàn bộ catalog EWA:
 * - tokens, types, câu, độ khó đọc ước tính (FK/FRE/ASL, âm tiết heuristic)
 * - độ phủ từ theo tần suất (top 2k/3k/5k/10k wordfreq, dùng lemma hint của EWA)
 *
 * Chạy: node scripts/build-book-stats.mjs  (sau scripts/build-word-frequency.py)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = path.join(ROOT, "public", "catalog", "appewa");
const FREQ = path.join(CATALOG, "frequency", "en-top50k.json.gz");
const OUT = path.join(CATALOG, "book-stats.json.gz");
const TOPS = [2000, 3000, 5000, 10000];
const COVERAGE_KEY = { 2000: "2k", 3000: "3k", 5000: "5k", 10000: "10k" };
const WORD_RE = /[A-Za-zÀ-ỹ]+(?:['’-][A-Za-zÀ-ỹ]+)*/g;

function readGzJson(file) {
	return JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
}

function normWord(raw) {
	return raw
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}

function countSyllables(word) {
	const w = word.toLowerCase().replace(/[^a-z]/g, "");
	if (w.length <= 3) return 1;
	const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
	const groups = trimmed.match(/[aeiouy]{1,2}/g);
	return groups ? groups.length : 1;
}

function pct(part, total) {
	return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

const freq = readGzJson(FREQ);
if (!Array.isArray(freq.words) || freq.words.length < 10000) {
	throw new Error("frequency asset không hợp lệ — chạy scripts/build-word-frequency.py trước");
}
const topSets = new Map(
	TOPS.map((n) => [n, new Set(freq.words.slice(0, n).map(([word]) => word))]),
);
const index = JSON.parse(readFileSync(path.join(CATALOG, "index.json"), "utf8"));
if (!Array.isArray(index)) throw new Error("index.json không phải mảng");

const books = {};
let processed = 0;
let missing = 0;
const started = Date.now();

for (const item of index) {
	const bookFile = path.join(CATALOG, "books", `${item.id}.json.gz`);
	if (!existsSync(bookFile)) {
		missing += 1;
		continue;
	}
	const book = readGzJson(bookFile);
	let tokens = 0;
	let sentences = 0;
	let syllables = 0;
	const typeSet = new Set();
	const known = new Map(TOPS.map((n) => [n, 0]));

	for (const chapter of book.chapters ?? []) {
		for (const sentence of chapter.sentences ?? []) {
			if (sentence.isHeading) continue;
			const original = typeof sentence.original === "string" ? sentence.original : "";
			if (!original.trim()) continue;
			sentences += 1;
			const hintByStart = new Map();
			for (const raw of sentence.words ?? []) {
				let word = "";
				let start = -1;
				if (Array.isArray(raw)) {
					word = typeof raw[0] === "string" ? raw[0] : "";
					start = Number(raw[4]);
				} else if (raw && typeof raw === "object") {
					word = typeof raw.word === "string" ? raw.word : "";
					start = Number(raw.textStart);
				}
				const lemma = normWord(word);
				if (lemma && !/\s/.test(lemma) && Number.isInteger(start)) hintByStart.set(start, lemma);
			}
			for (const match of original.matchAll(WORD_RE)) {
				const rawWord = match[0];
				if (!rawWord) continue;
				const surface = normWord(rawWord);
				if (!surface) continue;
				const key = hintByStart.get(match.index ?? 0) ?? surface;
				tokens += 1;
				typeSet.add(key);
				syllables += countSyllables(rawWord);
				for (const n of TOPS) {
					if (topSets.get(n).has(key)) known.set(n, (known.get(n) ?? 0) + 1);
				}
			}
		}
	}

	const wordsPerSentence = sentences > 0 ? tokens / sentences : 0;
	const syllablesPerWord = tokens > 0 ? syllables / tokens : 0;
	const fleschKincaid = tokens > 0 ? 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59 : 0;
	const fleschReadingEase =
		tokens > 0 ? 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord : 0;
	const coverage = {};
	for (const n of TOPS) coverage[COVERAGE_KEY[n]] = pct(known.get(n), tokens);
	books[item.id] = {
		tokens,
		types: typeSet.size,
		sentences,
		avgSentenceLength: Math.round(wordsPerSentence * 10) / 10,
		syllablesPerWord: Math.round(syllablesPerWord * 100) / 100,
		fleschKincaid: Math.round(fleschKincaid * 10) / 10,
		fleschReadingEase: Math.round(fleschReadingEase * 10) / 10,
		coverage,
	};
	processed += 1;
	if (processed % 250 === 0) console.log(`  ${processed}/${index.length} sách...`);
}

const payload = {
	version: 1,
	generatedAt: new Date().toISOString().slice(0, 10),
	source: "EWA catalog + wordfreq top-N",
	coverageMethod: "lemma hint EWA (Sentence.words.textStart) / surface fallback; tỉ lệ token",
	books,
};
const gz = gzipSync(Buffer.from(JSON.stringify(payload), "utf8"), { level: 9 });
writeFileSync(OUT, gz);
console.log(
	`Wrote ${path.relative(ROOT, OUT)}: ${processed} sách, thiếu ${missing} file, ${gz.length} bytes gz, ${Date.now() - started}ms`,
);
