# Gia sư AI & kiểm tra đầu vào

Tầng AI của app: tra nghĩa theo ngữ cảnh, dịch chương theo đợt, tạo truyện, chấm bài viết hội thoại (một lỗi chính + bằng chứng từ vựng đến hạn), và kiểm tra trình độ đầu vào thích ứng; kèm Harper chấm lỗi cơ học chạy ngay trên máy.

## File chính

- [ai.ts:271-291](../../../src/lib/ai.ts#L271-L291) — `lookupWordInContext()` với chuỗi ưu tiên tường minh: cache → Edge Function → Gemini cá nhân → từ điển offline; lỗi AI không chặn người dùng.
- [ai.ts:293-308](../../../src/lib/ai.ts#L293-L308) — nhánh gọi Edge Function `translate-word` (chỉ khi đã đăng nhập và còn quota), lỗi thì rơi tiếp xuống Gemini.
- [ai.ts:249-265](../../../src/lib/ai.ts#L249-L265) — `verifyGeminiApiKey()` kiểm tra khóa cá nhân bằng một lệnh gọi JSON tối thiểu.
- [ai.ts:585-600](../../../src/lib/ai.ts#L585-L600) — kiểu kết quả chấm gia sư (`TutorReview`) và outcome kèm từ đã dùng đúng.
- [placement.ts:6-20](../../../src/lib/placement.ts#L6-L20) — ngưỡng của bài kiểm tra thích ứng: bắt đầu A2, 15 câu tối đa, 2 đúng liên tiếp lên cấp / 2 sai xuống cấp.
- [placement.ts:149-165](../../../src/lib/placement.ts#L149-L165) — `createPlacementSession()` và `pickNextPlacementQuestion()`: chọn câu tiếp theo theo cấp hiện tại.
- [placement.ts:268-285](../../../src/lib/placement.ts#L268-L285) — `evaluatePlacement()` cho kết quả cấp độ + hồ sơ 3 kỹ năng.
- [writingCheck.ts:3-6](../../../src/lib/writingCheck.ts#L3-L6) — gói Harper (WASM ~8 MB) tải rời theo URL cố định và giới hạn độ dài văn bản chấm.
- [writingCheck.ts:202-215](../../../src/lib/writingCheck.ts#L202-L215) — `checkWritingWithHarper()`: chấm chính tả/ngữ pháp cơ học trên máy, không gọi AI.

## Ranh giới và luồng

- Có hai đường gọi AI và thứ tự luôn cố định: Supabase Edge Function (khi đăng nhập, server giữ khóa và trừ quota) trước, Gemini API key cá nhân của người dùng sau ([ai.ts:293-310](../../../src/lib/ai.ts#L293-L310)). Mọi nhánh lỗi đều rơi về cache/từ điển offline.
- Dịch chương dài chia nhiều đợt, lưu dần từng đợt vào cache cục bộ qua `saveLocalChapterTranslation` của module library-dictionary — module này sinh bản dịch, module kia ghép và lưu.
- Gia sư chỉ ghi bằng chứng SRS khi câu trả lời đúng từ mục tiêu đến hạn, có trích dẫn trong câu và không vay từ gợi ý; người học bấm "Ghi nhận" mới chấm vào FSRS (ở vocabulary-srs).
- Harper là ngoại lệ không-AI: tải WASM khi người dùng bấm kiểm tra, cache trong CacheStorage, có nút tải/xóa gói trong Cài đặt.

## Quy ước riêng

- Mọi JSON từ AI đều validate/clamp trước khi dùng và retry một lần khi thiếu trường bắt buộc — không tin tưởng đầu ra thô của model.
- Prompt có trần độ dài và làm sạch nhãn (chống chèn lệnh qua nội dung sách/người dùng) ở cả client lẫn Edge Function.
- Kết quả tra từ được cache cục bộ theo khóa từ + ngữ cảnh; từ điển offline cũ trong cache không được dùng lại khi người dùng đã bật AI ([ai.ts:287-291](../../../src/lib/ai.ts#L287-L291)).

## Chọn từ trọng tâm và chuẩn hóa từ

- [tutorEvidence.ts:18-33](../../../src/lib/tutorEvidence.ts#L18-L33) — `selectTutorFocusWords()` chọn tối đa 4 từ đến hạn hôm nay đưa vào prompt gia sư làm mục tiêu.
- [lemma.ts:205-220](../../../src/lib/lemma.ts#L205-L220) — `lemmatizeCandidates()` sinh các dạng gốc ứng viên (`went` → `go`, `studies` → `study`) cho tra từ điển.
- [lemma.ts:265-269](../../../src/lib/lemma.ts#L265-L269) — `expandWordForms()` mở rộng một từ thành họ hình thái để khớp sổ từ theo lemma.
- [ai.ts:310-330](../../../src/lib/ai.ts#L310-L330) — nhánh Gemini cá nhân khi không gọi được Edge Function: prompt ép trả JSON đúng 4 khóa rồi clamp từng trường.
- [ai.ts:351-365](../../../src/lib/ai.ts#L351-L365) — chặng cuối của chuỗi tra từ: từ điển offline cứng (`BUILTIN_DICTIONARY`) khi cache, Edge Function và Gemini đều vắng/lỗi.
- [placement.ts:165-180](../../../src/lib/placement.ts#L165-L180) — `pickNextPlacementQuestion()` không lặp câu đã hỏi và bám cấp độ hiện tại của phiên.
- [placement.ts:202-220](../../../src/lib/placement.ts#L202-L220) — `answerPlacementQuestion()` ghi đáp án và điều chỉnh cấp độ theo chuỗi đúng/sai liên tiếp.
- [writingCheck.ts:55-70](../../../src/lib/writingCheck.ts#L55-L70) — `getHarperPackState()` báo trạng thái gói Harper (đã tải/chưa) cho nút Tải/Xóa trong Cài đặt.
- [writingCheck.ts:82-95](../../../src/lib/writingCheck.ts#L82-L95) — `downloadHarperPack()` / `removeHarperPack()` quản lý vòng đời gói WASM ~8 MB trong CacheStorage.

## Màn hình gia sư

- `TutorView` là màn hội thoại chính; `TutorTopics` nạp 34 chủ đề hội thoại EWA qua loader `extras.ts` của module training-course.
- `TutorFocusChips` hiển thị các từ đến hạn được chọn làm mục tiêu và `TutorUsedWords` liệt kê từ người học đã dùng đúng trong câu trả lời.
- `WritingCheck` là nút "Kiểm tra nhanh (Harper)" đặt trong luồng viết, không cần rời màn hình.
