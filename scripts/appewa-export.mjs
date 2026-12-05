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

/** Cấp của câu tiêu đề theo markdown EWA (h1 = tên sách, h2 = tên chương). */
function headingLevelOf(markdown) {
  if (!Array.isArray(markdown)) return null;
  for (const item of markdown) {
    if (item?.attribute === 'h1') return 1;
    if (item?.attribute === 'h2' || item?.attribute === 'h3' || item?.attribute === 'h4') return 2;
  }
  return null;
}

/**
 * EWA không chia sách thành chương: toàn bộ sách là một dòng đọc liền mạch, câu tiêu đề
 * (tên sách / tên chương) nằm ngay trong dòng đó và chỉ được đánh dấu để hiển thị cỡ lớn.
 * Vì vậy payload xuất ra gộp tất cả chương thành MỘT chương duy nhất, mỗi câu tiêu đề có
 * `isHeading` + `headingLevel`; app dùng cờ này để định dạng tiêu đề và bỏ qua khi đọc.
 * Chia chương trước đây còn làm audio (một file MP3 cho cả sách) bị lệch nội dung.
 */
function buildChapters(book) {
  const sentences = [];
  let headingCount = 0;
  for (const ch of book.chapters ?? []) {
    const list = ch.sentences ?? [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const markdownLevel = headingLevelOf(s.markdown);
      const chapterTitleHeading = i === 0 && Boolean(ch.title && String(ch.title).trim());
      const item = {
        id: `s-${sentences.length}`,
        original: s.text ?? '',
        translation: s.translation ?? '',
      };
      const words = compactWords(s.words);
      if (words) item.words = words;
      if (markdownLevel !== null || chapterTitleHeading) {
        item.isHeading = true;
        item.headingLevel = markdownLevel ?? ((ch.index ?? 0) === 0 ? 1 : 2);
        headingCount += 1;
      }
      sentences.push(item);
    }
  }
  if (sentences.length === 0) return { chapters: [], headingCount: 0 };
  return {
    chapters: [{ id: 'ch-0', orderIndex: 0, title: '', sentences }],
    headingCount,
  };
}

function buildIndexItem(book) {
  const level = LEVELS.has(book.cefrLevel) ? book.cefrLevel : 'B2';
  const title = book.title?.vi ?? book.origin ?? 'Không tên';
  const annotation = book.annotation?.vi ?? '';
  const author = book.authorName ?? 'EWA Library';
  const form = book.subform ?? book.form ?? 'book';
  const sentenceCount = book.sentenceCount ?? 0;
  // Sách không chia chương nên không còn ghi "N phần"; chỉ còn số câu khi chưa có mô tả.
  const description = annotation || `${sentenceCount} câu`;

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
    sentenceCount,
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
  let totalHeadings = 0;
  const countMismatch = [];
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
    const { chapters, headingCount } = buildChapters(book);
    if (chapters.length === 0) {
      skipped.push({ file, error: 'không có câu nào' });
      continue;
    }
    const payload = Buffer.from(JSON.stringify({ chapters }), 'utf8');
    const gz = zlib.gzipSync(payload, { level: 9 });
    const slug = slugify(book.bookId);
    await fs.writeFile(path.join(OUT_BOOKS, `${slug}.json.gz`), gz);

    const sentenceTotal = chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
    if (book.sentenceCount && book.sentenceCount !== sentenceTotal) {
      countMismatch.push({ file, expected: book.sentenceCount, actual: sentenceTotal });
    }

    rawBytes += payload.length;
    gzBytes += gz.length;
    totalChapters += chapters.length;
    totalSentences += sentenceTotal;
    totalHeadings += headingCount;
    const item = buildIndexItem(book);
    levelCounts[item.level] = (levelCounts[item.level] ?? 0) + 1;
    index.push(item);
  }

  index.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  await fs.writeFile(path.join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 0), 'utf8');

  const shelves = await exportShelves(index);
  console.log(`  Kệ sách: ${shelves.length}`);

  console.log(`Đã export ${index.length} sách -> public/catalog/appewa/`);
  console.log(
    `  Tổng chương: ${totalChapters} (mỗi sách 1 dòng đọc liền mạch) | Tổng câu: ${totalSentences} | Câu tiêu đề: ${totalHeadings}`,
  );
  console.log(`  JSON thô: ${(rawBytes / 1048576).toFixed(1)} MB -> gzip: ${(gzBytes / 1048576).toFixed(1)} MB`);
  console.log(`  Theo level: ${Object.entries(levelCounts).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  if (countMismatch.length) {
    console.warn(`  ${countMismatch.length} sách lệch số câu so với metadata, ví dụ:`, countMismatch.slice(0, 3));
  }
  if (skipped.length) console.warn(`  Bỏ qua ${skipped.length} file lỗi`);
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
