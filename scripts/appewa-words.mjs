#!/usr/bin/env node
// Trích bộ từ vựng phổ biến từ dữ liệu crawl EWA để dùng cho game/ôn tập offline.
// Dùng: node scripts/appewa-words.mjs [topN]
import fs from 'node:fs/promises';
import path from 'node:path';

const IN_DIR = path.resolve('data/appewa/books');
const OUT_FILE = path.resolve('public/catalog/appewa/words.json');
const TOP_N = Number(process.argv[2] ?? 3000);
const MIN_LEN = 2;
const MAX_LEN = 24;

function isCleanWord(word) {
  return (
    word.length >= MIN_LEN &&
    word.length <= MAX_LEN &&
    /^[a-zA-Z][a-zA-Z'’-]*$/.test(word) &&
    !word.includes('’')
  );
}

async function main() {
  const files = (await fs.readdir(IN_DIR)).filter((file) => file.endsWith('.json'));
  const stats = new Map();

  for (const file of files) {
    let book;
    try {
      book = JSON.parse(await fs.readFile(path.join(IN_DIR, file), 'utf8'));
    } catch {
      continue;
    }
    for (const chapter of book.chapters ?? []) {
      for (const sentence of chapter.sentences ?? []) {
        for (const word of sentence.words ?? []) {
          if (!word.origin || !word.translation) continue;
          const key = word.origin.toLowerCase();
          if (!isCleanWord(key)) continue;
          const current = stats.get(key);
          if (current) {
            current.count += 1;
            continue;
          }
          stats.set(key, {
            word: word.origin.toLowerCase(),
            pos: word.pos ?? '',
            translation: word.translation,
            ipa: word.transcription ?? '',
            count: 1,
          });
        }
      }
    }
  }

  const top = [...stats.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_N)
    .map(({ word, pos, translation, ipa }) => [word, pos, translation, ipa]);

  await fs.writeFile(OUT_FILE, JSON.stringify(top), 'utf8');
  const sizeKb = ((await fs.stat(OUT_FILE)).size / 1024).toFixed(0);
  console.log(`Đã ghi ${top.length} từ -> ${OUT_FILE} (${sizeKb} KB)`);
  console.log(`Ví dụ: ${top.slice(0, 5).map((item) => item[0]).join(', ')}`);
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
