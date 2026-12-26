/** Bốn cấp CEFR của bài kiểm tra, xếp từ thấp đến cao. */
export const PLACEMENT_LEVELS = ["A1", "A2", "B1", "B2"] as const;
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

/** Ba nhóm kỹ năng được chấm riêng trong kết quả. */
export const PLACEMENT_SKILLS = ["vocabulary", "grammar", "reading"] as const;
export type PlacementSkill = (typeof PLACEMENT_SKILLS)[number];

export interface PlacementQuestion {
	readonly id: string;
	readonly level: PlacementLevel;
	readonly skill: PlacementSkill;
	/** Với câu đọc hiểu, đoạn văn ngắn nằm ngay đầu question, cách câu hỏi bằng dòng trống. */
	readonly question: string;
	readonly options: readonly [string, string, string, string];
	/** Giá trị đúng; luôn khớp đúng một phần tử của options. */
	readonly answer: string;
	/** Giải thích ngắn bằng tiếng Việt, hiện sau khi chấm. */
	readonly explain: string;
}
