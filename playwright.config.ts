import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./e2e",
	testMatch: /.*\.e2e\.ts/,
	timeout: 45_000,
	fullyParallel: false,
	retries: 0,
	reporter: [["list"]],
	use: {
		browserName: "chromium",
		baseURL: "http://127.0.0.1:4173",
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true,
		trace: "retain-on-failure",
	},
	webServer: {
		command: "npm run preview -- --port 4173 --host 127.0.0.1 --strictPort",
		url: "http://127.0.0.1:4173",
		reuseExistingServer: !process.env.CI,
		timeout: 30_000,
	},
});
