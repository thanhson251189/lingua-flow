#!/usr/bin/env node
// Crawl TOÀN BỘ dữ liệu còn lại từ EWA (cần session đăng nhập, token ở
// %TEMP%\appewa\token.txt hoặc biến môi trường APPEMA_TOKEN):
//   - library.json đầy đủ metadata (bookSetId, infographic, poster, nhiều cỡ ảnh...)
//   - từng sách: metadata + meta audio/HLS/revision + toàn bộ sentence gốc
//     (gồm playmap mốc thời gian audio, isChapterHeader, markdown, words đầy đủ:
//      id, translationId, audioURL, hasExamples...)
//   - từ điển đầy đủ: nghĩa, định nghĩa, phiên âm, audio, ảnh, ví dụ + bản dịch
// Dữ liệu lưu ở data/appewa-full/ (không commit).
//
// Dùng: node scripts/appewa-crawl-full.mjs all [--force] [--concurrency=3]
//       node scripts/appewa-crawl-full.mjs library
//       node scripts/appewa-crawl-full.mjs books [--force] [--concurrency=3]
//       node scripts/appewa-crawl-full.mjs dictionary [--force]
// Mặc định chỉ tải phần còn thiếu (sách chưa có, từ điển chưa có) nên chạy lại rất nhanh;
// --force chỉ dùng khi cần tải lại dữ liệu cũ bị lỗi.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import {
	APPEWA_API as API,
	buildAppewaHeaders,
	fileExists as exists,
	readAppewaToken,
	readGzipJson,
	requestAppewaJson,
	sleep,
	writeGzipJson,
} from "./_appewa-common.mjs";

const WORDS_API = `${API}/words/api/v2`;
const OUT_DIR = path.resolve("data/appewa-full");
const BOOKS_DIR = path.join(OUT_DIR, "books");
const DICT_PARTS_DIR = path.join(OUT_DIR, "dictionary-parts");
const DICT_DETAIL_PARTS_DIR = path.join(OUT_DIR, "dictionary-detail-parts");

const token = await readAppewaToken();
if (!token)
	throw new Error("Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)");

const HEADERS = buildAppewaHeaders(token, {
	acceptLanguage: "vi",
	extra: {
		Origin: "https://app.appewa.com",
		Referer: "https://app.appewa.com/",
		"User-Agent":
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
	},
});
const WORDS_BATCH_SIZE = 150;

const MATERIAL_FIELDS =
	"materials(_id,bookId,bookSetId,origin,title(vi),image,poster,cefrLevel,annotation(vi),isFree,isOriginal,authorName,hasAudio,duration,infographic(vi),form,subform,isFavourite,audioURL,contentLength,textLength,learningLanguage,languageLevel,meta)";
const LIBRARY_URL =
	`${API}/api/v29/library?_fields=books(${MATERIAL_FIELDS}),articles(${MATERIAL_FIELDS}),` +
	`compilations(_id,origin,title(vi),image,form,contentLayout,${MATERIAL_FIELDS}),` +
	`bookshelves(_id,origin,title(vi),image,form,contentLayout,${MATERIAL_FIELDS})`;

const BOOK_URL = (id) =>
	`${API}/api/v29/books/${id}?_fields=_id,origin,title(vi),annotation(vi),image,poster,cefrLevel,authorName,` +
	`isFree,isOriginal,form,subform,hasAudio,duration,textLength,audioURL,bookSetId,bookSetLevels,` +
	`learningLanguage,languageLevel,infographic(vi),meta,chapters(_id,number,title(vi),chapterStart,chapterEnd,charsCount,wordsCount,sentencesCount)` +
	`&variant=reader`;
const READER_META_URL = (id) => `${API}/api/v29/books/${id}?_fields=_id,meta&variant=reader`;

const requestJson = (url, opts = {}) => requestAppewaJson(url, { headers: HEADERS, ...opts });

async function downloadBuffer(url, { retries = 5 } = {}) {
	for (let attempt = 1; attempt <= retries; attempt += 1) {
		try {
			const response = await fetch(url, { headers: HEADERS });
			if (response.status === 401 || response.status === 403) {
				throw new Error("TOKEN EWA HẾT HẠN hoặc không hợp lệ — đăng nhập lại app.appewa.com");
			}
			if (response.status === 429 || response.status >= 500) {
				await sleep(1500 * attempt);
				continue;
			}
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return Buffer.from(await response.arrayBuffer());
		} catch (error) {
			if (attempt === retries) throw error;
			await sleep(800 * attempt);
		}
	}
	throw new Error(`Hết lượt thử tải: ${url}`);
}

/** Giải nén ZIP (central directory + inflateRaw), giống script crawl cũ. */
function unzip(buffer) {
	let eocd = -1;
	for (let i = buffer.length - 22; i >= 0 && i > buffer.length - 22 - 65536; i--) {
		if (buffer.readUInt32LE(i) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd < 0) throw new Error("Không tìm thấy EOCD trong ZIP");
	const count = buffer.readUInt16LE(eocd + 10);
	let offset = buffer.readUInt32LE(eocd + 16);
	const entries = [];
	for (let i = 0; i < count; i++) {
		if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("Central directory hỏng");
		const method = buffer.readUInt16LE(offset + 10);
		const csize = buffer.readUInt32LE(offset + 20);
		const nameLen = buffer.readUInt16LE(offset + 28);
		const extraLen = buffer.readUInt16LE(offset + 30);
		const commentLen = buffer.readUInt16LE(offset + 32);
		const lho = buffer.readUInt32LE(offset + 42);
		const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLen);
		const dataStart = lho + 30 + buffer.readUInt16LE(lho + 26) + buffer.readUInt16LE(lho + 28);
		const raw = buffer.subarray(dataStart, dataStart + csize);
		entries.push({ name, content: method === 0 ? raw : zlib.inflateRawSync(raw) });
		offset += 46 + nameLen + extraLen + commentLen;
	}
	return entries.sort((a, b) => a.name.localeCompare(b.name));
}

/** Đọc mọi gói dữ liệu đã lưu trong một thư mục; gói hỏng bị bỏ qua để lần crawl sau tải lại. */
async function readParts(dir) {
	let files;
	try {
		files = await fs.readdir(dir);
	} catch {
		return [];
	}
	const parts = [];
	for (const file of files.filter((name) => name.endsWith(".json.gz"))) {
		try {
			parts.push(await readGzipJson(path.join(dir, file)));
		} catch (error) {
			console.warn(`  Bỏ qua gói hỏng ${file}: ${error.message}`);
		}
	}
	return parts;
}

/** Tên gói tăng dần theo nội dung: chạy lại cùng bộ id sẽ ghi đè đúng gói thay vì sinh file trùng. */
function incrementalPartName(ids) {
	const hash = createHash("sha1").update(ids.join(",")).digest("hex").slice(0, 16);
	return `inc-${hash}.json.gz`;
}

async function getLibrary(force = false) {
	const file = path.join(OUT_DIR, "library.json");
	if (!force && (await exists(file))) {
		console.log("  library.json đã có, dùng lại (--force để tải mới)");
		return JSON.parse(await fs.readFile(file, "utf8"));
	}
	const data = await requestJson(LIBRARY_URL);
	const result = data.result ?? {};
	const library = { fetchedAt: new Date().toISOString(), result };
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(file, JSON.stringify(library), "utf8");
	console.log(
		`  library: books=${result.books?.length ?? 0} articles=${result.articles?.length ?? 0} compilations=${result.compilations?.length ?? 0} shelves=${result.bookshelves?.length ?? 0}`,
	);
	return library;
}

/** Danh sách material đọc được (bỏ compilation tĩnh, gom cả sách con + material trong kệ). */
function flattenMaterials(library) {
	const result = library.result ?? {};
	const byId = new Map();
	const add = (material) => {
		if (!material?._id || material.form === "static") return;
		if (!byId.has(material._id)) byId.set(material._id, material);
		for (const child of material.materials ?? []) add(child);
	};
	for (const key of ["books", "articles", "compilations"]) {
		for (const material of result[key] ?? []) add(material);
	}
	for (const shelf of result.bookshelves ?? []) {
		for (const material of shelf.materials ?? []) add(material);
	}
	return [...byId.values()];
}

async function crawlBook(material) {
	const id = material._id;
	const bookData = await requestJson(BOOK_URL(id));
	const book = bookData.result ?? {};
	const readerMetaData = await requestJson(READER_META_URL(id)).catch(() => null);
	const readerMeta = readerMetaData?.result?.meta ?? book.meta ?? null;
	const bundleUrl = readerMeta?.bundleURL;
	if (!bundleUrl) throw new Error("không có bundleURL");

	const zipBuffer = await downloadBuffer(bundleUrl);
	const entries = unzip(zipBuffer);
	const sentences = [];
	const languages = new Set();
	for (const entry of entries) {
		const match = entry.name.match(/_([a-z]{2}(?:_[a-z]{2})?)_v\d+/i);
		if (match) languages.add(match[1]);
		let parsed;
		try {
			parsed = JSON.parse(entry.content.toString("utf8"));
		} catch {
			continue;
		}
		if (Array.isArray(parsed.sentences)) sentences.push(...parsed.sentences);
	}
	if (sentences.length === 0) throw new Error("bundle không có sentence nào");

	const expected = (book.chapters ?? []).reduce(
		(sum, chapter) => sum + (chapter.sentencesCount ?? 0),
		0,
	);
	const playmapSentences = sentences.filter(
		(sentence) => (sentence.playmap ?? []).length > 0,
	).length;
	const payload = {
		bookId: id,
		fetchedAt: new Date().toISOString(),
		book,
		readerMeta,
		bundleInfo: {
			bytes: zipBuffer.length,
			entries: entries.length,
			languages: [...languages],
			expectedSentences: expected || null,
		},
		sentences,
	};
	await writeGzipJson(path.join(BOOKS_DIR, `${id}.json.gz`), payload);
	const variantIds = (book.bookSetLevels ?? []).map((variant) => variant.bookId).filter(Boolean);
	return {
		id,
		title: book.title?.vi ?? book.origin ?? id,
		level: book.cefrLevel ?? "?",
		sentences: sentences.length,
		playmapSentences,
		languages: [...languages],
		expected,
		words: sentences.reduce((sum, sentence) => sum + (sentence.words ?? []).length, 0),
		sentenceWords: sentences,
		variantIds,
	};
}

async function crawlBooks(
	library,
	{
		force = false,
		concurrency = 3,
		limit = 0,
		materials = null,
		reportName = "crawl-report.json",
		expandVariants: allowExpand = true,
	} = {},
) {
	const initialMaterials = materials ?? flattenMaterials(library);
	const seen = new Set();
	let pending = [];
	for (const material of limit > 0 ? initialMaterials.slice(0, limit) : initialMaterials) {
		if (seen.has(material._id)) continue;
		seen.add(material._id);
		pending.push(material);
	}
	const expandVariants = allowExpand && limit === 0;
	const reportFile = path.join(OUT_DIR, reportName);
	console.log(
		`  Bắt đầu với ${pending.length} material; ${expandVariants ? "sẽ tự mở rộng thêm các bản cấp độ trong bookSetLevels" : "không mở rộng (đang chạy giới hạn)"}`,
	);

	const failures = [];
	const wordIds = new Set();
	// Giữ lại word id của các lần crawl trước để không làm mất từ điển khi chỉ crawl thêm một nhóm.
	const previousWordIdsFile = path.join(OUT_DIR, "word-ids.json.gz");
	if (await exists(previousWordIdsFile)) {
		for (const id of await readGzipJson(previousWordIdsFile)) wordIds.add(id);
	}
	const stats = {
		books: 0,
		skipped: 0,
		sentences: 0,
		playmapSentences: 0,
		words: 0,
		wordIds: 0,
		languages: {},
		countMismatch: 0,
		discoveredVariants: 0,
	};

	function enqueueVariants(variantIds) {
		if (!expandVariants) return [];
		const added = [];
		for (const id of variantIds ?? []) {
			if (!id || seen.has(id)) continue;
			seen.add(id);
			added.push({ _id: id, origin: id });
			stats.discoveredVariants += 1;
		}
		return added;
	}

	while (pending.length > 0) {
		const batch = pending;
		pending = [];
		let cursor = 0;

		async function worker() {
			while (true) {
				const index = cursor++;
				if (index >= batch.length) return;
				const material = batch[index];
				const file = path.join(BOOKS_DIR, `${material._id}.json.gz`);
				try {
					if (!force && (await exists(file))) {
						let cached;
						try {
							cached = await readGzipJson(file);
						} catch {
							// File ghi dở/hỏng: xoá để lần này tải lại thay vì kẹt lỗi vĩnh viễn.
							await fs.rm(file, { force: true });
							cached = null;
						}
						if (!cached) {
							// rơi xuống nhánh tải mới bên dưới
						} else {
							const sentences = cached.sentences ?? [];
							for (const sentence of sentences) {
								for (const word of sentence.words ?? []) if (word?.id) wordIds.add(word.id);
							}
							stats.skipped += 1;
							stats.sentences += sentences.length;
							stats.playmapSentences += sentences.filter((sentence) =>
								(sentence.playmap ?? []).some((item) => item.audioEnd > item.audioStart),
							).length;
							pending.push(
								...enqueueVariants(cached.book?.bookSetLevels?.map((variant) => variant.bookId)),
							);
						}
					} else {
						const result = await crawlBook(material);
						for (const sentence of result.sentenceWords) {
							for (const word of sentence.words ?? []) if (word?.id) wordIds.add(word.id);
						}
						stats.books += 1;
						stats.sentences += result.sentences;
						stats.playmapSentences += result.playmapSentences;
						stats.words += result.words;
						for (const language of result.languages) {
							stats.languages[language] = (stats.languages[language] ?? 0) + 1;
						}
						if (result.expected && result.expected !== result.sentences) {
							stats.countMismatch += 1;
							failures.push({
								id: result.id,
								title: result.title,
								error: `lệch số câu: ${result.sentences}/${result.expected}`,
							});
						}
						pending.push(...enqueueVariants(result.variantIds));
						if (stats.books % 25 === 0) {
							console.log(
								`[${stats.books} tải mới / ${seen.size} sách đã biết] ${result.level} | ${result.title.slice(0, 48)} | ${result.sentences} câu`,
							);
						}
					}
				} catch (error) {
					failures.push({ id: material._id, title: material.origin, error: error.message });
					console.error(`LỖI ${material.origin}: ${error.message}`);
				}
				await sleep(120);
			}
		}

		await Promise.all(
			Array.from({ length: Math.max(1, Math.min(6, concurrency)) }, () => worker()),
		);
		console.log(
			`  Xong một vòng: ${batch.length} sách, còn ${pending.length} bản cấp độ mới, tổng đã biết ${seen.size}`,
		);
	}

	stats.wordIds = wordIds.size;
	await writeGzipJson(path.join(OUT_DIR, "word-ids.json.gz"), [...wordIds].sort());
	const report = {
		finishedAt: new Date().toISOString(),
		totalMaterials: initialMaterials.length,
		totalBooks: seen.size,
		stats,
		failures,
	};
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(reportFile, JSON.stringify(report, null, 1), "utf8");
	console.log(
		`  Tổng sách: ${seen.size} (${stats.books} tải mới, ${stats.skipped} dùng lại, ${stats.discoveredVariants} bản cấp độ phát hiện thêm)`,
	);
	console.log(
		`  Câu: ${stats.sentences} | Có playmap: ${stats.playmapSentences} | Word id: ${stats.wordIds} | Lỗi: ${failures.length}`,
	);
	if (failures.length) console.warn("  Lỗi:", failures.slice(0, 5));
	return report;
}

/** Chuẩn hoá bản ghi từ điển đầy đủ (dict/words/list) về cấu trúc app dùng. */
function normalizeRichWord(item) {
	return {
		id: item._id,
		word: item.origin,
		nativeLanguage: item.nativeLanguage ?? null,
		frequency: item.frequency ?? null,
		meanings: (item.meanings ?? []).map((meaning) => ({
			pos: meaning.pos ?? null,
			definition: meaning.definition ?? null,
			cefr: meaning.cefr ?? null,
			gse: meaning.gse ?? null,
			transcription: meaning.transcription ?? null,
			audioUrl: meaning.audio?.url ?? null,
			images: (meaning.images ?? []).map((image) => image.url).filter(Boolean),
			translations: (meaning.translations ?? [])
				.map((translation) => translation.text)
				.filter(Boolean),
			examples: (meaning.examples ?? []).map((example) => ({
				text: example.origin,
				translation: example.translation ?? null,
				audioUrl: null,
			})),
		})),
	};
}

/** Chuẩn hoá bản ghi chi tiết từ (words/list): nghĩa, phiên âm, audio, ví dụ kèm bản dịch. */
function normalizeDetailWord(item) {
	const byPos = new Map();
	for (const translation of item.translationList?.vi ?? []) {
		const pos = translation.pos ?? "";
		if (!byPos.has(pos)) {
			byPos.set(pos, {
				translations: [],
				cefr: translation.cefr ?? null,
				gse: translation.gse ?? null,
			});
		}
		if (translation.text) byPos.get(pos).translations.push(translation.text);
	}
	if (byPos.size === 0) {
		byPos.set("", {
			translations: item.meanings?.vi?.value ?? [],
			cefr: item.cefr ?? null,
			gse: item.gse ?? null,
		});
	}

	const examples = [];
	const seenExamples = new Set();
	for (const example of item.localizedExamples ?? []) {
		if (!example?.origin || seenExamples.has(example.origin)) continue;
		seenExamples.add(example.origin);
		examples.push({
			text: example.origin,
			translation: example.translations?.vi ?? null,
			audioUrl: example.audio?.url ?? null,
			pos: example.pos ?? "",
		});
	}
	for (const text of item.examples ?? []) {
		if (!text || seenExamples.has(text)) continue;
		seenExamples.add(text);
		examples.push({ text, translation: null, audioUrl: null, pos: "" });
	}

	const meanings = [...byPos.entries()].map(([pos, bucket]) => {
		const matching = examples.filter((example) => example.pos === pos || !example.pos || !pos);
		return {
			pos: pos || null,
			definition: item.description ?? null,
			cefr: bucket.cefr ?? null,
			gse: bucket.gse ?? null,
			transcription: item.transcription ?? null,
			audioUrl: item.audio?.url ?? null,
			images: [],
			translations: bucket.translations,
			examples: (matching.length > 0 ? matching : examples).slice(0, 4),
		};
	});

	return {
		id: item._id,
		word: item.origin,
		nativeLanguage: item.nativeLanguage ?? null,
		frequency: item.frequency ?? null,
		meanings,
	};
}

async function crawlDictionary({ force = false } = {}) {
	const wordIdsFile = path.join(OUT_DIR, "word-ids.json.gz");
	if (!(await exists(wordIdsFile))) throw new Error("Chưa có word-ids.json.gz — chạy books trước");
	const wordIds = new Set(await readGzipJson(wordIdsFile));
	for (const id of await collectMementoWordIds()) wordIds.add(id);
	for (const id of await collectLearningWordIds()) wordIds.add(id);
	for (const id of await collectGameDeckWordIds()) wordIds.add(id);
	const allIds = [...wordIds].sort();
	await writeGzipJson(wordIdsFile, allIds);
	const chunk = (ids) => {
		const batches = [];
		for (let i = 0; i < ids.length; i += WORDS_BATCH_SIZE)
			batches.push(ids.slice(i, i + WORDS_BATCH_SIZE));
		return batches;
	};

	// Đọc mọi gói đã tải ở các lần trước (kể cả gói "inc-" của lần sync trước) rồi chỉ hỏi
	// EWA những từ còn thiếu — nhờ vậy mỗi lần có sách mới chỉ tải phần từ điển tăng thêm.
	const richById = new Map();
	for (const part of await readParts(DICT_PARTS_DIR)) {
		for (const item of part.items ?? []) richById.set(item._id, normalizeRichWord(item));
	}
	const detailById = new Map();
	for (const part of await readParts(DICT_DETAIL_PARTS_DIR)) {
		for (const item of part.items ?? []) detailById.set(item._id, normalizeDetailWord(item));
	}

	// 1) Bản ghi giàu (dict/words/list): định nghĩa, nghĩa theo từ loại, ví dụ có bản dịch, ảnh.
	await fs.mkdir(DICT_PARTS_DIR, { recursive: true });
	const richMissing = allIds.filter((id) => !richById.has(id) && !detailById.has(id));
	const richBatches = chunk(richMissing);
	console.log(
		`  Từ điển giàu: ${allIds.length} word id, cần tải ${richMissing.length} từ / ${richBatches.length} batch`,
	);
	let richFailures = 0;
	for (let index = 0; index < richBatches.length; index += 1) {
		const ids = richBatches[index];
		const partFile = path.join(DICT_PARTS_DIR, incrementalPartName(ids));
		try {
			if (!force && (await exists(partFile))) {
				const cached = await readGzipJson(partFile);
				for (const item of cached.items ?? []) richById.set(item._id, normalizeRichWord(item));
				continue;
			}
			const data = await requestJson(
				`${WORDS_API}/dict/words/list?sourceLanguage=vi&includeExamples=true`,
				{ method: "POST", body: { ids } },
			);
			const items = data.result?.items ?? [];
			for (const item of items) richById.set(item._id, normalizeRichWord(item));
			const found = new Set(items.map((item) => item._id));
			await writeGzipJson(partFile, {
				ids,
				items,
				missing: ids.filter((id) => !found.has(id)),
			});
		} catch (error) {
			richFailures += 1;
			console.error(`  LỖI batch từ điển giàu ${index}: ${error.message}`);
		}
		if ((index + 1) % 20 === 0 || index === richBatches.length - 1) {
			console.log(`  từ điển giàu ${index + 1}/${richBatches.length}, lỗi ${richFailures}`);
		}
		await sleep(180);
	}

	// 2) Bản ghi chi tiết cho các từ không có trong bộ giàu (words/list): nghĩa + ví dụ + audio.
	await fs.mkdir(DICT_DETAIL_PARTS_DIR, { recursive: true });
	const detailMissing = allIds.filter((id) => !richById.has(id) && !detailById.has(id));
	const detailBatches = chunk(detailMissing);
	console.log(
		`  Từ điển chi tiết: cần tải ${detailMissing.length} từ / ${detailBatches.length} batch`,
	);
	let detailFailures = 0;
	for (let index = 0; index < detailBatches.length; index += 1) {
		const ids = detailBatches[index];
		const partFile = path.join(DICT_DETAIL_PARTS_DIR, incrementalPartName(ids));
		try {
			if (!force && (await exists(partFile))) {
				const cached = await readGzipJson(partFile);
				for (const item of cached.items ?? []) {
					if (!richById.has(item._id)) detailById.set(item._id, normalizeDetailWord(item));
				}
				continue;
			}
			const data = await requestJson(`${WORDS_API}/list?sourceLanguage=vi`, {
				method: "POST",
				body: { wordIds: ids },
			});
			const items = data.result?.items ?? [];
			for (const item of items) {
				if (!richById.has(item._id)) detailById.set(item._id, normalizeDetailWord(item));
			}
			const found = new Set(items.map((item) => item._id));
			await writeGzipJson(partFile, {
				ids,
				items,
				missing: ids.filter((id) => !found.has(id)),
			});
		} catch (error) {
			detailFailures += 1;
			console.error(`  LỖI batch từ điển chi tiết ${index}: ${error.message}`);
		}
		if ((index + 1) % 10 === 0 || index === detailBatches.length - 1) {
			console.log(`  từ điển chi tiết ${index + 1}/${detailBatches.length}, lỗi ${detailFailures}`);
		}
		await sleep(180);
	}

	// 3) Gộp tất cả thành một file từ điển duy nhất (chỉ giữ trường app cần).
	const merged = new Map();
	for (const [id, entry] of richById) merged.set(id, entry);
	for (const [id, entry] of detailById) if (!merged.has(id)) merged.set(id, entry);
	await writeGzipJson(path.join(OUT_DIR, "dictionary.json.gz"), [...merged.values()]);
	const report = {
		finishedAt: new Date().toISOString(),
		requestedIds: allIds.length,
		richWords: richById.size,
		detailWords: detailById.size,
		words: merged.size,
		missing: allIds.filter((id) => !merged.has(id)).length,
		failures: richFailures + detailFailures,
	};
	await fs.writeFile(
		path.join(OUT_DIR, "dictionary-report.json"),
		JSON.stringify(report, null, 1),
		"utf8",
	);
	console.log(
		`  Từ điển: ${merged.size}/${allIds.length} từ (giàu ${richById.size}, chi tiết ${detailById.size}, còn thiếu ${report.missing}, lỗi ${report.failures})`,
	);
	return report;
}

const CATALOG_FIELDS =
	"items(_id,origin,title(vi),image,cefrLevel,annotation(vi),isFree,isOriginal,authorName,hasAudio,duration," +
	"infographic(vi),form,subform,audioURL,contentLength,textLength,bookSetId,genres,genreIds,createdAt,updatedAt)," +
	"nextSkip,totalCount";
const CATALOG_SUBFORMS = ["dictor", "topic", "article"];

/**
 * Lấy toàn bộ danh mục (catalog) của EWA, không chỉ những kệ hiển thị ở trang chủ:
 * gồm cả sách/bài chưa từng nằm trong kệ, kèm genres và ngày tạo/cập nhật.
 * Danh mục phân trang bằng skip/limit; dừng khi hết item.
 */
async function fetchCatalog({ force = false } = {}) {
	const file = path.join(OUT_DIR, "catalog-pages.json");
	if (!force && (await exists(file))) {
		const cached = JSON.parse(await fs.readFile(file, "utf8"));
		console.log(
			`  catalog-pages.json đã có ${cached.items?.length ?? 0} mục, dùng lại (--force để tải mới)`,
		);
		return cached;
	}

	const items = new Map();
	const genres = {};
	for (const subform of CATALOG_SUBFORMS) {
		const genreData = await requestJson(
			`${API}/api/v29/library/catalogs/genres?subform=${subform}&limit=200`,
		).catch(() => null);
		genres[subform] = genreData?.result?.items ?? [];
		console.log(`  genres ${subform}: ${genres[subform].length}`);
		for (let skip = 0; skip < 20000; skip += 100) {
			const url =
				`${API}/api/v29/library/catalogs/materials?subform=${subform}&limit=100&skip=${skip}` +
				`&_fields=${encodeURIComponent(CATALOG_FIELDS)}`;
			const data = await requestJson(url);
			const pageItems = data.result?.items ?? [];
			if (pageItems.length === 0) break;
			for (const item of pageItems) items.set(item._id, { ...item, catalogSubform: subform });
			if (pageItems.length < 100) break;
		}
		console.log(`  catalog ${subform}: tổng ${items.size} mục tới giờ`);
	}
	const catalog = {
		fetchedAt: new Date().toISOString(),
		genres,
		items: [...items.values()],
	};
	await fs.mkdir(OUT_DIR, { recursive: true });
	await fs.writeFile(file, JSON.stringify(catalog), "utf8");
	console.log(`  catalog: ${catalog.items.length} mục (${CATALOG_SUBFORMS.join("/")})`);
	return catalog;
}

/** Tải các mục chỉ có trong catalog (không nằm trong kệ) + mọi bản cấp độ của chúng. */
async function crawlCatalogExtras({
	force = false,
	refreshCatalog = false,
	concurrency = 3,
	limit = 0,
} = {}) {
	const catalog = await fetchCatalog({ force: force || refreshCatalog });
	const crawled = new Set(
		(await fs.readdir(BOOKS_DIR))
			.filter((file) => file.endsWith(".json.gz"))
			.map((file) => file.replace(/\.json\.gz$/, "")),
	);
	const newMaterials = catalog.items.filter((item) => !crawled.has(item._id));
	console.log(
		`  catalog: ${newMaterials.length}/${catalog.items.length} mục chưa có nội dung, bắt đầu tải`,
	);
	// Không giới hạn: quét cả root đã cache để gom word id còn thiếu và phát hiện variant mới.
	const materials = limit > 0 ? newMaterials : catalog.items;
	await crawlBooks(null, {
		force,
		concurrency,
		limit,
		materials,
		reportName: "crawl-report-catalog.json",
	});
}

/** Từ vựng Memento dùng chung wordId với từ điển nhưng không nằm trong câu sách. */
async function collectMementoWordIds() {
	try {
		const levels = JSON.parse(
			await fs.readFile(path.join(OUT_DIR, "extras", "memento-levels.json"), "utf8"),
		);
		const ids = new Set();
		for (const level of levels) {
			const payload = await readGzipJson(
				path.join(OUT_DIR, "extras", "memento", `${level.levelId}.json.gz`),
			);
			for (const card of payload.cards ?? []) if (card.wordId) ids.add(card.wordId);
		}
		return [...ids];
	} catch {
		return [];
	}
}

/** Từ vựng khóa học (wordCard + result.words) gom được khi crawl learning. */
async function collectLearningWordIds() {
	try {
		const ids = await readGzipJson(path.join(OUT_DIR, "learning", "word-ids.json.gz"));
		return Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id) : [];
	} catch {
		return [];
	}
}

/** Từ vựng pool của 8 game EWA gom được khi crawl extras. */
async function collectGameDeckWordIds() {
	try {
		const payload = await readGzipJson(path.join(OUT_DIR, "extras", "game-decks.json.gz"));
		return Array.isArray(payload?.wordIds)
			? payload.wordIds.filter((id) => typeof id === "string" && id)
			: [];
	} catch {
		return [];
	}
}

async function main() {
	const command = process.argv[2] ?? "all";
	const flags = process.argv.slice(3);
	const force = flags.includes("--force");
	const refreshCatalog = flags.includes("--refresh-catalog");
	const flagValue = (name) => {
		const hit = flags.find((flag) => flag.startsWith(`--${name}=`));
		return hit ? hit.split("=")[1] : null;
	};
	const concurrency = Number(flagValue("concurrency") ?? 3) || 3;
	const limit = Number(flagValue("limit") ?? 0) || 0;

	await fs.mkdir(OUT_DIR, { recursive: true });

	if (command === "library") {
		await getLibrary(force);
		return;
	}
	if (command === "dictionary") {
		await crawlDictionary({ force });
		return;
	}
	if (command === "catalog") {
		await crawlCatalogExtras({ force, refreshCatalog, concurrency, limit });
		return;
	}

	const library = await getLibrary(force || command === "all");
	if (command === "books") {
		await crawlBooks(library, { force, concurrency, limit });
		return;
	}
	if (command === "all") {
		await crawlBooks(library, { force, concurrency, limit });
		await crawlCatalogExtras({ force, refreshCatalog: true, concurrency, limit });
		// Từ điển luôn tăng dần: chỉ tải từ mới, không phụ thuộc --force.
		await crawlDictionary({ force: false });
		return;
	}
	throw new Error("Lệnh không hợp lệ: library | books | catalog | dictionary | all");
}

main().catch((error) => {
	console.error("FAIL:", error.message);
	process.exit(1);
});
