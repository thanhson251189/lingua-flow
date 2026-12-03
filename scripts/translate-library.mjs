// Script CLI dịch hàng loạt các truyện trong public/catalog/ bằng Gemini API
// theo nhịp an toàn (tránh rate limit) và lưu trực tiếp vào public/catalog/<level>.json.
// Cách chạy:
//   $env:GEMINI_API_KEY="AIza..."
//   node scripts/translate-library.mjs A1 10

import fs from "node:fs";
import path from "node:path";

const level = (process.argv[2] || "A1").toUpperCase();
const limit = Number(process.argv[3] || 10);
const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
	console.error("Thiếu biến môi trường GEMINI_API_KEY.");
	process.exit(1);
}

const catalogPath = path.resolve("public", "catalog", `${level}.json`);
if (!fs.existsSync(catalogPath)) {
	console.error(`Không tìm thấy file ${catalogPath}`);
	process.exit(1);
}

// Danh sách model mặc định, đồng bộ với src/lib/geminiModels.ts và
// supabase/functions/_shared/gemini.ts. Override bằng biến môi trường GEMINI_MODELS.
const MODELS = (
	process.env.GEMINI_MODELS ||
	"gemini-3.6-flash,gemini-3.8-flash,gemini-3.5-flash-lite,gemini-2.5-flash"
)
	.split(",")
	.map((model) => model.trim())
	.filter(Boolean);

async function translateChapter(bookSlug, sentences) {
	const numbered = sentences.map((s, i) => `${i + 1}. ${s.original}`).join("\n");
	const prompt = [
		`Bạn là dịch giả văn học chuyên nghiệp. Đọc trọn chương truyện "${bookSlug}" dưới đây để nắm mạch truyện, giọng điệu và xưng hô, sau đó dịch từng câu sang tiếng Việt thuần Việt, tự nhiên, giàu cảm xúc.`,
		`Giữ ĐÚNG ${sentences.length} câu theo thứ tự.`,
		numbered,
		`Chỉ trả về JSON: {"translations": string[]}`,
	].join("\n");

	for (const model of MODELS) {
		const res = await fetch(
			`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					contents: [{ parts: [{ text: prompt }] }],
					generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
				}),
			},
		);

		if (res.ok) {
			const json = await res.json();
			const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
			const parsed = JSON.parse(raw);
			return parsed.translations || [];
		}
		if (res.status === 429) {
			console.warn("Chạm giới hạn tốc độ (HTTP 429), tạm nghỉ 15 giây...");
			await new Promise((r) => setTimeout(r, 15000));
		}
	}
	throw new Error(`Không dịch được ${bookSlug}`);
}

async function main() {
	const data = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
	let doneBooks = 0;

	for (const [slug, chapters] of Object.entries(data)) {
		if (doneBooks >= limit) break;
		let modified = false;

		for (const ch of chapters) {
			if (ch.sentences.every((s) => s.translation?.trim())) continue;
			console.log(`Dịch ${slug} (${ch.title}, ${ch.sentences.length} câu)...`);
			const translations = await translateChapter(slug, ch.sentences);
			ch.sentences = ch.sentences.map((s, idx) => ({
				...s,
				translation: translations[idx]?.trim() || s.translation || "",
			}));
			modified = true;
			await new Promise((r) => setTimeout(r, 2500));
		}

		if (modified) {
			doneBooks += 1;
			fs.writeFileSync(catalogPath, JSON.stringify(data), "utf8");
			console.log(`Đã lưu ${doneBooks}/${limit}: ${slug}`);
		}
	}

	console.log(`Hoàn tất dịch ${doneBooks} truyện trình độ ${level}.`);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
