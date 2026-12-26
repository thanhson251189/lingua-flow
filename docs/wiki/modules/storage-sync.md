# Lưu trữ cục bộ & đồng bộ cloud

Tầng dữ liệu bền của app: localStorage (một nguồn khóa duy nhất, tự dọn cache khi đầy quota), client Supabase tùy chọn, đồng bộ hai chiều + realtime, quy tắc gộp dữ liệu và sao lưu/khôi phục JSON có rollback.

## File chính

- [storage.ts](../../../src/lib/storage.ts) — `STORAGE_KEYS`, `SYNCED_STORAGE_KEYS` (dùng chung cho listener đa tab trong `App.tsx`), `readRaw`/`writeRaw`/`readJson`/`writeJson` (tự dọn cache khi đầy quota); các helper đặc thù từng feature đã chuyển về `ai.ts`, `extras.ts`, `courseProgress.ts` và `readingNavigation.ts`.
- `useAccountSync.ts` — bọc phiên đăng nhập Supabase qua `useAuthSession()` (memoized `AuthSession`) cùng cổng tài khoản `isAccountSyncAvailable()`, `signInWithEmail()`, `signUpWithEmail()`, `signOutAccount()` để UI (`SettingsView`, `BackupSection`, `ProfileView`) không import thẳng `supabase.ts`.
- [storage.ts:112-120](../../../src/lib/storage.ts#L112-L120) — khi chạm trần ~5MB, tự dọn các cache tải lại được (bản dịch chương, cache tra từ) trước, giữ dữ liệu học tập chính.
- [storage.ts](../../../src/lib/storage.ts) — `loadFavorites()`/`saveFavorites()` và `clearAllLocalUserData()`: xóa sạch dữ liệu học tập cục bộ khi đăng xuất chủ động để không trộn tài khoản.
- [supabase.ts:1-15](../../../src/lib/supabase.ts#L1-L15) — nạp lười `@supabase/supabase-js` (~228 KB) qua `getSupabaseClient()`; Guest Mode kiểm tra `hasStoredSupabaseSession()` trước để không tải chunk cloud nếu chưa đăng nhập.
- [syncEngine.ts:91-127](../../../src/lib/syncEngine.ts#L91-L127) — seam `SyncCloudAdapter` và `SyncLocalStoreAdapter` tách điều phối đồng bộ khỏi React/Supabase để test bằng adapter giả trong bộ nhớ.
- `useAccountSync.ts` — hook React bọc phiên đăng nhập Supabase qua interface đóng kín `AuthSession` (`getUserId`, `hasSyncError`, `markSyncError`, `clearSyncError`, `syncCloudWrite`), chỉ tải client khi có phiên hoặc khi người dùng bấm đăng nhập qua `subscribeSupabaseClientReady`, đồng bộ lúc đăng nhập, tự kéo bù khi mở lại app/tab hoặc có mạng trở lại và đăng ký kênh Realtime.
- [syncEngine.ts:487-505](../../../src/lib/syncEngine.ts#L487-L505) — `syncUserAccountOnLogin()`: đồng bộ hai chiều 7 chặng khi đăng nhập (sổ từ → nhật ký ôn → trạng thái từ → đẩy bù bản dịch chương chờ & sách → tiến độ đọc → khóa học → thống kê/yêu thích/kho đồ).
- [syncEngine.ts:588-600](../../../src/lib/syncEngine.ts#L588-L600) — `attachUserRealtimeSync()`: gắn kênh realtime kèm debounce/retry sách và bảo vệ từ cục bộ mới tạo.
- [syncEngine.ts:698-710](../../../src/lib/syncEngine.ts#L698-L710) — `enqueueAndSyncChapterUpdate()`: ghi dấu chờ đẩy chương trước khi gọi cloud.
- [cloudSync.ts:102-115](../../../src/lib/cloudSync.ts#L102-L115) — `fetchCloudWords()`: tải sổ từ từ cloud để gộp lúc đăng nhập.
- [cloudSync.ts:410-430](../../../src/lib/cloudSync.ts#L410-L430) — `fetchUserState()`: đọc blob JSON theo khóa trong bảng `user_state` (tiến độ, stats, favorites...).
- [syncMerge.ts:51-68](../../../src/lib/syncMerge.ts#L51-L68) — `mergeWordLists()`, `mergeProgress()`, `mergeUserStats()`...: quy tắc gộp cục bộ/cloud dùng chung cho cả đồng bộ lúc đăng nhập lẫn realtime.
- [backup.ts:91-105](../../../src/lib/backup.ts#L91-L105) — `buildBackup()`: xuất toàn bộ dữ liệu học tập ra một file JSON (không chứa khóa API).
- [backup.ts:195-215](../../../src/lib/backup.ts#L195-L215) — `applyBackup()`: khôi phục có kiểm tra định dạng và rollback khi ghi lỗi.

## Ranh giới và luồng

- Guest Mode là mặc định: chưa đăng nhập, mọi thứ lưu localStorage qua `storage.ts`. Đăng nhập chỉ bật thêm đồng bộ — mất mạng/phiên hết hạn không xóa dữ liệu cục bộ, chỉ đăng xuất chủ động (và xác nhận trong Cài đặt) mới xóa.
- Đồng bộ hai chiều chạy qua `syncUserAccountOnLogin()` trong `syncEngine.ts` theo thứ tự cố định: sổ từ → nhật ký ôn → trạng thái từ → sách cá nhân (kèm đẩy bù bản dịch chương chờ) → tiến độ đọc → khóa học → stats/favorites/kho đồ, được điều phối từ `useAccountSync` ([useAccountSync.ts:196](../../../src/lib/useAccountSync.ts#L196), [App.tsx:347-350](../../../src/App.tsx#L347-L350)). Các thao tác auth (`signInWithEmail`, `signUpWithEmail`, `signOutAccount`) đều bọc `try/catch` qua `runAuthAction()` ([useAccountSync.ts:127](../../../src/lib/useAccountSync.ts#L127)) để luôn trả `{ error: string | null }`.
- Realtime là lớp thứ hai: thay đổi ở máy kia tự gộp vào máy này qua cùng các hàm `merge*` trong `syncMerge.ts`, nên logic gộp chỉ nằm một nơi.
- Sách cá nhân trên cloud dùng UUID; sách tạo offline mang id cục bộ rồi được đổi sang UUID khi đẩy lên kèm chuyển tiếp tiến độ/yêu thích.

## Quy ước riêng

- Thêm loại dữ liệu lưu máy mới: đăng ký khóa trong `STORAGE_KEYS` + cặp hàm load/save trong `storage.ts`; thêm loại cần đồng bộ: thêm khóa `user_state` + quy tắc `merge*` trong `syncMerge.ts`.
- `useVocabularyState.ts` có `handleRescheduleWords()` lưu cục bộ và đẩy lô từ vừa giãn tải (`srsUpdatedAt` mới) lên Supabase. `storage.ts` chuẩn hóa thêm `settings.dailyReviewLimit` (`0..500`).
- Ghi localStorage có thể bị từ chối vì đầy quota: luôn qua `writeJson` để nhận tín hiệu dọn cache và banner cảnh báo tới Cài đặt thay vì mất dữ liệu âm thầm.
- Khóa Gemini/Supabase của người dùng không bao giờ nằm trong file backup hay dữ liệu đồng bộ.

## Các cặp đọc/ghi cloud và realtime

- [cloudSync.ts:190-205](../../../src/lib/cloudSync.ts#L190-L205) — `upsertCloudWordsBatch()`: đẩy một lô từ đã gộp lên cloud sau khi đăng nhập.
- [cloudSync.ts:302-320](../../../src/lib/cloudSync.ts#L302-L320) — `saveCloudBook()`: tạo sách cá nhân trên cloud và trả về `id` UUID mới để `App` chuyển tiếp tiến độ.
- [cloudSync.ts:384-409](../../../src/lib/cloudSync.ts#L384-L409) — `updateCloudChapter()`: đẩy bản dịch một chương lên cloud (đích của hàng đợi `pendingChapterSync`).
- [cloudSync.ts:433-462](../../../src/lib/cloudSync.ts#L433-L462) — `upsertUserState()`: ghi blob theo khóa vào `user_state`, có tùy chọn ném lỗi để tầng gọi giữ hàng đợi.
- [cloudSync.ts:463-487](../../../src/lib/cloudSync.ts#L463-L487) — `parseCloudReadingProgress()` chuẩn hóa tiến độ đọc từ cloud về map an toàn trước khi gộp.
- [cloudSync.ts:563-585](../../../src/lib/cloudSync.ts#L563-L585) — `subscribeUserRealtime()`: đăng ký kênh realtime để máy kia thay đổi là máy này tự gộp theo.
- [cloudSync.ts:660-682](../../../src/lib/cloudSync.ts#L660-L682) — `fetchCloudReviewLogs()` / `pushReviewLogs()`: đồng bộ nhật ký ôn tập theo lô idempotent.
- [syncMerge.ts:69-92](../../../src/lib/syncMerge.ts#L69-L92) — `mergeProgress()`: gộp tiến độ đọc theo sách, lấy mốc mới hơn.
- [syncMerge.ts:93-120](../../../src/lib/syncMerge.ts#L93-L120) — `mergeUserStats()`: gộp XP/coin/streak hai chiều, lấy giá trị lớn hơn để không mất phần thưởng.
- [syncMerge.ts:164-180](../../../src/lib/syncMerge.ts#L164-L180) — `mergeFavorites()` và `mergeInventory()`: hợp nhất yêu thích và kho đồ coin.
- [backup.ts:129-145](../../../src/lib/backup.ts#L129-L145) — `serializeBackup()` / `parseBackup()`: ghi/đọc file sao lưu kèm kiểm tra định dạng trước khi áp dụng.
- [backup.ts:291-300](../../../src/lib/backup.ts#L291-L300) — `summarizeBackup()`: đếm từng loại dữ liệu trong file để hiển thị xem trước trước khi khôi phục & thay thế.
