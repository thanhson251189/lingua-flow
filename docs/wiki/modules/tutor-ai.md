# Gia sư AI & kiểm tra đầu vào

Tầng AI của app: tra nghĩa theo ngữ cảnh, dịch chương theo đợt, tạo truyện, chấm bài viết hội thoại (một lỗi chính + bằng chứng từ vựng đến hạn), và kiểm tra trình độ đầu vào thích ứng; kèm Harper chấm lỗi cơ học chạy ngay trên máy.

## File chính

- [aiTransport.ts:47](../../../src/lib/aiTransport.ts#L47) — seam `AiTransport` tách hạ tầng Edge Function/Gemini REST API (đóng gói `lastWorkingModel` trong `createDefaultAiTransport()` ở [aiTransport.ts:244](../../../src/lib/aiTransport.ts#L244), log `console.warn` khi JSON phản hồi hỏng) và gọi chung `updateCloudChapter()` của `cloudSync.ts` để test bằng adapter trong bộ nhớ.
- [aiTransport.ts](../../../src/lib/aiTransport.ts) — `verifyGeminiApiKey()` kiểm tra khóa cá nhân qua `AiTransport`.
- [ai.ts:111-130](../../../src/lib/ai.ts#L111-L130) — `lookupWordInContext()` với chuỗi ưu tiên tường minh: cache → Edge Function → Gemini cá nhân → từ điển offline; lỗi AI không chặn người dùng.
- [ai.ts:214-266](../../../src/lib/ai.ts#L214-L266) — `createStoryBook()`: tạo truyện song ngữ qua Edge Function (`mode: "review"` với `focusWords` khi ôn từ) hoặc Gemini cá nhân / nhập văn bản ngoại tuyến.
- [ai.ts:374-416](../../../src/lib/ai.ts#L374-L416) — `explainSentenceInContext()`: ưu tiên gọi Edge Function `translate-word` (`mode: "explain"`) rồi fallback Gemini cá nhân, có cache cục bộ.
- [aiTutor.ts:32-47](../../../src/lib/aiTutor.ts#L32-L47) — kiểu kết quả chấm gia sư (`TutorReview`, `TutorReviewOutcome`, tối đa 1 sửa lỗi chính qua `normalizeTutorReview` ở [aiTutor.ts:59-85](../../../src/lib/aiTutor.ts#L59-L85)) và `reviewTutorAnswer()` ([aiTutor.ts:165-187](../../../src/lib/aiTutor.ts#L165-L187)).
- [aiChapterTranslate.ts:80-100](../../../src/lib/aiChapterTranslate.ts#L80-L100) — `translateChapterSentences()` dịch chương theo đợt, ưu tiên Edge Function rồi fallback Gemini cá nhân (dùng `isCloudId` qua `syncEngine.ts`, không import thẳng `cloudSync.ts`).
- [placement.ts](../../../src/lib/placement.ts) + [placement.ts (types)](../../../src/types/placement.ts) — ngưỡng bài kiểm tra thích ứng và lưu/đọc kết quả (`PlacementRecord`, `loadPlacementRecord()`, `savePlacementRecord()`, đã gộp từ `placementRecord.ts` cũ); kiểu câu hỏi tách sang `src/types/placement.ts` để cắt vòng phụ thuộc với `placementBank.ts`.
- [placement.ts:149-165](../../../src/lib/placement.ts#L149-L165) — `createPlacementSession()` và `pickNextPlacementQuestion()`: chọn câu tiếp theo theo cấp hiện tại.
- [placement.ts:268-285](../../../src/lib/placement.ts#L268-L285) — `evaluatePlacement()` cho kết quả cấp độ + hồ sơ 3 kỹ năng.
- [writingCheck.ts:3-10](../../../src/lib/writingCheck.ts#L3-L10) — gói Harper (WASM tải theo `__HARPER_VERSION__` từ `vite.config.ts` để luôn khớp bản `harper.js` đã cài) và giới hạn độ dài văn bản chấm.
- [writingCheck.ts:206-225](../../../src/lib/writingCheck.ts#L206-L225) — `checkWritingWithHarper()`: chấm chính tả/ngữ pháp cơ học trên máy, không gọi AI.

## Ranh giới và luồng

- Có hai đường gọi AI qua `AiTransport` và thứ tự luôn cố định: Supabase Edge Function (khi đăng nhập, server giữ khóa và trừ quota) trước, Gemini API key cá nhân của người dùng sau ([ai.ts:111-150](../../../src/lib/ai.ts#L111-L150)). Mọi nhánh lỗi đều rơi về cache/từ điển offline.
- Dịch chương dài chia nhiều đợt, lưu dần từng đợt vào cache cục bộ qua `saveLocalChapterTranslation` của module library-dictionary — module này sinh bản dịch, module kia ghép và lưu.
- Gia sư chỉ ghi bằng chứng SRS khi câu trả lời đúng từ mục tiêu đến hạn, có trích dẫn trong câu và không vay từ gợi ý; người học bấm "Ghi nhận" mới chấm vào FSRS (ở vocabulary-srs).
- Harper là ngoại lệ không-AI: tải WASM khi người dùng bấm kiểm tra, cache trong CacheStorage, có nút tải/xóa gói trong Cài đặt.

## Quy ước riêng

- Mọi JSON từ AI đều validate/clamp trước khi dùng và retry một lần khi thiếu trường bắt buộc — không tin tưởng đầu ra thô của model.
- Prompt có trần độ dài và làm sạch nhãn (chống chèn lệnh qua nội dung sách/người dùng) ở cả client lẫn Edge Function.
- Kết quả tra từ được cache cục bộ theo khóa từ + ngữ cảnh; từ điển offline cũ trong cache không được dùng lại khi người dùng đã bật AI ([ai.ts:111-130](../../../src/lib/ai.ts#L111-L130)).

## Chọn từ trọng tâm và chuẩn hóa từ

- [tutorEvidence.ts:18-33](../../../src/lib/tutorEvidence.ts#L18-L33) — `selectTutorFocusWords()` chọn tối đa 4 từ đến hạn hôm nay đưa vào prompt gia sư làm mục tiêu.
- [lemma.ts:205-220](../../../src/lib/lemma.ts#L205-L220) — `lemmatizeCandidates()` sinh các dạng gốc ứng viên (`went` → `go`, `studies` → `study`) cho tra từ điển.
- [lemma.ts:265-269](../../../src/lib/lemma.ts#L265-L269) — `expandWordForms()` mở rộng một từ thành họ hình thái để khớp sổ từ theo lemma.
- [ai.ts:115-154](../../../src/lib/ai.ts#L115-L154) — nhánh Gemini cá nhân khi không gọi được Edge Function: prompt ép trả JSON đúng 4 khóa rồi clamp từng trường.
- [ai.ts:156-168](../../../src/lib/ai.ts#L156-L168) — chặng cuối của chuỗi tra từ: từ điển offline cứng (`BUILTIN_DICTIONARY`) khi cache, Edge Function và Gemini đều vắng/lỗi.
- [placement.ts:165-180](../../../src/lib/placement.ts#L165-L180) — `pickNextPlacementQuestion()` không lặp câu đã hỏi và bám cấp độ hiện tại của phiên.
- [placement.ts:202-220](../../../src/lib/placement.ts#L202-L220) — `answerPlacementQuestion()` ghi đáp án và điều chỉnh cấp độ theo chuỗi đúng/sai liên tiếp.
- [writingCheck.ts:59-70](../../../src/lib/writingCheck.ts#L59-L70) — `getHarperPackState()` báo trạng thái gói Harper (đã tải/chưa) cho nút Tải/Xóa trong Cài đặt.
- [writingCheck.ts:86-110](../../../src/lib/writingCheck.ts#L86-L110) — `downloadHarperPack()` / `removeHarperPack()` quản lý vòng đời gói WASM trong CacheStorage.

## Màn hình gia sư

- [bookDiscussion.ts:22-56](../../../src/lib/bookDiscussion.ts#L22-L56) — `selectBookDiscussionWords()` chọn từ vựng đã lưu từ chính cuốn sách (hoặc xuất hiện trong chương); `buildBookDiscussionDialogue()` ([bookDiscussion.ts:75-106](../../../src/lib/bookDiscussion.ts#L75-L106)) sinh chủ đề thảo luận 3 nhiệm vụ lồng từ gợi ý vào nhiệm vụ 3, dùng lại `TutorDialogueSession`.
- `TutorView` ([TutorView.tsx:42](../../../src/features/tutor/TutorView.tsx#L42)) điều phối màn chọn tình huống (`TutorHome.tsx`, [TutorHome.tsx:33](../../../src/features/tutor/TutorHome.tsx#L33)) và luồng hội thoại (`TutorChatThread.tsx`, [TutorChatThread.tsx:49](../../../src/features/tutor/TutorChatThread.tsx#L49)), hiển thị thêm câu chào/tạm biệt từ `loadAiDailyPhrases()` / `pickAiDailyPhrase()` ([extras.ts:245-254](../../../src/lib/extras.ts#L245-L254)) kèm nút nghe audio thật.
- `TutorTopics` ([TutorTopics.tsx:44](../../../src/features/tutor/TutorTopics.tsx#L44)) có 2 tab (`topics` và `roadmap`): 34 chủ đề hội thoại EWA (`extras/tutor.json.gz`) và 66 bài `"Luyện tập với AI"` từ lộ trình (`learning/ai-lessons.json.gz`), dùng chung `TutorDialogueSession` và đồng bộ hoàn thành bài AI sang `courseProgress`.
- `useSpeechDraft.ts` (thu âm micro nối vào ô nhập) và `TutorCorrectionsList.tsx` (hiển thị sửa lỗi, gợi ý, mẹo) được dùng chung giữa `TutorView` và `TutorDialogueSession`.
- `TutorFocusChips` hiển thị các từ đến hạn được chọn làm mục tiêu và `TutorUsedWords` liệt kê từ người học đã dùng đúng trong câu trả lời.
- `WritingCheck` là nút "Kiểm tra nhanh (Harper)" đặt trong luồng viết, không cần rời màn hình.
