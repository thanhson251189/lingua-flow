import { lemmatizeCandidates } from "./lemma";
import { normalizeWord } from "./text";
import type { WordFrequencyData } from "./wordFrequency";

const IRREGULAR_FAMILY: Record<string, readonly string[]> = {
	be: ["be", "am", "is", "are", "was", "were", "been", "being"],
	go: ["go", "goes", "going", "went", "gone"],
	have: ["have", "has", "had", "having"],
	do: ["do", "does", "did", "done", "doing"],
	say: ["say", "says", "said", "saying"],
	get: ["get", "gets", "got", "gotten", "getting"],
	make: ["make", "makes", "made", "making"],
	know: ["know", "knows", "knew", "known", "knowing"],
	think: ["think", "thinks", "thought", "thinking"],
	take: ["take", "takes", "took", "taken", "taking"],
	see: ["see", "sees", "saw", "seen", "seeing"],
	come: ["come", "comes", "came", "coming"],
	give: ["give", "gives", "gave", "given", "giving"],
	find: ["find", "finds", "found", "finding"],
	keep: ["keep", "keeps", "kept", "keeping"],
	write: ["write", "writes", "wrote", "written", "writing"],
	run: ["run", "runs", "ran", "running"],
	eat: ["eat", "eats", "ate", "eaten", "eating"],
	good: ["good", "better", "best"],
	bad: ["bad", "worse", "worst"],
};

function isConsonant(ch: string): boolean {
	return /[bcdfghjklmnpqrstvwxyz]/i.test(ch);
}

function regularForms(root: string): string[] {
	const forms = new Set<string>();
	if (root.endsWith("e")) {
		forms.add(`${root}s`);
		forms.add(`${root}d`);
		forms.add(`${root.slice(0, -1)}ing`);
		forms.add(`${root}r`);
		forms.add(`${root}st`);
	} else if (root.endsWith("y") && isConsonant(root.charAt(root.length - 2))) {
		const stem = root.slice(0, -1);
		forms.add(`${stem}ies`);
		forms.add(`${stem}ied`);
		forms.add(`${stem}ier`);
		forms.add(`${stem}iest`);
		forms.add(`${root}ing`);
	} else {
		forms.add(`${root}s`);
		forms.add(`${root}ed`);
		forms.add(`${root}ing`);
		forms.add(`${root}er`);
		forms.add(`${root}est`);
		forms.add(`${root}ly`);
		const last = root.charAt(root.length - 1);
		const before = root.charAt(root.length - 2);
		const beforeBefore = root.charAt(root.length - 3);
		if (
			root.length >= 3 &&
			isConsonant(last) &&
			/[aeiou]/.test(before) &&
			isConsonant(beforeBefore)
		) {
			forms.add(`${root}${last}ed`);
			forms.add(`${root}${last}ing`);
		}
	}
	return [...forms];
}

/**
 * Gợi ý các dạng cùng họ thường gặp (base/inflection/so sánh), chỉ giữ dạng có trong
 * danh sách tần suất top 50k để hạn chế từ bịa. Không phải từ điển hình thái đầy đủ.
 */
export function buildWordFamily(rawWord: string, data: WordFrequencyData | null): string[] {
	const word = normalizeWord(rawWord);
	if (!word || !data) return [];
	const root =
		[word, ...lemmatizeCandidates(word)].find((candidate) => data.byWord.has(candidate)) ?? word;
	const candidates = new Set<string>([word, root]);
	const irregular = IRREGULAR_FAMILY[root];
	if (irregular) {
		for (const form of irregular) candidates.add(form);
	} else {
		for (const form of regularForms(root)) candidates.add(form);
		// Trường hợp từ đã lưu là một dạng biến thể: thử sinh thêm từ lemma nếu có.
		for (const lemma of lemmatizeCandidates(word)) {
			for (const form of regularForms(lemma)) candidates.add(form);
		}
	}
	return [...candidates].filter((form) => form !== word && data.byWord.has(form)).slice(0, 8);
}
