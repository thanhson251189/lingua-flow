# App shell & điều hướng

Điểm vào của ứng dụng và trung tâm điều phối: render React, điều hướng 5 tab, giữ state học tập toàn cục, đồng bộ cloud, và các màn hình dùng chung (thanh điều hướng, onboarding, banner) cùng màn Cài đặt.

## File chính

- [main.tsx:11-15](../../../src/main.tsx#L11-L15) — tạo root React và render `App` trong `StrictMode`; thiếu `#root` thì ném lỗi rõ ràng.
- [index.html:18-21](../../../index.html#L18-L21) — khai báo `#root` và nạp module `/src/main.tsx` (điểm vào duy nhất của web).
- [App.tsx:242-264](../../../src/App.tsx#L242-L264) — `App` khởi tạo state từ localStorage: sách cá nhân, sổ từ, trạng thái từ, tiến độ đọc, cài đặt.
- [App.tsx:406-431](../../../src/App.tsx#L406-L431) — tải danh mục thư viện khi khởi động và khi đổi `catalogReloadKey`.
- [App.tsx:511-529](../../../src/App.tsx#L511-L529) — lắng nghe phiên Supabase (`getSession` + `onAuthStateChange`); chỉ cập nhật phiên, không tự xóa dữ liệu cục bộ khi phiên mất.
- [App.tsx:1095-1109](../../../src/App.tsx#L1095-L1109) — gộp sách cá nhân + catalog, gom các bản cấp độ cùng tựa thành một thẻ thư viện.
- [models.ts:38-66](../../../src/types/models.ts#L38-L66) — kiểu `Book` dùng chung toàn app (cấp độ, bìa, `audioUrl`, `bookSetId`...).
- [models.ts:161-175](../../../src/types/models.ts#L161-L175) — `AppSettings`: tốc độ đọc, theme, Gemini key, giọng đọc, batch dịch, trọng số FSRS.

## Ranh giới và luồng

- `App` là nơi duy nhất giữ state và truyền callback xuống feature: `ReaderView` nhận `onSaveWord`, `onSaveProgress`, `onBack`... qua props ([ReaderView.tsx:149-164](../../../src/features/reader/ReaderView.tsx#L149-L164)). Feature không tự ghi localStorage của nhau; muốn lưu gì thì gọi callback lên `App`.
- `App` cũng là nơi chạy đồng bộ hai chiều khi đăng nhập (gộp sổ từ/tiến độ/khóa học/stats rồi đẩy phần lệch) ([App.tsx:549-575](../../../src/App.tsx#L549-L575)) — chi tiết cơ chế nằm ở module storage-sync, `App` chỉ điều phối thứ tự và giữ ref song song với state.
- Màn Cài đặt (`features/settings/`) thuộc module này vì là màn của tab Hồ sơ, nhưng logic nặng (backup, tối ưu FSRS, gói Harper) gọi sang các module tương ứng.

## Quy ước riêng

- State luôn có bản `ref` song song (ví dụ `savedWordsRef`) để effect bất đồng bộ đọc giá trị mới nhất mà không ghi đĩa trong setState updater ([App.tsx:364-398](../../../src/App.tsx#L364-L398)).
- Chuyển màn dùng View Transitions khi trình duyệt hỗ trợ và người dùng không bật giảm chuyển động; còn lại đổi ngay ([App.tsx:211-240](../../../src/App.tsx#L211-L240)).
- Nút Back Android được điều hướng qua `backHandlerRef` để đóng màn sâu trước khi thoát app ([App.tsx:1070-1093](../../../src/App.tsx#L1070-L1093)).
- **Không** đặt logic nghiệp vụ mới vào `App.tsx` nếu thuộc một feature: thêm vào `features/<tính-năng>/` + `lib/` rồi nối qua props.

## Điều hướng mở sách và ghi tiến độ

- Chọn sách ở thư viện: `handleSelectBook` tự chọn bản cấp độ có tiến độ cao nhất của cùng bộ khi mở từ "Đọc tiếp", tải trước nội dung cho màn chi tiết ([App.tsx:1275-1304](../../../src/App.tsx#L1275-L1304)).
- Bấm Đọc/Nghe trong chi tiết: `handleStartReading` tải đủ chương rồi mới chuyển màn, kèm token chống tải chồng khi người dùng bấm nhanh sang sách khác ([App.tsx:1321-1347](../../../src/App.tsx#L1321-L1347)).
- Cập nhật một chương (ví dụ sau dịch AI): ghi đồng thời vào trình đọc đang mở, màn chi tiết và sách cá nhân theo đúng `bookId` ([App.tsx:1368-1387](../../../src/App.tsx#L1368-L1387)).
- Trước khi đẩy chương lên cloud, `App` ghi dấu `pendingChapterSync` để mất mạng giữa chừng thì lượt đồng bộ sau đẩy bù ([App.tsx:1388-1407](../../../src/App.tsx#L1388-L1407)).
- Đổi cài đặt từ bất kỳ màn nào đi qua `handleUpdateSettings` (patch trên settings hiện tại) ([App.tsx:1433-1435](../../../src/App.tsx#L1433-L1435)); lưu tiến độ đọc ghi cục bộ trước rồi mới đẩy cloud ([App.tsx:1444-1453](../../../src/App.tsx#L1444-L1453)).

## Các màn dùng chung trong thư mục components/

- Điều hướng lớn: `Sidebar` (màn hình lớn) và `BottomNav` + `MobileHeader` (điện thoại) cùng hiện 5 tab và khối chỉ số XP/chuỗi/coin.
- Hiện diện toàn cục: `OnboardingModal` (chọn mục tiêu ngày lần đầu), `ReminderBanner` (nhắc đã tới giờ học), `RatingPrompt` (đánh giá 5 sao sau 30 phút học), `UpdateBanner` (có bản APK mới).
- Hiển thị từ: `WordDetailSheet` dùng chung cho bottom sheet tra từ ở trình đọc và các màn khác.
- Màn Cài đặt gồm 5 section riêng: hồ sơ (`IdentitySection`), sao lưu/khôi phục (`BackupSection`), tối ưu FSRS (`FsrsOptimizerSection`), gói Harper (`HarperPackSection`) và khối cài đặt chính trong `SettingsView.tsx`.
