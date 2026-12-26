# App shell & điều hướng

Điểm vào của ứng dụng và trung tâm điều phối: render React, điều hướng 5 tab, giữ state học tập toàn cục, đồng bộ cloud, và các màn hình dùng chung (thanh điều hướng, onboarding, banner) cùng màn Cài đặt.

## File chính

- [main.tsx:11-15](../../../src/main.tsx#L11-L15) — tạo root React và render `App` trong `StrictMode`; thiếu `#root` thì ném lỗi rõ ràng.
- [index.html:18-21](../../../index.html#L18-L21) — khai báo `#root` và nạp module `/src/main.tsx` (điểm vào duy nhất của web).
- [App.tsx:206-230](../../../src/App.tsx#L206-L230) — `App` khởi tạo state từ localStorage: sách cá nhân, sổ từ, trạng thái từ, tiến độ đọc, cài đặt.
- [App.tsx:375-400](../../../src/App.tsx#L375-L400) — tải danh mục thư viện khi khởi động và khi đổi `catalogReloadKey`.
- [App.tsx:454-460](../../../src/App.tsx#L454-L460) — nối `useAccountSync` để lắng nghe phiên Supabase và đồng bộ hai chiều; mất phiên không tự xóa dữ liệu cục bộ.
- [App.tsx:718-728](../../../src/App.tsx#L718-L728) — gộp sách cá nhân + catalog, gom các bản cấp độ cùng tựa thành một thẻ thư viện.
- [models.ts:38-66](../../../src/types/models.ts#L38-L66) — kiểu `Book` dùng chung toàn app (cấp độ, bìa, `audioUrl`, `bookSetId`...).
- [models.ts:161-175](../../../src/types/models.ts#L161-L175) — `AppSettings`: tốc độ đọc, theme, Gemini key, giọng đọc, batch dịch, trọng số FSRS.

## Ranh giới và luồng

- `App` là nơi duy nhất giữ state và truyền callback xuống feature: `ReaderView` nhận `onSaveWord`, `onSaveProgress`, `onDiscussBook`, `onBack`... qua props ([ReaderView.tsx:114-129](../../../src/features/reader/ReaderView.tsx#L114-L129)). Feature không tự ghi localStorage của nhau; muốn lưu gì thì gọi callback lên `App`.
- `App` ủy quyền state miền sang 3 hook chuyên biệt: `useAccountSync` ([useAccountSync.ts](../../../src/lib/useAccountSync.ts)), `useLibraryState` ([useLibraryState.ts](../../../src/lib/useLibraryState.ts)) và `useVocabularyState` ([useVocabularyState.ts](../../../src/lib/useVocabularyState.ts)), giữ `App.tsx` tập trung điều phối màn hình & phần thưởng.
- `InfoTip` (`src/components/InfoTip.tsx`) render popover qua portal `document.body` (clamp theo viewport, tự lật lên trên khi gần đáy, đóng khi bấm ngoài/bấm Esc/cuộn trang) để không bị cắt bởi thẻ `overflow-hidden`.
- Màn Cài đặt (`features/settings/`) thuộc module này, chia 4 nhóm rõ ràng (`Hồ sơ & Học tập`, `AI & Giọng đọc`, `Tài khoản & Dữ liệu`, và `Nâng cao & Bộ nhớ đệm` thu gọn mặc định chứa `FsrsOptimizerSection`, `HarperPackSection`, `OfflineAudioSection`, giấy phép dữ liệu).

## Quy ước riêng

- State luôn có bản `ref` song song (ví dụ `savedWordsRef`) để effect bất đồng bộ đọc giá trị mới nhất mà không ghi đĩa trong setState updater.
- Chuyển màn dùng View Transitions khi trình duyệt hỗ trợ và người dùng không bật giảm chuyển động; còn lại đổi ngay.
- Khi đổi `activeTab`, `profileScreen`, `trainingMode` hoặc `detailBook`, `useLayoutEffect` đặt `window.scrollTo(0, 0)` trước paint và trước `useEffect` tự cuộn tới bài `HỌC TIẾP` của `CourseView` (bỏ qua khi `activeBook` đang mở) ([App.tsx:886-893](../../../src/App.tsx#L886-L893)). Bấm lại tab đang mở ở màn gốc sẽ cuộn mượt lên đầu trang.
- Nút Back Android được điều hướng qua `backHandlerRef` ([App.tsx:361-363](../../../src/App.tsx#L361-L363)) để đóng màn sâu trước khi thoát app.
- **Không** đặt logic nghiệp vụ mới vào `App.tsx` nếu thuộc một feature: thêm vào `features/<tính-năng>/` + `lib/` rồi nối qua props.

## Điều hướng mở sách và ghi tiến độ

- Chọn sách ở thư viện: `handleSelectBook` tự chọn bản cấp độ có tiến độ cao nhất của cùng bộ khi mở từ "Đọc tiếp", tải trước nội dung cho màn chi tiết ([App.tsx:616-635](../../../src/App.tsx#L616-L635)).
- Bấm Đọc/Nghe trong chi tiết: `handleStartReading` tải đủ chương rồi mới chuyển màn, kèm token chống tải chồng khi người dùng bấm nhanh sang sách khác ([App.tsx:663-685](../../../src/App.tsx#L663-L685)).
- Cập nhật một chương (ví dụ sau dịch AI) và lưu tiến độ đọc nằm trong `useLibraryState.ts` (`handleUpdateBookChapter` gọi `enqueueAndSyncChapterUpdate`, `handleSaveProgress` ghi cục bộ trước rồi đẩy cloud).
- Đổi cài đặt từ bất kỳ màn nào đi qua `handleUpdateSettings` ([App.tsx:710-713](../../../src/App.tsx#L710-L713)).
- Bấm thảo luận sách ở trang cuối trình đọc gọi `handleDiscussActiveBook` ([App.tsx:875-884](../../../src/App.tsx#L875-L884)), chuyển về `BookDetailView` kèm cờ `initialDiscuss={openBookInDiscussion}` ([App.tsx:1035-1052](../../../src/App.tsx#L1035-L1052)).

## Các màn dùng chung trong thư mục components/

- Điều hướng lớn: `Sidebar` (màn hình lớn) và `BottomNav` + `MobileHeader` (điện thoại) cùng hiện 5 tab và khối chỉ số XP/chuỗi/coin.
- Hiện diện toàn cục: `OnboardingModal` (chọn mục tiêu ngày lần đầu), `ReminderBanner` (nhắc đã tới giờ học), `RatingPrompt` (đánh giá 5 sao sau 30 phút học), `UpdateBanner` (có bản APK mới), `InfoTip` (`ⓘ` bật/tắt giải thích ngắn cạnh tên tính năng/game, [InfoTip.tsx:16-30](../../../src/components/InfoTip.tsx#L16-L30)).
- Hiển thị từ: `WordDetailSheet` dùng chung cho bottom sheet tra từ ở trình đọc và các màn khác.
- Màn Cài đặt gồm 6 section riêng: hồ sơ (`IdentitySection`), sao lưu/khôi phục (`BackupSection`), tối ưu FSRS (`FsrsOptimizerSection`), gói Harper (`HarperPackSection`), audio sách offline (`OfflineAudioSection`, [OfflineAudioSection.tsx:14-42](../../../src/features/settings/OfflineAudioSection.tsx#L14-L42)) và khối cài đặt chính trong `SettingsView.tsx`.
