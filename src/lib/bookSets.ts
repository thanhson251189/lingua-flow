import type { Book, CefrLevel } from "../types/models";

/** Một tựa sách gồm nhiều bản khác cấp độ (EWA phát hành bản A2, B2… nội dung và audio riêng). */
interface BookSet {
	key: string;
	title: string;
	author: string;
	variants: Book[];
}

/** Thứ tự cấp độ CEFR từ thấp tới cao — nguồn duy nhất cho cả app. */
export const CEFR_LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];

/** Nhãn cấp độ theo cách EWA gọi trong bảng "Chọn cấp độ khó". */
export const LEVEL_LABELS: Record<CefrLevel, string> = {
	A1: "Mới bắt đầu",
	A2: "Cơ bản",
	B1: "Trung cấp",
	B2: "Khá tốt",
	C1: "Nâng cao",
};

/** Màu 4 vạch cấp độ trong bảng chọn. */
export const LEVEL_COLORS: Record<CefrLevel, string> = {
	A1: "#77c93c",
	A2: "#009ff5",
	B1: "#f57200",
	B2: "#ff4c22",
	C1: "#a45cff",
};

export function levelRank(level: CefrLevel): number {
	const index = CEFR_LEVELS.indexOf(level);
	return index < 0 ? CEFR_LEVELS.length : index;
}

/**
 * Khóa gom nhóm: sách EWA gom theo `bookSetId` do chính EWA quy định (chính xác, không bị
 * tách thẻ khi các bản cấp độ có tiêu đề khác nhau); sách cũ không có bookSetId thì gom theo
 * tựa + tác giả; sách người dùng tự tạo đứng riêng.
 */
export function bookSetKeyOf(book: Book): string {
	if (!book.isAppewa) {
		return `id:${book.id}`;
	}
	if (book.bookSetId) {
		return `set:${book.bookSetId}`;
	}
	return `${book.title.trim().toLowerCase()}|${book.author.trim().toLowerCase()}`;
}

/** Gom danh sách sách phẳng thành các bộ, mỗi bộ xếp bản cấp thấp trước. */
export function groupBooksInto(books: Book[]): BookSet[] {
	const sets = new Map<string, BookSet>();

	for (const book of books) {
		if (!book.title.trim()) {
			continue;
		}
		const key = bookSetKeyOf(book);
		const existing = sets.get(key);
		if (existing) {
			existing.variants.push(book);
			continue;
		}
		sets.set(key, { key, title: book.title, author: book.author, variants: [book] });
	}

	for (const set of sets.values()) {
		set.variants.sort((a, b) => levelRank(a.level) - levelRank(b.level));
	}

	return [...sets.values()];
}

/** Bản đại diện hiển thị ngoài thư viện: ưu tiên bản có file đọc, sau đó bản cấp thấp nhất. */
export function pickDisplayVariant(set: BookSet): Book | null {
	return set.variants.find((book) => book.audioUrl) ?? set.variants[0] ?? null;
}
