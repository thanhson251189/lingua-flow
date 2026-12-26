#!/usr/bin/env node
// Kiểm tra NHANH catalog đã commit trong public/ (không cần data crawl, chạy được ở CI):
// index ↔ file sách ↔ từ điển ↔ kệ sách ↔ words.json nhất quán; mọi câu nội dung có mốc audioStart/audioEnd.
// Dùng: npm run catalog:verify:public
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve("public/catalog/appewa");
const BOOKS_DIR = path.join(OUT_DIR, "books");
const DICT_DIR = path.join(OUT_DIR, "dictionary");

const errors = [];
const warnings = [];
const stats = {
	books: 0,
	sentences: 0,
	headings: 0,
	timedBody: 0,
	untimedBody: 0,
	words: 0,
	audioEndBackwards: 0,
	audioOverlaps: 0,
	longAudio: 0,
};
const readGz = async (file) =>
	JSON.parse(zlib.gunzipSync(await fs.readFile(file)).toString("utf8"));
// Dữ liệu EWA có câu dài 60-65 giây; mốc dài hơn 20 phút gần như chắc chắn là playmap lỗi.
const LONG_AUDIO_MS = 60_000;
const MAX_SENTENCE_AUDIO_MS = 20 * 60 * 1000;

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
	let previousTimedStart = -1;
	let previousTimedEnd = -1;
	for (const sentence of sentences) {
		stats.sentences += 1;
		if (!sentence.original?.trim()) errors.push(`câu rỗng: ${id}`);
		const hasStart = Number.isFinite(sentence.audioStart) && sentence.audioStart >= 0;
		const hasEnd = Number.isFinite(sentence.audioEnd) && sentence.audioEnd >= 0;
		if (hasStart) {
			if (!hasEnd || sentence.audioEnd <= sentence.audioStart) {
				errors.push(`thiếu hoặc sai mốc kết thúc audio: ${id}`);
			} else {
				const duration = sentence.audioEnd - sentence.audioStart;
				if (duration > MAX_SENTENCE_AUDIO_MS) {
					errors.push(`mốc kết thúc audio quá xa mốc bắt đầu: ${id}`);
				}
				if (duration > LONG_AUDIO_MS) stats.longAudio += 1;
				if (previousTimedStart >= 0 && sentence.audioEnd < previousTimedStart) {
					errors.push(`mốc kết thúc audio lùi trước câu trước: ${id}`);
				}
				if (previousTimedEnd >= 0 && sentence.audioEnd < previousTimedEnd) {
					stats.audioEndBackwards += 1;
				}
				if (previousTimedEnd >= 0 && sentence.audioStart < previousTimedEnd) {
					stats.audioOverlaps += 1;
				}
				previousTimedStart = sentence.audioStart;
				previousTimedEnd = sentence.audioEnd;
			}
		} else if (sentence.audioEnd !== undefined) {
			errors.push(`có mốc kết thúc audio nhưng thiếu mốc bắt đầu: ${id}`);
		}
		if (sentence.isHeading) {
			stats.headings += 1;
		} else if (hasStart) {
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

// Kệ sách + tuyển tập + thể loại + bộ từ luyện
const shelves = JSON.parse(await fs.readFile(path.join(OUT_DIR, "shelves.json"), "utf8"));
for (const shelf of shelves) {
	for (const bookId of shelf.bookIds ?? []) {
		if (!indexById.has(bookId)) errors.push(`kệ ${shelf.id} trỏ sách không tồn tại: ${bookId}`);
	}
}
const compilations = JSON.parse(await fs.readFile(path.join(OUT_DIR, "compilations.json"), "utf8"));
if (!Array.isArray(compilations)) {
	errors.push("compilations.json không phải mảng");
} else {
	for (const comp of compilations) {
		if (!comp?.id || !comp.title?.trim()) errors.push(`compilation thiếu id/title: ${comp?.id}`);
		for (const bookId of comp.bookIds ?? []) {
			if (!indexById.has(bookId)) {
				errors.push(`compilation ${comp.id} trỏ sách không tồn tại: ${bookId}`);
			}
		}
	}
}
const genres = JSON.parse(await fs.readFile(path.join(OUT_DIR, "genres.json"), "utf8"));
if (!Array.isArray(genres) || genres.length === 0) {
	errors.push("genres.json rỗng hoặc sai định dạng");
} else {
	for (const genre of genres) {
		if (!genre?.id || !genre.label?.trim()) errors.push(`genre thiếu id/label: ${genre?.id}`);
		for (const bookId of genre.bookIds ?? []) {
			if (!indexById.has(bookId)) {
				errors.push(`genre ${genre.id} trỏ sách không tồn tại: ${bookId}`);
			}
		}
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

// Khóa học EWA (lộ trình + bài học) — app dựng màn "Lộ trình khóa học" từ đây.
const LEARNING_DIR = path.join(OUT_DIR, "learning");
const LEARNING_LESSONS = path.join(LEARNING_DIR, "lessons");
const EXERCISE_KINDS = new Set([
	"explain",
	"word",
	"passage",
	"pick",
	"build",
	"spell",
	"speak",
	"dialog",
]);
const learningStats = { sections: 0, lessons: 0, exercises: 0 };
const learningIndex = await readGz(path.join(LEARNING_DIR, "index.json.gz")).catch(() => null);
if (!learningIndex) {
	errors.push("thiếu learning/index.json.gz (chạy catalog:learning)");
} else {
	const available = new Set(
		(await fs.readdir(LEARNING_LESSONS).catch(() => []))
			.filter((file) => file.endsWith(".json.gz"))
			.map((file) => file.replace(/\.json\.gz$/, "")),
	);
	const listed = new Set();
	for (const section of learningIndex.sections ?? []) {
		learningStats.sections += 1;
		if (!section.title?.trim()) errors.push(`section khóa học thiếu tiêu đề: ${section.id}`);
		if (!section.cefr) errors.push(`section khóa học thiếu cefr: ${section.id}`);
		if ((section.units ?? []).length === 0) errors.push(`section không có chặng: ${section.id}`);
		for (const unit of section.units ?? []) {
			if ((unit.lessons ?? []).length === 0) errors.push(`chặng không có bài: ${unit.id}`);
			for (const lesson of unit.lessons ?? []) {
				learningStats.lessons += 1;
				if (listed.has(lesson.id)) errors.push(`bài học trùng id: ${lesson.id}`);
				listed.add(lesson.id);
				if (!lesson.title?.trim()) errors.push(`bài học thiếu tiêu đề: ${lesson.id}`);
				if (!available.has(lesson.id)) errors.push(`thiếu file bài học: ${lesson.id}`);
			}
		}
	}
	for (const id of available) {
		if (!listed.has(id)) errors.push(`file bài học thừa: ${id}`);
	}
	for (const id of listed) {
		if (!available.has(id)) continue;
		const lesson = await readGz(path.join(LEARNING_LESSONS, `${id}.json.gz`));
		if (!Array.isArray(lesson.exercises) || lesson.exercises.length === 0) {
			errors.push(`bài học không có exercise: ${id}`);
			continue;
		}
		for (const exercise of lesson.exercises) {
			learningStats.exercises += 1;
			if (!EXERCISE_KINDS.has(exercise.kind)) {
				errors.push(`exercise kind lạ (${exercise.kind}) trong bài ${id}`);
			}
			if (exercise.kind === "pick" && (!exercise.answer || (exercise.options ?? []).length < 2)) {
				errors.push(`exercise pick thiếu đáp án/phương án trong bài ${id}`);
			}
		}
	}
}

// Nội dung phụ: Memento, hội thoại nhân vật, chủ đề gia sư AI, game decks, AI daily.
const EXTRAS_DIR = path.join(OUT_DIR, "extras");
const extrasStats = {
	mementoLevels: 0,
	mementoCards: 0,
	chats: 0,
	chatTurns: 0,
	tutor: 0,
	games: 0,
	gameCards: 0,
	aiDaily: 0,
};
const memento = await readGz(path.join(EXTRAS_DIR, "memento.json.gz")).catch(() => null);
if (!memento) {
	errors.push("thiếu extras/memento.json.gz (chạy catalog:extras)");
} else {
	for (const level of memento.levels ?? []) {
		extrasStats.mementoLevels += 1;
		if (!level.title?.trim()) errors.push(`màn memento thiếu tên: ${level.id}`);
		const cards = level.cards ?? [];
		if (cards.length < 4) errors.push(`màn memento dưới 4 thẻ: ${level.id}`);
		for (const card of cards) {
			extrasStats.mementoCards += 1;
			if (!card.word) errors.push(`thẻ memento thiếu từ: ${level.id}`);
			if (level.mode === "image" ? !card.image : !card.translation) {
				errors.push(`thẻ memento thiếu ${level.mode === "image" ? "ảnh" : "nghĩa"}: ${level.id}`);
			}
		}
	}
}
const chatsFile = await readGz(path.join(EXTRAS_DIR, "chats.json.gz")).catch(() => null);
if (!chatsFile) {
	errors.push("thiếu extras/chats.json.gz");
} else {
	for (const chat of chatsFile.chats ?? []) {
		extrasStats.chats += 1;
		if (!chat.title?.trim()) errors.push(`hội thoại thiếu tiêu đề: ${chat.id}`);
		if (!chat.character) errors.push(`hội thoại thiếu nhân vật: ${chat.id}`);
		const messages = chat.messages ?? [];
		if (messages.length === 0) errors.push(`hội thoại không có lượt: ${chat.id}`);
		for (const message of messages) {
			extrasStats.chatTurns += 1;
			if (!message.answer || (message.options ?? []).length < 2) {
				errors.push(`lượt hội thoại thiếu đáp án/lựa chọn: ${chat.id}`);
			}
			if (!(message.options ?? []).includes(message.answer)) {
				errors.push(`lượt hội thoại thiếu đáp án đúng trong lựa chọn: ${chat.id}`);
			}
		}
	}
}
const tutorFile = await readGz(path.join(EXTRAS_DIR, "tutor.json.gz")).catch(() => null);
if (tutorFile) {
	for (const course of tutorFile.courses ?? []) {
		for (const dialogue of course.dialogues ?? []) {
			extrasStats.tutor += 1;
			if (!dialogue.title?.trim()) errors.push(`chủ đề gia sư thiếu tên: ${dialogue.id}`);
		}
	}
}
const gameDecksFile = await readGz(path.join(EXTRAS_DIR, "game-decks.json.gz")).catch(() => null);
if (!gameDecksFile) {
	errors.push("thiếu extras/game-decks.json.gz (chạy catalog:extras)");
} else {
	const games = Array.isArray(gameDecksFile.games) ? gameDecksFile.games : [];
	if (games.length < 8) errors.push(`game-decks chỉ có ${games.length}/8 game`);
	for (const game of games) {
		extrasStats.games += 1;
		for (const items of Object.values(game.levels ?? {})) {
			for (const item of items ?? []) {
				extrasStats.gameCards += 1;
				if (!item?.id || !item.word) {
					errors.push(`thẻ game ${game.id} thiếu id/word`);
				}
			}
		}
	}
}
const aiDailyFile = await readGz(path.join(EXTRAS_DIR, "ai-daily.json.gz")).catch(() => null);
if (!aiDailyFile) {
	errors.push("thiếu extras/ai-daily.json.gz (chạy catalog:extras)");
} else {
	const phrases = Array.isArray(aiDailyFile.phrases) ? aiDailyFile.phrases : [];
	if (phrases.length === 0) errors.push("extras/ai-daily.json.gz rỗng");
	extrasStats.aiDaily = phrases.length;
}

const aiLessonsFile = await readGz(path.join(LEARNING_DIR, "ai-lessons.json.gz")).catch(() => null);
let aiLessonsCount = 0;
if (!aiLessonsFile) {
	errors.push("thiếu learning/ai-lessons.json.gz (chạy catalog:learning)");
} else {
	const lessons = Array.isArray(aiLessonsFile.lessons) ? aiLessonsFile.lessons : [];
	if (lessons.length === 0) errors.push("learning/ai-lessons.json.gz rỗng");
	aiLessonsCount = lessons.length;
	for (const item of lessons) {
		if (!item?.id || !item.title?.trim()) errors.push(`ai-lesson thiếu id/title: ${item?.id}`);
		if (!Array.isArray(item.dialogueTasks)) {
			errors.push(`ai-lesson thiếu dialogueTasks: ${item?.id}`);
		}
	}
}
const extraExFile = await readGz(path.join(LEARNING_DIR, "extra-exercises.json.gz")).catch(
	() => null,
);
let extraExTotal = 0;
if (!extraExFile) {
	errors.push("thiếu learning/extra-exercises.json.gz (chạy catalog:learning)");
} else if (!Array.isArray(extraExFile.lessons) || typeof extraExFile.total !== "number") {
	errors.push("learning/extra-exercises.json.gz sai định dạng");
} else {
	extraExTotal = extraExFile.total;
}
const grammarFile = await readGz(path.join(LEARNING_DIR, "grammar-cards.json.gz")).catch(
	() => null,
);
let grammarCount = 0;
if (!grammarFile || !Array.isArray(grammarFile.cards)) {
	errors.push("thiếu hoặc sai định dạng learning/grammar-cards.json.gz");
} else {
	grammarCount = grammarFile.cards.length;
}

console.log(`Đã kiểm tra ${stats.books} sách trong public/catalog/appewa`);
console.log(
	`  Câu: ${stats.sentences} | Tiêu đề: ${stats.headings} | Câu nội dung có mốc audio: ${stats.timedBody} | Từ đi kèm: ${stats.words}`,
);
console.log(
	`  Từ điển: ${dictionaryWords} từ / ${dictFiles.length} gói | Kệ sách: ${shelves.length} | Tuyển tập: ${Array.isArray(compilations) ? compilations.length : 0} | Thể loại: ${Array.isArray(genres) ? genres.length : 0} | Bộ từ luyện: ${trainingWords.length}`,
);
console.log(
	`  Khóa học: ${learningStats.sections} section · ${learningStats.lessons} bài · ${learningStats.exercises} exercise · ${aiLessonsCount} AI lessons · ${extraExTotal} extra · ${grammarCount} grammar cards`,
);
// Bộ từ điển theo cấp (dùng cho màn "Học từ điển").
const wordPacks = await readGz(path.join(LEARNING_DIR, "word-packs.json.gz")).catch(() => null);
if (!wordPacks) {
	errors.push("thiếu learning/word-packs.json.gz (chạy catalog:learning)");
} else {
	const packs = Array.isArray(wordPacks.packs) ? wordPacks.packs : [];
	if (packs.length < 3) errors.push(`chỉ có ${packs.length} bộ từ điển (cần >= 3)`);
	let totalPacked = 0;
	for (const pack of packs) {
		totalPacked += (pack.words ?? []).length;
		for (const word of pack.words ?? []) {
			if (!word.word || !word.translation) {
				errors.push(`bộ từ ${pack.cefr} có từ thiếu chữ/nghĩa`);
				break;
			}
		}
	}
	if (totalPacked < 100) errors.push(`bộ từ điển quá ít (${totalPacked} từ)`);
	console.log(`  Bộ từ điển: ${packs.length} cấp / ${totalPacked} từ`);
}

console.log(
	`  Nội dung phụ: Memento ${extrasStats.mementoLevels} màn/${extrasStats.mementoCards} thẻ · ` +
		`hội thoại ${extrasStats.chats} câu chuyện/${extrasStats.chatTurns} lượt · ` +
		`gia sư ${extrasStats.tutor} chủ đề · ` +
		`games ${extrasStats.games} game/${extrasStats.gameCards} thẻ · ` +
		`ai-daily ${extrasStats.aiDaily} câu`,
);
// Kiểm tra chỉ số độ khó đọc và bảng tần suất từ vựng để bộ lọc "vừa sức" không ẩn sách mới.
const bookStats = await readGz(path.join(OUT_DIR, "book-stats.json.gz")).catch(() => null);
if (!bookStats || typeof bookStats.books !== "object" || !bookStats.books) {
	errors.push("thiếu hoặc sai định dạng book-stats.json.gz (chạy catalog:stats)");
} else if (Object.keys(bookStats.books).length === 0) {
	errors.push("book-stats.json.gz rỗng (không có books)");
} else {
	console.log(`  Độ khó đọc: ${Object.keys(bookStats.books).length} sách trong book-stats`);
}
const frequencyFile = await readGz(path.join(OUT_DIR, "frequency", "en-top50k.json.gz")).catch(
	() => null,
);
if (
	!frequencyFile ||
	typeof frequencyFile.words !== "object" ||
	!frequencyFile.words ||
	Object.keys(frequencyFile.words).length === 0
) {
	errors.push("thiếu hoặc rỗng frequency/en-top50k.json.gz (chạy catalog:frequency)");
}
if (warnings.length) console.warn("CẢNH BÁO:", warnings);
if (errors.length > 0) {
	console.error(`FAIL: ${errors.length} lỗi, ví dụ:`);
	for (const error of errors.slice(0, 25)) console.error(`  - ${error}`);
	process.exit(1);
}
console.log("OK: catalog public nhất quán, đủ dữ liệu để phát hành.");
