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
	/** Mốc bắt đầu/kết thúc của câu trong file audio (mili giây, lấy từ playmap EWA). */
	audioStart?: number;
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
	isCatalog?: boolean;
	/** Sách lấy từ thư viện EWA, nội dung tải lazy từ catalog/appewa/books. */
	isAppewa?: boolean;
	form?: string;
	coverUrl?: string | null;
	/** Bìa độ phân giải cao hơn cho trang chi tiết (504×800). */
	coverUrlLarge?: string | null;
	posterUrl?: string | null;
	/** File MP3 đọc sẵn của EWA (stream từ CDN, không lưu bản sao). */
	audioUrl?: string | null;
	audioHlsUrl?: string | null;
	audioDurationMs?: number | null;
	/** Mã revision của nội dung EWA — dùng để biết nội dung có thay đổi không. */
	revision?: string | null;
	/** Bộ sách cùng tựa khác cấp độ do EWA quy định (chính xác hơn gom theo tựa). */
	bookSetId?: string | null;
	/** Số liệu EWA công bố: thời gian đọc, số từ, kiểu giọng đọc. */
	infographic?: {
		readTime?: string;
		wordsCount?: string;
		wordsCountLevel?: string;
		voiceActing?: string;
	} | null;
	isFree?: boolean;
	isOriginal?: boolean;
	sentenceCount?: number;
	chapters: Chapter[];
	createdAt: string;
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
	masteryLevel: number;
	nextReviewAt: string;
	intervalDays: number;
	easeFactor: number;
	createdAt: string;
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

export interface AppSettings {
	speechRate: number;
	readerTheme: ReaderTheme;
	fontSize: number;
	geminiApiKey: string;
	voiceLang: string;
	/** voiceURI của giọng đã chọn; rỗng thì tự chọn giọng tự nhiên nhất theo ngôn ngữ. */
	voiceUri: string;
}
