import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CourseIndex } from "./courseCatalog";
import {
	type CourseProgress,
	completeCourseLesson,
	emptyCourseProgress,
	isLessonCompleted,
	isLessonUnlocked,
	lessonReward,
	lessonStars,
	loadCourseProgress,
	loadCourseViewMode,
	mergeCourseProgress,
	nextLesson,
	saveCourseViewMode,
	sectionStats,
} from "./courseProgress";

class MemoryStorage implements Storage {
	private store = new Map<string, string>();
	get length(): number {
		return this.store.size;
	}
	clear(): void {
		this.store.clear();
	}
	getItem(key: string): string | null {
		return this.store.get(key) ?? null;
	}
	key(index: number): string | null {
		return [...this.store.keys()][index] ?? null;
	}
	removeItem(key: string): void {
		this.store.delete(key);
	}
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}
}

function buildIndex(): CourseIndex {
	const lesson = (id: string) => ({
		id,
		title: id,
		kind: "common",
		number: 1,
		passScore: 0,
		exerciseCount: 5,
		image: null,
	});
	return {
		version: 1,
		roadmapId: "test",
		exportedAt: "2026-01-01T00:00:00.000Z",
		sections: [
			{
				id: "s1",
				number: 0,
				title: "Section 1",
				description: "",
				goal: "",
				level: "initial",
				levelLabel: "Mới bắt đầu",
				cefr: "A1",
				image: null,
				units: [
					{
						id: "u1",
						number: 1,
						title: "Unit 1",
						image: null,
						backgroundImage: null,
						lessons: [lesson("l1"), lesson("l2")],
					},
					{
						id: "u2",
						number: 2,
						title: "Unit 2",
						image: null,
						backgroundImage: null,
						lessons: [lesson("l3")],
					},
				],
			},
			{
				id: "s2",
				number: 1,
				title: "Section 2",
				description: "",
				goal: "",
				level: "beginner",
				levelLabel: "Cơ bản",
				cefr: "A2",
				image: null,
				units: [
					{
						id: "u3",
						number: 1,
						title: "Unit 3",
						image: null,
						backgroundImage: null,
						lessons: [lesson("l4")],
					},
				],
			},
		],
	};
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("lộ trình khóa học EWA", () => {
	it("chặng đầu mở sẵn, chặng sau chỉ mở khi chặng trước học xong", () => {
		const index = buildIndex();
		const progress = emptyCourseProgress();
		expect(isLessonUnlocked(index, progress, "l1")).toBe(true);
		expect(isLessonUnlocked(index, progress, "l2")).toBe(true);
		expect(isLessonUnlocked(index, progress, "l3")).toBe(false);
		const afterFirst = completeCourseLesson(index, progress, "l1", 80).progress;
		const afterUnit1 = completeCourseLesson(index, afterFirst, "l2", 80).progress;
		expect(isLessonUnlocked(index, afterUnit1, "l3")).toBe(true);
	});

	it("bài đầu của section khác vẫn mở để học thử", () => {
		const index = buildIndex();
		expect(isLessonUnlocked(index, emptyCourseProgress(), "l4")).toBe(true);
	});

	it("điểm dưới 60% không tính hoàn thành và không thưởng", () => {
		const index = buildIndex();
		const outcome = completeCourseLesson(index, emptyCourseProgress(), "l1", 40);
		expect(outcome.progress.lessons.l1).toBeUndefined();
		expect(outcome.reward).toEqual({ xp: 0, coins: 0 });
	});

	it("chỉ nâng điểm cao nhất, không hạ điểm cũ và không farm thưởng vô hạn khi làm lại", () => {
		const index = buildIndex();
		const first = completeCourseLesson(index, emptyCourseProgress(), "l1", 90);
		expect(first.reward).toEqual({ xp: 15, coins: 3 });
		const second = completeCourseLesson(index, first.progress, "l1", 95);
		expect(second.progress.lessons.l1).toBe(95);
		expect(second.reward).toEqual({ xp: 0, coins: 0 });
	});

	it("làm lại nâng từ 70% lên 95% chỉ cộng phần chênh thưởng", () => {
		const index = buildIndex();
		const first = completeCourseLesson(index, emptyCourseProgress(), "l1", 70);
		expect(first.reward).toEqual({ xp: 10, coins: 2 });
		const upgraded = completeCourseLesson(index, first.progress, "l1", 95);
		expect(upgraded.reward).toEqual({ xp: 5, coins: 1 });
	});

	it("thưởng section một lần khi xong toàn bộ bài", () => {
		const index = buildIndex();
		let progress: CourseProgress = emptyCourseProgress();
		let sectionRewards = 0;
		for (const lessonId of ["l1", "l2", "l3"]) {
			const outcome = completeCourseLesson(index, progress, lessonId, 100);
			progress = outcome.progress;
			if (outcome.sectionReward) sectionRewards += 1;
		}
		expect(sectionRewards).toBe(1);
		const firstSection = index.sections[0];
		if (!firstSection) throw new Error("thiếu section trong dữ liệu test");
		expect(sectionStats(firstSection, progress).percent).toBe(100);
		expect(completeCourseLesson(index, progress, "l1", 100).sectionReward).toBeNull();
	});

	it("bài kế tiếp là bài chưa xong đầu tiên", () => {
		const index = buildIndex();
		expect(nextLesson(index, emptyCourseProgress())?.lesson.id).toBe("l1");
		const progress = completeCourseLesson(index, emptyCourseProgress(), "l1", 100).progress;
		expect(nextLesson(index, progress)?.lesson.id).toBe("l2");
	});

	it("ưu tiên bài chưa xong ở cấp độ người dùng chọn", () => {
		const index = buildIndex();
		expect(nextLesson(index, emptyCourseProgress(), "A2")?.lesson.id).toBe("l4");
		const doneA2 = completeCourseLesson(index, emptyCourseProgress(), "l4", 100).progress;
		expect(nextLesson(index, doneA2, "A2")?.lesson.id).toBe("l1");
	});

	it("thưởng theo điểm: 60% được 10 XP, từ 90% được 15 XP", () => {
		expect(lessonReward(59)).toEqual({ xp: 0, coins: 0 });
		expect(lessonReward(60)).toEqual({ xp: 10, coins: 2 });
		expect(lessonReward(95)).toEqual({ xp: 15, coins: 3 });
	});

	it("số sao hiển thị theo điểm: chưa học 0, 60% một sao, 80% hai, 95% ba", () => {
		expect(lessonStars(undefined)).toBe(0);
		expect(lessonStars(59)).toBe(0);
		expect(lessonStars(60)).toBe(1);
		expect(lessonStars(79)).toBe(1);
		expect(lessonStars(80)).toBe(2);
		expect(lessonStars(94)).toBe(2);
		expect(lessonStars(95)).toBe(3);
	});

	it("đọc tiến độ hỏng thì bắt đầu lại thay vì crash", () => {
		localStorage.setItem("linguaflow.course.v1", "{bad json");
		expect(loadCourseProgress()).toEqual(emptyCourseProgress());
	});

	it("bỏ qua điểm không hợp lệ khi đọc tiến độ", () => {
		localStorage.setItem(
			"linguaflow.course.v1",
			JSON.stringify({ lessons: { l1: 80, l2: "x", l3: 999 }, claimedSections: ["s1", 5] }),
		);
		const progress = loadCourseProgress();
		expect(progress.lessons).toEqual({ l1: 80 });
		expect(progress.claimedSections).toEqual(["s1"]);
		expect(isLessonCompleted(progress, "l1")).toBe(true);
	});

	it("gộp tiến độ máy và cloud: lấy điểm cao hơn, hợp nhất section đã thưởng", () => {
		const local = { lessons: { l1: 90, l2: 40 }, claimedSections: ["s1"] };
		const remote = { lessons: { l1: 70, l2: 85, l3: 60 }, claimedSections: ["s2"] };
		const merged = mergeCourseProgress(local, remote);
		expect(merged.lessons).toEqual({ l1: 90, l2: 85, l3: 60 });
		expect(merged.claimedSections.sort()).toEqual(["s1", "s2"]);
	});

	it("loadCourseViewMode tương thích chuỗi raw 'list' cũ và JSON", () => {
		expect(loadCourseViewMode()).toBe("path");
		localStorage.setItem("linguaflow.course.view.v1", "list");
		expect(loadCourseViewMode()).toBe("list");
		saveCourseViewMode("path");
		expect(loadCourseViewMode()).toBe("path");
		saveCourseViewMode("list");
		expect(loadCourseViewMode()).toBe("list");
	});
});
