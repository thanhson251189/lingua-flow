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

- **Khởi động & tải thư viện:** `main.tsx` render `App` vào `#root` ([main.tsx:11-15](../../src/main.tsx#L11-L15)); `useLibraryState` tự tải danh mục bằng `fetchCatalogIndex()` ([catalog.ts:153-170](../../src/lib/catalog.ts#L153-L170)), hàm này đọc `index.json` qua `fetchCatalogFile` (cùng 34 kệ sách từ `fetchCatalogShelves()` ở [catalog.ts:241-260](../../src/lib/catalog.ts#L241-L260)). Trên APK, catalog ưu tiên bản GitHub Pages rồi mới rơi về bản đóng gói ([catalogSource.ts:21-28](../../src/lib/catalogSource.ts#L21-L28)).
- **Mở sách để đọc:** chi tiết sách gom các bản cấp độ chung một thẻ (`detailVariants`, [App.tsx:293-296](../../src/App.tsx#L293-L296)); bấm Đọc/Nghe mới tải nội dung qua `loadBookChapters()` ([catalog.ts:360-369](../../src/lib/catalog.ts#L360-L369)) rồi mở `ReaderView` qua `ActiveReaderOverlay` ([BookOverlays.tsx:66-104](../../src/app/BookOverlays.tsx#L66-L104), [ReaderView.tsx:78-94](../../src/features/reader/ReaderView.tsx#L78-L94)).
- **Tra từ:** sách EWA mang sẵn gợi ý nghĩa theo vị trí ký tự ([models.ts:16-29](../../src/types/models.ts#L16-L29)); khi thiếu, chuỗi fallback là cache → Edge Function → Gemini cá nhân → từ điển offline ([ai.ts:111-130](../../src/lib/ai.ts#L111-L130)) đi qua seam `AiTransport` ([aiTransport.ts:47](../../src/lib/aiTransport.ts#L47)).
- **Đồng bộ:** phiên đăng nhập và đồng bộ 2 chiều/realtime được nối qua `useAccountSync` ([App.tsx:239-242](../../src/App.tsx#L239-L242), [useAccountSync.ts:196](../../src/lib/useAccountSync.ts#L196)), ủy quyền luồng gộp cho `syncEngine` ([syncEngine.ts:271-290](../../src/lib/syncEngine.ts#L271-L290)) cùng `syncTypes.ts`/`syncBooks.ts`/`syncRealtime.ts`. Chưa cấu hình Supabase thì client là `null` và app chạy thuần cục bộ ([supabase.ts:6-15](../../src/lib/supabase.ts#L6-L15)).

## Điểm vào và lệnh chính

- Điểm vào web: [index.html:18-21](../../index.html#L18-L21) nạp `/src/main.tsx`; build của Vite đọc version từ `package.json`, còn các màn phụ trong `src/app/AppTabContent.tsx`, `src/app/BookOverlays.tsx` và `CourseView.tsx` được tách tải lười bằng `React.lazy` + `Suspense` bọc trong `ChunkErrorBoundary` ([vite.config.ts:10-21](../../vite.config.ts#L10-L21)).
- Dev/build/test: `dev`, `build` (typecheck + vite build), `typecheck`, `lint` (Biome), `test` (Vitest), `test:e2e` (Playwright), `cap:sync` ([package.json:6-16](../../package.json#L6-L16)).
- Dữ liệu: các lệnh `catalog:*` nằm cùng file ([package.json:18-30](../../package.json#L18-L30)); CI tách 2 job: `verify-and-build` (read-only: lint/typecheck/test + `catalog:verify:public` + build) và `deploy` (write-only đẩy `dist` lên `gh-pages`) ([deploy-pages.yml:15-37](../../.github/workflows/deploy-pages.yml#L15-L37), [deploy-pages.yml:62-84](../../.github/workflows/deploy-pages.yml#L62-L84)).

## Ranh giới đáng chú ý

- `App.tsx` là trung tâm điều phối: ủy quyền state học tập sang các hook miền nạp từ localStorage lúc khởi tạo ([App.tsx:95-175](../../src/App.tsx#L95-L175)) và truyền xuống feature qua `src/app/AppTabContent.tsx` và `src/app/BookOverlays.tsx` — feature không tự đọc ghi chéo lẫn nhau, ngoại trừ vài loader catalog dùng chung.
- Dữ liệu EWA là tài nguyên chạy-lúc-đọc, không phải một module code: `scripts/` ghi vào `public/catalog/appewa/`, còn app chỉ tải file khi mở sách/bài ([catalog.ts:266](../../src/lib/catalog.ts#L266)).
- Ba kiểu dữ liệu lõi nằm ở một nguồn duy nhất: `Sentence`/`Book`/`SavedWord`/`AppSettings` trong [models.ts:38-66](../../src/types/models.ts#L38-L66), [models.ts:110-129](../../src/types/models.ts#L110-L129), [models.ts:161-175](../../src/types/models.ts#L161-L175).
