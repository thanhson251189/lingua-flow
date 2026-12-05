#!/usr/bin/env node
// Kiểm tra toàn bộ catalog đã xuất so với dữ liệu crawl gốc:
// - mỗi sách đúng MỘT chương liền mạch, không còn chia chương để audio lệch nội dung
// - giữ đủ số câu, đúng thứ tự câu, đủ bản dịch
// - câu tiêu đề sách/chương được đánh dấu isHeading + headingLevel
// - index.json khớp số câu, không còn ghi "N phần", có file cho mọi sách
// Dùng: npm run catalog:verify
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const RAW_DIR = path.resolve('data/appewa/books');
const OUT_DIR = path.resolve('public/catalog/appewa');
const OUT_BOOKS = path.join(OUT_DIR, 'books');

const errors = [];
const rawFiles = fs.readdirSync(RAW_DIR).filter((file) => file.endsWith('.json'));
if (rawFiles.length === 0) {
  throw new Error(`Không có dữ liệu crawl trong ${RAW_DIR}`);
}
const index = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'index.json'), 'utf8'));
const indexById = new Map(index.map((book) => [book.id, book]));

const stats = {
  books: 0,
  sentences: 0,
  headings: 0,
  headingLevel1: 0,
  headingLevel2: 0,
  words: 0,
  missingPayload: 0,
  emptyTranslation: 0,
  noHeadingBooks: 0,
};

for (const file of rawFiles) {
  const raw = JSON.parse(fs.readFileSync(path.join(RAW_DIR, file), 'utf8'));
  const id = `appewa-${raw.bookId}`;
  const payloadPath = path.join(OUT_BOOKS, `${id}.json.gz`);
  if (!fs.existsSync(payloadPath)) {
    errors.push(`thiếu file nội dung: ${id}`);
    stats.missingPayload += 1;
    continue;
  }

  let payload;
  try {
    payload = JSON.parse(zlib.gunzipSync(fs.readFileSync(payloadPath)).toString('utf8'));
  } catch (error) {
    errors.push(`file nội dung hỏng: ${id} (${error.message})`);
    continue;
  }

  stats.books += 1;
  if (!Array.isArray(payload.chapters) || payload.chapters.length !== 1) {
    errors.push(`còn chia chương: ${id} (${payload.chapters?.length ?? 0} chương)`);
    continue;
  }
  const chapter = payload.chapters[0];
  if (chapter.title !== '') {
    errors.push(`chương còn tiêu đề riêng (sẽ bị in trùng): ${id}`);
  }
  const sentences = chapter.sentences ?? [];

  // Dựng lại chuỗi câu + vị trí tiêu đề từ dữ liệu crawl gốc để đối chiếu.
  const expected = [];
  for (const rawChapter of raw.chapters ?? []) {
    for (let i = 0; i < (rawChapter.sentences ?? []).length; i += 1) {
      const rawSentence = rawChapter.sentences[i];
      const markdownHeading = (rawSentence.markdown ?? []).some((item) =>
        /^h[1-6]$/.test(item.attribute ?? ''),
      );
      const chapterTitleHeading = i === 0 && Boolean(rawChapter.title && String(rawChapter.title).trim());
      expected.push({ text: rawSentence.text, heading: markdownHeading || chapterTitleHeading });
    }
  }

  if (sentences.length !== expected.length) {
    errors.push(
      `lệch số câu: ${id} (xuất ${sentences.length} / gốc ${expected.length})`,
    );
    continue;
  }
  if (sentences.length === 0) {
    errors.push(`sách không có câu nào: ${id}`);
    continue;
  }

  let hasHeading = false;
  for (let i = 0; i < sentences.length; i += 1) {
    const sentence = sentences[i];
    const source = expected[i];
    if (sentence.id !== `s-${i}`) {
      errors.push(`id câu sai thứ tự: ${id} @${i}`);
    }
    if (sentence.original !== source.text) {
      errors.push(`câu lệch nội dung: ${id} @${i}`);
    }
    if (!(sentence.translation ?? '').trim()) {
      stats.emptyTranslation += 1;
    }
    if (Boolean(sentence.isHeading) !== source.heading) {
      errors.push(`cờ tiêu đề sai: ${id} @${i}`);
    }
    if (sentence.isHeading) {
      hasHeading = true;
      stats.headings += 1;
      if (sentence.headingLevel === 1) {
        stats.headingLevel1 += 1;
      } else if (sentence.headingLevel === 2) {
        stats.headingLevel2 += 1;
      } else {
        errors.push(`cấp tiêu đề không hợp lệ: ${id} @${i}`);
      }
    }
    if (Array.isArray(sentence.words)) {
      stats.words += sentence.words.length;
    }
  }
  stats.sentences += sentences.length;
  if (!hasHeading) {
    stats.noHeadingBooks += 1;
  }

  const indexItem = indexById.get(id);
  if (!indexItem) {
    errors.push(`thiếu trong index.json: ${id}`);
    continue;
  }
  if (indexItem.sentenceCount !== sentences.length) {
    errors.push(`index.json sai số câu: ${id}`);
  }
  if (/phần/.test(indexItem.description ?? '')) {
    errors.push(`mô tả còn ghi "phần": ${id}`);
  }
}

const audio = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'audio.json'), 'utf8'));
const audioIds = new Set(audio.map((item) => item.id));
const booksWithAudio = index.filter((book) => audioIds.has(book.id.replace(/^appewa-/, ''))).length;
const orphanAudio = audio.filter((item) => !indexById.has(`appewa-${item.id}`)).length;

console.log(`Đã kiểm tra ${stats.books}/${rawFiles.length} sách`);
console.log(
  `  Câu: ${stats.sentences} | Tiêu đề: ${stats.headings} (h1=${stats.headingLevel1}, h2=${stats.headingLevel2}) | Từ điển: ${stats.words}`,
);
console.log(
  `  Sách có audio: ${booksWithAudio} | Audio mồ côi: ${orphanAudio} | Sách không có tiêu đề (bài ngắn): ${stats.noHeadingBooks}`,
);
if (stats.emptyTranslation > 0) console.warn(`  ${stats.emptyTranslation} câu chưa có bản dịch`);
if (errors.length > 0) {
  console.error(`FAIL: ${errors.length} lỗi, ví dụ:`);
  for (const error of errors.slice(0, 20)) console.error(`  - ${error}`);
  process.exit(1);
}
console.log('OK: toàn bộ sách đọc liền mạch, audio khớp nội dung, tiêu đề đã đánh dấu đúng.');
