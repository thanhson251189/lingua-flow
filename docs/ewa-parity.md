# Đối chiếu tính năng EWA ↔ LinguaFlow

Bảng theo dõi mức độ khớp với app/web EWA. Cập nhật mỗi bản phát hành.
Ký hiệu: ✅ có và dùng được · 🟡 có một phần · ⛔ chưa có · 🚫 cố tình không làm (hạ tầng trả phí/social).

| Màn / tính năng EWA | Route EWA | LinguaFlow | Ghi chú |
|---|---|---|---|
| Lộ trình khóa học (đường đi, sao, chặng) | `/roadmap` | ✅ | tab Hãy học, 19 section · 1.608 bài |
| Bài học tương tác 8 dạng | `/lesson/*` | ✅ | thẻ giảng giải, từ, bài đọc, pick, build, spell, speak, dialog |
| Ôn lỗi bài học (mistakes) | `/lesson/mistakes` | ⛔ | kế hoạch: lưu câu sai, cho làm lại |
| Làm mới bài học (refresh) | `/lesson/refresh` | ⛔ | kế hoạch: trộn câu cũ + từ mới |
| Thư viện đọc | `/library` | ✅ | 1.901 bản, kệ, yêu thích, "Đọc tiếp" |
| Trình đọc + audio + tra từ | `/library/books/[id]/reader` | ✅ | audio từng câu, từ điển offline |
| Kho game | `/games` | ✅ | Memento, Word Race, Đấu từ, Rắn từ, Spin It, Word Corn, Pairfect |
| Wordcraft (xếp từ) | `/games/wordcraft` | ⛔ | kế hoạch: ghép âm tiết thành từ theo chủ đề |
| Đấu online / bạn bè | `/games/duelling`, `/friends-search` | 🚫 | cần server realtime; hiện đấu với bot |
| Hội thoại nhân vật | `/chats` | ✅ | 105 câu chuyện / 653 lượt |
| Gia sư AI | `/ai-tutor` | 🟡 | 6 kịch bản Việt hoá; 34 chủ đề EWA đã crawl nhưng chưa đưa vào UI |
| Sổ từ | `/vocabulary` | ✅ | lọc, ôn SRS, chi tiết từ |
| Luyện từ vựng (training) | `/vocabulary/training` | ✅ | phiên 10 câu trộn 4 kiểu: nghĩa, từ, nghe, gõ lại |
| Thêm từ theo bộ | `/vocabulary/add-words` | ✅ | 100 bộ từ EWA (theo màn Memento), thêm cả bộ vào sổ từ |
| Dictionary learning | `/dictionary/learning` | 🟡 | dùng chung bộ từ + phiên luyện; chưa có lộ trình riêng |
| Từ điển tra cứu | `/dictionary` | ✅ | 16.790 từ, IPA, audio, ảnh, lưu từ |
| Coin store | `/coins` | ✅ | shop trong Hồ sơ (gợi ý, x2 XP, khiên) |
| Thách đấu hằng ngày | `/challenge/start`, `/challenge/progress` | ✅ | 10 câu trộn nghĩa/nghe, 3 lựa chọn, đạt 70% nhận 50 XP + coin, thưởng một lần/ngày |
| Thành tích | `/achievements` | ✅ | 14 mốc suy ra từ dữ liệu |
| Xếp hạng | `/ranks` | ✅ | thang cấp bậc XP |
| Thống kê | `/statistics` | ✅ | 12 chỉ số |
| Hồ sơ / cài đặt | `/profile`, `/profile/settings/*` | 🟡 | có tài khoản, giọng đọc, giao diện; thiếu màn ngôn ngữ/trình độ/notifications |
| Onboarding | `/onboarding` | 🟡 | 2 bước (trình độ, mục tiêu); EWA có thêm ngôn ngữ mẹ đẻ/ngôn ngữ học |
| Đánh giá app | `/ratings` | ⛔ | kế hoạch: hộp thoại đánh giá nội bộ |
| Gói trả phí / upsale | `/upsale/*`, `/plan` | 🚫 | app miễn phí, không có paywall |

## Việc tiếp theo (thứ tự ưu tiên)

1. Luyện từ vựng kiểu EWA (`/vocabulary/training`) + thêm từ theo bộ (`add-words`).
2. Dictionary learning: bộ từ theo chủ đề từ điển, học bằng flashcard.
3. Thách đấu hằng ngày (`challenge`) gắn với mục tiêu ngày và chuỗi.
4. Ôn lỗi bài học (`mistakes`) + làm mới (`refresh`).
5. Wordcraft + hoàn thiện màn cài đặt ngôn ngữ/trình độ.
6. Hộp thoại đánh giá nội bộ; ghi chú rõ các mục social/paywall không làm.
