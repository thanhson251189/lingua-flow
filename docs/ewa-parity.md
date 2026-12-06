# Đối chiếu tính năng EWA ↔ LinguaFlow

Bảng theo dõi mức độ khớp với app/web EWA. Cập nhật mỗi bản phát hành.
Ký hiệu: ✅ có và dùng được · 🟡 có một phần · ⛔ chưa có · 🚫 cố tình không làm (hạ tầng trả phí/social).

| Màn / tính năng EWA | Route EWA | LinguaFlow | Ghi chú |
|---|---|---|---|
| Lộ trình khóa học (đường đi, sao, chặng) | `/roadmap` | ✅ | tab Hãy học, 19 section · 1.608 bài |
| Bài học tương tác 8 dạng | `/lesson/*` | ✅ | thẻ giảng giải, từ, bài đọc, pick, build, spell, speak, dialog |
| Ôn lỗi bài học (mistakes) | `/lesson/mistakes` | ✅ | lưu câu sai từng bài, nút "Ôn câu sai (N)" gom tối đa 20 câu từ 6 bài |
| Làm mới bài học (refresh) | `/lesson/refresh` | ✅ | nút "Làm mới bài đã học" mở lại bài đã xong (giữ điểm cao nhất) |
| Thư viện đọc | `/library` | ✅ | 1.901 bản, kệ, yêu thích, "Đọc tiếp" |
| Trình đọc + audio + tra từ | `/library/books/[id]/reader` | ✅ | audio từng câu, từ điển offline |
| Kho game | `/games` | ✅ | Memento, Word Race, Đấu từ, Rắn từ, Spin It, Word Corn, Pairfect |
| Wordcraft (xếp từ) | `/games/wordcraft` | ✅ | 8 từ: ghép mảnh âm tiết thành từ đúng nghĩa |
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
| Hồ sơ / cài đặt | `/profile`, `/profile/settings/*` | 🟡 | tài khoản, giọng đọc, giao diện, **đổi trình độ**, hiển thị ngôn ngữ; chưa có thông báo nhắc học |
| Onboarding | `/onboarding` | 🟡 | 2 bước (trình độ, mục tiêu); EWA có thêm ngôn ngữ mẹ đẻ/ngôn ngữ học |
| Đánh giá app | `/ratings` | ✅ | hộp thoại 5 sao sau 30 phút học, chỉ hỏi một lần/máy |
| Gói trả phí / upsale | `/upsale/*`, `/plan` | 🚫 | app miễn phí, không có paywall |

## Việc tiếp theo (thứ tự ưu tiên)

1. Thông báo nhắc học + màn hồ sơ cá nhân (tên hiển thị, ảnh đại diện).
2. Dictionary learning theo lộ trình riêng (hiện dùng chung bộ từ + phiên luyện).
3. Đồng bộ tiến độ khóa học/memento lên Supabase khi đăng nhập (hiện chỉ lưu máy).
4. Rà soát cuối: đối chiếu lại toàn bộ route EWA, chạy audit UI/UX trên mobile + desktop.
