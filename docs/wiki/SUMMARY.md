# lingua-flow — Repo Wiki

_Chế độ: `lite` · Modules: 1/10._

- [Kiến trúc tổng quan](ARCHITECTURE.md)

## Modules

- [App shell & điều hướng](modules/app-shell.md) — _stale_ — Điểm vào web, điều hướng 5 tab, state trung tâm trong App.tsx và các màn hình dùng chung (components, settings).
- [Trình đọc & âm thanh](modules/reader.md) — _stale_ — Đọc sách song ngữ liền mạch: tách câu/từ, tra từ, nghe MP3 (có cache offline)/TTS, luyện nghe, chép chính tả và luyện nói.
- [Thư viện & từ điển](modules/library-dictionary.md) — _stale_ — Tải lazy catalog EWA (sách, thể loại/tuyển tập, từ điển, tần suất, độ khó), thư viện/kệ sách, tra từ điển offline và nhập tệp thành sách cá nhân.
- [Khóa học, trò chơi & cửa hàng](modules/training-course.md) — _stale_ — Lộ trình khóa học EWA theo bài (10 dạng bài, kèm bài AI), kho 12 mini-game, hội thoại nhân vật, thách đấu hằng ngày và cửa hàng coin.
- [Sổ từ, SRS & hồ sơ](modules/vocabulary-srs.md) — _stale_ — Sổ từ đã lưu, ôn tập FSRS-6 (chấm điểm, dự báo tải, tối ưu trọng số), trạng thái từ đã biết/bỏ qua và hồ sơ/thống kê/thành tích.
- [Gia sư AI & kiểm tra đầu vào](modules/tutor-ai.md) — _stale_ — Gọi Gemini/Edge Function để tra từ theo ngữ cảnh, dịch chương, tạo truyện, thảo luận sách, chấm bài viết gia sư (kèm 34 chủ đề + 66 bài AI lộ trình); kèm kiểm tra trình độ thích ứng và Harper chạy trên máy.
- [Lưu trữ cục bộ & đồng bộ cloud](modules/storage-sync.md) — _stale_ — localStorage (khóa version, dọn cache khi đầy quota), client Supabase, đồng bộ hai chiều + realtime, gộp dữ liệu và sao lưu/khôi phục JSON.
- [Pipeline dữ liệu EWA (scripts)](modules/catalog-pipeline.md) — _stale_ — Crawl từ EWA, xuất catalog nén vào public/catalog/appewa/, verify, và đồng bộ tăng dần hằng ngày (kèm tải media về máy).
- [Backend Supabase](modules/supabase-backend.md) — _stale_ — Edge Functions dịch từ/chương và tạo truyện (xác thực + hạn mức AI), migrations tạo bảng, RLS và realtime.
- [Android & nền tảng gốc](modules/android-platform.md) — Capacitor đóng gói web thành APK, plugin Java gốc (nhận giọng nói, nhắc học, cập nhật APK) và cầu nối nền tảng phía TS.

_Tự sinh bằng `scripts/sync_index.py` — không sửa tay._
