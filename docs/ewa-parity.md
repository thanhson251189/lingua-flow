# Đối chiếu tính năng EWA ↔ LinguaFlow

Bảng theo dõi mức độ khớp với app/web EWA. Cập nhật mỗi bản phát hành.
Ký hiệu: ✅ có và dùng được · 🟡 có một phần · ⛔ chưa có · 🚫 cố tình không làm (hạ tầng trả phí/social).

| Màn / tính năng EWA | Route EWA | LinguaFlow | Ghi chú |
|---|---|---|---|
| Lộ trình khóa học (đường đi, sao, chặng) | `/roadmap` | ✅ | tab Hãy học, 19 section · 1.608 bài |
| Bài học tương tác (8/10 dạng) | `/lesson/*` | 🟡 | app hỗ trợ 8 dạng: thẻ giảng giải, từ, bài đọc, pick, build, spell, speak, dialog; còn 374 exercise `judgeFromPassage`/`writeStudiedFromText` chưa có UI |
| Ôn lỗi bài học (mistakes) | `/lesson/mistakes` | ✅ | lưu câu sai từng bài, nút "Ôn câu sai (N)" gom tối đa 20 câu từ 6 bài |
| Làm mới bài học (refresh) | `/lesson/refresh` | ✅ | nút "Làm mới bài đã học" mở lại bài đã xong (giữ điểm cao nhất) |
| Thư viện đọc | `/library` | ✅ | 1.985 bản, kệ, yêu thích, "Đọc tiếp" |
| Trình đọc + audio + tra từ | `/library/books/[id]/reader` | ✅ | audio từng câu, từ điển offline |
| Kho game | `/games` | ✅ | Memento, Word Race, Đấu từ, Rắn từ, Spin It, Word Corn, Pairfect |
| Wordcraft (xếp từ) | `/games/wordcraft` | ✅ | 8 từ: ghép mảnh âm tiết thành từ đúng nghĩa |
| Đấu online / bạn bè | `/games/duelling`, `/friends-search` | 🚫 | cần server realtime; hiện đấu với bot |
| Hội thoại nhân vật | `/chats` | ✅ | 105 câu chuyện / 653 lượt |
| Gia sư AI | `/ai-tutor` | ✅ | 6 kịch bản Việt hoá + **34 chủ đề EWA** (viết câu trả lời theo nhiệm vụ, chấm bằng Gemini hoặc offline) |
| Sổ từ | `/vocabulary` | ✅ | lọc, ôn SRS, chi tiết từ |
| Luyện từ vựng (training) | `/vocabulary/training` | ✅ | phiên 10 câu trộn 4 kiểu: nghĩa, từ, nghe, gõ lại |
| Thêm từ theo bộ | `/vocabulary/add-words` | ✅ | 102 bộ từ EWA (theo màn Memento), thêm cả bộ vào sổ từ |
| Dictionary learning | `/dictionary/learning` | ✅ | 4 bộ từ theo cấp A1–B2 (818 từ), thêm cả bộ hoặc luyện ngay |
| Từ điển tra cứu | `/dictionary` | ✅ | 17.159 từ, IPA, audio, ảnh, lưu từ |
| Coin store | `/coins` | ✅ | shop trong Hồ sơ (gợi ý, x2 XP, khiên) |
| Thách đấu hằng ngày | `/challenge/start`, `/challenge/progress` | ✅ | 10 câu trộn nghĩa/nghe, 3 lựa chọn, đạt 70% nhận 50 XP + coin, thưởng một lần/ngày |
| Thành tích | `/achievements` | ✅ | 14 mốc suy ra từ dữ liệu |
| Xếp hạng | `/ranks` | ✅ | thang cấp bậc XP |
| Thống kê | `/statistics` | ✅ | 12 chỉ số |
| Đồng bộ tiến độ | `/sync/v1/sync` | ✅ | tiến độ đọc + sổ từ + **tiến độ khóa học** qua Supabase (`user_state`); memento/chats lưu máy |
| Hồ sơ / cài đặt | `/profile`, `/profile/settings/*` | ✅ | tài khoản, giọng đọc, giao diện, đổi trình độ, **tên + ảnh đại diện**, **nhắc học trong app** |
| Onboarding | `/onboarding` | 🟡 | 2 bước (trình độ, mục tiêu); EWA có thêm ngôn ngữ mẹ đẻ/ngôn ngữ học |
| Đánh giá app | `/ratings` | ✅ | hộp thoại 5 sao sau 30 phút học, chỉ hỏi một lần/máy |
| Gói trả phí / upsale | `/upsale/*`, `/plan` | 🚫 | app miễn phí, không có paywall |

## Các mục cố tình không làm

- **Gói trả phí / upsale / paddle**: app miễn phí, không paywall.
- **Bạn bè, đấu online, xếp hạng toàn cầu**: cần backend realtime; hiện đấu với bot và xếp hạng theo XP
  trên máy.
- **Thông báo đẩy hệ điều hành**: dùng banner nhắc học trong app để không phải thêm plugin native và
  xin quyền thông báo.
- **Chọn ngôn ngữ mẹ đẻ/ngôn ngữ học khác**: catalog hiện chỉ có cặp Anh–Việt; đổi ngôn ngữ cần crawl
  thêm dữ liệu EWA.

## Kết luận rà soát (v0.30.0)

Phần lớn nội dung học và tính năng tương tác của EWA đã có trong LinguaFlow: sách/bài viết + audio,
từ điển 17.159 từ, khóa học 1.608 bài (8 dạng exercise app hỗ trợ), memento 102 màn, 105 hội thoại,
34 chủ đề gia sư, kho game đủ bộ, sổ từ + luyện từ + bộ từ, thách đấu ngày, thành tích/xếp hạng/thống kê,
hồ sơ + nhắc học, đánh giá. Còn thiếu 374 exercise thuộc 2 dạng chưa có UI, 267 `pickNativeFromText`
thiếu đề trong dữ liệu nguồn và deck tĩnh của game từ vựng; phần còn lại là hạ tầng trả phí/social.


