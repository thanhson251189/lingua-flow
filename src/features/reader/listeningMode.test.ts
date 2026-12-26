import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../../lib/storage";
import type { Sentence } from "../../types/models";
import {
	getSentenceAudioRange,
	type ListeningPracticeConfig,
	loadListeningPracticeConfig,
	resolveAfterListening,
	resolveAfterShadowingGap,
	saveListeningPracticeConfig,
	shouldAutoRevealPracticeSentence,
} from "./listeningMode";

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
	autoHideText: false,
};

const repeat: ListeningPracticeConfig = {
	mode: "repeat",
	repeatCount: 3,
	repeatGapSeconds: 2,
	shadowRounds: 2,
	shadowGapMode: "auto",
	recordingEnabled: false,
	autoHideText: false,
};

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
	vi.unstubAllGlobals();
});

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

describe("shouldAutoRevealPracticeSentence", () => {
	function makeSession(
		phase: "playing" | "gap" | "rest" | "paused" | "finished",
		configOverrides: Partial<ListeningPracticeConfig> = {},
	) {
		return {
			config: { ...repeat, ...configOverrides },
			spokenPosition: 0,
			pass: 1,
			phase,
			gapDurationMs: 0,
			gapRemainingMs: 0,
			pausedPhase: null,
		};
	}

	it("nhại và tạm dừng luôn hiện lại câu đang luyện, còn lúc phát thì ẩn", () => {
		expect(shouldAutoRevealPracticeSentence(makeSession("gap"))).toBe(true);
		expect(shouldAutoRevealPracticeSentence(makeSession("paused"))).toBe(true);
		expect(shouldAutoRevealPracticeSentence(makeSession("playing"))).toBe(false);
		expect(shouldAutoRevealPracticeSentence(makeSession("finished"))).toBe(false);
	});

	it("nghỉ lặp ≥ 1s mới tự hiện; nghỉ 0s giữ mờ liên tục để tránh chớp chữ", () => {
		expect(shouldAutoRevealPracticeSentence(makeSession("rest", { repeatGapSeconds: 1 }))).toBe(
			true,
		);
		expect(shouldAutoRevealPracticeSentence(makeSession("rest", { repeatGapSeconds: 0 }))).toBe(
			false,
		);
	});
});

describe("loadListeningPracticeConfig & saveListeningPracticeConfig", () => {
	const expectedDefault: ListeningPracticeConfig = {
		mode: "shadowing",
		repeatCount: 3,
		repeatGapSeconds: 2,
		shadowRounds: 2,
		shadowGapMode: "auto",
		recordingEnabled: false,
		autoHideText: false,
	};

	it("dữ liệu rỗng/hỏng trả về mặc định", () => {
		expect(loadListeningPracticeConfig()).toEqual(expectedDefault);
		localStorage.setItem(STORAGE_KEYS.listeningPractice, '"bad"');
		expect(loadListeningPracticeConfig()).toEqual(expectedDefault);
	});

	it("lưu và nạp lại cấu hình hợp lệ", () => {
		const custom: ListeningPracticeConfig = {
			mode: "repeat",
			repeatCount: "infinite",
			repeatGapSeconds: 5,
			shadowRounds: 4,
			shadowGapMode: "manual",
			recordingEnabled: true,
			autoHideText: true,
		};
		saveListeningPracticeConfig(custom);
		expect(loadListeningPracticeConfig()).toEqual(custom);
	});

	it("kẹp biên số vòng/lần lặp và thời gian nghỉ khi localStorage có giá trị ngoài phạm vi", () => {
		localStorage.setItem(
			STORAGE_KEYS.listeningPractice,
			JSON.stringify({
				mode: "repeat",
				repeatCount: 0,
				repeatGapSeconds: 99,
				shadowRounds: 99,
			}),
		);
		expect(loadListeningPracticeConfig()).toMatchObject({
			mode: "repeat",
			repeatCount: 1,
			repeatGapSeconds: 10,
			shadowRounds: 5,
			shadowGapMode: "auto",
			recordingEnabled: false,
			autoHideText: false,
		});

		localStorage.setItem(
			STORAGE_KEYS.listeningPractice,
			JSON.stringify({
				mode: "repeat",
				repeatGapSeconds: -3,
				shadowRounds: -1,
			}),
		);
		expect(loadListeningPracticeConfig()).toMatchObject({
			repeatGapSeconds: 0,
			shadowRounds: 1,
		});
	});
});

describe("resolveAfterListening", () => {
	it("Shadowing tự động mở khoảng nhại 1,3× thời lượng thật và kẹp trong [2s, 20s]", () => {
		expect(resolveAfterListening(shadowing, 0, 1, 3, 3000)).toEqual({
			type: "gap",
			gapDurationMs: 3900,
		});
		expect(resolveAfterListening(shadowing, 0, 1, 3, 500)).toEqual({
			type: "gap",
			gapDurationMs: 2000,
		});
		expect(resolveAfterListening(shadowing, 0, 1, 3, 30000)).toEqual({
			type: "gap",
			gapDurationMs: 20000,
		});
		expect(resolveAfterListening(shadowing, 0, 1, 3, 0)).toEqual({
			type: "gap",
			gapDurationMs: 2000,
		});
	});

	it("Shadowing thủ công chờ người dùng bấm tiếp", () => {
		expect(resolveAfterListening({ ...shadowing, shadowGapMode: "manual" }, 0, 1, 3, 3000)).toEqual(
			{ type: "gap", gapDurationMs: null },
		);
	});

	it("Lặp câu: nghỉ theo cấu hình (0s giữ đệm 400ms), hết số lần thì sang câu kế hoặc kết thúc", () => {
		expect(resolveAfterListening(repeat, 0, 1, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 2,
			restDurationMs: 2000,
		});
		expect(resolveAfterListening({ ...repeat, repeatGapSeconds: 3 }, 0, 1, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 2,
			restDurationMs: 3000,
		});
		expect(resolveAfterListening({ ...repeat, repeatGapSeconds: 0 }, 0, 1, 2, 3000)).toEqual({
			type: "rest",
			nextPass: 2,
			restDurationMs: 400,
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
