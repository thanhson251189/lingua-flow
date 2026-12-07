# Hướng Dẫn Thiết Lập Supabase, AI & Build Android APK

## 1. Kết nối Supabase (tùy chọn — để đồng bộ Web & Android)
1. Tạo project miễn phí tại [supabase.com](https://supabase.com) (region khuyến nghị: `ap-southeast-1` Singapore).
2. Chạy lần lượt các file SQL trong `supabase/migrations/` (theo thứ tự tên file):
   - `202612030001_init_schema.sql` — bảng & chính sách RLS cơ bản.
   - `202612030002_library_pagination_and_slug.sql` — metadata thư viện lớn.
   - `202612030003_story_translations.sql` — cache bản dịch dùng chung.
   - `202612030004_ai_usage_quota.sql` — hạn mức gọi AI theo ngày cho từng user.
   - `202612060001_user_state.sql` — bảng đồng bộ trạng thái học tập (`readingProgress`, `courseProgress`, `userStats`, `favorites`, `shopInventory`).
   - `202612070001_ai_usage_by_feature.sql` — hạn mức gọi AI tách riêng theo từng tính năng (`word`, `chapter`, `story`).
   - `202612070002_enable_realtime.sql` — bật Supabase Realtime cho `user_state`, `saved_words`, `books` để đồng bộ tức thì giữa Web & App.
   - `202612070003_realtime_delete_replica.sql` — bật `REPLICA IDENTITY FULL` cho `saved_words`, `books` để đồng bộ cả thao tác xóa qua Realtime.
   
   Cách nhanh: mở **SQL Editor** trên Supabase Dashboard, dán và chạy lần lượt từng file.
3. Tạo file `.env` ở thư mục gốc từ `.env.example`:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   ```
4. Deploy Edge Functions (để giấu Gemini API key phía server):
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase secrets set GEMINI_API_KEY=<your-gemini-api-key>
   npx supabase functions deploy translate-word
   npx supabase functions deploy translate-chapter
   npx supabase functions deploy generate-story
   ```
   > Các function yêu cầu **đăng nhập tài khoản thật** (JWT của user, không chấp nhận anon key)
   > và tự giới hạn hạn mức/ngày: translate-word 500 lượt, translate-chapter 200 chương,
   > generate-story 50 bài. Có thể chỉnh secret `GEMINI_MODELS` (danh sách model cách nhau
   > bởi dấu phẩy) mà không cần deploy lại code.

## 2. Lấy Gemini API Key miễn phí
1. Truy cập [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Tạo API key miễn phí.
3. Chọn 1 trong 2 cách dùng:
   - **An toàn cho nhiều người:** Cấu hình vào Supabase Edge Function secret như mục 1.4.
   - **Nhanh gọn cho cá nhân:** Mở màn **Cài đặt** trong app → dán trực tiếp key vào mục *Gemini API Key (cá nhân)* (chỉ lưu trong `localStorage` máy bạn).

## 3. Build & Cài Android APK
Yêu cầu máy đã cài **Android SDK** (`ANDROID_HOME`) và **JDK 21** (Android Studio tích hợp sẵn JDK phù hợp; Gradle 8.11 chưa hỗ trợ JDK 24 trở lên).

```bash
# 1. Build bản Web và đồng bộ asset vào thư mục android/
npm run cap:sync

# 2. Mở trong Android Studio để Run lên điện thoại hoặc Build APK
npm run android:open
```

Hoặc build trực tiếp file APK debug qua dòng lệnh (trong PowerShell):
```powershell
cd android
.\gradlew.bat assembleDebug
```
File APK sẽ được xuất tại: `android\app\build\outputs\apk\debug\app-debug.apk`.

### Build APK release có ký (khuyến nghị để phát hành)
1. Tạo keystore (chỉ làm 1 lần, **giữ file này cẩn thận** — mất key sẽ không thể cập nhật app):
   ```bash
   keytool -genkeypair -v -keystore android/linguaflow-release.keystore \
     -alias linguaflow -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Tạo `android/keystore.properties` (đã nằm trong `.gitignore`, không commit):
   ```properties
   storeFile=../linguaflow-release.keystore
   storePassword=<mật-khẩu-keystore>
   keyAlias=linguaflow
   keyPassword=<mật-khẩu-key>
   ```
   Thiếu file này, Gradle sẽ báo lỗi ngay khi chạy task release (thay vì tạo APK không ký).
3. Build:
   ```powershell
   npm run cap:sync
   Set-Location android
   $env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
   .\gradlew.bat assembleRelease
   ```
   APK ký sẵn nằm tại `android/app/build/outputs/apk/release/app-release.apk`.
   `versionName`/`versionCode` tự lấy từ `package.json` — chỉ cần sửa `"version"` ở đó trước khi build.

> Nếu Gradle báo lỗi với JDK 24+, hãy trỏ `JAVA_HOME` về JDK 21 (Gradle 8.11 chỉ hỗ trợ tới Java 23).
