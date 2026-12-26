# Backend Supabase

Phần máy chủ tùy chọn bật khi người dùng đăng nhập: ba Edge Function gọi Gemini thay người dùng (server giữ khóa, trừ hạn mức AI theo ngày và theo tính năng) và các migration tạo bảng, chính sách bảo mật RLS, trạng thái đồng bộ, nhật ký ôn tập SRS và realtime.

## File chính

- [translate-word/index.ts:1-17](../../../supabase/functions/translate-word/index.ts#L1-L17) — Edge Function chỉ nhận POST, có trần độ dài từ/câu/body (`MAX_REQUEST_BYTES = 16_000`) và hỗ trợ cả `mode: "word"` lẫn `mode: "explain"`.
- [translate-word/index.ts:30-53](../../../supabase/functions/translate-word/index.ts#L30-L53) — điểm vào `Deno.serve`: trả CORS cho OPTIONS, xác thực người gọi, đọc body qua `readJsonBody()` và rẽ nhánh `mode === "explain"`.
- [translate-word/index.ts:70-84](../../../supabase/functions/translate-word/index.ts#L70-L84) — làm sạch đầu vào (sanitize nhãn/ngôn ngữ) trước khi đưa vào prompt Gemini.
- [auth.ts:1-20](../../../supabase/functions/_shared/auth.ts#L1-L20) — helper dùng chung `_shared/`: xác thực JWT và trừ quota (`consumeQuota`) cho cả ba function.

## Ranh giới và luồng

- Ba function cùng một mẫu: `translate-word` (tra nghĩa theo ngữ cảnh), `translate-chapter` (dịch cả chương), `generate-story` (tạo truyện AI) — đều nằm trong `supabase/functions/`, dùng chung thư mục `_shared/` gồm `auth.ts`, `gemini.ts`, `http.ts`.
- Client chỉ gọi tới đây khi đã đăng nhập và còn quota; lỗi function hoặc hết quota thì client rơi về Gemini key cá nhân rồi từ điển offline ([ai.ts:111-150](../../../src/lib/ai.ts#L111-L150)) — backend này không bao giờ chặn đường học.
- Bảng `user_state` chứa blob JSON theo khóa (`readingProgress`, `courseProgress`, `userStats`, `favorites`, `shopInventory`, `wordStates`) là nơi đồng bộ hai chiều đọc ghi; được tạo bởi migration `202612060001_user_state.sql` trong `supabase/migrations/`.
- Nhật ký ôn tập nằm ở bảng `word_review_logs` (migration `202612170001_word_srs.sql`); client tự bỏ qua đồng bộ phần này nếu bảng chưa tạo.

## Quy ước riêng

- Migration đặt tên theo ngày tăng dần (`YYYYMMDDNNNN_tên.sql`) và không sửa migration đã áp dụng — thay đổi mới luôn là file mới.
- Mọi function phải qua `authenticate` + `consumeQuota` trước khi chạm Gemini; không thêm endpoint không xác thực.
- Khóa Gemini của server chỉ nằm trong biến môi trường của Supabase, tuyệt đối không hardcode hay trả về client.

## Ba Edge Function và thư mục dùng chung

- `translate-word` (208 dòng): tra một từ theo câu ngữ cảnh hoặc giải thích câu (`mode: "explain"` ở [translate-word/index.ts:53-84](../../../supabase/functions/translate-word/index.ts#L53-L84)).
- `translate-chapter` (314 dòng): dịch cả chương theo đợt (`MAX_TOTAL_CHARS = 36_000` ở [translate-chapter/index.ts:30](../../../supabase/functions/translate-chapter/index.ts#L30)), xác thực sách công khai qua `verifyPublicBook()` trước khi gọi Gemini ([translate-chapter/index.ts:38-80](../../../supabase/functions/translate-chapter/index.ts#L38-L80), [translate-chapter/index.ts:221-224](../../../supabase/functions/translate-chapter/index.ts#L221-L224)).
- `generate-story` (159 dòng): tạo truyện/bài đọc song ngữ (`mode: "topic" | "import" | "review"`, nhận `focusWords` khi ôn từ ở [generate-story/index.ts:6-9](../../../supabase/functions/generate-story/index.ts#L6-L9), [generate-story/index.ts:42-72](../../../supabase/functions/generate-story/index.ts#L42-L72)).
- `_shared/auth.ts` (102 dòng): `authenticate()` kiểm tra Bearer token ở đầu file ([auth.ts:14-20](../../../supabase/functions/_shared/auth.ts#L14-L20)) và phát client kèm RLS của user.
- `_shared/gemini.ts` (181 dòng): gọi Gemini bằng khóa server, phân tích JSON linh hoạt qua `parseJsonObjectLoose()` ([gemini.ts:68-95](../../../supabase/functions/_shared/gemini.ts#L68-L95)), ẩn chi tiết lỗi upstream và sanitize nhãn/ngôn ngữ.
- `_shared/http.ts` (50 dòng): header CORS, `jsonResponse()` và `readJsonBody()` giới hạn dung lượng request ([http.ts:18](../../../supabase/functions/_shared/http.ts#L18)).

## Migrations theo thứ tự thời gian

- `202612030001_init_schema.sql`: bảng gốc (sách cá nhân, từ đã lưu, tiến độ, thống kê) và chính sách RLS.
- `202612030002_library_pagination_and_slug.sql`, `202612030003_story_translations.sql`: phân trang thư viện và bản dịch truyện.
- `202612030004_ai_usage_quota.sql`, `202612070001_ai_usage_by_feature.sql`: hạn mức AI theo ngày rồi tách theo từng tính năng.
- `202612060001_user_state.sql`: bảng blob `user_state` cho đồng bộ hai chiều (tiến độ đọc/khóa học/stats/yêu thích/kho đồ/trạng thái từ).
- `202612070002_enable_realtime.sql`, `202612070003_realtime_delete_replica.sql`: bật realtime cho các bảng đồng bộ.
- `202612170001_word_srs.sql`: trường FSRS và bảng nhật ký ôn tập `word_review_logs`.
- `202612260001_realtime_chapters_and_review_logs.sql`: thêm `chapters` và `word_review_logs` vào `supabase_realtime` theo kiểu idempotent ([202612260001_realtime_chapters_and_review_logs.sql:1-20](../../../supabase/migrations/202612260001_realtime_chapters_and_review_logs.sql#L1-L20)).
