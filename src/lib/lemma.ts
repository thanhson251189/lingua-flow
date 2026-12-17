import { normalizeWord } from "./text";

/**
 * Dạng bất quy tắc thường gặp (mặt từ đã chuẩn hoá → lemma).
 * Bảng cố ý nhỏ: từ điển EWA vẫn là nơi kiểm chứng cuối cùng, nên ứng viên sai
 * chỉ tốn thêm một lần tìm gói chữ cái chứ không làm sai kết quả.
 */
const IRREGULAR_LEMMAS: Record<string, string> = {
	am: "be",
	is: "be",
	are: "be",
	was: "be",
	were: "be",
	been: "be",
	being: "be",
	has: "have",
	had: "have",
	having: "have",
	does: "do",
	did: "do",
	done: "do",
	doing: "do",
	went: "go",
	gone: "go",
	going: "go",
	children: "child",
	men: "man",
	women: "woman",
	people: "person",
	mice: "mouse",
	feet: "foot",
	teeth: "tooth",
	geese: "goose",
	oxen: "ox",
	leaves: "leaf",
	lives: "life",
	knives: "knife",
	wives: "wife",
	wolves: "wolf",
	shelves: "shelf",
	halves: "half",
	selves: "self",
	loaves: "loaf",
	thieves: "thief",
	analyses: "analysis",
	bases: "basis",
	crises: "crisis",
	diagnoses: "diagnosis",
	theses: "thesis",
	phenomena: "phenomenon",
	criteria: "criterion",
	data: "datum",
	media: "medium",
	indices: "index",
	matrices: "matrix",
	vertices: "vertex",
	quizzes: "quiz",
	better: "good",
	best: "good",
	worse: "bad",
	worst: "bad",
	more: "many",
	most: "many",
	less: "little",
	least: "little",
	further: "far",
	furthest: "far",
	farther: "far",
	farthest: "far",
	built: "build",
	bought: "buy",
	brought: "bring",
	caught: "catch",
	chose: "choose",
	chosen: "choose",
	came: "come",
	drank: "drink",
	drunk: "drink",
	drove: "drive",
	driven: "drive",
	ate: "eat",
	eaten: "eat",
	fell: "fall",
	fallen: "fall",
	felt: "feel",
	found: "find",
	flew: "fly",
	flown: "fly",
	forgot: "forget",
	forgotten: "forget",
	got: "get",
	gotten: "get",
	gave: "give",
	given: "give",
	grew: "grow",
	grown: "grow",
	heard: "hear",
	held: "hold",
	kept: "keep",
	knew: "know",
	known: "know",
	led: "lead",
	left: "leave",
	lent: "lend",
	lost: "lose",
	made: "make",
	meant: "mean",
	met: "meet",
	paid: "pay",
	rode: "ride",
	ridden: "ride",
	rang: "ring",
	rung: "ring",
	rose: "rise",
	risen: "rise",
	ran: "run",
	said: "say",
	saw: "see",
	seen: "see",
	sold: "sell",
	sent: "send",
	shook: "shake",
	shaken: "shake",
	shown: "show",
	sang: "sing",
	sung: "sing",
	sank: "sink",
	sunk: "sink",
	sat: "sit",
	slept: "sleep",
	spoke: "speak",
	spoken: "speak",
	spent: "spend",
	stood: "stand",
	stole: "steal",
	stolen: "steal",
	stuck: "stick",
	struck: "strike",
	swam: "swim",
	swum: "swim",
	took: "take",
	taken: "take",
	taught: "teach",
	tore: "tear",
	torn: "tear",
	told: "tell",
	thought: "think",
	threw: "throw",
	thrown: "throw",
	understood: "understand",
	woke: "wake",
	woken: "wake",
	wore: "wear",
	worn: "wear",
	won: "win",
	wrote: "write",
	written: "write",
	"don't": "do",
	"doesn't": "do",
	"didn't": "do",
	"isn't": "be",
	"aren't": "be",
	"wasn't": "be",
	"weren't": "be",
	"can't": "can",
	"couldn't": "could",
	"won't": "will",
	"wouldn't": "would",
	"shouldn't": "should",
	"haven't": "have",
	"hasn't": "have",
	"hadn't": "have",
	"i'm": "i",
	"i've": "i",
	"i'll": "i",
	"i'd": "i",
	"you're": "you",
	"you've": "you",
	"you'll": "you",
	"we're": "we",
	"we've": "we",
	"we'll": "we",
	"they're": "they",
	"they've": "they",
	"they'll": "they",
	"it's": "it",
	"that's": "that",
	"let's": "let",
};

function addDoubleConsonantShrink(base: string, add: (candidate: string) => void): void {
	if (base.length < 3) return;
	const last = base.charAt(base.length - 1);
	const before = base.charAt(base.length - 2);
	if (last === before && !/[aeiou]/.test(last) && !"lsz".includes(last)) {
		add(base.slice(0, -1));
	}
}

/**
 * Trả các lemma ứng viên cho một từ tiếng Anh (không gồm chính từ đầu vào).
 * Dùng cho tra từ điển theo biến thể: "went" → ["go"], "running" → ["run", "runne"],
 * "studies" → ["study", "studie"]. Người gọi phải thử exact match trước.
 */
export function lemmatizeCandidates(rawWord: string): string[] {
	const word = normalizeWord(rawWord);
	if (!word) return [];

	const candidates = new Set<string>();
	const add = (candidate: string) => {
		if (!candidate || candidate === word || candidate.length > 48) return;
		if (!/^[a-z][a-z'-]*$/.test(candidate)) return;
		candidates.add(candidate);
	};

	const irregular = IRREGULAR_LEMMAS[word];
	if (irregular) add(irregular);

	// Sở hữu cách đơn giản: "student's" → "student".
	if (word.endsWith("'s") && word.length > 3) add(word.slice(0, -2));

	if (word.length >= 4) {
		if (word.endsWith("ies") || word.endsWith("ied")) {
			const root = word.slice(0, -3);
			add(`${root}y`);
			if (word.endsWith("ies")) add(word.slice(0, -1));
		}
		if (word.endsWith("ying")) add(`${word.slice(0, -4)}ie`);
		if (word.endsWith("ing")) {
			const base = word.slice(0, -3);
			add(base);
			add(`${base}e`);
			addDoubleConsonantShrink(base, add);
		}
		if (word.endsWith("ied") && !word.endsWith("ies")) add(`${word.slice(0, -3)}y`);
		if (word.endsWith("ed")) {
			const base = word.slice(0, -2);
			add(base);
			add(`${base}e`);
			addDoubleConsonantShrink(base, add);
		}
		if (word.endsWith("ier") || word.endsWith("iest")) {
			add(word.endsWith("ier") ? `${word.slice(0, -3)}y` : `${word.slice(0, -4)}y`);
		}
		if (word.endsWith("er") || word.endsWith("est")) {
			const base = word.endsWith("er") ? word.slice(0, -2) : word.slice(0, -3);
			add(base);
			add(`${base}e`);
			addDoubleConsonantShrink(base, add);
		}
		if (word.endsWith("ily")) add(`${word.slice(0, -3)}y`);
		if (word.endsWith("ly")) add(word.slice(0, -2));
		if (word.endsWith("es")) {
			add(word.slice(0, -2));
			add(word.slice(0, -1));
		} else if (word.endsWith("s") && !word.endsWith("ss")) {
			add(word.slice(0, -1));
		}
	}

	return [...candidates];
}

/** Gồm cả chính từ đã chuẩn hoá, đặt đầu tiên — tiện cho tra cứu nhiều nguồn. */
export function expandWordForms(rawWord: string): string[] {
	const word = normalizeWord(rawWord);
	if (!word) return [];
	return [word, ...lemmatizeCandidates(word)];
}
