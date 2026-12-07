import type { SavedWord } from "../types/models";

/**
 * Chuẩn hoá từ giống nhau ở mọi nơi (tra từ, sổ từ, từ điển EWA):
 * chữ thường, bỏ dấu câu/nháy thừa ở hai đầu, đổi nháy cong thành nháy thẳng.
 */
export function normalizeWord(raw: string): string {
	return raw
		.trim()
		.replace(/^[^A-Za-zÀ-ỹ]+|[^A-Za-zÀ-ỹ]+$/g, "")
		.replaceAll("’", "'")
		.toLowerCase();
}

/** Tạo một mục SavedWord mới với mặc định SRS thống nhất trên toàn app. */
export function createSavedWord(input: {
	word: string;
	normalizedWord?: string;
	translation: string;
	ipa?: string;
	partOfSpeech?: string;
	contextSentence?: string;
	bookId?: string;
	nowIso?: string;
}): SavedWord {
	const now = input.nowIso ?? new Date().toISOString();
	return {
		id: `word-${crypto.randomUUID()}`,
		word: input.word,
		normalizedWord: input.normalizedWord ?? normalizeWord(input.word),
		translation: input.translation,
		ipa: input.ipa ?? "",
		partOfSpeech: input.partOfSpeech ?? "",
		contextSentence: input.contextSentence ?? "",
		bookId: input.bookId,
		masteryLevel: 0,
		nextReviewAt: now,
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: now,
	};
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
