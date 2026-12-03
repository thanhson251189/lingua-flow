export interface TextToken {
	text: string;
	isWord: boolean;
	normalized: string;
	start: number;
}

const WORD_PATTERN = /([A-Za-zÀ-ỹ]+(?:['’-][A-Za-zÀ-ỹ]+)*)/g;

/**
 * Chuẩn hóa từ về dạng chữ thường, bỏ dấu câu và dấu nháy thừa ở hai đầu
 * để đối chiếu nhất quán với sổ từ và bộ nhớ đệm tra từ.
 */
export function normalizeWord(raw: string): string {
	return raw
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}

/**
 * Tách câu thành các token giữ nguyên dấu câu và khoảng trắng gốc,
 * chỉ đánh dấu `isWord: true` với các từ (gồm từ viết tắt và từ ghép có gạch nối).
 */
export function tokenizeSentence(sentence: string): TextToken[] {
	if (!sentence) {
		return [];
	}

	const tokens: TextToken[] = [];
	let lastIndex = 0;

	for (const match of sentence.matchAll(WORD_PATTERN)) {
		const index = match.index ?? 0;
		if (index > lastIndex) {
			tokens.push({
				text: sentence.slice(lastIndex, index),
				isWord: false,
				normalized: "",
				start: lastIndex,
			});
		}

		const text = match[0];
		tokens.push({
			text,
			isWord: true,
			normalized: normalizeWord(text),
			start: index,
		});
		lastIndex = index + text.length;
	}

	if (lastIndex < sentence.length) {
		tokens.push({
			text: sentence.slice(lastIndex),
			isWord: false,
			normalized: "",
			start: lastIndex,
		});
	}

	return tokens;
}

/**
 * Tách đoạn văn bản thô thành từng câu để hỗ trợ nhập bài đọc ngoại tuyến.
 */
export function splitRawTextToSentences(rawText: string): string[] {
	const cleaned = rawText.replace(/\r\n/g, "\n").trim();
	if (!cleaned) {
		return [];
	}

	return cleaned.split(/\n+/).flatMap((paragraph) =>
		paragraph
			.split(/(?<=[.!?])\s+/)
			.map((s) => s.trim())
			.filter(Boolean),
	);
}
