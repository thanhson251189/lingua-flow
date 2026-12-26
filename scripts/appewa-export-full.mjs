#!/usr/bin/env node
// Xuất catalog v3 cho app từ dữ liệu crawl đầy đủ (data/appewa-full):
//   - index.json: metadata cần cho app (bookSetId, infographic, bìa lớn, audioUrl)
//   - books/<id>.json.gz: MỘT dòng đọc liền mạch, mỗi câu có mốc audioStart/audioEnd chính xác
//     (từ playmap của EWA) để highlight/nghe lại khớp tuyệt đối với file MP3
//   - dictionary/<chữ cái>.json.gz: từ điển đầy đủ (nghĩa, định nghĩa, phiên âm, audio,
//     ảnh, ví dụ kèm bản dịch) chia theo chữ cái để app tải lười khi tra từ
//   - shelves.json, words.json, dictionary/<chữ>.json.gz
// Dùng: npm run catalog:export
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const IN_DIR = path.resolve("data/appewa-full");
const IN_BOOKS = path.join(IN_DIR, "books");
const OUT_DIR = path.resolve("public/catalog/appewa");
const OUT_BOOKS = path.join(OUT_DIR, "books");
const OUT_DICT = path.join(OUT_DIR, "dictionary");

const LEVELS = new Set(["A1", "A2", "B1", "B2", "C1"]);
const ACCENTS = ["amber", "emerald", "indigo", "rose"];

const slugify = (id) => `appewa-${id}`;

function localizedText(value) {
	if (typeof value === "string") return value.trim();
	if (value && typeof value === "object" && typeof value.vi === "string") return value.vi.trim();
	return "";
}

function accentFor(id) {
	let hash = 0;
	for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
	return ACCENTS[Math.abs(hash) % ACCENTS.length];
}

/** Chuẩn hoá từ giống hệt app (src/features/reader/tokenizer.ts). */
export function normalizeWord(raw) {
	return String(raw ?? "")
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}

/** Cấp tiêu đề: h1 = tên sách; h2..h4 hoặc câu đánh dấu chương = tên chương. */
function headingLevelOf(sentence, isFirstSentence) {
	const headings = (sentence.markdown ?? [])
		.map((item) => item.attribute)
		.filter((attribute) => /^h[1-6]$/.test(attribute ?? ""));
	if (headings.includes("h1")) return 1;
	if (headings.length > 0) return 2;
	if (sentence.isChapterHeader) return isFirstSentence ? 1 : 2;
	return null;
}

/** Mốc audio của câu từ playmap (mili giây). Bỏ các đoạn 0 giây (tiêu đề không được đọc). */
function audioTimingOf(sentence) {
	const timing = (sentence.playmap ?? []).filter((item) => item.audioEnd > item.audioStart);
	if (timing.length === 0) return null;
	const audioStart = timing[0].audioStart;
	const audioEnd = timing[timing.length - 1].audioEnd;
	return audioEnd >= audioStart ? { audioStart, audioEnd } : { audioStart };
}

function compactWords(words) {
	if (!Array.isArray(words) || words.length === 0) return undefined;
	const output = [];
	for (const word of words) {
		if (!word?.origin) continue;
		output.push([
			word.origin,
			word.pos ?? "",
			word.translation ?? "",
			word.transcription ?? "",
			word.textStart ?? 0,
		]);
	}
	return output.length > 0 ? output : undefined;
}

function buildBookPayload(book) {
	const sentences = [];
	let headings = 0;
	let withTiming = 0;
	let firstSentence = true;
	for (const source of book.sentences ?? []) {
		if (!source.text?.trim()) continue;
		const level = headingLevelOf(source, firstSentence);
		const timing = audioTimingOf(source);
		const sentence = {
			id: source.id ?? `s-${sentences.length}`,
			original: source.text,
			translation: source.translation ?? "",
		};
		const words = compactWords(source.words);
		if (words) sentence.words = words;
		if (level !== null) {
			sentence.isHeading = true;
			sentence.headingLevel = level;
			headings += 1;
		}
		if (timing) {
			sentence.audioStart = timing.audioStart;
			if (timing.audioEnd !== undefined) sentence.audioEnd = timing.audioEnd;
			withTiming += 1;
		}
		sentences.push(sentence);
		firstSentence = false;
	}
	return { sentences, headings, withTiming };
}

function buildIndexItem(payload, previousIndex, catalogItem) {
	const book = payload.book ?? {};
	const readerMeta = payload.readerMeta ?? {};
	const id = payload.bookId;
	const title =
		[book.title?.vi, book.title?.en, book.origin].find(
			(value) => typeof value === "string" && value.trim().length > 0,
		) ?? "Không tên";
	const author =
		[book.authorName, book.author].find(
			(value) => typeof value === "string" && value.trim().length > 0,
		) ?? "EWA Library";
	// API trả annotation dạng chuỗi; giữ tương thích nếu về sau đổi sang object {vi}.
	const annotation = localizedText(book.annotation) || localizedText(catalogItem?.annotation);
	const sentenceCount = payload.sentences.length;
	const description = annotation || `${sentenceCount} câu`;
	const cover = book.image ?? null;
	const audioUrl = readerMeta.audioMP3 ?? book.meta?.audioMP3 ?? book.audioURL ?? null;
	const infographic = book.infographic?.vi ?? null;

	return {
		id: slugify(id),
		title,
		author,
		description,
		level: LEVELS.has(book.cefrLevel) ? book.cefrLevel : "B2",
		sourceLang: "en",
		targetLang: "vi",
		coverAccent: accentFor(id),
		isAppewa: true,
		sentenceCount,
		form: book.subform ?? book.form ?? "book",
		bookSetId: book.bookSetId ?? null,
		coverUrl: cover?.s ?? null,
		coverUrlLarge: cover?.m ?? cover?.l ?? null,
		audioUrl,
		infographic,
		createdAt:
			catalogItem?.createdAt ??
			previousIndex.get(slugify(id))?.createdAt ??
			payload.fetchedAt ??
			new Date().toISOString(),
	};
}

async function writeGzipJson(file, data) {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const json = Buffer.from(JSON.stringify(data), "utf8");
	await fs.writeFile(file, zlib.gzipSync(json, { level: 9 }));
	return json.length;
}

async function readGzipJson(file) {
	return JSON.parse(zlib.gunzipSync(await fs.readFile(file)).toString("utf8"));
}

async function readPreviousIndex() {
	try {
		const items = JSON.parse(await fs.readFile(path.join(OUT_DIR, "index.json"), "utf8"));
		return new Map(items.map((item) => [item.id, item]));
	} catch {
		return new Map();
	}
}

async function exportShelves(index) {
	const library = JSON.parse(await fs.readFile(path.join(IN_DIR, "library.json"), "utf8"));
	const shelves = [];
	const known = new Set(index.map((item) => item.id));
	for (const shelf of library.result?.bookshelves ?? []) {
		const bookIds = (shelf.materials ?? [])
			.map((material) => slugify(material._id))
			.filter((id) => known.has(id));
		if (bookIds.length === 0) continue;
		shelves.push({ id: shelf._id, title: shelf.title?.vi ?? shelf.origin, bookIds });
	}
	shelves.sort((a, b) => b.bookIds.length - a.bookIds.length);
	await fs.writeFile(path.join(OUT_DIR, "shelves.json"), JSON.stringify(shelves), "utf8");
	return shelves;
}

/**
 * Xuất tuyển tập (`compilations.json`) từ library.json.
 * Chỉ giữ sách đã có trong index.json để tránh trỏ ID rỗng.
 */
async function exportCompilations(index) {
	const library = JSON.parse(await fs.readFile(path.join(IN_DIR, "library.json"), "utf8"));
	const known = new Set(index.map((item) => item.id));
	const compilations = [];
	for (const item of library.result?.compilations ?? []) {
		if (!item?._id) continue;
		const bookIds = [
			...new Set((item.materials ?? []).map((m) => slugify(m._id)).filter((id) => known.has(id))),
		];
		if (bookIds.length === 0) continue;
		compilations.push({
			id: item._id,
			title: localizedText(item.title) || item.origin || "Tuyển tập",
			origin: item.origin ?? "",
			image: item.image?.m ?? item.image?.s ?? item.image?.xl ?? null,
			bookIds,
		});
	}
	await fs.writeFile(path.join(OUT_DIR, "compilations.json"), JSON.stringify(compilations), "utf8");
	return compilations;
}

/**
 * Xuất thể loại (`genres.json`) từ catalog-pages.json, mở rộng thêm các bản cấp độ
 * cùng `bookSetId` trong index.json để lọc theo thể loại thấy đủ các bản CEFR.
 */
async function exportGenres(index) {
	const catalogFile = path.join(IN_DIR, "catalog-pages.json");
	let catalog;
	try {
		catalog = JSON.parse(await fs.readFile(catalogFile, "utf8"));
	} catch {
		return [];
	}
	const known = new Set(index.map((item) => item.id));
	const bookById = new Map(index.map((item) => [item.id, item]));
	const siblingsBySet = new Map();
	for (const item of index) {
		if (!item.bookSetId) continue;
		const list = siblingsBySet.get(item.bookSetId) ?? [];
		list.push(item.id);
		siblingsBySet.set(item.bookSetId, list);
	}

	const genreMeta = new Map();
	for (const [subform, items] of Object.entries(catalog.genres ?? {})) {
		for (const genre of items ?? []) {
			if (!genre?._id) continue;
			if (!genreMeta.has(genre._id)) {
				genreMeta.set(genre._id, {
					id: genre._id,
					origin: String(genre.origin ?? "")
						.replace(/[\u200E\u200F]/g, "")
						.trim(),
					label: localizedText(genre.label) || String(genre.origin ?? "").trim(),
					subforms: new Set(),
					bookIds: new Set(),
				});
			}
			genreMeta.get(genre._id).subforms.add(subform);
		}
	}

	for (const item of catalog.items ?? []) {
		const slugId = slugify(item._id);
		const rootBook = bookById.get(slugId);
		const expandedIds = rootBook?.bookSetId
			? (siblingsBySet.get(rootBook.bookSetId) ?? [slugId])
			: known.has(slugId)
				? [slugId]
				: [];
		if (expandedIds.length === 0) continue;

		const itemGenreIds = new Set();
		for (const genre of item.genres ?? []) {
			const id = typeof genre === "string" ? genre : genre?._id;
			if (id) itemGenreIds.add(id);
		}
		for (const id of item.genreIds ?? []) {
			if (id) itemGenreIds.add(id);
		}
		for (const genreId of itemGenreIds) {
			const bucket = genreMeta.get(genreId);
			if (!bucket) continue;
			for (const bookId of expandedIds) bucket.bookIds.add(bookId);
		}
	}

	const genres = [...genreMeta.values()]
		.map((entry) => ({
			id: entry.id,
			origin: entry.origin,
			label: entry.label,
			subforms: [...entry.subforms].sort(),
			bookIds: [...entry.bookIds].sort(),
		}))
		.sort((a, b) => b.bookIds.length - a.bookIds.length || a.label.localeCompare(b.label, "vi"));
	await fs.writeFile(path.join(OUT_DIR, "genres.json"), JSON.stringify(genres), "utf8");
	return genres;
}

/** Gộp các bản ghi từ điển theo từ chuẩn hoá, bỏ trùng nghĩa/ví dụ và giới hạn độ dài. */
function buildDictionaryWords(dictionary) {
	const byWord = new Map();
	for (const entry of dictionary) {
		const key = normalizeWord(entry.word);
		if (!key) continue;
		if (!byWord.has(key)) {
			byWord.set(key, { word: entry.word, ipa: "", audioUrl: null, meanings: [] });
		}
		const target = byWord.get(key);
		if (!target.ipa) {
			target.ipa = entry.meanings?.find((meaning) => meaning.transcription)?.transcription ?? "";
		}
		if (!target.audioUrl) {
			target.audioUrl = entry.meanings?.find((meaning) => meaning.audioUrl)?.audioUrl ?? null;
		}
		for (const meaning of entry.meanings ?? []) {
			const translations = [...new Set((meaning.translations ?? []).filter(Boolean))].slice(0, 3);
			const examples = [];
			const seenExamples = new Set();
			for (const example of meaning.examples ?? []) {
				if (!example?.text || seenExamples.has(example.text)) continue;
				seenExamples.add(example.text);
				examples.push({
					text: example.text,
					translation: example.translation ?? null,
				});
				if (examples.length >= 3) break;
			}
			if (translations.length === 0 && examples.length === 0) continue;
			const signature = `${meaning.pos ?? ""}|${translations.join(";")}|${meaning.definition ?? ""}`;
			if (target.meanings.some((existing) => existing.signature === signature)) continue;
			target.meanings.push({
				signature,
				pos: meaning.pos ?? null,
				definition: meaning.definition ?? null,
				cefr: meaning.cefr ?? null,
				translations,
				examples,
				images: (meaning.images ?? []).slice(0, 2),
			});
			if (target.meanings.length >= 8) break;
		}
	}
	for (const value of byWord.values()) {
		value.meanings = value.meanings.map(({ signature, ...meaning }) => meaning);
	}
	return byWord;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

function letterOf(word) {
	const first = normalizeWord(word)[0] ?? "";
	return /^[a-z]$/.test(first) ? first : "other";
}

async function exportDictionary() {
	const dictionary = await readGzipJson(path.join(IN_DIR, "dictionary.json.gz"));
	const words = buildDictionaryWords(dictionary);
	// EWA có một số mục chỉ có chữ gốc/audio mà không có nghĩa nào — bỏ khỏi từ điển
	// để khung tra từ không hiện mục "Từ điển EWA" rỗng.
	let emptyMeanings = 0;
	for (const [key, value] of words) {
		if (value.meanings.length === 0) {
			words.delete(key);
			emptyMeanings += 1;
		}
	}
	if (emptyMeanings > 0) console.log(`  Bỏ ${emptyMeanings} mục từ điển không có nghĩa`);
	const groups = new Map();
	for (const [key, value] of words) {
		const letter = letterOf(key);
		if (!groups.has(letter)) groups.set(letter, {});
		groups.get(letter)[key] = value;
	}

	await fs.rm(OUT_DICT, { recursive: true, force: true });
	await fs.mkdir(OUT_DICT, { recursive: true });
	const summary = [];
	let totalBytes = 0;
	for (const letter of [...LETTERS.split(""), "other"]) {
		const group = groups.get(letter);
		if (!group) continue;
		const count = Object.keys(group).length;
		await writeGzipJson(path.join(OUT_DICT, `${letter}.json.gz`), group);
		const gz = (await fs.stat(path.join(OUT_DICT, `${letter}.json.gz`))).size;
		totalBytes += gz;
		summary.push({ letter, words: count, gzKb: Math.round(gz / 1024) });
	}
	await fs.writeFile(
		path.join(OUT_DICT, "meta.json"),
		JSON.stringify({ words: words.size, chunks: summary }, null, 0),
		"utf8",
	);

	// Bộ 3000 từ phổ biến cho game/ôn tập (thay cho words.json cũ).
	const trainingWords = [...dictionary]
		.filter((entry) => {
			const first = entry.meanings?.find((meaning) => (meaning.translations ?? []).length > 0);
			return Boolean(first);
		})
		.sort((a, b) => (b.frequency ?? -1) - (a.frequency ?? -1))
		.slice(0, 3000)
		.map((entry) => [
			normalizeWord(entry.word),
			entry.meanings?.[0]?.pos ?? "",
			entry.meanings?.find((meaning) => (meaning.translations ?? []).length > 0)?.translations[0] ??
				"",
			entry.meanings?.[0]?.transcription ?? "",
		])
		.filter(([word, , translation]) => word && translation);
	await fs.writeFile(path.join(OUT_DIR, "words.json"), JSON.stringify(trainingWords), "utf8");

	console.log(
		`  Từ điển: ${words.size} từ / ${summary.length} file (${(totalBytes / 1048576).toFixed(1)} MB gzip), bộ luyện ${trainingWords.length} từ`,
	);
	return { words: words.size, totalBytes, summary };
}

async function main() {
	const files = (await fs.readdir(IN_BOOKS)).filter((file) => file.endsWith(".json.gz"));
	if (files.length === 0)
		throw new Error(`Không có dữ liệu trong ${IN_BOOKS} — chạy catalog:full trước`);
	// Dọn catalog cũ để file của bản cũ không còn lẫn trong thư mục xuất.
	await fs.rm(OUT_BOOKS, { recursive: true, force: true });
	await fs.mkdir(OUT_BOOKS, { recursive: true });

	const previousIndex = await readPreviousIndex();
	const catalogByBookId = new Map();
	try {
		const catalog = JSON.parse(await fs.readFile(path.join(IN_DIR, "catalog-pages.json"), "utf8"));
		for (const item of catalog.items ?? []) catalogByBookId.set(item._id, item);
		console.log(`  catalog metadata: ${catalogByBookId.size} mục (dùng cho ngày tạo/updatedAt)`);
	} catch {
		console.log("  Không có catalog-pages.json, dùng ngày crawl cho createdAt");
	}
	const index = [];
	const problems = [];
	let totalSentences = 0;
	let totalTimed = 0;
	let totalHeadings = 0;
	let rawBytes = 0;
	let gzBytes = 0;

	for (const file of files) {
		const payload = await readGzipJson(path.join(IN_BOOKS, file));
		const { sentences, headings, withTiming } = buildBookPayload(payload);
		if (sentences.length === 0) {
			problems.push(`${payload.bookId}: không có câu`);
			continue;
		}
		if (withTiming === 0) problems.push(`${payload.bookId}: không có mốc audio`);

		const bookPayload = {
			version: 3,
			chapters: [{ id: "ch-0", orderIndex: 0, title: "", sentences }],
		};
		const raw = Buffer.from(JSON.stringify(bookPayload), "utf8");
		const gz = zlib.gzipSync(raw, { level: 9 });
		await fs.writeFile(path.join(OUT_BOOKS, `${slugify(payload.bookId)}.json.gz`), gz);
		rawBytes += raw.length;
		gzBytes += gz.length;

		const item = buildIndexItem(payload, previousIndex, catalogByBookId.get(payload.bookId));
		index.push(item);
		totalSentences += sentences.length;
		totalTimed += withTiming;
		totalHeadings += headings;
	}

	index.sort((a, b) => a.title.localeCompare(b.title, "vi"));
	await fs.writeFile(path.join(OUT_DIR, "index.json"), JSON.stringify(index), "utf8");
	const shelves = await exportShelves(index);
	const compilations = await exportCompilations(index);
	const genres = await exportGenres(index);
	await exportDictionary();

	console.log(`Đã xuất ${index.length} sách -> public/catalog/appewa/`);
	console.log(
		`  Câu: ${totalSentences} | Có mốc audio: ${totalTimed} (${((totalTimed / totalSentences) * 100).toFixed(1)}%) | Tiêu đề: ${totalHeadings}`,
	);
	console.log(
		`  JSON thô: ${(rawBytes / 1048576).toFixed(1)} MB -> gzip: ${(gzBytes / 1048576).toFixed(1)} MB | Kệ sách: ${shelves.length} | Tuyển tập: ${compilations.length} | Thể loại: ${genres.length}`,
	);
	if (problems.length > 0) {
		console.error(`FAIL: ${problems.length} sách không xuất được:`);
		for (const problem of problems) console.error(`  - ${problem}`);
		process.exit(1);
	}
	// Dọn file audio.json của định dạng cũ (nay audioUrl nằm trong index.json).
	await fs.rm(path.join(OUT_DIR, "audio.json"), { force: true });
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
