import type { Sentence } from "../types/models";
import { type AiTransport, defaultAiTransport, EDGE_CHAPTER_TIMEOUT_MS } from "./aiTransport";
import { mergeSentenceTranslations, saveLocalChapterTranslation } from "./catalog";
import { TRANSLATE_BATCH_RANGE } from "./storage";
import { isCloudId } from "./syncEngine";

export interface TranslateChapterOptions {
	bookId: string;
	bookTitle: string;
	chapterId?: string;
	isCatalog?: boolean;
	chapterIndex: number;
	sentences: Sentence[];
	sourceLang?: string;
	targetLang?: string;
	geminiApiKey?: string;
	/** Số câu tối đa mỗi đợt dịch (20–120, cấu hình trong Cài đặt). */
	batchSize?: number;
	/** Gọi sau mỗi đợt dịch xong để UI cập nhật tiến độ và hiển thị ngay bản dịch đã có. */
	onProgress?: (progress: {
		completedBatches: number;
		totalBatches: number;
		translatedSentences: number;
		totalSentences: number;
		sentences: Sentence[];
	}) => void;
	transport?: AiTransport;
}

function clampBatchSize(value: number | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return TRANSLATE_BATCH_RANGE.defaultValue;
	}
	return Math.max(
		TRANSLATE_BATCH_RANGE.min,
		Math.min(TRANSLATE_BATCH_RANGE.max, Math.round(value)),
	);
}

async function translateBatchViaGemini(
	transport: AiTransport,
	apiKey: string,
	bookTitle: string,
	batch: Sentence[],
	sourceLang: string,
	targetLang: string,
): Promise<Sentence[]> {
	const numbered = batch.map((s, idx) => `${idx + 1}. ${s.original}`).join("\n");
	const prompt = [
		`Bạn là dịch giả văn học chuyên nghiệp. Đọc toàn bộ đoạn truyện "${bookTitle}" dưới đây để nắm mạch truyện, giọng điệu và xưng hô, sau đó dịch từng câu từ ${sourceLang} sang ${targetLang}.`,
		`Yêu cầu:`,
		`- Văn phong thuần Việt tự nhiên, mượt mà, giàu cảm xúc; tránh dịch sát chữ khô cứng.`,
		`- Thống nhất đại từ xưng hô xuyên suốt cả đoạn.`,
		`- Giữ ĐÚNG số lượng ${batch.length} câu theo đúng thứ tự đầu vào.`,
		`Danh sách câu gốc:\n${numbered}`,
		`Chỉ trả về JSON hợp lệ: {"translations": string[]} (mảng đúng ${batch.length} phần tử).`,
	].join("\n");

	const parsed = await transport.callGeminiJson<{ translations?: unknown }>(apiKey, prompt, 0.3);
	const rawTranslations = Array.isArray(parsed.translations) ? parsed.translations : [];
	if (rawTranslations.length !== batch.length) {
		throw new Error("Gemini API không trả về đủ bản dịch cho chương này.");
	}

	return batch.map((s, idx) => {
		const item = rawTranslations[idx];
		const text = typeof item === "string" ? item.trim() : "";
		return {
			...s,
			translation: text || s.translation || "",
		};
	});
}

/**
 * Dịch song ngữ trọn vẹn 1 chương theo từng đợt (số câu/đợt cấu hình trong Cài đặt),
 * ưu tiên Supabase Edge Function, fallback sang Gemini API cá nhân.
 * Lưu tiến độ cục bộ sau mỗi đợt để lỡ mất mạng giữa chừng không mất công đã dịch.
 */
export async function translateChapterSentences({
	bookId,
	bookTitle,
	chapterId,
	isCatalog = false,
	chapterIndex,
	sentences,
	sourceLang = "en",
	targetLang = "vi",
	geminiApiKey,
	batchSize,
	onProgress,
	transport = defaultAiTransport,
}: TranslateChapterOptions): Promise<Sentence[]> {
	if (sentences.length === 0) {
		return [];
	}

	const size = clampBatchSize(batchSize);
	const bookSlug = isCatalog ? bookId : undefined;
	const cloudChapterId = !isCatalog && chapterId && isCloudId(chapterId) ? chapterId : undefined;
	const useEdge = Boolean((bookSlug || cloudChapterId) && (await transport.canInvokeEdge()));
	const apiKey = geminiApiKey?.trim() ?? "";

	if (!useEdge && !apiKey) {
		throw new Error(
			"Chưa có Gemini API Key. Hãy thêm khóa miễn phí trong Cài đặt hoặc đăng nhập tài khoản để dịch chương này.",
		);
	}

	// Chỉ dịch các câu chưa có bản dịch (nhưng vẫn giữ nguyên thứ tự gốc khi ghép lại).
	const pendingIndices: number[] = [];
	for (let idx = 0; idx < sentences.length; idx += 1) {
		if (!sentences[idx]?.translation?.trim()) {
			pendingIndices.push(idx);
		}
	}
	if (pendingIndices.length === 0) {
		return sentences;
	}

	const isSingleFullChapter =
		pendingIndices.length === sentences.length && sentences.length <= size;
	const batches: number[][] = [];
	for (let start = 0; start < pendingIndices.length; start += size) {
		batches.push(pendingIndices.slice(start, start + size));
	}

	const working: Sentence[] = sentences.map((sentence) => ({ ...sentence }));

	for (let batchIdx = 0; batchIdx < batches.length; batchIdx += 1) {
		const indexGroup = batches[batchIdx] ?? [];
		const batchSentences = indexGroup
			.map((idx) => working[idx])
			.filter((item): item is Sentence => item !== undefined);

		let translatedBatch: Sentence[] | null = null;
		let edgeErrorMessage: string | null = null;

		if (useEdge) {
			const { data, errorMessage } = await transport.invokeEdge<{ sentences?: Sentence[] }>(
				"translate-chapter",
				{
					bookSlug,
					chapterId: isSingleFullChapter ? cloudChapterId : undefined,
					chapterIndex,
					bookTitle,
					sentences: batchSentences.map((s) => ({
						id: s.id,
						original: s.original,
						translation: s.translation,
					})),
					sourceLang,
					targetLang,
					partial: !isSingleFullChapter,
				},
				EDGE_CHAPTER_TIMEOUT_MS,
			);

			if (!errorMessage && data?.sentences?.length === batchSentences.length) {
				translatedBatch = mergeSentenceTranslations(batchSentences, data.sentences);
			} else if (errorMessage) {
				edgeErrorMessage = errorMessage;
				console.warn(
					`Edge Function translate-chapter lỗi ở đợt ${batchIdx + 1}/${batches.length}:`,
					edgeErrorMessage,
				);
			}
		}

		if (!translatedBatch) {
			if (!apiKey) {
				throw new Error(
					edgeErrorMessage ??
						"Không thể dịch chương qua máy chủ AI. Hãy thử lại sau hoặc thêm Gemini API Key trong Cài đặt.",
				);
			}
			translatedBatch = await translateBatchViaGemini(
				transport,
				apiKey,
				bookTitle,
				batchSentences,
				sourceLang,
				targetLang,
			);
		}

		for (let pos = 0; pos < indexGroup.length; pos += 1) {
			const targetIdx = indexGroup[pos];
			const nextSentence = translatedBatch[pos];
			if (targetIdx !== undefined && nextSentence) {
				working[targetIdx] = nextSentence;
			}
		}

		saveLocalChapterTranslation(
			bookId,
			chapterIndex,
			working.map((sentence) => ({
				id: sentence.id,
				original: sentence.original,
				translation: sentence.translation,
			})),
		);

		const translatedCount = working.filter((s) => s.translation.trim().length > 0).length;
		onProgress?.({
			completedBatches: batchIdx + 1,
			totalBatches: batches.length,
			translatedSentences: translatedCount,
			totalSentences: working.length,
			sentences: mergeSentenceTranslations(sentences, working),
		});
	}

	// Với sách cá nhân nhiều đợt không có onProgress callback, vẫn đẩy bản dịch lên bảng chapters.
	// Khi caller truyền onProgress (vd ReaderView), caller sẽ đồng bộ tuần tự qua hàng đợi.
	if (cloudChapterId && !isSingleFullChapter && !onProgress) {
		await transport.updateCloudChapterSentences?.(
			cloudChapterId,
			working.map((s) => ({
				id: s.id,
				original: s.original,
				translation: s.translation,
			})),
		);
	}

	return mergeSentenceTranslations(sentences, working);
}
