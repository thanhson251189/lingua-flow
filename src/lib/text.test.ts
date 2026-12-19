import { describe, expect, it } from "vitest";
import type { SavedWord } from "../types/models";
import { createSavedWord, foldSearchText, mergeSavedWord } from "./text";

function wordWithProgress(overrides: Partial<SavedWord> = {}): SavedWord {
	return {
		...createSavedWord({
			word: "improve",
			translation: "cải thiện",
			nowIso: "2026-12-01T00:00:00.000Z",
		}),
		masteryLevel: 3,
		intervalDays: 12,
		nextReviewAt: "2026-12-13T00:00:00.000Z",
		createdAt: "2026-11-01T00:00:00.000Z",
		srsUpdatedAt: "2026-12-01T00:00:00.000Z",
		srsSchema: 1,
		srs: {
			due: "2026-12-13T00:00:00.000Z",
			stability: 12,
			difficulty: 5.2,
			elapsedDays: 4,
			scheduledDays: 12,
			learningSteps: 0,
			reps: 6,
			lapses: 1,
			state: 2,
			lastReview: "2026-12-01T00:00:00.000Z",
		},
		...overrides,
	};
}

describe("foldSearchText", () => {
	it("bỏ dấu tiếng Việt để gõ không dấu vẫn khớp", () => {
		expect(foldSearchText("Đi làm")).toBe("di lam");
		expect(foldSearchText("đi làm").includes(foldSearchText("di lam"))).toBe(true);
		expect(foldSearchText("Từ vựng khó nhớ").includes(foldSearchText("tu vung"))).toBe(true);
		expect(foldSearchText("Cải thiện").includes(foldSearchText("cai thien"))).toBe(true);
	});

	it("giữ nguyên chữ không dấu và chữ hoa/thường đều thành chữ thường", () => {
		expect(foldSearchText("Improve EVERY day")).toBe("improve every day");
		expect(foldSearchText("")).toBe("");
	});
});

describe("mergeSavedWord", () => {
	it("giữ nguyên toàn bộ tiến độ SRS của từ đã có trong sổ", () => {
		const existing = wordWithProgress();
		const incoming = createSavedWord({
			word: "improve",
			translation: "cải thiện",
			contextSentence: "Try to improve every day.",
			bookId: "book-1",
			nowIso: "2026-12-19T00:00:00.000Z",
		});

		const merged = mergeSavedWord(existing, incoming);

		expect(merged.id).toBe(existing.id);
		expect(merged.createdAt).toBe(existing.createdAt);
		expect(merged.masteryLevel).toBe(3);
		expect(merged.intervalDays).toBe(12);
		expect(merged.nextReviewAt).toBe(existing.nextReviewAt);
		expect(merged.srs).toEqual(existing.srs);
		expect(merged.srsUpdatedAt).toBe(existing.srsUpdatedAt);
		expect(merged.srsSchema).toBe(1);
	});

	it("bù các trường bản cũ đang trống nhưng không đè trường đã có", () => {
		const existing = wordWithProgress({
			ipa: "",
			partOfSpeech: "",
			contextSentence: "",
			bookId: undefined,
		});
		const incoming = createSavedWord({
			word: "improve",
			translation: "nghĩa khác",
			ipa: "/ɪmˈpruːv/",
			partOfSpeech: "verb",
			contextSentence: "Try to improve every day.",
			bookId: "book-1",
			nowIso: "2026-12-19T00:00:00.000Z",
		});

		const merged = mergeSavedWord(existing, incoming);

		expect(merged.translation).toBe("cải thiện");
		expect(merged.ipa).toBe("/ɪmˈpruːv/");
		expect(merged.partOfSpeech).toBe("verb");
		expect(merged.contextSentence).toBe("Try to improve every day.");
		expect(merged.bookId).toBe("book-1");
	});

	it("không đổi gì khi bản cũ đã đủ thông tin", () => {
		const existing = wordWithProgress({
			ipa: "/ɪmˈpruːv/",
			partOfSpeech: "verb",
			contextSentence: "Try to improve every day.",
			bookId: "book-1",
		});
		const incoming = createSavedWord({
			word: "improve",
			translation: "nghĩa mới",
			ipa: "/x/",
			partOfSpeech: "noun",
			contextSentence: "Câu mới",
			bookId: "book-2",
			nowIso: "2026-12-19T00:00:00.000Z",
		});

		expect(mergeSavedWord(existing, incoming)).toEqual(existing);
	});
});
