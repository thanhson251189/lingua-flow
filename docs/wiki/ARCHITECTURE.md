# LinguaFlow — Kiến trúc tổng quan

Ứng dụng đọc sách/bài viết song ngữ, chạm từ để tra nghĩa theo ngữ cảnh, lưu từ vựng và nghe đọc (TTS), chạy chung một codebase cho Web và Android APK ([README.md:1-3](../../README.md#L1-L3)). Frontend là React 19 + Vite + TypeScript strict, dữ liệu học liệu EWA được tải lazy từ catalog nén, còn đăng nhập/đồng bộ qua Supabase là tùy chọn (chưa cấu hình thì chạy chế độ khách lưu cục bộ).

## Bản đồ module

| Module | Nhiệm vụ | Phụ thuộc chính | Chi tiết |
| --- | --- | --- | --- |
| App shell & điều hướng | Điểm vào, 5 tab, state trung tâm, settings | reader, library-dictionary, training-course, vocabulary-srs, tutor-ai, storage-sync | [app-shell.md](modules/app-shell.md) |
| Trình đọc & âm thanh | Đọc song ngữ, tra từ, MP3/TTS, luyện nghe/nói | library-dictionary, tutor-ai, vocabulary-srs, storage-sync, android-platform | [reader.md](modules/reader.md) |
| Thư viện & từ điển | Catalog EWA lazy-load, kệ sách, từ điển offline, nhập tệp | storage-sync, tutor-ai, android-platform | [library-dictionary.md](modules/library-dictionary.md) |
| Khóa học, trò chơi & cửa hàng | Lộ trình bài học (10 dạng, bài AI), 12 mini-game, hội thoại, shop coin | library-dictionary, vocabulary-srs, storage-sync, tutor-ai | [training-course.md](modules/training-course.md) |
| Sổ từ, SRS & hồ sơ | Sổ từ, FSRS-6, trạng thái từ, thống kê/thành tích | library-dictionary, storage-sync, training-course | [vocabulary-srs.md](modules/vocabulary-srs.md) |
| Gia sư AI & kiểm tra đầu vào | Gemini/Edge Function, chấm viết, placement, Harper | library-dictionary, storage-sync, training-course, vocabulary-srs | [tutor-ai.md](modules/tutor-ai.md) |
| Lưu trữ cục bộ & đồng bộ cloud | localStorage, Supabase client, sync 2 chiều + realtime, backup | vocabulary-srs, training-course, library-dictionary | [storage-sync.md](modules/storage-sync.md) |
| Pipeline dữ liệu EWA | Crawl → export catalog → verify → sync hằng ngày | (độc lập, ghi `public/catalog/`) | [catalog-pipeline.md](modules/catalog-pipeline.md) |
| Backend Supabase | Edge Functions AI + quota, migrations, RLS, realtime | (độc lập) | [supabase-backend.md](modules/supabase-backend.md) |
| Android & nền tảng gốc | Capacitor/APK, plugin Java, nhắc học, cập nhật app | app-shell, storage-sync | [android-platform.md](modules/android-platform.md) |

## Luồng chính

```mermaid
graph LR
    APP["App.tsx (điều phối)"] --> LIB["Thư viện & từ điển"]
    APP --> READ["Trình đọc"]
    APP --> TRAIN["Khóa học & trò chơi"]
    APP --> VOCAB["Sổ từ & SRS"]
    APP --> TUTOR["Gia sư AI"]
    APP --> SYNC["Lưu trữ & đồng bộ"]
    LIB --> CAT["Catalog EWA (lazy)"]
    SYNC --> SB["Supabase"]
    TUTOR --> SB
    PIPE["scripts/"] --> CAT
```

- **Khởi động & tải thư viện:** `main.tsx` render `App` vào `#root` ([main.tsx:11-15](../../src/main.tsx#L11-L15)); `App` tự tải danh mục bằng `fetchCatalogIndex()` ([App.tsx:375-400](../../src/App.tsx#L375-L400)), hàm này đọc `index.json` qua `fetchCatalogFile` ([catalog.ts:132-155](../../src/lib/catalog.ts#L132-L155)). Trên APK, catalog ưu tiên bản GitHub Pages rồi mới rơi về bản đóng gói ([catalogSource.ts:21-28](../../src/lib/catalogSource.ts#L21-L28)).
- **Mở sách để đọc:** chi tiết sách gom các bản cấp độ chung một thẻ ([App.tsx:718-728](../../src/App.tsx#L718-L728)); bấm Đọc/Nghe mới tải nội dung qua `loadBookChapters()` ([catalog.ts:272-282](../../src/lib/catalog.ts#L272-L282)) rồi mở `ReaderView` bằng props/callback từ `App` ([ReaderView.tsx:114-129](../../src/features/reader/ReaderView.tsx#L114-L129)).
- **Tra từ:** sách EWA mang sẵn gợi ý nghĩa theo vị trí ký tự ([models.ts:16-29](../../src/types/models.ts#L16-L29)); khi thiếu, chuỗi fallback là cache → Edge Function → Gemini cá nhân → từ điển offline ([ai.ts:79-97](../../src/lib/ai.ts#L79-L97)) đi qua seam `AiTransport` ([aiTransport.ts:21-33](../../src/lib/aiTransport.ts#L21-L33)).
- **Đồng bộ:** phiên đăng nhập lấy từ `supabase.auth` ([App.tsx:480-498](../../src/App.tsx#L480-L498)); khi đã đăng nhập, `App` giao luồng gộp hai chiều và realtime cho `syncEngine` ([App.tsx:588-596](../../src/App.tsx#L588-L596), [syncEngine.ts:487-505](../../src/lib/syncEngine.ts#L487-L505)). Chưa cấu hình Supabase thì client là `null` và app chạy thuần cục bộ ([supabase.ts:6-15](../../src/lib/supabase.ts#L6-L15)).

## Điểm vào và lệnh chính

- Điểm vào web: [index.html:18-21](../../index.html#L18-L21) nạp `/src/main.tsx`; build của Vite đọc version từ `package.json` và chia chunk reader/training ([vite.config.ts:10-21](../../vite.config.ts#L10-L21), [vite.config.ts:40-46](../../vite.config.ts#L40-L46)).
- Dev/build/test: `dev`, `build` (typecheck + vite build), `typecheck`, `lint` (Biome), `test` (Vitest), `cap:sync` ([package.json:6-16](../../package.json#L6-L16)).
- Dữ liệu: các lệnh `catalog:*` nằm cùng file ([package.json:17-29](../../package.json#L17-L29)); CI chạy lint/typecheck/test + `catalog:verify:public` rồi mới build và đẩy `dist` lên nhánh `gh-pages` ([deploy-pages.yml:31-43](../../.github/workflows/deploy-pages.yml#L31-L43), [deploy-pages.yml:48-56](../../.github/workflows/deploy-pages.yml#L48-L56)).

## Ranh giới đáng chú ý

- `App.tsx` là trung tâm điều phối: giữ toàn bộ state học tập (sách cá nhân, sổ từ, tiến độ, XP...) nạp từ localStorage lúc khởi tạo ([App.tsx:206-230](../../src/App.tsx#L206-L230)) và truyền xuống feature qua props — feature không tự đọc ghi chéo lẫn nhau, ngoại trừ vài loader catalog dùng chung.
- Dữ liệu EWA là tài nguyên chạy-lúc-đọc, không phải một module code: `scripts/` ghi vào `public/catalog/appewa/`, còn app chỉ tải file khi mở sách/bài ([catalog.ts:178-195](../../src/lib/catalog.ts#L178-L195)).
- Ba kiểu dữ liệu lõi nằm ở một nguồn duy nhất: `Sentence`/`Book`/`SavedWord`/`AppSettings` trong [models.ts:38-66](../../src/types/models.ts#L38-L66), [models.ts:110-129](../../src/types/models.ts#L110-L129), [models.ts:161-175](../../src/types/models.ts#L161-L175).
