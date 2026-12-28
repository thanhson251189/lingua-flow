export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1";

export type CoverAccent = "amber" | "emerald" | "indigo" | "rose";

export type ReaderTheme = "light" | "sepia" | "dark";

/** Gợi ý nghĩa một từ đi kèm câu, lấy sẵn từ dữ liệu thư viện EWA. */
export interface WordHint {
	word: string;
	partOfSpeech: string;
	translation: string;
	ipa: string;
	textStart: number;
}

export interface Sentence {
	id: string;
	original: string;
	translation: string;
	words?: WordHint[];
	/** Tiêu đề sách/chương nằm ngay trong dòng đọc (EWA không tách chương). */
	isHeading?: boolean;
	/** 1 = tên sách, 2 = tên chương; dùng để chọn cỡ chữ hiển thị. */
	headingLevel?: number;
	/** Mốc bắt đầu của câu trong file audio (mili giây, lấy từ playmap EWA). */
	audioStart?: number;
	/** Mốc kết thúc thật của câu trong file audio (mili giây, lấy từ playmap EWA). */
	audioEnd?: number;
}

export interface Chapter {
	id: string;
	orderIndex: number;
	title: string;
	sentences: Sentence[];
}

export interface Book {
	id: string;
	title: string;
	author: string;
	description: string;
	level: CefrLevel;
	sourceLang: string;
	targetLang: string;
	coverAccent: CoverAccent;
	/** Sách lấy từ thư viện EWA, nội dung tải lazy từ catalog/appewa/books. */
	isAppewa?: boolean;
	form?: string;
	coverUrl?: string | null;
	/** Bìa độ phân giải cao hơn cho trang chi tiết (504×800). */
	coverUrlLarge?: string | null;
	/** File MP3 đọc sẵn của EWA (stream từ CDN, không lưu bản sao). */
	audioUrl?: string | null;
	/** Bộ sách cùng tựa khác cấp độ do EWA quy định (chính xác hơn gom theo tựa). */
	bookSetId?: string | null;
	/** Số liệu EWA công bố: thời gian đọc, số từ, kiểu giọng đọc. */
	infographic?: {
		readTime?: string;
		wordsCount?: string;
		voiceActing?: string;
	} | null;
	sentenceCount?: number;
	chapters: Chapter[];
	createdAt: string;
}

/** 0 New, 1 Learning, 2 Review, 3 Relearning — khớp enum State của ts-fsrs. */
export type SrsStateValue = 0 | 1 | 2 | 3;

/** Trạng thái thẻ FSRS được serialize (không lưu Date trong localStorage/Supabase). */
export interface SrsCardState {
	due: string;
	stability: number;
	difficulty: number;
	elapsedDays: number;
	scheduledDays: number;
	learningSteps: number;
	reps: number;
	lapses: number;
	state: SrsStateValue;
	lastReview?: string;
}

export type ReviewMode = "flashcard" | "meaning" | "cloze" | "word" | "listen" | "spell" | "tutor";

/** Một lần chấm từ: ghi đủ trước/sau để thống kê retention, leech và tối ưu sau này. */
export interface WordReviewLog {
	id: string;
	wordKey: string;
	reviewedAt: string;
	rating: 1 | 2 | 3 | 4;
	stateBefore: SrsStateValue;
	dueBefore: string;
	scheduledDaysBefore: number;
	elapsedDays: number;
	stabilityBefore: number;
	difficultyBefore: number;
	stabilityAfter: number;
	difficultyAfter: number;
	dueAfter: string;
	scheduledDaysAfter: number;
	durationMs?: number;
	mode?: ReviewMode;
	source: "manual" | "auto";
	early: boolean;
	undone?: boolean;
}

export interface SavedWord {
	id: string;
	word: string;
	normalizedWord: string;
	translation: string;
	ipa: string;
	partOfSpeech: string;
	contextSentence: string;
	bookId?: string;
	/** Trường SM-2 cũ — được giữ để tương thích UI/Supabase; sau migration là giá trị suy ra từ SRS. */
	masteryLevel: number;
	nextReviewAt: string;
	intervalDays: number;
	easeFactor: number;
	createdAt: string;
	/** Trạng thái FSRS; từ cũ chưa có sẽ được migration điền khi đọc. */
	srs?: SrsCardState;
	srsUpdatedAt?: string;
	srsSchema?: 1;
}

export interface ReadingProgress {
	bookId: string;
	chapterId: string;
	sentenceIndex: number;
	percent: number;
	updatedAt: string;
}

export interface WordLookupResult {
	word: string;
	translation: string;
	ipa: string;
	partOfSpeech: string;
	example: string;
	source: "cache" | "ai" | "dictionary" | "fallback";
}

export interface PhraseBreakdown {
	phrase: string;
	meaning: string;
	type: string;
}

export interface SentenceExplanation {
	translation: string;
	grammarPoints: string[];
	phrases: PhraseBreakdown[];
	source: "ai" | "cache";
}

export interface AppSettings {
	speechRate: number;
	readerTheme: ReaderTheme;
	fontSize: number;
	geminiApiKey: string;
	voiceLang: string;
	/** voiceURI của giọng đã chọn; rỗng thì tự chọn giọng tự nhiên nhất theo ngôn ngữ. */
	voiceUri: string;
	/** Số câu tối đa mỗi đợt khi dịch chương bằng AI (20–120). */
	translateBatchSize: number;
	/** Tự lật trang/cuộn đoạn văn tới câu đang nghe (vắng = bật). */
	readerFollowAudio?: boolean;
	/** Hiện dải câu đang nghe phía trên thanh điều khiển đáy (vắng = bật). */
	readerShowCurrentSentence?: boolean;
	/** Trọng số FSRS-6 đã tối ưu từ lịch sử ôn trên máy (21 số); vắng = mặc định. */
	fsrsWeights?: number[];
	/** Thời điểm tối ưu trọng số gần nhất (ISO). */
	fsrsOptimizedAt?: string;
	/** Giới hạn số từ ôn FSRS mỗi ngày (0 hoặc vắng = không giới hạn). */
	dailyReviewLimit?: number;
}
