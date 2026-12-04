#!/usr/bin/env node
// Chuyển dữ liệu crawl Appewa (data/appewa/books/*.json) sang định dạng catalog
// nén gzip cho app: public/catalog/appewa/index.json + books/<slug>.json.gz
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const IN_DIR = path.resolve('data/appewa/books');
const OUT_DIR = path.resolve('public/catalog/appewa');
const OUT_BOOKS = path.join(OUT_DIR, 'books');
const LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
const ACCENTS = ['amber', 'emerald', 'indigo', 'rose'];

const slugify = (id) => `appewa-${id}`;

function accentFor(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ACCENTS[Math.abs(hash) % ACCENTS.length];
}

/** Rút gọn từ điển: [origin, pos, translation, ipa, textStart, textEnd]. */
function compactWords(words) {
  if (!Array.isArray(words) || words.length === 0) return undefined;
  const out = [];
  for (const w of words) {
    if (!w?.origin) continue;
    out.push([
      w.origin,
      w.pos ?? '',
      w.translation ?? '',
      w.transcription ?? '',
      w.textStart ?? 0,
      w.textEnd ?? 0,
    ]);
  }
  return out.length ? out : undefined;
}

function buildChapters(book) {
  const chapters = [];
  for (const ch of book.chapters ?? []) {
    const sentences = (ch.sentences ?? []).map((s, idx) => {
      const item = {
        id: `${ch.index}-${idx}`,
        original: s.text ?? '',
        translation: s.translation ?? '',
      };
      const words = compactWords(s.words);
      if (words) item.words = words;
      return item;
    });
    if (sentences.length === 0) continue;
    chapters.push({
      id: `ch-${ch.index}`,
      orderIndex: ch.index,
      title: ch.title ?? `Phần ${ch.index + 1}`,
      sentences,
    });
  }
  if (chapters.length === 0) return [];
  return chapters;
}

function buildIndexItem(book) {
  const level = LEVELS.has(book.cefrLevel) ? book.cefrLevel : 'B2';
  const title = book.title?.vi ?? book.origin ?? 'Không tên';
  const annotation = book.annotation?.vi ?? '';
  const author = book.authorName ?? 'EWA Library';
  const form = book.subform ?? book.form ?? 'book';
  const description = [annotation, `${book.chapterCount} phần · ${book.sentenceCount} câu`]
    .filter(Boolean)
    .join(' — ');

  return {
    id: slugify(book.bookId),
    title,
    author,
    description,
    level,
    sourceLang: 'en',
    targetLang: 'vi',
    coverAccent: accentFor(book.bookId),
    isCatalog: true,
    isAppewa: true,
    chapterCount: book.chapterCount ?? 0,
    sentenceCount: book.sentenceCount ?? 0,
    origin: book.origin ?? title,
    form,
    coverUrl: book.image?.s ?? null,
    createdAt: book.crawledAt ?? new Date().toISOString(),
  };
}

/**
 * Ghi danh sách kệ sách chủ đề (bookshelves) của EWA sang shelves.json,
 * chỉ giữ sách đã export và bỏ kệ không còn sách nào.
 */
async function exportShelves(index) {
  const libraryFile = path.join(IN_DIR, '..', 'library.json');
  let library;
  try {
    library = JSON.parse(await fs.readFile(libraryFile, 'utf8'));
  } catch (err) {
    console.warn(`  Không đọc được ${libraryFile}, bỏ qua kệ sách:`, err.message);
    return [];
  }

  const knownIds = new Set(index.map((book) => book.id));
  const shelves = [];
  for (const shelf of library.shelves ?? []) {
    const bookIds = (shelf.materialIds ?? []).map(slugify).filter((id) => knownIds.has(id));
    if (bookIds.length === 0) continue;
    shelves.push({
      id: shelf.id,
      title: shelf.title || shelf.origin,
      bookIds,
    });
  }
  shelves.sort((a, b) => b.bookIds.length - a.bookIds.length);

  await fs.writeFile(path.join(OUT_DIR, 'shelves.json'), JSON.stringify(shelves, null, 0), 'utf8');
  return shelves;
}

async function main() {  const files = (await fs.readdir(IN_DIR)).filter((f) => f.endsWith('.json'));
  if (files.length === 0) throw new Error(`Không có file crawl trong ${IN_DIR}`);

  await fs.mkdir(OUT_BOOKS, { recursive: true });

  const index = [];
  let rawBytes = 0;
  let gzBytes = 0;
  let totalChapters = 0;
  let totalSentences = 0;
  const levelCounts = {};
  const skipped = [];

  for (const file of files) {
    let book;
    try {
      book = JSON.parse(await fs.readFile(path.join(IN_DIR, file), 'utf8'));
    } catch (err) {
      skipped.push({ file, error: err.message });
      continue;
    }
    const chapters = buildChapters(book);
    if (chapters.length === 0) {
      skipped.push({ file, error: 'không có câu nào' });
      continue;
    }
    const payload = Buffer.from(JSON.stringify({ chapters }), 'utf8');
    const gz = zlib.gzipSync(payload, { level: 9 });
    const slug = slugify(book.bookId);
    await fs.writeFile(path.join(OUT_BOOKS, `${slug}.json.gz`), gz);

    rawBytes += payload.length;
    gzBytes += gz.length;
    totalChapters += chapters.length;
    totalSentences += book.sentenceCount ?? 0;
    const item = buildIndexItem(book);
    levelCounts[item.level] = (levelCounts[item.level] ?? 0) + 1;
    index.push(item);
  }

  index.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  await fs.writeFile(path.join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 0), 'utf8');

  const shelves = await exportShelves(index);
  console.log(`  Kệ sách: ${shelves.length}`);

  console.log(`Đã export ${index.length} sách -> public/catalog/appewa/`);
  console.log(`  Tổng chương: ${totalChapters} | Tổng câu: ${totalSentences}`);
  console.log(`  JSON thô: ${(rawBytes / 1048576).toFixed(1)} MB -> gzip: ${(gzBytes / 1048576).toFixed(1)} MB`);
  console.log(`  Theo level: ${Object.entries(levelCounts).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  if (skipped.length) console.warn(`  Bỏ qua ${skipped.length} file lỗi`);
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
