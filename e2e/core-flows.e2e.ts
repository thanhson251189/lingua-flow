import { expect, type Page, test } from "@playwright/test";

const SAMPLE_BOOK = {
	id: "e2e-book-1",
	title: "E2E Reading Story",
	author: "LinguaFlow QA",
	description: "A short test book for automated browser checks.",
	level: "A2",
	sourceLang: "en",
	targetLang: "vi",
	coverAccent: "indigo",
	createdAt: "2026-12-01T00:00:00.000Z",
	chapters: [
		{
			id: "e2e-chapter-1",
			title: "Chapter 1",
			orderIndex: 0,
			sentences: [
				{
					id: "e2e-s1",
					original: "Morning light warms the quiet garden.",
					translation: "Ánh sáng buổi sáng sưởi ấm khu vườn yên tĩnh.",
					words: [
						{
							word: "Morning",
							start: 0,
							end: 7,
							translation: "Buổi sáng",
							ipa: "/ˈmɔːrnɪŋ/",
							partOfSpeech: "noun",
						},
						{
							word: "garden",
							start: 30,
							end: 36,
							translation: "khu vườn",
							ipa: "/ˈɡɑːrdən/",
							partOfSpeech: "noun",
						},
					],
				},
			],
		},
	],
};

const SAMPLE_WORDS = [
	{
		id: "w-1",
		word: "garden",
		normalizedWord: "garden",
		translation: "khu vườn",
		ipa: "/ˈɡɑːrdən/",
		partOfSpeech: "noun",
		contextSentence: "Morning light warms the quiet garden.",
		masteryLevel: 1,
		nextReviewAt: "2026-12-01T00:00:00.000Z",
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: "2026-12-01T00:00:00.000Z",
	},
	{
		id: "w-2",
		word: "quiet",
		normalizedWord: "quiet",
		translation: "yên tĩnh",
		ipa: "/ˈkwaɪət/",
		partOfSpeech: "adj",
		contextSentence: "Morning light warms the quiet garden.",
		masteryLevel: 1,
		nextReviewAt: "2026-12-01T00:00:00.000Z",
		intervalDays: 1,
		easeFactor: 2.5,
		createdAt: "2026-12-01T00:00:00.000Z",
	},
];

async function seedAppState(
	page: Page,
	options?: { books?: unknown[]; words?: unknown[]; dismissReaderHint?: boolean },
) {
	// Cô lập API GitHub Releases: IP chung của CI dễ bị rate-limit 403 (sinh lỗi console không liên quan app)
	// và banner cập nhật giả cũng che nút trong các test.
	await page.route("https://api.github.com/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({ tag_name: "v0.0.0", name: "E2E stub", assets: [] }),
		}),
	);
	await page.addInitScript((opts) => {
		localStorage.setItem(
			"linguaflow.onboarding.v1",
			JSON.stringify({ level: "A2", dailyGoalMinutes: 10, doneAt: "2026-12-01T00:00:00.000Z" }),
		);
		if (opts.books) {
			localStorage.setItem("linguaflow.custom_books.v1", JSON.stringify(opts.books));
		}
		if (opts.words) {
			localStorage.setItem("linguaflow.saved_words.v1", JSON.stringify(opts.words));
		}
		if (opts.dismissReaderHint) {
			localStorage.setItem("linguaflow.readerHintDismissed.v1", "1");
		}

		// Runner Linux của CI không có speech-dispatcher nên speechSynthesis thật bắn lỗi synthesis-failed
		// làm phiên luyện nghe đóng ngay. Stub engine gọi onend sau 120ms để test chạy state machine thật.
		const timers = new Set<ReturnType<typeof setTimeout>>();
		const fakeSynth = {
			speaking: false,
			pending: false,
			paused: false,
			onvoiceschanged: null,
			getVoices: () => [],
			addEventListener: () => {},
			removeEventListener: () => {},
			speak: (utterance: SpeechSynthesisUtterance) => {
				const t = setTimeout(() => {
					timers.delete(t);
					utterance.onend?.(new Event("end") as unknown as SpeechSynthesisEvent);
				}, 120);
				timers.add(t);
			},
			cancel: () => {
				for (const t of timers) {
					clearTimeout(t);
				}
				timers.clear();
			},
			pause: () => {},
			resume: () => {},
		};
		Object.defineProperty(window, "speechSynthesis", { configurable: true, value: fakeSynth });
	}, options ?? {});
}

test.describe("LinguaFlow core flows (mobile 390x844)", () => {
	test("mở sách, chạm từ tra nghĩa và lưu vào Sổ từ", async ({ page }) => {
		await seedAppState(page, { books: [SAMPLE_BOOK], dismissReaderHint: true });
		await page.goto("/");

		await page.getByRole("button", { name: "Hãy đọc" }).first().click();
		await page
			.getByRole("button", { name: /E2E Reading Story/ })
			.first()
			.click();
		await page.getByRole("button", { name: "Đọc", exact: true }).click();

		await page.getByRole("button", { name: "garden", exact: true }).click();
		await expect(page.getByText("khu vườn").first()).toBeVisible();
		await page.getByRole("button", { name: "Học từ này" }).click();

		await page.getByRole("button", { name: "Đóng", exact: true }).last().click();
		await page.getByRole("button", { name: "Quay lại" }).click();
		await page.getByRole("button", { name: "Quay lại" }).click();

		await page.getByRole("button", { name: "Hồ sơ của tôi" }).first().click();
		await page.getByRole("button", { name: /Sổ từ/ }).click();
		await expect(page.getByRole("button", { name: "garden", exact: true })).toBeVisible();
		await expect(page.getByText(/vườn/i).first()).toBeVisible();
	});

	test("Luyện câu có thời gian nghỉ và 3 nút đáy bằng chiều cao nhau", async ({ page }) => {
		await seedAppState(page, { books: [SAMPLE_BOOK], dismissReaderHint: true });
		await page.goto("/");

		await page.getByRole("button", { name: "Hãy đọc" }).first().click();
		await page
			.getByRole("button", { name: /E2E Reading Story/ })
			.first()
			.click();
		await page.getByRole("button", { name: "Đọc", exact: true }).click();

		await page.getByRole("button", { name: "Luyện câu" }).click();
		await page.getByRole("button", { name: /Lặp câu/ }).click();
		await expect(page.getByText("Thời gian nghỉ giữa các lần lặp")).toBeVisible();

		for (const label of ["0s (ngay)", "1s", "2s", "3s", "5s"]) {
			await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
		}
		await page.getByRole("button", { name: "2s", exact: true }).click();
		await page.getByRole("button", { name: /Bắt đầu luyện/ }).click();

		const replayBtn = page.getByRole("button", { name: "Nghe lại câu", exact: true });
		const pauseBtn = page.getByRole("button", { name: /^(Tạm dừng|Tiếp tục)$/ });
		const stopBtn = page.getByRole("button", { name: "Dừng luyện", exact: true });

		await expect(replayBtn).toBeVisible();
		await expect(pauseBtn).toBeVisible();
		await expect(stopBtn).toBeVisible();

		const boxes = await Promise.all([
			replayBtn.boundingBox(),
			pauseBtn.boundingBox(),
			stopBtn.boundingBox(),
		]);
		expect(boxes.every(Boolean)).toBe(true);
		const heights = boxes.map((box) => box?.height ?? 0);
		const maxH = Math.max(...heights);
		const minH = Math.min(...heights);
		expect(maxH - minH).toBeLessThanOrEqual(2);
		for (const box of boxes) {
			if (!box) continue;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(390);
		}
	});

	test("InfoTip trong Sổ từ không tràn màn 390px và đóng bằng Escape", async ({ page }) => {
		await seedAppState(page, { words: SAMPLE_WORDS });
		await page.goto("/");

		await page.getByRole("button", { name: "Hồ sơ của tôi" }).first().click();
		await page.getByRole("button", { name: /Sổ từ/ }).click();

		await page.getByRole("button", { name: "Giải thích Xuất Anki" }).click();
		const tooltip = page.getByRole("tooltip");
		await expect(tooltip).toBeVisible();
		const box = await tooltip.boundingBox();
		expect(box).not.toBeNull();
		if (box) {
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(390);
		}

		await page.keyboard.press("Escape");
		await expect(tooltip).toBeHidden();
	});

	test("Cài đặt gọn 4 nhóm và Guest Mode không tải chunk supabase-*.js", async ({ page }) => {
		const loadedScripts: string[] = [];
		page.on("request", (req) => {
			if (req.resourceType() === "script") {
				loadedScripts.push(req.url());
			}
		});

		await seedAppState(page);
		await page.goto("/");

		await page.getByRole("button", { name: "Hồ sơ của tôi" }).first().click();
		await page.getByRole("button", { name: /Cài đặt/ }).click();

		await expect(page.getByText("Tối ưu lịch ôn (FSRS)")).toBeHidden();
		await page.getByRole("button", { name: /Tùy chọn nâng cao/ }).click();
		await expect(page.getByText("Tối ưu lịch ôn (FSRS)")).toBeVisible();
		await expect(page.getByText("Gói kiểm tra viết (Harper)")).toBeVisible();
		await expect(page.getByText("Audio sách offline")).toBeVisible();

		expect(loadedScripts.some((url) => /supabase-.*\.js/i.test(url))).toBe(false);
		expect(loadedScripts.some((url) => /ReaderView-.*\.js/i.test(url))).toBe(false);
	});

	test("Luyện câu có công tắc Tự ẩn chữ khi nghe và nút bật/tắt trên HUD", async ({ page }) => {
		await seedAppState(page, { books: [SAMPLE_BOOK], dismissReaderHint: true });
		await page.goto("/");

		await page.getByRole("button", { name: "Hãy đọc" }).first().click();
		await page
			.getByRole("button", { name: /E2E Reading Story/ })
			.first()
			.click();
		await page.getByRole("button", { name: "Đọc", exact: true }).click();

		await page.getByRole("button", { name: "Luyện câu" }).click();
		const autoHideSwitch = page.getByRole("switch", { name: "Tự ẩn chữ khi nghe" });
		await expect(autoHideSwitch).toBeVisible();
		await autoHideSwitch.click();
		await expect(autoHideSwitch).toHaveAttribute("aria-checked", "true");

		await page.getByRole("button", { name: /Bắt đầu luyện/ }).click();
		const hudToggle = page.getByRole("button", { name: "Tắt tự ẩn chữ khi nghe" });
		await expect(hudToggle).toBeVisible();
		await hudToggle.click();
		await expect(page.getByRole("button", { name: "Bật tự ẩn chữ khi nghe" })).toBeVisible();
	});

	test("Ngày nhẹ & Giãn tải bảo vệ thẻ < 3 ngày, xác nhận 2 bước và hỗ trợ Hoàn tác", async ({
		page,
	}) => {
		const nowMs = Date.now();
		const dayMs = 86_400_000;
		const dueIso = new Date(nowMs - 10 * dayMs).toISOString();
		const createdIso = new Date(nowMs - 20 * dayMs).toISOString();
		const lastReviewIso = new Date(nowMs - 11 * dayMs).toISOString();
		const overdueWords = Array.from({ length: 25 }, (_, i) => {
			// 3 thẻ đầu mới học (< 3 ngày) phải được bảo vệ; 22 thẻ sau đủ điều kiện giãn.
			const intervalDays = i < 3 ? 1 : 5;
			return {
				id: `ov-${i}`,
				word: `word${i}`,
				normalizedWord: `word${i}`,
				translation: `nghĩa ${i}`,
				ipa: "",
				partOfSpeech: "noun",
				contextSentence: "",
				masteryLevel: 1,
				nextReviewAt: dueIso,
				intervalDays,
				easeFactor: 2.5,
				createdAt: createdIso,
				srs: {
					due: dueIso,
					stability: i + 1,
					difficulty: 5,
					elapsedDays: intervalDays,
					scheduledDays: intervalDays,
					learningSteps: 0,
					reps: 2,
					lapses: 0,
					state: 2,
					lastReview: lastReviewIso,
				},
			};
		});

		await seedAppState(page, { words: overdueWords });
		await page.goto("/");

		await page.getByRole("button", { name: "Hồ sơ của tôi" }).first().click();
		await page.getByRole("button", { name: /Thống kê/ }).click();

		await expect(page.getByText("Giới hạn ôn/ngày (Ngày nhẹ)")).toBeVisible();
		await expect(page.getByText("Giãn tải thẻ quá hạn")).toBeVisible();
		await expect(page.getByText(/Bảo vệ 3 thẻ mới học/)).toBeVisible();

		await page.getByRole("button", { name: "15 từ", exact: true }).click();
		await page.getByRole("button", { name: "5 ngày", exact: true }).click();
		await page.getByRole("button", { name: "Áp dụng giãn tải" }).click();
		await page.getByRole("button", { name: "Xác nhận dời 10 thẻ" }).click();

		await expect(page.getByText(/Đã dời 10 thẻ ổn định sang 5 ngày tới/)).toBeVisible();
		await expect(page.getByRole("img", { name: "Hôm nay: 15 thẻ" })).toBeVisible();

		await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
		await expect(page.getByText(/Đã hoàn tác giãn tải/)).toBeVisible();
		await expect(page.getByRole("img", { name: "Hôm nay: 25 thẻ" })).toBeVisible();
	});

	test("chuyển tab đặt lại vị trí cuộn về đầu trang để không che tiêu đề Thư viện", async ({
		page,
	}) => {
		await seedAppState(page, { books: [SAMPLE_BOOK] });
		await page.goto("/");

		// Đảm bảo có thể cuộn sâu kể cả khi catalog chưa kịp tải hết
		await page.evaluate(() => {
			document.body.style.minHeight = "2000px";
			window.scrollTo(0, 600);
		});
		const scrolledY = await page.evaluate(() => window.scrollY);
		expect(scrolledY).toBeGreaterThan(0);

		await page.getByRole("button", { name: "Hãy đọc" }).first().click();
		const heading = page.getByRole("heading", { name: "Thư viện" });
		await expect(heading).toBeVisible();

		await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
		const box = await heading.boundingBox();
		expect(box).not.toBeNull();
		if (box) {
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.y).toBeLessThan(300);
		}
	});

	test("hiển thị 34 kệ sách chủ đề, lọc đúng và sửa nhãn A1–B2 ở Thư viện", async ({ page }) => {
		await seedAppState(page);
		await page.goto("/");

		await page.getByRole("button", { name: "Hãy đọc" }).first().click();
		await expect(page.getByText(/bản song ngữ A1–B2/)).toBeVisible();
		await expect(page.getByText(/A1–C1/)).toHaveCount(0);

		await page.getByRole("button", { name: /Kệ, Tuyển tập & Thể loại/ }).click();
		await expect(page.getByText("Kệ sách chủ đề", { exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: "Giải thích Kệ sách chủ đề" })).toBeVisible();

		await page.getByRole("button", { name: "EWA Reading Club", exact: true }).click();
		const activeChip = page.getByRole("button", { name: "EWA Reading Club" }).last();
		await expect(activeChip).toBeVisible();
		await activeChip.click();
		await expect(page.getByRole("button", { name: "Mọi kệ", exact: true })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	test("xem trước sao lưu hiển thị đúng nhãn mới và khôi phục xóa sạch tombstone sync", async ({
		page,
	}) => {
		await seedAppState(page);
		await page.addInitScript(() => {
			localStorage.setItem("linguaflow.deleted_books.v1", JSON.stringify(["b-old"]));
			localStorage.setItem("linguaflow.deleted_words.v1", JSON.stringify(["oldword"]));
			localStorage.setItem(
				"linguaflow.pending_chapter_sync.v1",
				JSON.stringify([{ bookId: "b1", chapterId: "c1", updatedAt: "2026-12-01T00:00:00.000Z" }]),
			);
		});
		await page.goto("/");

		await page.getByRole("button", { name: "Hồ sơ của tôi" }).first().click();
		await page.getByRole("button", { name: /Cài đặt/ }).click();

		const backupPayload = {
			format: "linguaflow-backup",
			version: 1,
			appVersion: "0.38.1",
			exportedAt: "2026-12-26T10:00:00.000Z",
			data: {
				favorites: ["appewa-test-1"],
				mistakes: { "lesson-1": [0, 2] },
				savedWords: SAMPLE_WORDS,
			},
		};
		await page.locator('input[type="file"][accept=".json,application/json"]').setInputFiles({
			name: "linguaflow-backup.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify(backupPayload), "utf8"),
		});

		await expect(page.getByText("Sách yêu thích", { exact: true })).toBeVisible();
		await expect(page.getByText("Câu làm sai trong bài học", { exact: true })).toBeVisible();
		await page.getByRole("button", { name: "Khôi phục & thay thế" }).click();

		await expect
			.poll(() => page.evaluate(() => localStorage.getItem("linguaflow.deleted_books.v1")))
			.toBeNull();
		await expect
			.poll(() => page.evaluate(() => localStorage.getItem("linguaflow.deleted_words.v1")))
			.toBeNull();
		await expect
			.poll(() => page.evaluate(() => localStorage.getItem("linguaflow.pending_chapter_sync.v1")))
			.toBeNull();
	});

	test("Gia sư AI mở được danh sách 66 bài luyện tập lộ trình mà không lỗi console", async ({
		page,
	}) => {
		const consoleErrors: string[] = [];
		page.on("pageerror", (err) => consoleErrors.push(err.message));
		page.on("console", (msg) => {
			if (msg.type() === "error") consoleErrors.push(msg.text());
		});
		await seedAppState(page);
		await page.goto("/");

		await page.getByRole("button", { name: "Gia sư AI" }).first().click();
		await page.getByRole("button", { name: /Chủ đề EWA & Lộ trình AI/ }).click();
		await page.getByRole("button", { name: /Luyện tập lộ trình \(66\)/ }).click();
		await expect(page.getByText(/Cấp A1 \(/)).toBeVisible();
		expect(consoleErrors).toEqual([]);
	});
});
