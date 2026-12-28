import { expect, type Page, test } from "@playwright/test";

const SENTENCE_COUNT = 30;
const LONG_SENTENCES = Array.from({ length: SENTENCE_COUNT }, (_, index) => ({
	id: `follow-s-${index}`,
	original: `Sentence number ${index + 1}: the quick brown fox jumps over the lazy dog while birds sing softly in the morning breeze near the river bank.`,
	translation: `Câu số ${index + 1}: con cáo nâu nhanh nhẹn nhảy qua con chó lướt đang nằm ngủ.`,
	words: [],
}));

const LONG_BOOK = {
	id: "e2e-follow-book",
	title: "E2E Follow Audio Story",
	author: "LinguaFlow QA",
	description: "Book for verifying auto scroll and current sentence bar.",
	level: "B1",
	sourceLang: "en",
	targetLang: "vi",
	coverAccent: "indigo",
	createdAt: "2026-12-01T00:00:00.000Z",
	chapters: [
		{
			id: "e2e-follow-chapter",
			title: "Phần 1",
			orderIndex: 0,
			sentences: LONG_SENTENCES,
		},
	],
};

interface StubWindow extends Window {
	__utterances?: SpeechSynthesisUtterance[];
	__finishedUtterances?: WeakSet<SpeechSynthesisUtterance>;
	__finishLatest?: () => boolean;
}

async function seedAndOpenReader(page: Page) {
	await page.route("https://api.github.com/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ tag_name: "v0.0.0", name: "E2E stub", assets: [] }),
		}),
	);
	await page.addInitScript((book) => {
		localStorage.setItem(
			"linguaflow.onboarding.v1",
			JSON.stringify({ level: "B1", dailyGoalMinutes: 10, doneAt: "2026-12-01T00:00:00.000Z" }),
		);
		localStorage.setItem("linguaflow.custom_books.v1", JSON.stringify([book]));
		localStorage.setItem("linguaflow.readerHintDismissed.v1", "1");
		localStorage.setItem("linguaflow.settings.v1", JSON.stringify({ fontSize: 26 }));

		const w = window as StubWindow;
		w.__utterances = [];
		w.__finishedUtterances = new WeakSet();
		w.__finishLatest = () => {
			const list = w.__utterances ?? [];
			const latest = list[list.length - 1];
			if (!latest || w.__finishedUtterances?.has(latest)) return false;
			w.__finishedUtterances?.add(latest);
			latest.onend?.(new Event("end") as SpeechSynthesisEvent);
			return true;
		};

		const fakeSynth: Partial<SpeechSynthesis> = {
			speaking: false,
			pending: false,
			paused: false,
			onvoiceschanged: null,
			getVoices: () => [],
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => true,
			speak: (utterance: SpeechSynthesisUtterance) => {
				w.__utterances?.push(utterance);
			},
			cancel: () => {},
			pause: () => {},
			resume: () => {},
		};
		Object.defineProperty(window, "speechSynthesis", { configurable: true, value: fakeSynth });
	}, LONG_BOOK);

	await page.goto("/");
	await page.getByRole("button", { name: "Hãy đọc" }).first().click();
	await page
		.getByRole("button", { name: /E2E Follow Audio Story/ })
		.first()
		.click();
	await page.getByRole("button", { name: "Đọc", exact: true }).click();
}

async function advanceBySentences(page: Page, steps: number) {
	const startCount = await page.evaluate(() => (window as StubWindow).__utterances?.length ?? 0);
	for (let step = 1; step <= steps; step += 1) {
		const expectedUtterances = startCount + step;
		const finished = await page.evaluate(() => (window as StubWindow).__finishLatest?.() ?? false);
		expect(finished).toBe(true);
		await expect
			.poll(() => page.evaluate(() => (window as StubWindow).__utterances?.length ?? 0))
			.toBe(expectedUtterances);
	}
}

test.describe("Trình đọc theo dõi câu đang nghe", () => {
	test("tự lật trang + cuộn dọc tới câu đang nghe và hiện/ẩn dải câu đang nghe", async ({
		page,
	}) => {
		await seedAndOpenReader(page);
		await page.getByRole("button", { name: "Nghe đọc" }).first().click();
		await expect
			.poll(() => page.evaluate(() => (window as StubWindow).__utterances?.length ?? 0))
			.toBe(1);

		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();
		await advanceBySentences(page, 14);
		await page.waitForTimeout(1000);

		await expect
			.poll(async () =>
				page.evaluate(() => {
					const row = document.querySelector('[data-sentence-index="14"]');
					const section = row?.closest("section");
					if (!row || !section) return false;
					const r = row.getBoundingClientRect();
					const s = section.getBoundingClientRect();
					return r.top >= s.top - 12 && r.bottom <= s.bottom + 12;
				}),
			)
			.toBe(true);

		await advanceBySentences(page, 10);
		await page.waitForTimeout(1000);

		await expect
			.poll(async () =>
				page.evaluate(() => {
					const row = document.querySelector('[data-sentence-index="24"]');
					const section = row?.closest("section");
					if (!row || !section) return false;
					const r = row.getBoundingClientRect();
					const s = section.getBoundingClientRect();
					return r.top >= s.top - 12 && r.bottom <= s.bottom + 12;
				}),
			)
			.toBe(true);

		const bar = page
			.getByRole("button", { name: "Ẩn dải câu đang nghe" })
			.locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
		await expect(bar).toContainText("Sentence number 25:");

		await page.screenshot({ path: "test-results/reader-follow-audio.png" });

		await page.getByRole("button", { name: "Ẩn dải câu đang nghe" }).click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeHidden();

		await page.getByRole("button", { name: "Cỡ chữ và hiển thị" }).click();
		const showBarSwitch = page.getByRole("switch", { name: "Hiện dải câu đang nghe" });
		const followSwitch = page.getByRole("switch", { name: "Tự cuộn tới câu đang nghe" });
		await expect(showBarSwitch).toHaveAttribute("aria-checked", "false");
		await expect(followSwitch).toHaveAttribute("aria-checked", "true");
		await showBarSwitch.click();
		await expect(showBarSwitch).toHaveAttribute("aria-checked", "true");
		await page.getByRole("button", { name: "Đóng", exact: true }).click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();
	});

	test("tắt Tự cuộn tới câu đang nghe thì không tự lật trang khi đang phát", async ({ page }) => {
		await seedAndOpenReader(page);
		await page.getByRole("button", { name: "Cỡ chữ và hiển thị" }).click();
		const followSwitch = page.getByRole("switch", { name: "Tự cuộn tới câu đang nghe" });
		await followSwitch.click();
		await expect(followSwitch).toHaveAttribute("aria-checked", "false");
		await page.getByRole("button", { name: "Đóng", exact: true }).click();

		const pagerScrollLeft = () =>
			page
				.locator("div.snap-x")
				.first()
				.evaluate((el) => el.scrollLeft);
		const initialLeft = await pagerScrollLeft();

		await page.getByRole("button", { name: "Nghe đọc" }).first().click();
		await expect
			.poll(() => page.evaluate(() => (window as StubWindow).__utterances?.length ?? 0))
			.toBe(1);

		await advanceBySentences(page, 14);
		await page.waitForTimeout(900);
		expect(await pagerScrollLeft()).toBe(initialLeft);
	});
});

const MP3_SENTENCE_COUNT = 60;
const MP3_BOOK = {
	id: "e2e-mp3-book",
	title: "E2E MP3 Story",
	author: "LinguaFlow QA",
	description: "Book with MP3 timings for follow-audio checks.",
	level: "B1",
	sourceLang: "en",
	targetLang: "vi",
	coverAccent: "indigo",
	createdAt: "2026-12-01T00:00:00.000Z",
	audioUrl: "https://example.invalid/e2e-mp3-story.mp3",
	chapters: [
		{
			id: "e2e-mp3-chapter",
			title: "Phần 1",
			orderIndex: 0,
			sentences: Array.from({ length: MP3_SENTENCE_COUNT }, (_, index) => ({
				id: `mp3-s-${index}`,
				original: `Mp3 sentence number ${index + 1}: the quick brown fox jumps over the lazy dog near the quiet river bank every morning.`,
				translation: `Câu MP3 số ${index + 1}: bản dịch tiếng Việt của câu thử nghiệm.`,
				words: [],
				audioStart: index * 5000,
				audioEnd: (index + 1) * 5000,
			})),
		},
	],
};

interface FakeAudioWindow extends Window {
	__fakeAudios?: Array<{
		currentTime: number;
		dispatchEvent: (event: Event) => boolean;
	}>;
}

async function seedMp3AndOpenReader(page: Page) {
	await page.route("https://api.github.com/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ tag_name: "v0.0.0", name: "E2E stub", assets: [] }),
		}),
	);
	await page.addInitScript((book) => {
		localStorage.setItem(
			"linguaflow.onboarding.v1",
			JSON.stringify({ level: "B1", dailyGoalMinutes: 10, doneAt: "2026-12-01T00:00:00.000Z" }),
		);
		localStorage.setItem("linguaflow.custom_books.v1", JSON.stringify([book]));
		localStorage.setItem("linguaflow.readerHintDismissed.v1", "1");
		localStorage.setItem("linguaflow.settings.v1", JSON.stringify({ fontSize: 22 }));

		class FakeAudioElement extends EventTarget {
			src = "";
			preload = "";
			currentTime = 0;
			duration = 400;
			playbackRate = 1;
			readyState = 1;
			private isPaused = true;
			constructor() {
				super();
				const w = window as FakeAudioWindow;
				w.__fakeAudios = w.__fakeAudios ?? [];
				w.__fakeAudios.push(
					this as unknown as FakeAudioWindow["__fakeAudios"] extends Array<infer T> ? T : never,
				);
			}
			play() {
				this.isPaused = false;
				this.dispatchEvent(new Event("durationchange"));
				this.dispatchEvent(new Event("play"));
				return Promise.resolve();
			}
			pause() {
				if (!this.isPaused) {
					this.isPaused = true;
					this.dispatchEvent(new Event("pause"));
				}
			}
			load() {}
		}
		Object.defineProperty(window, "Audio", { configurable: true, value: FakeAudioElement });
	}, MP3_BOOK);

	await page.goto("/");
	await page.getByRole("button", { name: "Hãy đọc" }).first().click();
	await page
		.getByRole("button", { name: /E2E MP3 Story/ })
		.first()
		.click();
	await page.getByRole("button", { name: "Đọc", exact: true }).click();
}

async function seekMp3Seconds(page: Page, seconds: number) {
	await page.evaluate((sec) => {
		const list = (window as FakeAudioWindow).__fakeAudios ?? [];
		const latest = list[list.length - 1];
		if (!latest) throw new Error("Chưa tạo thẻ audio MP3");
		latest.currentTime = sec;
		latest.dispatchEvent(new Event("timeupdate"));
	}, seconds);
}

test.describe("Trình đọc MP3 theo dõi câu đang nghe", () => {
	test("MP3 tự cuộn tới câu đang nghe và vẫn giữ thẻ Câu đang nghe khi bấm Tạm dừng", async ({
		page,
	}) => {
		await seedMp3AndOpenReader(page);
		await page.getByRole("button", { name: "Nghe lại câu này" }).first().click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();

		await seekMp3Seconds(page, 6 * 5 + 1);
		const row6 = page.locator('[data-sentence-index="6"]');
		await expect(row6.locator("> div").first()).toHaveClass(/ring-1/);

		await page.getByRole("button", { name: "Tạm dừng", exact: true }).click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();
		const bar = page
			.getByRole("button", { name: "Ẩn dải câu đang nghe" })
			.locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
		await expect(bar).toContainText("Mp3 sentence number 7:");
	});

	test("MP3 nhảy tới câu cuối sách ở trang xa vẫn cuộn câu cuối đó vào khung nhìn", async ({
		page,
	}) => {
		await seedMp3AndOpenReader(page);
		await page.getByRole("button", { name: "Nghe lại câu này" }).first().click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();

		await seekMp3Seconds(page, (MP3_SENTENCE_COUNT - 1) * 5 + 1);
		await page.waitForTimeout(1500);

		const lastIndex = MP3_SENTENCE_COUNT - 1;
		const info = await page.evaluate((idx) => {
			const row = document.querySelector(`[data-sentence-index="${idx}"]`);
			const section = row?.closest("section");
			if (!row || !section) return null;
			const r = row.getBoundingClientRect();
			const s = section.getBoundingClientRect();
			return {
				inView: r.top >= s.top - 12 && r.bottom <= s.bottom + 12,
				rowTop: r.top,
				sectionBottom: s.bottom,
				scrollTop: section.scrollTop,
				scrollHeight: section.scrollHeight,
				clientHeight: section.clientHeight,
			};
		}, lastIndex);
		expect(info).not.toBeNull();
		expect(info?.inView, JSON.stringify(info)).toBe(true);
	});

	test("phiên Luyện câu MP3 tự chạy sang câu mới thì đoạn văn và thẻ đổi theo đúng câu", async ({
		page,
	}) => {
		await seedMp3AndOpenReader(page);
		await page.getByRole("button", { name: "Luyện câu", exact: true }).first().click();
		await page.getByRole("button", { name: /^Lặp câu/ }).click();
		await page
			.getByRole("group", { name: "Số lần lặp mỗi câu" })
			.getByRole("button", { name: "1", exact: true })
			.click();
		await page
			.getByRole("group", { name: "Thời gian nghỉ giữa các lần lặp" })
			.getByRole("button", { name: "0s (ngay)", exact: true })
			.click({ timeout: 10_000 });
		await page.getByRole("button", { name: /Bắt đầu luyện/ }).click();
		await expect(page.getByText("Câu đang nghe", { exact: true })).toBeVisible();

		const bar = page
			.getByRole("button", { name: "Ẩn dải câu đang nghe" })
			.locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
		for (let nextTarget = 1; nextTarget <= 12; nextTarget += 1) {
			await seekMp3Seconds(page, nextTarget * 5 - 0.007);
			await page.waitForFunction(
				(expectedTime) => {
					const list = (window as FakeAudioWindow).__fakeAudios ?? [];
					const latest = list[list.length - 1];
					return latest !== undefined && latest.currentTime === expectedTime;
				},
				nextTarget * 5,
				{ timeout: 5000 },
			);
			await expect(bar).toContainText(`Mp3 sentence number ${nextTarget + 1}:`);
		}
		await page.waitForTimeout(1000);

		const inView = await page.evaluate(() => {
			const row = document.querySelector('[data-sentence-index="12"]');
			const section = row?.closest("section");
			if (!row || !section) return false;
			const r = row.getBoundingClientRect();
			const s = section.getBoundingClientRect();
			return r.top >= s.top - 12 && r.bottom <= s.bottom + 12;
		});
		expect(inView).toBe(true);
	});
});
