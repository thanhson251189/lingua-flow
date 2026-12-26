# Đối chiếu tính năng EWA ↔ LinguaFlow

Bảng theo dõi mức độ khớp với app/web EWA. Cập nhật mỗi bản phát hành.
Ký hiệu: ✅ có và dùng được · 🟡 có một phần · ⛔ chưa có · 🚫 cố tình không làm (hạ tầng trả phí/social).

| Màn / tính năng EWA | Route EWA | LinguaFlow | Ghi chú |
|---|---|---|---|
| Lộ trình khóa học (đường đi, sao, chặng) | `/roadmap` | ✅ | tab Hãy học, 19 section · 1.608 bài + **66 bài AI cuối chặng** |
| Bài học tương tác (**10/10 dạng**) | `/lesson/*` | ✅ | đủ 10 dạng: thẻ giảng giải, từ, bài đọc, pick, build, spell, speak, dialog, **judge** (89 câu Đúng/Sai) và **write** (285 câu viết/nói tự chấm theo `accepted[]`) |
| Ôn lỗi bài học (mistakes) | `/lesson/mistakes` | ✅ | lưu câu sai từng bài, nút "Ôn câu sai (N)" gom tối đa 20 câu từ 6 bài |
| Làm mới bài học (refresh) | `/lesson/refresh` | ✅ | nút "Làm mới bài đã học" mở lại bài đã xong (giữ điểm cao nhất) |
| Thư viện đọc | `/library` | ✅ | 2.093 bản / 794 nhóm, **34 kệ sách (`shelves.json`)**, **29 thể loại (`genres.json`)**, **tuyển tập (`compilations.json`)**, yêu thích, "Đọc tiếp" |
| Trình đọc + audio + tra từ | `/library/books/[id]/reader` | ✅ | audio từng câu, từ điển offline, **tải audio MP3 offline theo từng sách** (CacheStorage) |
| Kho game (**12/12 game**) | `/games` | ✅ | Memento, **Imposter**, **Sorter**, **Bubbles**, **Rhythm Words**, Word Race, Đấu từ, Rắn từ, Spin It, Word Corn, Pairfect, Wordcraft (dùng deck EWA 23.273 thẻ theo chủ đề) |
| Wordcraft (xếp từ) | `/games/wordcraft` | ✅ | 8 từ: ghép mảnh âm tiết thành từ đúng nghĩa |
| Đấu online / bạn bè | `/games/duelling`, `/friends-search` | 🚫 | cần server realtime; hiện đấu với bot |
| Hội thoại nhân vật | `/chats` | ✅ | 105 câu chuyện / 653 lượt |
| Gia sư AI | `/ai-tutor` | ✅ | 6 kịch bản Việt hoá + **34 chủ đề EWA** + **66 bài AI lộ trình** + **9 câu chào/tạm biệt `ai-daily`** + **thảo luận sách vừa đọc** |
| Sổ từ | `/vocabulary` | ✅ | lọc, ôn SRS, chi tiết từ |
| Luyện từ vựng (training) | `/vocabulary/training` | ✅ | phiên 10 câu trộn 5 kiểu: nghĩa, từ, nghe, gõ lại, điền khuyết (Cloze) |
| Thêm từ theo bộ | `/vocabulary/add-words` | ✅ | 102 bộ từ EWA (theo màn Memento), thêm cả bộ vào sổ từ |
| Dictionary learning | `/dictionary/learning` | ✅ | 4 bộ từ theo cấp A1–B2 (818 từ), thêm cả bộ hoặc luyện ngay |
| Từ điển tra cứu | `/dictionary` | ✅ | 17.652 từ, IPA, audio, ảnh, lưu từ |
| Coin store | `/coins` | ✅ | shop trong Hồ sơ (gợi ý, x2 XP, khiên) |
| Thách đấu hằng ngày | `/challenge/start`, `/challenge/progress` | ✅ | 10 câu trộn nghĩa/nghe, 4 lựa chọn, đạt 70% nhận 50 XP + coin, thưởng một lần/ngày |
| Thành tích | `/achievements` | ✅ | **7 chuỗi 4 bậc** (Đồng → Kim cương) + 14 mốc đơn suy ra từ dữ liệu |
| Xếp hạng | `/ranks` | ✅ | thang cấp bậc XP |
| Thống kê | `/statistics` | ✅ | 12 chỉ số + **báo cáo định kỳ 7/30 ngày** (tỷ lệ nhớ, biểu đồ lượt ôn) + tải ôn 7 ngày tới |
| Đồng bộ tiến độ | `/sync/v1/sync` | ✅ | tiến độ đọc, sổ từ, `wordStates`, `word_review_logs`, khóa học, `userStats`, `favorites`, `shopInventory` qua Supabase; memento/chats lưu máy |
| Hồ sơ / cài đặt | `/profile`, `/profile/settings/*` | ✅ | tài khoản, giọng đọc, giao diện, đổi trình độ, **tên + ảnh đại diện**, **nhắc học trong app & thông báo hệ thống Android** |
| Onboarding | `/onboarding` | 🟡 | 2 bước (trình độ, mục tiêu); EWA có thêm ngôn ngữ mẹ đẻ/ngôn ngữ học |
| Đánh giá app | `/ratings` | ✅ | hộp thoại 5 sao sau 30 phút học, chỉ hỏi một lần/máy |
| Gói trả phí / upsale | `/upsale/*`, `/plan` | 🚫 | app miễn phí, không có paywall |

## Các mục cố tình không làm

- **Gói trả phí / upsale / paddle**: app miễn phí, không paywall.
- **Bạn bè, đấu online, xếp hạng toàn cầu**: cần backend realtime; hiện đấu với bot và xếp hạng theo XP
  trên máy.
- **Chọn ngôn ngữ mẹ đẻ/ngôn ngữ học khác**: catalog hiện chỉ có cặp Anh–Việt; đổi ngôn ngữ cần crawl
  thêm dữ liệu EWA.
*(Thông báo nhắc học cục bộ trên Android đã được triển khai qua `StudyReminderPlugin` / `StudyReminderReceiver` từ v0.34.0; trên web dùng banner nhắc học trong app.)*

## Kết luận rà soát (v0.38.0)

Toàn bộ nội dung học tĩnh đã cào từ EWA đã được nối vào giao diện LinguaFlow: sách/bài viết + lọc 29 thể loại & tuyển tập,
từ điển 17.652 từ sạch, khóa học 1.608 bài (**đủ 10/10 dạng bài tập** gồm `judge`/`write`) + **66 bài AI cuối chặng**,
memento 102 màn, 105 hội thoại, 34 chủ đề gia sư + 9 câu thoại `ai-daily`, **đủ 12/12 mini-game** dùng pool 23.273 thẻ
theo chủ đề (riêng `Imposter`, `Sorter`, `Bubbles`, `Rhythm Words` có ảnh + phát âm gốc). Phần còn lại chưa làm là
hạ tầng trả phí/social, gọi thoại AI realtime (`Omni Tutor`) và `grammar-cards` (server EWA hiện trả rỗng `0` thẻ).


