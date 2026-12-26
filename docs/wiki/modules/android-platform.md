# Android & nền tảng gốc

Lớp vỏ Android quanh cùng một codebase web: Capacitor đóng gói bản build web thành APK, các plugin Java gốc cung cấp tính năng hệ thống (nhận giọng nói, nhắc học đúng giờ, tự cập nhật APK), và cầu nối `platform.ts` phân biệt web/Android cho toàn bộ tầng `lib/`.

## File chính

- [capacitor.config.ts:3-10](../../../capacitor.config.ts#L3-L10) — cấu hình Capacitor: `appId` `com.linguaflow.app`, thư mục web là `dist` (đầu ra của `npm run build`).
- [build.gradle:11-24](../../../android/app/build.gradle#L11-L24) — version APK đọc chung từ `"version"` trong `package.json`: `versionName` lấy nguyên, `versionCode = major*10000 + minor*100 + patch`.
- [build.gradle:89-101](../../../android/app/build.gradle#L89-L101) — chặn build release khi thiếu keystore để APK ký số không "thành công âm thầm" dạng chưa ký.
- [platform.ts:1-6](../../../src/lib/platform.ts#L1-L6) — `isNativePlatform()` dựa trên `Capacitor.isNativePlatform()`, là cổng rẽ nhánh web/Android dùng khắp `lib/`.
- [stt.ts:1-14](../../../src/lib/stt.ts#L1-L14) — đăng ký plugin gốc `SpeechRecognizer` bằng `registerPlugin`, cùng mặt API với Web Speech API phía web.
- [nativeReminder.ts:1-15](../../../src/lib/nativeReminder.ts#L1-L15) — cầu nối nhắc học: đồng bộ giờ nhắc và số liệu hôm nay xuống plugin `StudyReminder` để hệ thống hẹn giờ bằng `AlarmManager`.
- [appUpdate.ts:1-20](../../../src/lib/appUpdate.ts#L1-L20) — so sánh version đang chạy với bản mới nhất trên GitHub Releases để hiện banner cập nhật.
- `src/lib/backgroundAudio.ts` — cầu nối thống nhất cho điều khiển phát nền (plugin `AudioPlayback` trên Android, `navigator.mediaSession` trên Web).

## Ranh giới và luồng

- Web build một lần, Android dùng lại: `cap:sync` chạy `npm run build` rồi `npx cap sync android` để sao đầu ra vào project Android ([package.json:15-16](../../../package.json#L15-L16)); project `android/` là code sinh bởi Capacitor cộng các plugin và service Java tự viết trong `android/app/src/main/java/com/linguaflow/app/`.
- Catalog trên APK ưu tiên bản GitHub Pages khi có mạng ([catalogSource.ts:21-28](../../../src/lib/catalogSource.ts#L21-L28)) nên sách mới từ pipeline hằng ngày tới được người dùng Android mà không cần phát hành APK mới; offline dùng bản đóng gói sẵn.
- Các plugin & service Java gốc: `SpeechRecognizerPlugin` (nghe giọng nói), `StudyReminderPlugin` + `StudyReminderReceiver` (thông báo đúng giờ `NOTIFICATION_ID = 4102`, tự dời sang hôm sau khi đã học đủ, tự khôi phục lịch sau khởi động máy), `ApkUpdaterPlugin` (tải và cài APK cập nhật), `AudioPlaybackPlugin` + `AudioPlaybackService` (Foreground Service `mediaPlayback`, `NOTIFICATION_ID = 4103`, `MediaSession`, `BroadcastReceiver` nội bộ, tự tạm dừng khi rút tai nghe `ACTION_AUDIO_BECOMING_NOISY`, xin quyền `POST_NOTIFICATIONS` lần đầu và nhãn nút động `-15s`/`+15s` hoặc `Nghe lại`/`Câu tiếp`), `MainActivity` (điểm vào hệ thống).
- Nhánh nền tảng luôn kiểm bằng `isNativePlatform()`: web dùng Web Speech API/TTS trình duyệt, Android dùng plugin gốc — feature không tự rẽ nhánh.

## Quy ước riêng

- Tăng version phát hành chỉ sửa `"version"` trong `package.json` (mỗi phần 0–99); không sửa tay `versionName`/`versionCode` trong `build.gradle`.
- JS ở `src/lib/` chỉ gọi plugin qua các wrapper (`stt.ts`, `nativeReminder.ts`, `apkUpdater.ts`); không gọi plugin name trực tiếp rải rác trong feature.
- Build release yêu cầu `JAVA_HOME` trỏ JDK 21 (Android lint chưa chạy trên JDK 25) và phải có `keystore.properties` — thiếu thì dừng ở bước kiểm tra trong `build.gradle`.

## Cầu nối phía TypeScript

- [platform.ts:1-6](../../../src/lib/platform.ts#L1-L6) — `isNativePlatform()` gói `Capacitor.isNativePlatform()` trong một hàm duy nhất, mọi rẽ nhánh web/Android đều đi qua đây.
- [nativeReminder.ts:8-21](../../../src/lib/nativeReminder.ts#L8-L21) — giao diện plugin `StudyReminder` (xin quyền, hẹn giờ hằng ngày, hủy) đăng ký bằng `registerPlugin`.
- [nativeReminder.ts:23-26](../../../src/lib/nativeReminder.ts#L23-L26) — `isNativeReminderAvailable()` kiểm tra cả nền tảng lẫn plugin sẵn sàng trước khi hẹn giờ.
- [stt.ts:1-14](../../../src/lib/stt.ts#L1-L14) — plugin `SpeechRecognizer` phía TS định nghĩa sẵn chữ ký `isAvailable` / `startListening` khớp với plugin Java.
- [tts.ts:1-13](../../../src/lib/tts.ts#L1-L13) — plugin TTS cộng đồng của Capacitor được bọc cùng một mặt API với giọng đọc Web Speech ở các dòng dưới.
- [apkUpdater.ts:1-15](../../../src/lib/apkUpdater.ts#L1-L15) — cầu nối tải/cài APK cho banner cập nhật trong app.
- [appUpdate.ts:1-20](../../../src/lib/appUpdate.ts#L1-L20) — kiểm tra bản mới nhất trên GitHub Releases để quyết định hiện banner cập nhật.

## Các plugin & service Java gốc

- `MainActivity.java` — activity khởi động của app Capacitor (đăng ký `ApkUpdater`, `SpeechRecognizer`, `StudyReminder`, `AudioPlayback`).
- `SpeechRecognizerPlugin.java` — nhận giọng nói bằng API hệ thống Android, kiểm tra null và reject `pendingCall` khi hủy/dừng/bắt đầu lượt mới ([SpeechRecognizerPlugin.java:73-123](../../../android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java#L73-L123)).
- `StudyReminderPlugin.java` và `StudyReminderReceiver.java` — hẹn thông báo nhắc học bằng `AlarmManager`, đăng ký thêm `MY_PACKAGE_REPLACED`/`TIME_SET`/`TIMEZONE_CHANGED` ([AndroidManifest.xml:39-46](../../../android/app/src/main/AndroidManifest.xml#L39-L46)) và lọc chặt `ACTION_REMIND` ([StudyReminderReceiver.java:35-62](../../../android/app/src/main/java/com/linguaflow/app/StudyReminderReceiver.java#L35-L62)).
- `AudioPlaybackPlugin.java` và `AudioPlaybackService.java` — Foreground Service `mediaPlayback` (`NOTIFICATION_ID = 4103`, icon đơn sắc `ic_stat_linguaflow`) + `MediaSession` + `ACTION_AUDIO_BECOMING_NOISY`; gửi `ACTION_STOP` an toàn trên Android 12–15 ([AudioPlaybackPlugin.java:133-140](../../../android/app/src/main/java/com/linguaflow/app/AudioPlaybackPlugin.java#L133-L140), [AudioPlaybackService.java:157-162](../../../android/app/src/main/java/com/linguaflow/app/AudioPlaybackService.java#L157-L162)), **không** xin `AudioFocus` riêng vì WebView Chromium (AAudio) tự quản lý ([AudioPlaybackService.java:106-107](../../../android/app/src/main/java/com/linguaflow/app/AudioPlaybackService.java#L106-L107)).
- `ApkUpdaterPlugin.java` — tải/xác minh/cài APK: kiểm tra kép `java.net.URI` + `android.net.Uri` ([ApkUpdaterPlugin.java:144-147](../../../android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L144-L147)), đồng bộ bằng `stateLock`, xác minh chữ ký trên `ExecutorService` nền ([ApkUpdaterPlugin.java:50-54](../../../android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L50-L54)) và lưu fallback qua `SharedPreferences`; `FileProvider` chỉ mở `Download/` và `downloads/` ([file_paths.xml:3-5](../../../android/app/src/main/res/xml/file_paths.xml#L3-L5)).

## Lệnh Android

- `npm run cap:sync`: build web rồi đồng bộ sang project Android ([package.json:15-16](../../../package.json#L15-L16)).
- `npm run android:open`: mở project trong Android Studio.
- Build APK release đã ký: vào thư mục `android/` chạy `./gradlew assembleRelease` (cần JDK 21 và keystore, xem chặn kiểm tra ở [build.gradle:89-101](../../../android/app/build.gradle#L89-L101)).
