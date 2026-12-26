import { afterEach, describe, expect, it, vi } from "vitest";
import { type GameDeck, type GameDeckItem, pickAiDailyPhrase, pickGameDeckItems } from "./extras";
import {
	buildBubblesRound,
	buildImposterRound,
	buildRhythmRound,
	buildSorterRound,
	playGameWordAudio,
	stopGameWordAudio,
} from "./newGames";
import { speakWithSettings } from "./tts";

vi.mock("./tts", () => ({
	speakWithSettings: vi.fn().mockResolvedValue(undefined),
}));

function item(id: string, word: string, translation: string, category: string): GameDeckItem {
	return {
		id,
		wordId: id,
		word,
		translation,
		pos: "noun",
		cefr: "A1",
		gse: 20,
		category,
		audio: null,
		image: null,
	};
}

const SAMPLE_ITEMS: GameDeckItem[] = [
	item("1", "apple", "táo", "food"),
	item("2", "bread", "bánh mì", "food"),
	item("3", "rice", "cơm", "food"),
	item("4", "soup", "súp", "food"),
	item("5", "cat", "mèo", "animals"),
	item("6", "dog", "chó", "animals"),
	item("7", "bird", "chim", "animals"),
	item("8", "fish", "cá", "animals"),
];

describe("pickGameDeckItems", () => {
	it("ưu tiên cấp đang chọn và bổ sung từ cấp liền kề khi thiếu minCount", () => {
		const deck: GameDeck = {
			id: "impostor",
			categories: ["food", "animals"],
			levels: {
				A1: SAMPLE_ITEMS.slice(0, 3),
				A2: SAMPLE_ITEMS.slice(3),
			},
		};
		const picked = pickGameDeckItems(deck, "A1", { minCount: 6 });
		expect(picked.length).toBe(8);
		expect(picked[0]?.word).toBe("apple");
	});
});

describe("pickAiDailyPhrase", () => {
	it("lọc đúng theo step và trả null khi không có câu nào khớp", () => {
		const phrases = [
			{ source: "tutor-v1", step: "greeting", text: "Hi!", translation: "Chào!", audio: null },
		];
		expect(pickAiDailyPhrase(phrases, "greeting")?.text).toBe("Hi!");
		expect(pickAiDailyPhrase(phrases, "farewell")).toBeNull();
	});
});

describe("newGames builders", () => {
	it("buildImposterRound tạo 4 thẻ với đúng 1 thẻ lạc chủ đề", () => {
		const round = buildImposterRound(SAMPLE_ITEMS);
		expect(round).not.toBeNull();
		expect(round?.cards.length).toBe(4);
		const same = round?.cards.filter((c) => c.category === round.mainCategory) ?? [];
		const diff = round?.cards.filter((c) => c.id === round.intruderId) ?? [];
		expect(same.length).toBe(3);
		expect(diff.length).toBe(1);
	});

	it("buildSorterRound tạo 2 chủ đề khác nhau và hàng đợi hợp lệ", () => {
		const round = buildSorterRound(SAMPLE_ITEMS, 8);
		expect(round).not.toBeNull();
		expect(round?.left.key).not.toBe(round?.right.key);
		expect(round?.queue.length).toBe(8);
	});

	it("buildBubblesRound và buildRhythmRound tạo đủ thẻ và phương án không trùng", () => {
		const bubbles = buildBubblesRound(SAMPLE_ITEMS, 6);
		expect(bubbles?.bubbles.length).toBe(6);
		expect(bubbles?.bubbles.some((b) => b.id === bubbles.target.id)).toBe(true);

		const rhythm = buildRhythmRound(SAMPLE_ITEMS, 5);
		expect(rhythm.length).toBe(5);
		for (const q of rhythm) {
			expect(q.options.length).toBe(3);
			expect(new Set(q.options).size).toBe(3);
			expect(q.options).toContain(q.answer);
		}
	});

	it("buildBubblesRound lọc trùng nghĩa tiếng Việt và trả null khi thiếu thẻ duy nhất", () => {
		const dupItems: GameDeckItem[] = [
			item("1", "big", "lớn", "size"),
			item("2", "large", "Lớn", "size"),
			item("3", "huge", "to lớn", "size"),
			item("4", "tiny", "nhỏ", "size"),
			item("5", "small", "nhỏ", "size"),
			item("6", "fast", "nhanh", "speed"),
		];
		expect(buildBubblesRound(dupItems, 6)).toBeNull();
		const round = buildBubblesRound(dupItems, 4);
		expect(round).not.toBeNull();
		const meanings = round?.bubbles.map((b) => b.translation.trim().toLowerCase()) ?? [];
		expect(new Set(meanings).size).toBe(4);
	});
});

describe("playGameWordAudio", () => {
	afterEach(() => {
		stopGameWordAudio();
		vi.unstubAllGlobals();
		vi.mocked(speakWithSettings).mockClear();
	});

	it("không đọc đè TTS khi audio cũ bị pause() do người dùng bấm nhanh thẻ mới", async () => {
		let rejectFirst!: (err: unknown) => void;
		const instances: Array<{ pause: ReturnType<typeof vi.fn> }> = [];
		class FakeAudio {
			pause = vi.fn();
			play = vi.fn(() => {
				if (instances.length === 1) {
					return new Promise<void>((_, reject) => {
						rejectFirst = reject;
					});
				}
				return Promise.resolve();
			});
			constructor(_url: string) {
				instances.push(this);
			}
		}
		vi.stubGlobal("Audio", FakeAudio);
		const voice = { voiceLang: "en-US", voiceUri: "", speechRate: 1 };

		playGameWordAudio("https://example.com/1.mp3", "apple", voice);
		playGameWordAudio("https://example.com/2.mp3", "bread", voice);
		expect(instances[0]?.pause).toHaveBeenCalledTimes(1);

		rejectFirst(new Error("aborted"));
		await Promise.resolve();
		await Promise.resolve();
		expect(speakWithSettings).not.toHaveBeenCalled();
	});
});
