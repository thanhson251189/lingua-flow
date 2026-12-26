# Kiến Trúc Hệ Thống — LinguaFlow

## 1. Tổng quan
LinguaFlow sử dụng kiến trúc **Single Codebase Web-First + Native Bridge (Capacitor)**:
- 100% giao diện và nghiệp vụ viết bằng React + TypeScript.
- Khi build cho Web: xuất ra thư mục tĩnh `dist/`, deploy miễn phí trên GitHub Pages (workflow `.github/workflows/deploy-pages.yml`).
- Khi đóng gói cho Android: Capacitor nhúng `dist/` vào WebView tối ưu kèm native plugins (`TextToSpeech`, `SpeechRecognizer`, `StudyReminder`, `ApkUpdater`, `AudioPlayback` Foreground Service).

## 2. Luồng dữ liệu hai chế độ (Hybrid Storage)
Để dùng thử tức thì và học offline thuận tiện:
1. **Guest Mode (mặc định khi chưa cấu hình Supabase hoặc chưa đăng nhập):**
   - Toàn bộ sách người dùng tạo, tiến độ đọc, từ vựng đã lưu và cache tra từ nằm trong `localStorage` (qua `src/lib/storage.ts`).
2. **Cloud Sync Mode (khi cấu hình Supabase & đăng nhập):**
   - Đọc/ghi trực tiếp qua Supabase PostgreSQL có bảo vệ bằng **Row Level Security (RLS)**.
   - Mỗi người dùng chỉ truy cập được dữ liệu thuộc `auth.uid()` của mình (trừ sách mẫu có `user_id IS NULL`).

## 3. Luồng tra từ theo ngữ cảnh (Tap-to-Translate)
1. Người dùng chạm vào 1 từ trong câu đọc (`Reader`).
2. Ứng dụng chuẩn hóa từ (`normalizeWord`) và kiểm tra theo thứ tự ưu tiên:
   - **Cache cục bộ** (tránh gọi lặp).
   - **Supabase Edge Function (`translate-word`)** nếu đã kết nối Supabase.
   - **Gemini API trực tiếp** nếu người dùng nhập Gemini API key cá nhân trong màn Cài đặt (chế độ cá nhân/BYOK).
   - **Từ điển ngoại tuyến EWA (`src/lib/dictionary.ts`, 17.652 từ)** và **từ điển rút gọn tích hợp (`src/data/builtinDictionary.ts`)** làm phương án dự phòng miễn phí khi không có mạng hoặc chưa cấu hình AI.
3. Kết quả trả về: nghĩa theo ngữ cảnh, phiên âm IPA, loại từ, ví dụ ngắn và lưu cache để các lần bấm sau tức thì.

## 4. Lớp bọc Nghe đọc (TTS) đa nền tảng
Module `src/lib/tts.ts` tự nhận diện môi trường bằng `Capacitor.isNativePlatform()`:
- **Android APK:** Gọi `@capacitor-community/text-to-speech` sử dụng Google TTS có sẵn trên máy.
- **Trình duyệt Web:** Gọi `window.speechSynthesis` chọn giọng phù hợp mã ngôn ngữ (`en-US`, `en-GB`...).

## 5. Bảo mật
- Không hardcode API key trong mã nguồn hoặc file committed vào git.
- Khi deploy cho nhiều người, luôn giữ `GEMINI_API_KEY` trong Supabase Edge Function Secrets; tùy chọn nhập key ở màn Cài đặt chỉ dành cho mục đích tự host / dùng cá nhân.
- Edge Functions xác thực JWT của **user thật** (không chấp nhận anon key), kiểm tra quyền sở hữu chương trước khi ghi đè bản dịch sách cá nhân và giới hạn hạn mức gọi AI mỗi ngày theo từng tính năng (`word`/`chapter`/`story`) qua RPC `consume_ai_quota_by_feature` (fallback `consume_ai_quota`).
- Khi lỗi AI/quota, client tự rơi về cache, Gemini BYOK hoặc từ điển offline thay vì chặn người dùng.

## 6. Đồng bộ dữ liệu
- Đăng nhập: gộp sổ từ/tiến độ đọc giữa local và cloud (bản mới hơn thắng), tải sách cá nhân từ Supabase và đẩy các sách Guest chưa sync lên cloud.
- Xóa sách/từ trên thiết bị ghi tombstone (`deletedBooks`/`deletedWords`) để xóa bù lên cloud khi có mạng lại; tiến độ đọc của mọi sách (kể cả sách catalog `appewa-*`) đồng bộ qua `user_state["readingProgress"]`.
- Android: nút Back cứng đóng trình đọc trước khi thoát app.

## 7. Nguồn catalog và tự động cập nhật sách mới
- Catalog tĩnh nằm ở `public/catalog/appewa/` và được GitHub Pages phục vụ. Web tải cùng origin.
- APK ưu tiên `REMOTE_CATALOG_BASE` (GitHub Pages) khi có mạng, tự rơi về file đóng gói trong APK
  khi offline hoặc khi file chưa có trên web (`src/lib/catalogSource.ts`). Nhờ vậy sách mới xuất
  hiện trong APK đã cài mà không phải phát hành bản mới; audio vẫn stream MP3 từ CDN EWA.
- Máy cá nhân chạy `scripts/appewa-sync.mjs` theo lịch Windows Task Scheduler: crawl tăng dần
  (chỉ sách/từ chưa có), export, verify, tải media mới vào `data/appewa-full/media/` (ngoài git),
  ghi `data/appewa-full/sync-report.json`, rồi commit/push catalog để Pages deploy.

## 8. Khóa học tĩnh (learning catalog)
- Khóa học EWA nằm cùng cây catalog: `public/catalog/appewa/learning/index.json.gz` (19 section →
  chặng → bài) và `learning/lessons/<lessonId>.json.gz` cho từng bài, nên dùng chung cơ chế
  `fetchCatalogFile` (ưu tiên Pages khi có mạng, rơi về bản trong APK khi offline).
- `src/lib/courseCatalog.ts` và `src/lib/courseProgress.ts` quản lý kiểu dữ liệu/cache bài học, đọc/ghi tiến độ trong `localStorage` (`linguaflow.course.v1`), quyết định bài/chặng nào đã mở và tính thưởng.
- `src/features/training/CourseView.tsx` là màn lộ trình; `src/features/training/lesson/` là trình chơi 10 dạng exercise (gồm `judge`/`write`), tự phát video/poster/MP3 từ CDN EWA và rơi về TTS khi thiếu bản thu.
- Nội dung bài học không nhân bản vào DB: chỉ App đọc catalog tĩnh, còn XP/coin đi qua
  `userStats` như các phiên luyện khác nên đồng bộ/streak giữ nguyên hành vi cũ.
