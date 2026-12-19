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

/** Bỏ dấu tiếng Việt (kể cả đ → d) và viết thường để so khớp tìm kiếm không cần gõ dấu. */
export function foldSearchText(raw: string): string {
	return raw
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replaceAll("đ", "d");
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
 * Gộp từ mới lưu vào từ đã có trong sổ mà không làm mất tiến độ SRS: giữ nguyên id, ngày tạo,
 * lịch ôn của bản cũ; chỉ điền thêm các trường bản cũ đang để trống.
 */
export function mergeSavedWord(existing: SavedWord, incoming: SavedWord): SavedWord {
	return {
		...existing,
		translation: existing.translation.trim() ? existing.translation : incoming.translation,
		ipa: existing.ipa.trim() ? existing.ipa : incoming.ipa,
		partOfSpeech: existing.partOfSpeech.trim() ? existing.partOfSpeech : incoming.partOfSpeech,
		contextSentence: existing.contextSentence.trim()
			? existing.contextSentence
			: incoming.contextSentence,
		bookId: existing.bookId || incoming.bookId,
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
