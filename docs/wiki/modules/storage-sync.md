# Lưu trữ cục bộ & đồng bộ cloud

Tầng dữ liệu bền của app: localStorage (một nguồn khóa duy nhất, tự dọn cache khi đầy quota), client Supabase tùy chọn, đồng bộ hai chiều + realtime, quy tắc gộp dữ liệu và sao lưu/khôi phục JSON có rollback.

## File chính

- [storage.ts](../../../src/lib/storage.ts) — `STORAGE_KEYS`, `SYNCED_STORAGE_KEYS` (dùng chung cho listener đa tab trong `App.tsx`), `readRaw`/`writeRaw`/`readJson`/`writeJson` (tự dọn cache khi đầy quota); các helper đặc thù từng feature đã chuyển về `ai.ts`, `extras.ts`, `courseProgress.ts` và `readingNavigation.ts`.
- `useAccountSync.ts` — bọc phiên đăng nhập Supabase qua `useAuthSession()` (memoized `AuthSession`) cùng cổng tài khoản `isAccountSyncAvailable()`, `signInWithEmail()`, `signUpWithEmail()`, `signOutAccount()` để UI (`SettingsView`, `BackupSection`, `ProfileView`) không import thẳng `supabase.ts`.
- [storage.ts:112-120](../../../src/lib/storage.ts#L112-L120) — khi chạm trần ~5MB, tự dọn các cache tải lại được (bản dịch chương, cache tra từ) trước, giữ dữ liệu học tập chính.
- [storage.ts](../../../src/lib/storage.ts) — `loadFavorites()`/`saveFavorites()`, tombstone `deletedWords` (`loadDeletedWordKeys()`/`saveDeletedWordKeys()`, [storage.ts:512-520](../../../src/lib/storage.ts#L512-L520)), `stripUserScopedSettings()` xóa `fsrsWeights`/`fsrsOptimizedAt`/`dailyReviewLimit` khi đăng xuất ([storage.ts:524-530](../../../src/lib/storage.ts#L524-L530)) và `clearAllLocalUserData()` ([storage.ts:538](../../../src/lib/storage.ts#L538)).
- [supabase.ts:1-15](../../../src/lib/supabase.ts#L1-L15) — nạp lười `@supabase/supabase-js` (~228 KB) qua `getSupabaseClient()`; Guest Mode kiểm tra `hasStoredSupabaseSession()` trước để không tải chunk cloud nếu chưa đăng nhập.
- [syncTypes.ts:80-127](../../../src/lib/syncTypes.ts#L80-L127) — seam `SyncCloudAdapter` và `SyncLocalStoreAdapter` tách điều phối đồng bộ khỏi React/Supabase để test bằng adapter giả trong bộ nhớ (được re-export qua `syncEngine.ts`).
- `useAccountSync.ts` — hook React bọc phiên đăng nhập Supabase qua interface đóng kín `AuthSession` (`getUserId`, `hasSyncError`, `markSyncError`, `clearSyncError`, `syncCloudWrite`), chỉ tải client khi có phiên hoặc khi người dùng bấm đăng nhập qua `subscribeSupabaseClientReady`, đồng bộ lúc đăng nhập, tự kéo bù khi mở lại app/tab hoặc có mạng trở lại và đăng ký kênh Realtime.
- [syncBooks.ts:17-60](../../../src/lib/syncBooks.ts#L17-L60) & [syncEngine.ts:48-70](../../../src/lib/syncEngine.ts#L48-L70) — helper bảo vệ đồng bộ: `migrateProgressForBook()`, `preservePendingChapters()` và `cleanupDeletedWords()` (trả `deletedThisSync` tránh hồi sinh từ do replica lag).
- [syncEngine.ts:271-298](../../../src/lib/syncEngine.ts#L271-L298) — `syncUserAccountOnLogin()`: đồng bộ hai chiều 7 chặng khi đăng nhập (sổ từ → nhật ký ôn → trạng thái từ → đẩy bù bản dịch chương chờ & sách → tiến độ đọc → khóa học → thống kê/yêu thích/kho đồ).
- [syncRealtime.ts:88-105](../../../src/lib/syncRealtime.ts#L88-L105) — `attachUserRealtimeSync()`: gắn kênh realtime kèm debounce/retry sách và bảo vệ từ cục bộ mới tạo.
- [syncBooks.ts:225-250](../../../src/lib/syncBooks.ts#L225-L250) — `enqueueAndSyncChapterUpdate()`: ghi dấu chờ đẩy chương và tuần tự hóa theo `chapterId`.
- [cloudSync.ts:102-115](../../../src/lib/cloudSync.ts#L102-L115) — `fetchCloudWords()`: tải sổ từ từ cloud để gộp lúc đăng nhập; `toSavedWordRow()` ([cloudSync.ts:192](../../../src/lib/cloudSync.ts#L192)) dùng chung khi ghi từ.
- [cloudSync.ts:423-440](../../../src/lib/cloudSync.ts#L423-L440) — `fetchUserState()`: đọc blob JSON theo khóa trong bảng `user_state` (tiến độ, stats, favorites...).
- [syncMerge.ts:51-68](../../../src/lib/syncMerge.ts#L51-L68) — `mergeWordLists()`, `mergeProgress()`, `mergeUserStats()`...: quy tắc gộp cục bộ/cloud dùng chung cho cả đồng bộ lúc đăng nhập lẫn realtime.
- [backup.ts:99-115](../../../src/lib/backup.ts#L99-L115) — `buildBackup()`: xuất dữ liệu học tập ra JSON (không chứa khóa API); nhãn `favorites`/`mistakes` chuẩn hóa ở [backup.ts:32-33](../../../src/lib/backup.ts#L32-L33).
- [backup.ts:203-247](../../../src/lib/backup.ts#L203-L247) — `applyBackup()`: khôi phục có kiểm tra định dạng, rollback khi ghi lỗi, dọn `AUXILIARY_CLEAR_KEYS` (tombstone/hàng đợi/bản dịch chương) nhưng giữ cache tra từ/giải thích câu.

## Ranh giới và luồng

- Guest Mode là mặc định: chưa đăng nhập, mọi thứ lưu localStorage qua `storage.ts`. Đăng nhập chỉ bật thêm đồng bộ — mất mạng/phiên hết hạn không xóa dữ liệu cục bộ, chỉ đăng xuất chủ động (và xác nhận trong Cài đặt) mới xóa.
- Đồng bộ hai chiều chạy qua `syncUserAccountOnLogin()` trong `syncEngine.ts` theo thứ tự cố định: sổ từ → nhật ký ôn → trạng thái từ → sách cá nhân (kèm đẩy bù bản dịch chương chờ) → tiến độ đọc → khóa học → stats/favorites/kho đồ, được điều phối từ `useAccountSync` ([useAccountSync.ts:196](../../../src/lib/useAccountSync.ts#L196), [App.tsx:239-242](../../../src/App.tsx#L239-L242)). Các thao tác auth (`signInWithEmail`, `signUpWithEmail`, `signOutAccount`) đều bọc `try/catch` qua `runAuthAction()` ([useAccountSync.ts:127](../../../src/lib/useAccountSync.ts#L127)) để luôn trả `{ error: string | null }`.
- Realtime là lớp thứ hai: thay đổi ở máy kia tự gộp vào máy này qua cùng các hàm `merge*` trong `syncMerge.ts`, nên logic gộp chỉ nằm một nơi.
- Sách cá nhân trên cloud dùng UUID; sách tạo offline mang id cục bộ rồi được đổi sang UUID khi đẩy lên kèm chuyển tiếp tiến độ/yêu thích.

## Quy ước riêng

- Thêm loại dữ liệu lưu máy mới: đăng ký khóa trong `STORAGE_KEYS` + cặp hàm load/save trong `storage.ts`; thêm loại cần đồng bộ: thêm khóa `user_state` + quy tắc `merge*` trong `syncMerge.ts`.
- `useVocabularyState.ts` có `handleRescheduleWords()` lưu cục bộ và đẩy lô từ vừa giãn tải (`srsUpdatedAt` mới) lên Supabase. `storage.ts` chuẩn hóa thêm `settings.dailyReviewLimit` (`0..500`), và chỉ giữ `readerFollowAudio`/`readerShowCurrentSentence` khi giá trị đã lưu đúng kiểu boolean ([storage.ts:434-439](../../../src/lib/storage.ts#L434-L439)) để cài đặt cũ vắng trường vẫn giữ nguyên hình dạng mặc định.
- Ghi localStorage có thể bị từ chối vì đầy quota: luôn qua `writeJson` để nhận tín hiệu dọn cache và banner cảnh báo tới Cài đặt thay vì mất dữ liệu âm thầm.
- Khóa Gemini/Supabase của người dùng không bao giờ nằm trong file backup hay dữ liệu đồng bộ.

## Các cặp đọc/ghi cloud và realtime

- [cloudSync.ts:221-243](../../../src/lib/cloudSync.ts#L221-L243) — `upsertCloudWordsBatch()`: đẩy một lô từ đã gộp lên cloud (dùng chung `toSavedWordRow()`).
- [cloudSync.ts:301-320](../../../src/lib/cloudSync.ts#L301-L320) — `saveCloudBook()`: tạo sách cá nhân trên cloud (có `{ throwOnError }`) và trả về `id` UUID mới để chuyển tiếp tiến độ.
- [cloudSync.ts:395-409](../../../src/lib/cloudSync.ts#L395-L409) — `updateCloudChapter()`: đẩy bản dịch một chương lên cloud (đích của hàng đợi `pendingChapterSync`).
- [cloudSync.ts:447-465](../../../src/lib/cloudSync.ts#L447-L465) — `upsertUserState()`: ghi blob theo khóa vào `user_state`, có tùy chọn ném lỗi để tầng gọi giữ hàng đợi.
- [cloudSync.ts:478-495](../../../src/lib/cloudSync.ts#L478-L495) — `parseCloudReadingProgress()` chuẩn hóa tiến độ đọc từ cloud về map an toàn trước khi gộp.
- [cloudSync.ts:578-655](../../../src/lib/cloudSync.ts#L578-L655) — `subscribeUserRealtime()`: đăng ký kênh realtime (kể cả `chapters` ở [cloudSync.ts:651](../../../src/lib/cloudSync.ts#L651)) để máy kia thay đổi là máy này tự gộp theo.
- [cloudSync.ts:695-725](../../../src/lib/cloudSync.ts#L695-L725) — `fetchCloudReviewLogs()` / `pushReviewLogs()`: đồng bộ nhật ký ôn tập theo lô idempotent (lọc UUID hợp lệ).
- [syncMerge.ts:69-92](../../../src/lib/syncMerge.ts#L69-L92) — `mergeProgress()`: gộp tiến độ đọc theo sách, lấy mốc mới hơn.
- [syncMerge.ts:93-120](../../../src/lib/syncMerge.ts#L93-L120) — `mergeUserStats()`: gộp XP/coin/streak hai chiều, lấy giá trị lớn hơn để không mất phần thưởng.
- [syncMerge.ts:164-180](../../../src/lib/syncMerge.ts#L164-L180) — `mergeFavorites()` và `mergeInventory()`: hợp nhất yêu thích và kho đồ coin.
- [backup.ts:137-155](../../../src/lib/backup.ts#L137-L155) — `serializeBackup()` / `parseBackup()`: ghi/đọc file sao lưu kèm kiểm tra định dạng trước khi áp dụng.
- [backup.ts:321-330](../../../src/lib/backup.ts#L321-L330) — `summarizeBackup()`: đếm từng loại dữ liệu trong file để hiển thị xem trước trước khi khôi phục & thay thế.
