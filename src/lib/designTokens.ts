/**
 * Design tokens lấy trực tiếp từ bundle EWA (app.appewa.com).
 * Nguồn: craft-anything findings fnd_1..fnd_5 (evidence ev_cc9bdb71…, ev_0e03e400…).
 */

/** Số đo đo trực tiếp bằng CDP trên giao diện đã đăng nhập của EWA. */
export const EWA_TYPOGRAPHY = {
	fontApp: "'SF Pro Rounded', system-ui, sans-serif",
	fontReader: 'Charter, Cambria, "Times New Roman", Georgia, serif',
	size: {
		body: 17,
		subheadline: 15,
		footnote: 13,
		caption: 12,
		title2: 20,
		title1: 22,
		chapterTitle: 32,
	},
	lineHeight: {
		body: 20,
		subheadline: 18,
		footnote: 16,
		title2: 24,
		title1: 26,
		chapterTitle: 35,
	},
	/** Khổ nội dung: 680 cho danh sách/nút, 520 cho trang chi tiết, 544 cho cột đọc. */
	container: { wide: 680, detail: 520, reader: 544 },
	/** Câu trong trình đọc: chữ 20, dòng cách 29, hai câu cách nhau 37. */
	reader: { fontSize: 20, lineHeight: 29, paragraphGap: 37 },
} as const;

export const EWA_TOKENS = {
	colors: {
		background: "#FFFFFF",
		backgroundAlt: "#EFF3F6",
		textPrimary: "#000000",
		textSecondary: "#75808F",
		textTertiary: "#98A3B1",
		blue: "#009FF5",
		blueStrong: "#007CBF",
		blueSoft: "#D9F1FE",
		purple: "#A45CFF",
		purpleSoft: "#F6EBFD",
		red: "#FF4C22",
		orange: "#F57200",
		yellow: "#FFCC00",
		green: "#77C93C",
		neutral10: "#F8FAFB",
		neutral20: "#EFF3F6",
		neutral30: "#D5DBE3",
		neutral40: "#98A3B1",
		neutral50: "#75808F",
		neutral60: "#404B59",
		neutral80: "#272A31",
	},
	fontFamily: "'SF Pro Rounded', system-ui, sans-serif",
	radii: { rad2: 8, rad3: 12, rad4: 16, rad5: 20 },
	spacing: { space1: 4, space2: 8, space3: 12, space4: 16, space5: 20, space6: 24 },
	/** Khổ nội dung tối đa EWA dùng cho reader/trang nội dung. */
	container: 680,
} as const;

/** Cỡ chữ reader EWA (12→26, mặc định 20). */
export const READER_FONT_SIZES = [12, 14, 16, 18, 20, 22, 24, 26] as const;

/** Tốc độ đọc EWA (0.5x→1.5x, mặc định 1). */
export const READER_AUDIO_SPEEDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5] as const;

export const DEFAULT_READER_FONT_SIZE = 20;
