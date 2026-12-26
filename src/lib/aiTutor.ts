import { type AiTransport, asTrimmedText, defaultAiTransport, errorMessage } from "./aiTransport";
import { lemmatizeCandidates } from "./lemma";
import { normalizeWord } from "./text";
import type { TutorFocusWord } from "./tutorEvidence";

export type TutorCorrectionType = "grammar" | "vocabulary" | "spelling" | "naturalness";

export interface TutorCorrection {
	/** Cụm nguyên văn trong câu trả lời của học viên (đã kiểm tra là chuỗi con). */
	original: string;
	correction: string;
	explanation: string;
	type: TutorCorrectionType;
}

export interface TutorUsedWord {
	/** Từ mục tiêu (hiển thị) mà LLM cho rằng người học đã dùng đúng. */
	word: string;
	normalizedWord: string;
	/** Cụm nguyên văn trong câu trả lời, đã được kiểm tra là chuỗi con. */
	quote: string;
	/** false khi từ vừa xuất hiện trong câu hỏi/câu mẫu hoặc người học đang mở gợi ý. */
	independent: boolean;
}

export interface TutorReviewOptions {
	focusWords?: readonly TutorFocusWord[];
	/** Văn bản trợ lý đã nói/gợi ý trong lượt này; dùng để hạ bằng chứng xuống assisted. */
	assistedText?: string;
}

export interface TutorReview {
	score: number;
	feedback: string;
	improved: string;
	/** Tối đa 1 lỗi chính theo hợp đồng; có thể rỗng nếu câu đã ổn. */
	corrections: TutorCorrection[];
	note?: string;
	/** Từ đến hạn người học đã dùng; chỉ có khi có focusWords và LLM trả bằng chứng hợp lệ. */
	usedWords?: TutorUsedWord[];
}

export interface TutorReviewOutcome {
	review: TutorReview | null;
	error?: string;
}

const TUTOR_CORRECTION_TYPES: readonly TutorCorrectionType[] = [
	"grammar",
	"vocabulary",
	"spelling",
	"naturalness",
];

/**
 * Validate phản hồi tutor từ JSON model: clamp điểm, cắt chuỗi dài, chỉ giữ
 * correction thực sự là chuỗi con trong câu trả lời để UI không tô sai chỗ.
 */
export function normalizeTutorReview(
	raw: Record<string, unknown>,
	answer: string,
	options: TutorReviewOptions = {},
): TutorReview | null {
	const feedback = asTrimmedText(raw.feedback, 600);
	if (!feedback) return null;
	const numericScore = Number(raw.score);
	const score = Number.isFinite(numericScore)
		? Math.max(0, Math.min(10, Math.round(numericScore)))
		: 0;
	const improved = asTrimmedText(raw.improved, 500) || answer.trim();
	const corrections: TutorCorrection[] = [];
	if (Array.isArray(raw.corrections)) {
		for (const item of raw.corrections) {
			if (!item || typeof item !== "object" || Array.isArray(item)) continue;
			const rec = item as Record<string, unknown>;
			const original = asTrimmedText(rec.original, 200);
			const correction = asTrimmedText(rec.correction, 200);
			const explanation = asTrimmedText(rec.explanation, 400);
			if (!original || !correction || original === correction) continue;
			if (!answer.toLowerCase().includes(original.toLowerCase())) continue;
			const type = TUTOR_CORRECTION_TYPES.includes(rec.type as TutorCorrectionType)
				? (rec.type as TutorCorrectionType)
				: "grammar";
			corrections.push({ original, correction, explanation, type });
			if (corrections.length >= 3) break;
		}
	}
	const note = asTrimmedText(raw.note, 240);
	const usedWords = normalizeUsedWords(raw.usedWords, answer, options);
	return {
		score,
		feedback,
		improved,
		corrections,
		...(note ? { note } : {}),
		...(usedWords.length > 0 ? { usedWords } : {}),
	};
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Quote phải chứa đúng từ mục tiêu (kể cả biến thể như went→go, studied→study), không khớp chuỗi con. */
function quoteContainsFocusWord(quote: string, rawTarget: string): boolean {
	const target = normalizeWord(rawTarget);
	if (!target) return false;
	const lowered = quote.replaceAll("’", "'").toLowerCase();
	const boundary = new RegExp(`(^|[^a-z0-9])${escapeRegExp(target)}(?=$|[^a-z0-9])`, "i");
	if (boundary.test(lowered)) return true;
	if (target.includes(" ")) return false;
	const tokens = lowered.match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
	return tokens.some(
		(token) =>
			lemmatizeCandidates(token).includes(target) || lemmatizeCandidates(target).includes(token),
	);
}

/** Kiểm tra bằng chứng dùng từ của LLM; không tin quote nếu không có trong câu người học. */
function normalizeUsedWords(
	raw: unknown,
	answer: string,
	options: TutorReviewOptions,
): TutorUsedWord[] {
	if (!Array.isArray(raw) || !options.focusWords || options.focusWords.length === 0) {
		return [];
	}
	const focusByKey = new Map(
		options.focusWords.map((item) => [item.normalizedWord.toLowerCase(), item] as const),
	);
	const answerLower = answer.toLowerCase();
	const assistedLower = (options.assistedText ?? "").toLowerCase();
	const result: TutorUsedWord[] = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const rec = item as Record<string, unknown>;
		const key = asTrimmedText(rec.word, 80).toLowerCase();
		const focus = focusByKey.get(key);
		const quote = asTrimmedText(rec.quote, 240);
		if (!focus || quote.length < 2 || !answerLower.includes(quote.toLowerCase())) continue;
		if (!quoteContainsFocusWord(quote, focus.normalizedWord || focus.word)) continue;
		if (result.some((entry) => entry.normalizedWord === focus.normalizedWord)) continue;
		// Câu hỏi, câu mẫu hoặc gợi ý có từ mục tiêu → người học đang được hỗ trợ, không phải tự nhớ.
		const assisted =
			assistedLower.includes(focus.word.toLowerCase()) ||
			assistedLower.includes(focus.normalizedWord.toLowerCase());
		result.push({
			word: focus.word,
			normalizedWord: focus.normalizedWord,
			quote,
			independent: !assisted,
		});
		if (result.length >= 3) break;
	}
	return result;
}

/**
 * Nhận xét câu trả lời của người học trong hội thoại với gia sư AI.
 * Hợp đồng: CEFR/register giữ đúng trình độ; trả lời trước — sửa tối đa 1 lỗi chính;
 * correction tách khỏi câu trả lời, chỉ giữ nếu "original" xuất hiện đúng trong câu.
 * Trả kèm thông điệp lỗi nếu có API key nhưng gọi AI thất bại để UI báo người dùng
 * thay vì âm thầm chấm offline.
 */
export async function reviewTutorAnswer({
	question,
	answer,
	level = "B1",
	geminiApiKey,
	focusWords,
	assistedText,
	transport = defaultAiTransport,
}: {
	question: string;
	answer: string;
	level?: string;
	geminiApiKey?: string;
	focusWords?: readonly TutorFocusWord[];
	assistedText?: string;
	transport?: AiTransport;
}): Promise<TutorReviewOutcome> {
	const key = geminiApiKey?.trim();
	if (!key || !answer.trim()) {
		return { review: null };
	}

	const focus = (focusWords ?? []).slice(0, 5);
	const focusLines =
		focus.length > 0
			? [
					"Từ người học đang đến hạn (chỉ gợi ý dùng khi tự nhiên, không đổi chủ đề, không liệt kê đáp án): " +
						focus.map((item) => JSON.stringify(item.word)).join(", ") +
						".",
					"- usedWords: tối đa 3 mục {word, quote}; word phải thuộc danh sách trên; quote là cụm NGUYÊN VĂN có trong câu trả lời của học viên và chứa đúng từ đó. Không bịa; không dùng thì [].",
				]
			: ["- usedWords: [] (không có từ mục tiêu trong lượt này)."];
	const prompt = [
		"Bạn là gia sư tiếng Anh thân thiện cho người Việt.",
		"Trình độ người học: " +
			level +
			". Giữ từ vựng và cấu trúc vừa sức trình độ này; khích lệ, không chê giọng/địa phương.",
		`Câu hỏi của gia sư: ${JSON.stringify(question)}`,
		`Câu trả lời của học viên: ${JSON.stringify(answer)}`,
		...focusLines,
		"Hợp đồng phản hồi (bắt buộc):",
		"- Trả lời điều người học vừa nói trước, không lặp lại nguyên câu hỏi.",
		"- feedback: 1–2 câu tiếng Việt, nêu điều làm tốt và điều cần sửa (nếu có).",
		"- corrections: tối đa 1 lỗi quan trọng nhất; câu đã tự nhiên thì []. Mỗi lỗi gồm original (cụm NGUYÊN VĂN có trong câu trả lời), correction (bản sửa), explanation (tiếng Việt ngắn), type (grammar|vocabulary|spelling|naturalness). Không bịa lỗi không có trong câu.",
		"- improved: một câu tiếng Anh hoàn chỉnh, tự nhiên hơn; nếu đã ổn thì giữ nguyên câu trả lời.",
		"- note: mẹo ngắn tiếng Việt (tuỳ chọn, bỏ nếu không cần).",
		"- score: số 0–10.",
		'Chỉ trả về JSON hợp lệ: {"score": number, "feedback": string, "improved": string, "corrections":[{"original": string, "correction": string, "explanation": string, "type": "grammar"|"vocabulary"|"spelling"|"naturalness"}], "note": string, "usedWords":[{"word": string, "quote": string}]}',
	].join("\n");

	try {
		let parsed = await transport.callGeminiJson<Record<string, unknown>>(key, prompt, 0.4);
		let review = normalizeTutorReview(parsed, answer, { focusWords, assistedText });
		if (!review) {
			// Một lần thử lại với nhắc định dạng rõ hơn; lỗi JSON hoàn toàn đã được callGeminiJson thử model khác.
			parsed = await transport.callGeminiJson<Record<string, unknown>>(
				key,
				prompt +
					"\nLần trước JSON thiếu feedback hoặc sai cấu trúc. Hãy trả lại đúng JSON đã mô tả.",
				0.2,
			);
			review = normalizeTutorReview(parsed, answer, { focusWords, assistedText });
		}
		if (!review) {
			return {
				review: null,
				error: "AI không trả về nhận xét hợp lệ, đang dùng đánh giá cơ bản.",
			};
		}
		return { review };
	} catch (error) {
		const message = errorMessage(error, "Không kết nối được với dịch vụ AI.");
		console.warn("Gemini không nhận xét được câu trả lời, dùng nhận xét offline:", message);
		return { review: null, error: `${message} Đang tạm dùng nhận xét cơ bản.` };
	}
}
