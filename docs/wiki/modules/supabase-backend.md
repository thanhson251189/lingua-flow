# Backend Supabase

Phần máy chủ tùy chọn bật khi người dùng đăng nhập: ba Edge Function gọi Gemini thay người dùng (server giữ khóa, trừ hạn mức AI theo ngày và theo tính năng) và các migration tạo bảng, chính sách bảo mật RLS, trạng thái đồng bộ, nhật ký ôn tập SRS và realtime.

## File chính

- [translate-word/index.ts:1-14](../../../supabase/functions/translate-word/index.ts#L1-L14) — khẳng định Edge Function chỉ nhận POST, có trần độ dài từ/câu và hạn mức mặc định 500 lần/ngày.
- [translate-word/index.ts:26-38](../../../supabase/functions/translate-word/index.ts#L26-L38) — điểm vào `Deno.serve`: trả CORS cho OPTIONS, xác thực người gọi trước mọi xử lý.
- [translate-word/index.ts:51-60](../../../supabase/functions/translate-word/index.ts#L51-L60) — làm sạch đầu vào (sanitize nhãn/ngôn ngữ) trước khi đưa vào prompt, chống chèn lệnh.
- [auth.ts:1-20](../../../supabase/functions/_shared/auth.ts#L1-L20) — helper dùng chung `_shared/`: xác thực JWT và trừ quota (`consumeQuota`) cho cả ba function.

## Ranh giới và luồng

- Ba function cùng một mẫu: `translate-word` (tra nghĩa theo ngữ cảnh), `translate-chapter` (dịch cả chương), `generate-story` (tạo truyện AI) — đều nằm trong `supabase/functions/`, dùng chung thư mục `_shared/` gồm `auth.ts`, `gemini.ts`, `http.ts`.
- Client chỉ gọi tới đây khi đã đăng nhập và còn quota; lỗi function hoặc hết quota thì client rơi về Gemini key cá nhân rồi từ điển offline ([ai.ts:293-308](../../../src/lib/ai.ts#L293-L308)) — backend này không bao giờ chặn đường học.
- Bảng `user_state` chứa blob JSON theo khóa (`readingProgress`, `courseProgress`, `userStats`, `favorites`, `shopInventory`, `wordStates`) là nơi đồng bộ hai chiều đọc ghi; được tạo bởi migration `202612060001_user_state.sql` trong `supabase/migrations/`.
- Nhật ký ôn tập nằm ở bảng `word_review_logs` (migration `202612170001_word_srs.sql`); client tự bỏ qua đồng bộ phần này nếu bảng chưa tạo.

## Quy ước riêng

- Migration đặt tên theo ngày tăng dần (`YYYYMMDDNNNN_tên.sql`) và không sửa migration đã áp dụng — thay đổi mới luôn là file mới.
- Mọi function phải qua `authenticate` + `consumeQuota` trước khi chạm Gemini; không thêm endpoint không xác thực.
- Khóa Gemini của server chỉ nằm trong biến môi trường của Supabase, tuyệt đối không hardcode hay trả về client.

## Ba Edge Function và thư mục dùng chung

- `translate-word` (156 dòng): tra một từ theo câu ngữ cảnh — xác thực và sanitize ở [translate-word/index.ts:51-60](../../../supabase/functions/translate-word/index.ts#L51-L60).
- `translate-chapter` (280 dòng): dịch cả chương theo đợt cho sách cá nhân của người dùng.
- `generate-story` (130 dòng): tạo truyện/bài đọc song ngữ theo chủ đề và cấp độ người dùng chọn.
- `_shared/auth.ts` (102 dòng): `authenticate()` kiểm tra Bearer token ở đầu file ([auth.ts:14-20](../../../supabase/functions/_shared/auth.ts#L14-L20)) và phát client kèm RLS của user.
- `_shared/gemini.ts` (153 dòng): gọi Gemini bằng khóa server và các helper làm sạch nhãn/ngôn ngữ dùng bởi cả ba function.
- `_shared/http.ts` (12 dòng): header CORS và hàm trả JSON dùng chung cho mọi function.

## Migrations theo thứ tự thời gian

- `202612030001_init_schema.sql`: bảng gốc (sách cá nhân, từ đã lưu, tiến độ, thống kê) và chính sách RLS.
- `202612030002_library_pagination_and_slug.sql`, `202612030003_story_translations.sql`: phân trang thư viện và bản dịch truyện.
- `202612030004_ai_usage_quota.sql`, `202612070001_ai_usage_by_feature.sql`: hạn mức AI theo ngày rồi tách theo từng tính năng.
- `202612060001_user_state.sql`: bảng blob `user_state` cho đồng bộ hai chiều (tiến độ đọc/khóa học/stats/yêu thích/kho đồ/trạng thái từ).
- `202612070002_enable_realtime.sql`, `202612070003_realtime_delete_replica.sql`: bật realtime cho các bảng đồng bộ.
- `202612170001_word_srs.sql`: trường FSRS và bảng nhật ký ôn tập `word_review_logs`.
