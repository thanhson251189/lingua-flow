import { normalizeWord } from "./text";

/** Các cặp/ nhóm chính tả Anh–Anh ↔ Anh–Mỹ thường gặp (không phân biệt hoa/thường). */
const SPELLING_GROUPS: readonly (readonly [string, string])[] = [
	["colour", "color"],
	["favourite", "favorite"],
	["favour", "favor"],
	["behaviour", "behavior"],
	["honour", "honor"],
	["humour", "humor"],
	["labour", "labor"],
	["neighbour", "neighbor"],
	["rumour", "rumor"],
	["savour", "savor"],
	["vapour", "vapor"],
	["harbour", "harbor"],
	["endeavour", "endeavor"],
	["odour", "odor"],
	["flavour", "flavor"],
	["parlour", "parlor"],
	["armour", "armor"],
	["clamour", "clamor"],
	["centre", "center"],
	["metre", "meter"],
	["litre", "liter"],
	["theatre", "theater"],
	["fibre", "fiber"],
	["sombre", "somber"],
	["calibre", "caliber"],
	["spectre", "specter"],
	["organise", "organize"],
	["realise", "realize"],
	["recognise", "recognize"],
	["apologise", "apologize"],
	["criticise", "criticize"],
	["emphasise", "emphasize"],
	["memorise", "memorize"],
	["modernise", "modernize"],
	["normalise", "normalize"],
	["summarise", "summarize"],
	["prioritise", "prioritize"],
	["analyse", "analyze"],
	["paralyse", "paralyze"],
	["catalyse", "catalyze"],
	["defence", "defense"],
	["offence", "offense"],
	["licence", "license"],
	["pretence", "pretense"],
	["practise", "practice"],
	["travelling", "traveling"],
	["travelled", "traveled"],
	["traveller", "traveler"],
	["cancelled", "canceled"],
	["cancelling", "canceling"],
	["labelled", "labeled"],
	["labelling", "labeling"],
	["modelled", "modeled"],
	["modelling", "modeling"],
	["fuelled", "fueled"],
	["jewellery", "jewelry"],
	["dialogue", "dialog"],
	["catalogue", "catalog"],
	["analogue", "analog"],
	["programme", "program"],
	["grey", "gray"],
	["mould", "mold"],
	["plough", "plow"],
	["tyre", "tire"],
	["kerb", "curb"],
	["pyjamas", "pajamas"],
	["moustache", "mustache"],
	["sceptical", "skeptical"],
	["ageing", "aging"],
	["judgement", "judgment"],
	["acknowledgement", "acknowledgment"],
	["storey", "story"],
	["cosy", "cozy"],
	["cheque", "check"],
	["aluminium", "aluminum"],
	["archaeology", "archeology"],
	["encyclopaedia", "encyclopedia"],
	["manoeuvre", "maneuver"],
	["paediatric", "pediatric"],
	["anaemia", "anemia"],
	["foetus", "fetus"],
	["oestrogen", "estrogen"],
];

const INFLECTION_SUFFIXES = [
	"s",
	"es",
	"ed",
	"ing",
	"er",
	"ers",
	"est",
	"ly",
	"ment",
	"ments",
	"ful",
	"less",
	"able",
];

function buildVariantLookup(): Map<string, string[]> {
	const lookup = new Map<string, string[]>();
	for (const pair of SPELLING_GROUPS) {
		const group = new Set<string>();
		for (const base of pair) {
			group.add(base);
			for (const suffix of INFLECTION_SUFFIXES) {
				group.add(base + suffix);
			}
		}
		const forms = [...group];
		for (const form of forms) {
			const key = normalizeWord(form);
			const existing = lookup.get(key);
			lookup.set(key, existing ? [...new Set([...existing, ...forms])] : forms);
		}
	}
	return lookup;
}

const VARIANT_LOOKUP = buildVariantLookup();

/** Các biến thể chính tả được chấp nhận cho một từ (gồm cả chính nó). */
export function spellingVariants(word: string): string[] {
	const normalized = normalizeWord(word);
	if (!normalized) return [];
	const forms = VARIANT_LOOKUP.get(normalized);
	return forms ? [...new Set(forms.map((form) => normalizeWord(form)))] : [normalized];
}

/** Chấp nhận UK/US: colour = color, centre = center, organise = organize... */
export function isAcceptedSpelling(typed: string, expected: string): boolean {
	const normalizedTyped = normalizeWord(typed);
	if (!normalizedTyped) return false;
	return spellingVariants(expected).includes(normalizedTyped);
}

export type SpellCharStatus = "correct" | "wrong" | "missing";

export interface SpellCharFeedback {
	char: string;
	status: SpellCharStatus;
}

export interface SpellingFeedback {
	accepted: boolean;
	/** Từ mẫu gốc. */
	expected: string;
	/** Biến thể dùng để so ký tự (có thể khác expected nếu người học gõ biến thể UK/US). */
	comparedWith: string;
	/** Ký tự người học đã gõ, xanh/đỏ theo vị trí. */
	typed: SpellCharFeedback[];
	/** Ký tự của đáp án: "missing" = chưa gõ đúng tại vị trí đó. */
	answer: SpellCharFeedback[];
	firstMismatchIndex: number | null;
	usedVariant: boolean;
}

function mismatchScore(typed: string, candidate: string): number {
	const length = Math.max(typed.length, candidate.length);
	let score = 0;
	for (let i = 0; i < length; i += 1) {
		if ((typed[i] ?? "") !== (candidate[i] ?? "")) score += 1;
	}
	return score;
}

/**
 * So từng ký tự với đáp án (hoặc biến thể UK/US gần nhất) để UI tô ngay khi gõ.
 * Không phải thuật toán chấm âm vị; chỉ so chính tả.
 */
export function evaluateSpelling(typedRaw: string, expectedRaw: string): SpellingFeedback {
	const typed = normalizeWord(typedRaw);
	const expected = normalizeWord(expectedRaw);
	const variants = spellingVariants(expectedRaw);
	const accepted = Boolean(typed) && variants.includes(typed);
	let comparedWith = expected;
	if (accepted) {
		comparedWith = typed;
	} else if (variants.length > 1) {
		let best = expected;
		let bestScore = Number.POSITIVE_INFINITY;
		for (const candidate of variants) {
			const score = mismatchScore(typed, candidate);
			if (score < bestScore) {
				best = candidate;
				bestScore = score;
			}
		}
		comparedWith = best;
	}

	const length = Math.max(typed.length, comparedWith.length);
	let firstMismatchIndex: number | null = null;
	for (let i = 0; i < length; i += 1) {
		if ((typed[i] ?? "") !== (comparedWith[i] ?? "")) {
			firstMismatchIndex = i;
			break;
		}
	}

	const typedFeedback: SpellCharFeedback[] = [...typed].map((char, index) => ({
		char,
		status: char === comparedWith[index] ? "correct" : "wrong",
	}));
	const answerFeedback: SpellCharFeedback[] = [...comparedWith].map((char, index) => ({
		char,
		status: typed[index] === char ? "correct" : "missing",
	}));

	return {
		accepted,
		expected,
		comparedWith,
		typed: typedFeedback,
		answer: answerFeedback,
		firstMismatchIndex,
		usedVariant: accepted && typed !== expected,
	};
}
