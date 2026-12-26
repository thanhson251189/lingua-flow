import { describe, expect, it } from "vitest";
import type { Sentence } from "../../types/models";
import {
	DEFAULT_LISTENING_PRACTICE_CONFIG,
	getListeningPassLimit,
	getRepeatRestMs,
	getSentenceAudioRange,
	getShadowingGapMs,
	LISTENING_REST_MS,
	type ListeningPracticeConfig,
	normalizeListeningPracticeConfig,
	resolveAfterListening,
	resolveAfterShadowingGap,
} from "./listeningMode";

function makeSentence(
	id: string,
	original: string,
	audioStart?: number,
	audioEnd?: number,
): Sentence {
	return { id, original, translation: "", audioStart, audioEnd };
}

const shadowing: ListeningPracticeConfig = {
	mode: "shadowing",
	repeatCount: 3,
	repeatGapSeconds: 2,
	shadowRounds: 2,
	shadowGapMode: "auto",
	recordingEnabled: false,
};

const repeat: ListeningPracticeConfig = {
	mode: "repeat",
	repeatCount: 3,
	repeatGapSeconds: 2,
	shadowRounds: 2,
	shadowGapMode: "auto",
	recordingEnabled: false,
};

describe("getSentenceAudioRange", () => {
	it("dùng đúng audioStart/audioEnd thật, không kéo khoảng lặng tới câu kế", () => {
		const spoken = [
			{ index: 1, sentence: makeSentence("s1", "Hello there.", 1000, 2600) },
			{ index: 2, sentence: makeSentence("s2", "How are you?", 3200, 4500) },
		];
		expect(getSentenceAudioRange(spoken, 0, 10, [0, 0.5])).toEqual({
			startMs: 1000,
			endMs: 2600,
		});
		expect(getSentenceAudioRange(spoken, 1, 10, [0, 0.5])).toEqual({
			startMs: 3200,
			endMs: 4500,
		});
	});

	it("kẹp audioEnd khi playmap chồng lấn nhẹ với câu kế", () => {
		const spoken = [
			{ index: 0, sentence: makeSentence("s1", "First.", 1000, 3100) },
			{ index: 1, sentence: makeSentence("s2", "Second.", 3050, 4200) },
		];
		expect(getSentenceAudioRange(spoken, 0, 10, [0, 0.5])).toEqual({
			startMs: 1000,
			endMs: 3050,
		});
	});

	it("câu cuối dùng audioEnd dù chưa có duration", () => {
		const spoken = [{ index: 0, sentence: makeSentence("s1", "Only one.", 500, 1800) }];
		expect(getSentenceAudioRange(spoken, 0, 0, [0])).toEqual({ startMs: 500, endMs: 1800 });
	});

	it("dữ liệu cũ không có audioEnd: ước lượng theo câu kế rồi tới duration", () => {
		const spoken = [
			{ index: 0, sentence: makeSentence("s1", "First.") },
			{ index: 1, sentence: makeSentence("s2", "Second.") },
		];
		expect(getSentenceAudioRange(spoken, 0, 20, [0, 0.4])).toEqual({
			startMs: 0,
			endMs: 8000,
		});
		expect(getSentenceAudioRange(spoken, 1, 20, [0, 0.4])).toEqual({
			startMs: 8000,
			endMs: 20000,
		});
	});

	it("trả endMs = null cho câu cuối khi chưa biết duration và audioEnd", () => {
		const spoken = [{ index: 0, sentence: makeSentence("s1", "Only one.", 500) }];
		expect(getSentenceAudioRange(spoken, 0, 0, [0])).toEqual({ startMs: 500, endMs: null });
	});
});

describe("getShadowingGapMs", () => {
	it("bằng 1,3 lần thời lượng thật và kẹp trong [2s, 20s]", () => {
		expect(getShadowingGapMs(3000)).toBe(3900);
		expect(getShadowingGapMs(500)).toBe(2000);
		expect(getShadowingGapMs(30000)).toBe(20000);
		expect(getShadowingGapMs(0)).toBe(2000);
	});
});

describe("normalizeListeningPracticeConfig", () => {
	it("dữ liệu rỗng/hỏng trả về mặc định", () => {
		expect(normalizeListeningPracticeConfig(null)).toEqual(DEFAULT_LISTENING_PRACTICE_CONFIG);
		expect(normalizeListeningPracticeConfig("bad")).toEqual(DEFAULT_LISTENING_PRACTICE_CONFIG);
	});

	it("kẹp số vòng/lần lặp và giữ lựa chọn hợp lệ", () => {
		expect(
			normalizeListeningPracticeConfig({
				mode: "repeat",
				repeatCount: "infinite",
				repeatGapSeconds: 5,
				shadowRounds: 99,
				shadowGapMode: "manual",
				recordingEnabled: true,
			}),
		).toEqual({
			mode: "repeat",
			repeatCount: "infinite",
			repeatGapSeconds: 5,
			shadowRounds: 5,
			shadowGapMode: "manual",
			recordingEnabled: true,
		});
		expect(
			normalizeListeningPracticeConfig({
				mode: "repeat",
				repeatCount: 0,
				repeatGapSeconds: 99,
				shadowRounds: -1,
			}),
		).toMatchObject({
			repeatCount: 1,
			repeatGapSeconds: 10,
			shadowRounds: 1,
			shadowGapMode: "auto",
			recordingEnabled: false,
		});
		expect(
			normalizeListeningPracticeConfig({
				mode: "repeat",
				repeatGapSeconds: -3,
			}).repeatGapSeconds,
		).toBe(0);
	});
});

describe("resolveAfterListening", () => {
	it("Shadowing tự động mở khoảng nhại theo thời lượng thật", () => {
		expect(resolveAfterListening(shadowing, 0, 1, 3, 3000)).toEqual({
			type: "gap",
			gapDurationMs: 3900,
		});
	});

	it("Shadowing thủ công chờ người dùng bấm tiếp", () => {
		expect(resolveAfterListening({ ...shadowing, shadowGapMode: "manual" }, 0, 1, 3, 3000)).toEqual(
			{ type: "gap", gapDurationMs: null },
		);
	});

	it("Lặp câu: nghỉ theo cấu hình, hết số lần thì sang câu kế, câu cuối thì kết thúc", () => {
		expect(resolveAfterListening(repeat, 0, 1, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 2,
			restDurationMs: 2000,
		});
		expect(resolveAfterListening({ ...repeat, repeatGapSeconds: 0 }, 0, 1, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 2,
			restDurationMs: LISTENING_REST_MS,
		});
		expect(resolveAfterListening(repeat, 0, 3, 2, 3000)).toEqual({
			type: "play",
			spokenPosition: 1,
			pass: 1,
		});
		expect(resolveAfterListening(repeat, 2, 3, 2, 3000)).toEqual({ type: "finished" });
	});

	it("Lặp vô hạn không tự sang câu kế", () => {
		const infinite = { ...repeat, repeatCount: "infinite" as const };
		expect(resolveAfterListening(infinite, 0, 99, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 100,
			restDurationMs: 2000,
		});
	});
});

describe("getRepeatRestMs", () => {
	it("0s giữ đệm tối thiểu 400ms, các mức dương nhân 1000ms", () => {
		expect(getRepeatRestMs({ ...repeat, repeatGapSeconds: 0 })).toBe(LISTENING_REST_MS);
		expect(getRepeatRestMs({ ...repeat, repeatGapSeconds: 3 })).toBe(3000);
	});
});

describe("resolveAfterShadowingGap", () => {
	it("còn vòng thì nghe lại cùng câu, hết vòng thì sang câu kế", () => {
		expect(resolveAfterShadowingGap(shadowing, 0, 1, 2)).toEqual({
			type: "play",
			spokenPosition: 0,
			pass: 2,
		});
		expect(resolveAfterShadowingGap(shadowing, 0, 2, 2)).toEqual({
			type: "play",
			spokenPosition: 1,
			pass: 1,
		});
	});

	it("hết vòng cuối ở câu cuối thì kết thúc", () => {
		expect(resolveAfterShadowingGap(shadowing, 1, 2, 1)).toEqual({ type: "finished" });
	});
});

describe("getListeningPassLimit", () => {
	it("trả số lần/vòng và Infinity cho lặp vô hạn", () => {
		expect(getListeningPassLimit(repeat)).toBe(3);
		expect(getListeningPassLimit(shadowing)).toBe(2);
		expect(getListeningPassLimit({ ...repeat, repeatCount: "infinite" })).toBe(
			Number.POSITIVE_INFINITY,
		);
	});
});
