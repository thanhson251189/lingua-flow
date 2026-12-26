# Sổ từ, SRS & hồ sơ

Sổ từ đã lưu của người học kèm ôn tập lặp lại ngắt quãng FSRS-6: chấm 4 mức, nhật ký ôn tập, dự báo tải 7 ngày, tối ưu trọng số cá nhân, trạng thái từ đã biết/bỏ qua, xuất Anki; cộng các màn hồ sơ (thống kê, thành tích, xếp hạng).

## File chính

- [models.ts:110-129](../../../src/types/models.ts#L110-L129) — `SavedWord`: nghĩa/IPA/ngữ cảnh kèm các trường SRS (`srs`, `srsUpdatedAt`) và trường SM-2 cũ giữ để tương thích.
- [models.ts:87-108](../../../src/types/models.ts#L87-L108) — `WordReviewLog`: một lần chấm ghi đủ trước/sau (rating, stability, due...) để thống kê và hoàn tác.
- [fsrs.ts:1-17](../../../src/lib/fsrs.ts#L1-L17) — lõi FSRS dùng `ts-fsrs`: 4 mức chấm (`SrsGrade` 1–4) và hằng số giới hạn khoảng cách ôn.
- [fsrs.ts](../../../src/lib/fsrs.ts) — `resolveScheduler(weights)` chọn scheduler thuần theo trọng số `weights` truyền tường minh (đã bỏ biến toàn cục `scheduler` / `setActiveFsrsWeights()`); `useVocabularyState` và `FlashcardSession` nhận `fsrsWeights` trực tiếp từ `settings`.
- [fsrs.ts:88](../../../src/lib/fsrs.ts#L88) — `normalizeSrsCardState()`: chuẩn hóa thẻ SRS từ dữ liệu lưu trữ/cloud về đúng định dạng, hỏng thì trả `null`.
- [fsrs.ts:282](../../../src/lib/fsrs.ts#L282) — `reviewWordWithFsrs()`; [fsrs.ts:370-380](../../../src/lib/fsrs.ts#L370-L380) — `isDueForReview()`, `countDueWords()`, `selectDueWords()` là bề mặt SRS thu gọn (đã xóa 2 hàm tương thích cũ `reviewWord` và `getWordRetrievability`).
- [fsrsPlan.ts:87](../../../src/lib/fsrsPlan.ts#L87) — `forecastReviewLoad()`: dự báo số từ đến hạn theo ngày cho biểu đồ tải ôn tập; [fsrsPlan.ts:71](../../../src/lib/fsrsPlan.ts#L71) — `formatForecastDayLabel()` dùng chung cho `StatisticsView` và `LoadReliefSection`.
- [fsrsPlan.ts:123](../../../src/lib/fsrsPlan.ts#L123) — `findLeechWords()` tìm từ khó hay quên theo ngưỡng lapse (`LEECH_LAPSE_THRESHOLD`).
- `fsrsPlan.ts` (Nấc C — Ngày nhẹ & Giãn tải): `MAX_DAILY_REVIEW_LIMIT` ([fsrsPlan.ts:10](../../../src/lib/fsrsPlan.ts#L10)), `countReviewedToday()`, `computeTodayReviewBudget()`, `isEligibleForSpread()` (bảo vệ thẻ `interval < 3` ngày hoặc chưa ở trạng thái Review), `buildBacklogSpreadPlan()`, `applyBacklogSpread()` và cặp hoàn tác `captureSpreadUndoEntries()` / `restoreBacklogSpread()` ([fsrsPlan.ts:343](../../../src/lib/fsrsPlan.ts#L343), [fsrsPlan.ts:361](../../../src/lib/fsrsPlan.ts#L361)).
- [syncMerge.ts:51-68](../../../src/lib/syncMerge.ts#L51-L68) — `mergeWordLists()`: quy tắc gộp sổ từ cục bộ/cloud khi đăng nhập (thuộc storage-sync, dùng cho module này).

## Ranh giới và luồng

- Chấm một từ là một chuỗi xuyên module: feature gọi lên `App`, `App` chấm bằng `reviewWordWithFsrs`, ghi nhật ký ôn tập, lưu cục bộ, rồi đẩy cloud nếu đã đăng nhập — module này sở hữu thuật toán và nhật ký, `App` sở hữu điều phối.
- Từ chỉ được coi là "đã thuộc" theo độ ổn định FSRS (`MASTERED_STABILITY_DAYS`), không theo số lần gặp; từ đã biết/đã bỏ qua lưu ở `wordStates` riêng, tách khỏi thẻ SRS.
- Hoàn tác lần chấm gần nhất đánh dấu log `undone` thay vì xóa log, để thống kê retention không bị méo; bản cloud gộp theo cờ này.
- Xuất Anki/MiningDialog thuộc module này: xem/sửa nghĩa và câu ngữ cảnh trước khi tải file TSV, chống trùng bằng dấu `mined` lưu máy ([ankiMining.ts](../../../src/lib/ankiMining.ts), gộp từ `mining.ts` và `ankiExport.ts` cũ).

## Quy ước riêng

- Dữ liệu SRS hỏng (migrate từ SM-2 cũ, cloud trả thiếu trường) phải rơi về mặc định an toàn qua các hàm `normalize*`, không bao giờ làm trắng màn ôn tập.
- Trọng số FSRS cá nhân chỉ tối ưu khi đủ dữ liệu (lượt ôn, số từ, quãng thời gian) và luôn có đường khôi phục mặc định; xem `fsrsOptimizer.ts`.
- Đồng bộ sổ từ dùng last-write-wins theo `srsUpdatedAt` — sửa logic gộp phải sửa ở `syncMerge.ts` (storage-sync), không sửa tại nơi gọi.

## Nhật ký ôn tập và trạng thái từ

- [reviewLogs.ts:4-16](../../../src/lib/reviewLogs.ts#L4-L16) — trần nhật ký 5.000 dòng và kiểu log chuẩn sau khi normalize từ dữ liệu thô/cloud.
- [reviewLogs.ts:17-30](../../../src/lib/reviewLogs.ts#L17-L30) — `normalizeReviewLog()` bỏ qua dòng hỏng thay vì làm vỡ toàn bộ lịch sử ôn.
- [reviewLogs.ts:88-96](../../../src/lib/reviewLogs.ts#L88-L96) — `appendReviewLogs()` ghi thêm log mới vào lịch sử cục bộ sau mỗi lần chấm.
- [reviewLogs.ts:97-113](../../../src/lib/reviewLogs.ts#L97-L113) — `markReviewLogUndone()` đánh dấu hoàn tác cho lần chấm gần nhất thay vì xóa dòng log.
- [reviewLogs.ts:114-133](../../../src/lib/reviewLogs.ts#L114-L133) — `mergeReviewLogs()` gộp log cục bộ/cloud theo `id` (union, idempotent) và `logsForWord()` truy từng từ.
- [wordStates.ts:30-45](../../../src/lib/wordStates.ts#L30-L45) — `normalizeWordStates()` chuẩn hóa map trạng thái đã biết/bỏ qua từ dữ liệu lưu trữ.
- [wordStates.ts:60-79](../../../src/lib/wordStates.ts#L60-L79) — `mergeWordStates()` gộp trạng thái hai chiều theo từng từ (last-write-wins) khi đồng bộ.
- [wordStates.ts:80-95](../../../src/lib/wordStates.ts#L80-L95) — `setWordState()` đặt một trạng thái; [wordStates.ts:111-122](../../../src/lib/wordStates.ts#L111-L122) chụp snapshot để nút Hoàn tác khôi phục nguyên trạng.
- [fsrsPlan.ts:133](../../../src/lib/fsrsPlan.ts#L133) — `isDifficultWord()` nhận diện từ khó theo ngưỡng lapse để gắn nhãn trong Sổ từ.
- `buildProfileSnapshot()` trong [profile.ts:372](../../../src/lib/profile.ts#L372) gom số từ đã thuộc, số từ đến hạn, sách đã đọc, sao khóa học (loại bài AI khỏi mẫu số bài tĩnh) và số thành tích cho các màn Hồ sơ (được gọi từ `App.tsx`).
- [profile.ts:221-276](../../../src/lib/profile.ts#L221-L276) — `buildAchievementChains()` dựng 7 chuỗi thành tích 4 bậc (Đồng / Bạc / Vàng / Kim cương) dùng ở `AchievementsView` ([AchievementsView.tsx:28-28](../../../src/features/profile/AchievementsView.tsx#L28-L28)).
- [profile.ts:296-355](../../../src/lib/profile.ts#L296-L355) — `buildPeriodicSummary()` tổng hợp lượt ôn và tỷ lệ nhớ 7/30 ngày từ nhật ký FSRS dùng ở `StatisticsView` ([StatisticsView.tsx:43](../../../src/features/profile/StatisticsView.tsx#L43)).
- Các màn con của Hồ sơ (`StatisticsView`, `AchievementsView`, `RanksView`) chỉ đọc snapshot này; riêng `StatisticsView` đọc thêm `loadReviewLogs()` cho báo cáo định kỳ 7/30 ngày và tách `LoadReliefSection.tsx` cung cấp **Giới hạn ôn/ngày (Ngày nhẹ)** + **Giãn tải thẻ quá hạn** (bảo vệ thẻ `< 3` ngày, xem trước tải ôn, xác nhận 2 bước và hoàn tác theo đúng tập thẻ đã dời). Ngân sách Ngày nhẹ `reviewBudget` được tính tập trung trong `useVocabularyState` (từ `reviewLogs` trong snapshot) rồi truyền xuống `VocabularyView` và `TrainingView` qua `App.tsx`.
