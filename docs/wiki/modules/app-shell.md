# App shell & điều hướng

Điểm vào của ứng dụng và trung tâm điều phối: render React, điều hướng 5 tab, giữ state học tập toàn cục, đồng bộ cloud, và các màn hình dùng chung (thanh điều hướng, onboarding, banner) cùng màn Cài đặt.

## File chính

- [main.tsx:11-15](../../../src/main.tsx#L11-L15) — tạo root React và render `App` trong `StrictMode`; thiếu `#root` thì ném lỗi rõ ràng.
- [index.html:18-21](../../../index.html#L18-L21) — khai báo `#root` và nạp module `/src/main.tsx` (điểm vào duy nhất của web).
- [App.tsx:95-175](../../../src/App.tsx#L95-L175) — `App` nối các hook state miền (`useLearningProgressState`, `useVocabularyState`, `useLibraryState`) nạp từ localStorage.
- [App.tsx:239-242](../../../src/App.tsx#L239-L242) — nối `useAccountSync` để lắng nghe phiên Supabase và đồng bộ hai chiều; mất phiên không tự xóa dữ liệu cục bộ.
- [App.tsx:293-296](../../../src/App.tsx#L293-L296) — tính `detailVariants` từ các bản cấp độ cùng tựa sách.
- [viewTransition.ts:21](../../../src/app/viewTransition.ts#L21) — helper `navigateWithTransition()` tách riêng khỏi `App.tsx`.
- [BookOverlays.tsx:66-104](../../../src/app/BookOverlays.tsx#L66-L104) — `ActiveReaderOverlay`, `BookDetailOverlay`, `ViewFallback`, `LoadingBookOverlay`, `BookLoadErrorBanner` (lazy-load `ReaderView` & `BookDetailView`).
- [AppTabContent.tsx:121](../../../src/app/AppTabContent.tsx#L121) — render nội dung 5 tab và lazy-load 12 màn hình phụ.
- [onboarding.ts:4-24](../../../src/lib/onboarding.ts#L4-L24) — `OnboardingChoice`, `saveOnboarding()`, `hasCompletedOnboarding()` và `loadOnboarding()` tách riêng khỏi modal để dùng chung với `App` và `OnboardingModal`.
- [models.ts:38-66](../../../src/types/models.ts#L38-L66) — kiểu `Book` dùng chung toàn app (cấp độ, bìa, `audioUrl`, `bookSetId`...).
- [models.ts:161-181](../../../src/types/models.ts#L161-L181) — `AppSettings`: tốc độ đọc, theme, Gemini key, giọng đọc, batch dịch, hai cờ tùy chọn `readerFollowAudio`/`readerShowCurrentSentence` (vắng = bật), trọng số FSRS, giới hạn ôn/ngày (`dailyReviewLimit`).

## Ranh giới và luồng

- `App` là nơi duy nhất giữ state và truyền callback xuống feature qua `AppTabContent.tsx` / `BookOverlays.tsx`: `ReaderView` nhận `onSaveWord`, `onSaveProgress`, `onDiscussBook`, `onBack`... qua props ([ReaderView.tsx:78-94](../../../src/features/reader/ReaderView.tsx#L78-L94)). Feature không tự ghi localStorage của nhau; muốn lưu gì thì gọi callback lên `App`.
- `App` ủy quyền state miền sang 5 hook chuyên biệt: `useAuthSession`/`useAccountSync` ([useAccountSync.ts](../../../src/lib/useAccountSync.ts)), `useBookSession` ([useBookSession.ts](../../../src/lib/useBookSession.ts)), `useLibraryState` ([useLibraryState.ts](../../../src/lib/useLibraryState.ts)), `useVocabularyState` ([useVocabularyState.ts](../../../src/lib/useVocabularyState.ts)) và `useLearningProgressState` ([useLearningProgressState.ts](../../../src/lib/useLearningProgressState.ts)), giữ `App.tsx` tập trung điều phối màn hình & phần thưởng. Cả 4 hook (`useBookSession`, `useLibraryState`, `useVocabularyState`, `useLearningProgressState`) đều tách store thuần không phụ thuộc React (`create*Store`) để test trực tiếp trong Node; `App.tsx` gọi `useLearningProgressState` trước `useBookSession` (truyền thẳng `applyActivity`, không còn `applyActivityRef`), dùng `SYNCED_STORAGE_KEYS` và truyền tường minh `fsrsWeights` xuống `useVocabularyState` + `TrainingView`.
- 14 màn phụ (`ReaderView`, `BookDetailView` trong `BookOverlays.tsx`; `LibraryView`, `TrainingView`, `ShopView`, `TutorView`, `DictionaryView`, `DictionaryLearningView`, `VocabularyView`, `SettingsView`, `StatisticsView`, `AchievementsView`, `RanksView`, `ProfileView` trong `AppTabContent.tsx`) được tách bằng `React.lazy` + `Suspense` bọc trong `ChunkErrorBoundary` (`src/components/ChunkErrorBoundary.tsx`, gắn `key={`${activeTab}:${profileScreen}`}` ở [AppTabContent.tsx:199](../../../src/app/AppTabContent.tsx#L199) để lỗi một tab không làm kẹt tab khác; lần thử lại tiếp theo ưu tiên nút **Tải lại ứng dụng**).
- `InfoTip` (`src/components/InfoTip.tsx`) render popover qua portal `document.body` (clamp theo viewport, tự lật lên trên khi gần đáy, đóng khi bấm ngoài/bấm Esc/cuộn trang) để không bị cắt bởi thẻ `overflow-hidden`.
- Màn Cài đặt (`features/settings/`) thuộc module này, chia 4 nhóm rõ ràng (`Hồ sơ & Học tập`, `AI & Giọng đọc`, `Tài khoản & Dữ liệu`, và `Nâng cao & Bộ nhớ đệm` thu gọn mặc định chứa `FsrsOptimizerSection`, `HarperPackSection`, `OfflineAudioSection`, giấy phép dữ liệu).

## Quy ước riêng

- State luôn có bản `ref` song song (ví dụ `savedWordsRef`) để effect bất đồng bộ đọc giá trị mới nhất mà không ghi đĩa trong setState updater.
- Chuyển màn dùng View Transitions khi trình duyệt hỗ trợ và người dùng không bật giảm chuyển động; còn lại đổi ngay.
- Khi đổi `activeTab`, `profileScreen`, `trainingMode` hoặc `detailBook`, `useLayoutEffect` đặt `window.scrollTo(0, 0)` trước paint và trước `useEffect` tự cuộn tới bài `HỌC TIẾP` của `CourseView` (bỏ qua khi `activeBook` đang mở) ([App.tsx:346-353](../../../src/App.tsx#L346-L353)). Bấm lại tab đang mở ở màn gốc sẽ cuộn mượt lên đầu trang.
- Nút Back Android được điều hướng qua `backHandlerRef` ([App.tsx:74](../../../src/App.tsx#L74), [App.tsx:271](../../../src/App.tsx#L271), [App.tsx:376](../../../src/App.tsx#L376)) để đóng màn sâu trước khi thoát app.
- **Không** đặt logic nghiệp vụ mới vào `App.tsx` nếu thuộc một feature: thêm vào `features/<tính-năng>/` + `lib/` rồi nối qua props.

## Điều hướng mở sách và ghi tiến độ

- Chọn sách ở thư viện: `openBookDetail` (trong `useBookSession.ts`, gọi từ `handleSelectBook`) tự chọn bản cấp độ có tiến độ cao nhất của cùng bộ khi mở từ "Đọc tiếp", tải trước nội dung cho màn chi tiết.
- Bấm Đọc/Nghe trong chi tiết: `startReading` (trong `useBookSession.ts`) tải đủ chương rồi mới chuyển màn, kèm token chống tải chồng khi người dùng bấm nhanh sang sách khác.
- Đồng hồ đọc và chốt phút đọc khi ẩn tab/đóng app nằm trong `createBookSessionStore` (`useBookSession.ts`, kiểm thử trực tiếp qua [useBookSession.test.ts](../../../src/lib/useBookSession.test.ts)); `profileSnapshot` được tính bởi hàm thuần `buildProfileSnapshot()` trong `src/lib/profile.ts` kèm `countCompletedMementoLevels()` và `loadChatsCompleted()` từ `src/lib/extras.ts`.
- Cập nhật một chương (ví dụ sau dịch AI) và lưu tiến độ đọc nằm trong `useLibraryState.ts` (`handleUpdateBookChapter` gọi `enqueueAndSyncChapterUpdate`, `handleSaveProgress` ghi cục bộ trước rồi đẩy cloud).
- Đổi cài đặt từ bất kỳ màn nào đi qua `handleUpdateSettings`.
- Bấm thảo luận sách ở trang cuối trình đọc gọi `discussActiveBook` (trong `useBookSession.ts`), chuyển về `BookDetailView` kèm prop `discussion={{ ..., initialOpen: openBookInDiscussion }}` ([BookDetailView.tsx:43](../../../src/features/library/BookDetailView.tsx#L43), [BookDetailView.tsx:67](../../../src/features/library/BookDetailView.tsx#L67)).

## Các màn dùng chung trong thư mục components/

- Điều hướng lớn: `Sidebar` (màn hình lớn) và `BottomNav` + `MobileHeader` (điện thoại) cùng hiện 5 tab và khối chỉ số XP/chuỗi/coin.
- Hiện diện toàn cục: `OnboardingModal` ([OnboardingModal.tsx:29](../../../src/components/OnboardingModal.tsx#L29), lưu qua `onboarding.ts`), `ReminderBanner` (nhắc đã tới giờ học), `RatingPrompt` (đánh giá 5 sao sau 30 phút học), `UpdateBanner` (có bản APK mới), `InfoTip` (`ⓘ` bật/tắt giải thích ngắn cạnh tên tính năng/game, [InfoTip.tsx:16-30](../../../src/components/InfoTip.tsx#L16-L30)).
- Hiển thị từ: `WordDetailSheet` dùng chung cho bottom sheet tra từ ở trình đọc và các màn khác.
- Màn Cài đặt (`features/settings/`) gồm các section riêng: hồ sơ (`IdentitySection`), khóa Gemini (`AiKeySection`), giọng đọc (`TtsVoiceSection`), tài khoản đám mây (`CloudAccountSection`), sao lưu/khôi phục (`BackupSection`), tối ưu FSRS (`FsrsOptimizerSection`), gói Harper (`HarperPackSection`), audio sách offline (`OfflineAudioSection`, [OfflineAudioSection.tsx:14-42](../../../src/features/settings/OfflineAudioSection.tsx#L14-L42)), giấy phép & cập nhật (`AppUpdateSection`) và bộ khung bố cục 4 nhóm trong `SettingsView.tsx`.
