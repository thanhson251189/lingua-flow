#!/usr/bin/env node
// Đồng bộ TĂNG DẦN thư viện EWA về app: chỉ lấy sách/từ mới, xuất catalog, tải media mới
// (audio MP3, bìa, media từ điển) và tuỳ chọn tự commit + push để web cập nhật ngay.
//
// Luồng: kiểm tra token → crawl phần mới → export catalog → verify → tải media mới → báo cáo → push.
// Dùng: node scripts/appewa-sync.mjs [--push] [--no-media]
//   --push      commit + push public/catalog/appewa khi có dữ liệu mới (để GitHub Pages tự deploy)
//   --no-media  bỏ bước tải audio/bìa/từ điển về data/appewa-full/media
//
// Token EWA đọc theo thứ tự: biến môi trường APPEMA_TOKEN → %TEMP%\appewa\token.txt →
// data/appewa-full/token.txt (ổn định cho Task Scheduler vì %TEMP% có thể đổi).
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
	APPEWA_API as API,
	buildAppewaHeaders,
	readAppewaToken as readToken,
} from "./_appewa-common.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data", "appewa-full");
const BOOKS_DIR = path.join(DATA_DIR, "books");
const MEDIA_DIR = path.join(DATA_DIR, "media");
const PUBLIC_CATALOG = path.join(ROOT, "public", "catalog", "appewa");
const PUBLIC_BOOKS = path.join(PUBLIC_CATALOG, "books");
const LOCK_FILE = path.join(DATA_DIR, ".sync.lock");
const REPORT_FILE = path.join(DATA_DIR, "sync-report.json");
const MAX_HISTORY = 60;
const TOKEN_HINT =
	"Đăng nhập app.appewa.com, mở DevTools > Local Storage lấy session (JWT) rồi ghi vào " +
	"data/appewa-full/token.txt hoặc %TEMP%\\appewa\\token.txt.";

const args = process.argv.slice(2);
const PUSH = args.includes("--push");
const WITH_MEDIA = !args.includes("--no-media");

const startedAt = Date.now();
const log = (message = "") => console.log(message);

class SyncError extends Error {
	constructor(message, code = 1) {
		super(message);
		this.code = code;
	}
}

function isProcessAlive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

/** Một lượt sync chạy dài (crawl + tải audio) nên phải chặn 2 lượt chồng nhau bằng tạo file nguyên tử. */
async function acquireLock() {
	await fs.mkdir(DATA_DIR, { recursive: true });
	const payload = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() });
	for (let attempt = 0; attempt < 2; attempt += 1) {
		try {
			await fs.writeFile(LOCK_FILE, payload, { encoding: "utf8", flag: "wx" });
			return;
		} catch (error) {
			if (error?.code !== "EEXIST") throw error;
			const previous = await readJson(LOCK_FILE);
			if (previous?.pid && previous.pid !== process.pid && isProcessAlive(previous.pid)) {
				throw new SyncError(
					`Đang có lượt sync khác chạy (pid ${previous.pid}, từ ${previous.startedAt}). Bỏ qua lượt này.`,
					3,
				);
			}
			// Lock cũ mồ côi: xóa và thử tạo nguyên tử lại 1 lần.
			await fs.rm(LOCK_FILE, { force: true });
		}
	}
	throw new SyncError("Không tạo được lock file đồng bộ sau 2 lần thử.", 3);
}

async function releaseLock() {
	await fs.rm(LOCK_FILE, { force: true });
}

async function readJson(file, fallback = null) {
	try {
		return JSON.parse(await fs.readFile(file, "utf8"));
	} catch {
		return fallback;
	}
}

async function listFiles(dir, extension = "") {
	try {
		const entries = await fs.readdir(dir);
		return extension ? entries.filter((name) => name.endsWith(extension)) : entries;
	} catch {
		return [];
	}
}

async function countWords() {
	try {
		const ids = JSON.parse(
			zlib.gunzipSync(await fs.readFile(path.join(DATA_DIR, "word-ids.json.gz"))).toString("utf8"),
		);
		return Array.isArray(ids) ? ids.length : 0;
	} catch {
		return 0;
	}
}

async function snapshot() {
	const [dataBooks, publicBooks, audioFiles, coverFiles] = await Promise.all([
		listFiles(BOOKS_DIR, ".json.gz"),
		listFiles(PUBLIC_BOOKS, ".json.gz"),
		listFiles(path.join(MEDIA_DIR, "audio"), ".mp3"),
		listFiles(path.join(MEDIA_DIR, "covers")),
	]);
	let publicIndexIds = [];
	try {
		const index = JSON.parse(await fs.readFile(path.join(PUBLIC_CATALOG, "index.json"), "utf8"));
		publicIndexIds = Array.isArray(index) ? index.map((item) => item.id) : [];
	} catch {
		// chưa có catalog: lần đầu xuất toàn bộ
	}
	return {
		dataBookIds: new Set(dataBooks.map((file) => file.replace(/\.json\.gz$/, ""))),
		publicBookIds: new Set(publicBooks.map((file) => file.replace(/\.json\.gz$/, ""))),
		publicIndexIds: new Set(publicIndexIds),
		audioCount: audioFiles.length,
		coverCount: coverFiles.length,
		wordCount: await countWords(),
	};
}

function childEnv({ withToken = false } = {}) {
	const env = {
		...process.env,
		// Chạy từ Task Scheduler không có người ngồi trước máy: thiếu credential thì báo lỗi ngay
		// thay vì treo chờ hộp thoại đăng nhập Git.
		GIT_TERMINAL_PROMPT: "0",
		GCM_INTERACTIVE: "never",
	};
	if (withToken) {
		env.APPEMA_TOKEN = token;
	} else {
		delete env.APPEMA_TOKEN;
	}
	return env;
}

function run(command, commandArgs, options = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, commandArgs, {
			cwd: ROOT,
			stdio: "inherit",
			env: childEnv(options),
		});
		child.on("error", reject);
		child.on("exit", (code) => {
			if (code === 0) resolve();
			else reject(new Error(`${command} ${commandArgs.join(" ")} thoát với mã ${code}`));
		});
	});
}

/** Chạy lệnh và trả stdout (dùng cho git status). */
function capture(command, commandArgs) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, commandArgs, {
			cwd: ROOT,
			stdio: ["ignore", "pipe", "pipe"],
			env: childEnv(),
		});
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk;
		});
		child.on("error", reject);
		child.on("exit", (code) => {
			if (code === 0) resolve(stdout);
			else reject(new Error(`${command} ${commandArgs.join(" ")} thất bại: ${stderr.trim()}`));
		});
	});
}

async function step(label, task) {
	const stepStarted = Date.now();
	log(`\n=== ${label} ===`);
	await task();
	log(`=== ${label}: xong sau ${((Date.now() - stepStarted) / 1000).toFixed(1)} giây ===`);
}

/** Token hết hạn là lỗi hay gặp nhất của lịch chạy ngầm — báo rõ để còn đăng nhập lại EWA. */
async function checkToken() {
	const response = await fetch(`${API}/api/v29/library?_fields=books(_id)`, {
		headers: buildAppewaHeaders(token, {
			acceptLanguage: "vi",
			extra: {
				Origin: "https://app.appewa.com",
				Referer: "https://app.appewa.com/",
				"User-Agent":
					"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
			},
		}),
		signal: AbortSignal.timeout(20_000),
	});
	if (response.status === 401 || response.status === 403) {
		throw new SyncError(`Token EWA đã hết hạn. ${TOKEN_HINT}`, 2);
	}
	if (!response.ok) {
		throw new SyncError(`Không kiểm tra được token EWA (HTTP ${response.status}).`, 1);
	}
}

async function readMediaReport() {
	const report = await readJson(path.join(MEDIA_DIR, "download-report.json"), null);
	const phases = Array.isArray(report?.phases) ? report.phases : [];
	const downloadedOf = (phase) =>
		Math.max(
			0,
			(phase?.done ?? 0) - (phase?.skipped ?? 0) - (phase?.failed ?? 0) - (phase?.notFound ?? 0),
		);
	const audio = phases.find((phase) => phase.label === "audio");
	return {
		downloaded: phases.reduce((sum, phase) => sum + downloadedOf(phase), 0),
		audioDownloaded: downloadedOf(audio),
		failed: phases.reduce((sum, phase) => sum + (phase?.failed ?? 0), 0),
		notFound: phases.reduce((sum, phase) => sum + (phase?.notFound ?? 0), 0),
	};
}

async function writeReport(entry) {
	const previous = await readJson(REPORT_FILE, { latest: null, history: [] });
	const history = Array.isArray(previous?.history) ? previous.history : [];
	history.unshift(entry);
	await fs.mkdir(DATA_DIR, { recursive: true });
	await fs.writeFile(
		REPORT_FILE,
		JSON.stringify({ latest: entry, history: history.slice(0, MAX_HISTORY) }, null, 1),
		"utf8",
	);
}

/** Chỉ commit đúng thư mục catalog trên nhánh main để không lỡ đẩy nhầm thay đổi hoặc nhánh khác. */
async function pushCatalog(changes) {
	const branch = (await capture("git", ["rev-parse", "--abbrev-ref", "HEAD"])).trim();
	if (branch !== "main") {
		log(`\nBỏ qua push vì đang ở nhánh "${branch}" (chỉ push tự động trên nhánh "main").`);
		return false;
	}
	const status = await capture("git", ["status", "--porcelain", "--", "public/catalog/appewa"]);
	if (!status.trim()) {
		const ahead = Number(
			(await capture("git", ["rev-list", "--count", "@{u}..HEAD"]).catch(() => "0")).trim(),
		);
		if (ahead > 0) {
			log(`\nĐẩy bù ${ahead} commit chưa push từ lượt trước.`);
			await run("git", ["push"]);
			return true;
		}
		log("\nKhông có thay đổi catalog — không cần commit/push.");
		return false;
	}
	const summary = [];
	if (changes.newPublicBooks > 0) summary.push(`${changes.newPublicBooks} sách mới`);
	if (changes.newWords > 0) summary.push(`${changes.newWords} từ điển mới`);
	if (summary.length === 0) summary.push("cập nhật dữ liệu");
	const message = `chore(catalog): đồng bộ EWA (${summary.join(", ")})`;
	log(`\nĐang commit: ${message}`);
	await run("git", ["add", "--", "public/catalog/appewa"]);
	// Chỉ commit đúng path catalog: thay đổi đang stage sẵn của việc khác không bị cuốn theo.
	await run("git", ["commit", "-m", message, "--", "public/catalog/appewa"]);
	await run("git", ["push"]);
	log("Đã push — GitHub Pages sẽ tự deploy catalog mới.");
	return true;
}

let token = "";

async function main() {
	let locked = false;
	let reportEntry = null;
	try {
		await acquireLock();
		locked = true;
		log(`Đồng bộ EWA lúc ${new Date().toLocaleString("vi-VN")}`);
		token = await readToken();
		if (!token) {
			throw new SyncError(`Thiếu token EWA. ${TOKEN_HINT}`, 2);
		}
		const before = await snapshot();
		await step("Kiểm tra token EWA", checkToken);
		await step("1/6 Crawl sách mới (library + catalog)", async () => {
			await run(
				process.execPath,
				[path.join(ROOT, "scripts", "appewa-crawl-full.mjs"), "library", "--force"],
				{
					withToken: true,
				},
			);
			await run(process.execPath, [path.join(ROOT, "scripts", "appewa-crawl-full.mjs"), "books"], {
				withToken: true,
			});
			await run(
				process.execPath,
				[path.join(ROOT, "scripts", "appewa-crawl-full.mjs"), "catalog", "--refresh-catalog"],
				{
					withToken: true,
				},
			);
		});
		await step("2/6 Cập nhật khóa học + nội dung phụ EWA", async () => {
			await run(
				process.execPath,
				[path.join(ROOT, "scripts", "appewa-crawl-learning.mjs"), "all"],
				{
					withToken: true,
				},
			);
			await run(process.execPath, [path.join(ROOT, "scripts", "appewa-crawl-extras.mjs"), "all"], {
				withToken: true,
			});
		});
		await step("3/6 Cập nhật từ điển tăng dần (sách + memento + khóa học + game)", () =>
			run(process.execPath, [path.join(ROOT, "scripts", "appewa-crawl-full.mjs"), "dictionary"], {
				withToken: true,
			}),
		);
		await step("4/6 Xuất catalog cho app + độ khó đọc", async () => {
			await run(process.execPath, [path.join(ROOT, "scripts", "appewa-export-full.mjs")]);
			await run(process.execPath, [path.join(ROOT, "scripts", "appewa-export-learning.mjs")]);
			await run(process.execPath, [path.join(ROOT, "scripts", "appewa-export-extras.mjs")]);
			// Sách mới thêm ở bước export phải có số liệu độ khó, nếu không sẽ bị bộ lọc "vừa sức" ẩn.
			await run(process.execPath, [path.join(ROOT, "scripts", "build-book-stats.mjs")]);
		});
		await step("5/6 Kiểm tra catalog public", () =>
			run(process.execPath, [path.join(ROOT, "scripts", "verify-public.mjs")]),
		);
		if (WITH_MEDIA) {
			await step("6/6 Tải media mới (sách, từ điển, khóa học, nội dung phụ)", () =>
				run(process.execPath, [path.join(ROOT, "scripts", "appewa-download-media.mjs"), "all"]),
			);
		} else {
			log("\n=== 6/6 Bỏ qua tải media (--no-media) ===");
		}

		const after = await snapshot();
		const newDataBookIds = [...after.dataBookIds].filter((id) => !before.dataBookIds.has(id));
		const newPublicBookIds = [...after.publicBookIds].filter((id) => !before.publicBookIds.has(id));
		const newIndexIds = [...after.publicIndexIds].filter((id) => !before.publicIndexIds.has(id));
		const media = WITH_MEDIA
			? await readMediaReport()
			: { downloaded: 0, audioDownloaded: 0, failed: 0, notFound: 0 };
		const changes = {
			newDataBooks: newDataBookIds.length,
			newPublicBooks: newPublicBookIds.length,
			newIndexBooks: newIndexIds.length,
			newWords: Math.max(0, after.wordCount - before.wordCount),
			audioDownloaded: media.audioDownloaded,
			mediaDownloaded: media.downloaded,
			mediaFailed: media.failed,
			mediaNotFound: media.notFound,
		};
		reportEntry = {
			finishedAt: new Date().toISOString(),
			durationSec: Math.round((Date.now() - startedAt) / 1000),
			ok: true,
			errors: [],
			...changes,
			totals: {
				books: after.dataBookIds.size,
				publicBooks: after.publicBookIds.size,
				words: after.wordCount,
				audioFiles: after.audioCount,
			},
			pushed: false,
		};

		const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
		if (newDataBookIds.length === 0 && changes.newWords === 0) {
			log(`\nKhông có sách/từ mới. Đã kiểm tra xong sau ${elapsed} giây.`);
		} else {
			log(
				`\nSÁCH MỚI: ${newDataBookIds.length} bản (public: ${newPublicBookIds.length}), ` +
					`từ mới: ${changes.newWords}, audio tải mới: ${changes.audioDownloaded}`,
			);
			if (newIndexIds.length > 0) {
				log(
					`  ID mới: ${newIndexIds.slice(0, 10).join(", ")}${newIndexIds.length > 10 ? "…" : ""}`,
				);
			}
		}
		log(`Xong sau ${elapsed} giây. Báo cáo: ${path.relative(ROOT, REPORT_FILE)}`);

		if (PUSH) {
			try {
				reportEntry.pushed = await pushCatalog(changes);
			} catch (error) {
				reportEntry.errors.push(`push thất bại: ${error.message}`);
				throw new SyncError(
					`Đồng bộ xong nhưng push thất bại: ${error.message}. Chạy lại "git push" sau khi xử lý xong.`,
					1,
				);
			}
		}
		await writeReport(reportEntry);
		return 0;
	} catch (error) {
		const code = error instanceof SyncError ? error.code : 1;
		console.error(`\nFAIL: ${error.message}`);
		// Không ghi đè sync-report.json khi bị chặn lock bởi lượt sync khác đang chạy (code 3).
		if (code !== 3) {
			await writeReport({
				...(reportEntry ?? {}),
				finishedAt: new Date().toISOString(),
				durationSec: Math.round((Date.now() - startedAt) / 1000),
				ok: false,
				errors: [...(reportEntry?.errors ?? []), error.message],
				pushed: reportEntry?.pushed ?? false,
			});
		}
		return code;
	} finally {
		if (locked) await releaseLock();
	}
}

process.exitCode = await main();
