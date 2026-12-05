#!/usr/bin/env node
// Crawl thư viện Appewa (sách song ngữ Anh–Việt) qua API nội bộ dùng session web.
// Dùng:
//   node scripts/appewa-crawl.mjs list
//   node scripts/appewa-crawl.mjs book <bookId>
//   node scripts/appewa-crawl.mjs all [--limit=N] [--level=B1,B2] [--with-words]
// Session lấy từ biến môi trường APPEMA_TOKEN hoặc file %TEMP%\appewa\token.txt.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const API = 'https://api.appewa.com';
const OUT_DIR = path.resolve('data/appewa');
const BOOKS_DIR = path.join(OUT_DIR, 'books');

const token = (
  process.env.APPEMA_TOKEN ||
  (await fs.readFile(path.join(process.env.TEMP || '/tmp', 'appewa', 'token.txt'), 'utf8'))
).trim();
if (!token) throw new Error('Thiếu session token');

const HEADERS = {
  'X-Session-Id': token,
  'X-Client-Stack': 'expo',
  'X-Application-Version': '26.1204.14344',
  'X-Platform-Id': '255c5893-e2a4-4860-83d8-c2e30433e9f6',
  'X-Timezone': '+0700',
  Accept: 'application/json',
  Origin: 'https://app.appewa.com',
  Referer: 'https://app.appewa.com/',
  'Accept-Language': 'vi',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
};

const MATERIAL_FIELDS =
  'materials(_id,bookId,bookSetId,origin,title(vi),image,cefrLevel,annotation(vi),isFree,isOriginal,authorName,hasAudio,duration,infographic(vi),form,subform,isFavourite,audioURL,contentLength,textLength,meta)';

const LIBRARY_URL =
  `${API}/api/v29/library?_fields=books(${MATERIAL_FIELDS}),articles(${MATERIAL_FIELDS}),` +
  `compilations(_id,origin,title(vi),image,form,contentLayout,${MATERIAL_FIELDS}),` +
  `bookshelves(_id,origin,title(vi),image,form,contentLayout,${MATERIAL_FIELDS})`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { retries = 3 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(700 * attempt);
    }
  }
}

async function downloadBuffer(url, { retries = 3 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(700 * attempt);
    }
  }
}

/** Giải nén ZIP (central directory + inflateRaw). */
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Không tìm thấy EOCD trong ZIP');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('Central directory hỏng');
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    const dataStart = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    entries.push({ name, content: method === 0 ? raw : zlib.inflateRawSync(raw) });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

const pick = (obj, key) => (obj && obj[key] != null ? obj[key] : null);

/** Chuẩn hoá một cuốn sách thành { metadata, chapters, sentences }. */
function buildBook({ bookId, meta, sentences, withWords }) {
  const chapters = [];
  let current = null;
  sentences.forEach((s, index) => {
    if (s.isChapterHeader || !current) {
      current = {
        index: chapters.length,
        title: s.isChapterHeader ? s.text : null,
        titleTranslation: s.isChapterHeader ? s.translation : null,
        sentences: [],
      };
      chapters.push(current);
    }
    current.sentences.push({
      index,
      text: s.text,
      translation: s.translation,
      markdown: s.markdown ?? null,
      ...(withWords
        ? {
            words: (s.words ?? []).map((w) => ({
              origin: w.origin,
              pos: w.pos ?? null,
              translation: w.translation ?? null,
              transcription: w.transcription ?? null,
              textStart: w.textStart ?? null,
              textEnd: w.textEnd ?? null,
            })),
          }
        : {}),
    });
  });

  return {
    bookId,
    origin: pick(meta, 'origin'),
    form: pick(meta, 'form'),
    subform: pick(meta, 'subform'),
    cefrLevel: pick(meta, 'cefrLevel'),
    authorName: pick(meta, 'authorName'),
    isFree: pick(meta, 'isFree'),
    title: meta?.title ?? null,
    annotation: meta?.annotation ?? null,
    image: meta?.image ?? null,
    audioURL: pick(meta, 'audioURL'),
    textLength: pick(meta, 'textLength'),
    chapterCount: chapters.length,
    sentenceCount: sentences.length,
    crawledAt: new Date().toISOString(),
    chapters,
  };
}

async function getLibrary() {
  const data = await fetchJson(LIBRARY_URL);
  const result = data.result ?? {};
  const collections = {
    books: result.books ?? [],
    articles: result.articles ?? [],
    compilations: result.compilations ?? [],
    bookshelves: result.bookshelves ?? [],
  };

  const materials = new Map();
  const add = (m, source) => {
    if (!m?._id) return;
    if (materials.has(m._id)) {
      materials.get(m._id).sources.add(source);
      return;
    }
    materials.set(m._id, { ...m, sources: new Set([source]) });
  };
  for (const key of ['books', 'articles', 'compilations']) {
    for (const m of collections[key]) add(m, key);
  }
  for (const shelf of collections.bookshelves) {
    for (const m of shelf.materials ?? []) add(m, `bookshelf:${shelf.origin}`);
  }

  const shelves = collections.bookshelves.map((s) => ({
    id: s._id,
    origin: s.origin,
    title: s.title?.vi ?? null,
    materialIds: (s.materials ?? []).map((m) => m._id),
  }));

  const items = [...materials.values()].map((m) => ({
    ...m,
    sources: [...m.sources],
    shelfIds: shelves.filter((sh) => sh.materialIds.includes(m._id)).map((sh) => sh.id),
  }));

  return { fetchedAt: new Date().toISOString(), total: items.length, shelves, items };
}

const BOOK_URL = (id) =>
  `${API}/api/v29/books/${id}?_fields=_id,origin,title(vi),annotation(vi),image,cefrLevel,authorName,isFree,isOriginal,form,subform,hasAudio,duration,textLength,audioURL,chapters(_id,number,title(vi),chapterStart,chapterEnd,charsCount)&variant=reader`;

const READER_META_URL = (id) => `${API}/api/v29/books/${id}?_fields=_id,meta&variant=reader`;

async function crawlBook(item, { withWords = false } = {}) {
  const id = item._id;
  const metaData = await fetchJson(BOOK_URL(id));
  const meta = metaData.result ?? {};
  const readerMeta = (await fetchJson(READER_META_URL(id))).result ?? {};
  const bundleURL = readerMeta.meta?.bundleURL;
  if (!bundleURL) throw new Error(`Sách ${id} không có bundleURL`);

  const zipBuf = await downloadBuffer(bundleURL);
  const parts = unzip(zipBuf);

  const sentences = [];
  for (const part of parts) {
    let parsed;
    try {
      parsed = JSON.parse(part.content.toString('utf8'));
    } catch {
      continue;
    }
    if (Array.isArray(parsed.sentences)) sentences.push(...parsed.sentences);
  }

  const merged = { ...meta, audioURL: meta.audioURL ?? readerMeta.meta?.audioMP3 ?? null };
  return buildBook({ bookId: id, meta: merged, sentences, withWords });
}

async function saveJSON(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const [command, arg] = process.argv.slice(2);
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const flagValue = (name) => {
    const hit = flags.find((f) => f.startsWith(`--${name}=`));
    return hit ? hit.split('=')[1] : null;
  };
  const withWords = flags.includes('--with-words');
  // --force: crawl lại cả sách đã có file (mặc định bỏ qua để chạy tiếp khi bị ngắt).
  const force = flags.includes('--force');

  if (command === 'list') {
    const library = await getLibrary();
    await saveJSON(path.join(OUT_DIR, 'library.json'), library);
    console.log(`Đã lưu ${library.total} sách/bài -> data/appewa/library.json`);
    return;
  }

  if (command === 'book' && arg) {
    const library = await getLibrary();
    const item = library.items.find((m) => m._id === arg);
    if (!item) throw new Error(`Không thấy sách ${arg}`);
    const book = await crawlBook(item, { withWords });
    const file = path.join(BOOKS_DIR, `${arg}.json`);
    await saveJSON(file, book);
    console.log(`${book.cefrLevel} | ${book.origin} | ${book.chapterCount} chương | ${book.sentenceCount} câu -> ${file}`);
    return;
  }

  if (command === 'all') {
    const library = await getLibrary();
    await saveJSON(path.join(OUT_DIR, 'library.json'), library);

    const levels = (flagValue('level') || '').split(',').filter(Boolean);
    const limit = Number(flagValue('limit') ?? 0);
    const concurrency = Math.max(1, Math.min(8, Number(flagValue('concurrency') ?? 1) || 1));
    // Tuyển tập (form "static") không có nội dung đọc, nhưng sách con nằm trong `materials`
    // lại là sách thật — gom thêm để không bỏ sót.
    const byId = new Map();
    for (const item of library.items) {
      if (item?._id && item.form !== 'static') byId.set(item._id, item);
      if (Array.isArray(item?.materials)) {
        for (const child of item.materials) {
          if (child?._id && child.form !== 'static') byId.set(child._id, child);
        }
      }
    }
    let queue = [...byId.values()];
    if (levels.length) queue = queue.filter((m) => levels.includes(m.cefrLevel));
    if (limit > 0) queue = queue.slice(0, limit);

    console.log(`Bắt đầu crawl ${queue.length}/${library.total} sách (song song ${concurrency})`);
    let ok = 0;
    let skipped = 0;
    let done = 0;
    const failed = [];
    let cursor = 0;

    async function worker() {
      while (true) {
        const index = cursor++;
        if (index >= queue.length) {
          return;
        }
        const item = queue[index];
        const file = path.join(BOOKS_DIR, `${item._id}.json`);
        if (!force && (await exists(file))) {
          skipped++;
          done++;
          continue;
        }
        try {
          const book = await crawlBook(item, { withWords });
          await saveJSON(file, book);
          ok++;
          done++;
          console.log(`[${done}/${queue.length}] ${book.cefrLevel ?? '?'} | ${book.origin} | ${book.sentenceCount} câu`);
        } catch (err) {
          done++;
          failed.push({ id: item._id, origin: item.origin, error: err.message });
          console.error(`[${done}/${queue.length}] LỖI ${item.origin}: ${err.message}`);
        }
        await sleep(150);
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    await saveJSON(path.join(OUT_DIR, 'crawl-report.json'), {
      finishedAt: new Date().toISOString(),
      total: queue.length,
      ok,
      skipped,
      failed,
    });
    console.log(`Xong: ${ok} tải mới, ${skipped} bỏ qua, ${failed.length} lỗi`);
    return;
  }

  throw new Error(
    'Lệnh không hợp lệ. Dùng: list | book <id> | all [--limit=N] [--level=B1,B2] [--concurrency=4] [--with-words] [--force]',
  );
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
