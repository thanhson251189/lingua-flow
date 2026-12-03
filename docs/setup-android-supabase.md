# Hướng Dẫn Thiết Lập Supabase, AI & Build Android APK

## 1. Kết nối Supabase (tùy chọn — để đồng bộ Web & Android)
1. Tạo project miễn phí tại [supabase.com](https://supabase.com) (region khuyến nghị: `ap-southeast-1` Singapore).
2. Chạy file SQL khởi tạo bảng & RLS:
   - Mở **SQL Editor** trên Supabase Dashboard.
   - Dán và chạy toàn bộ nội dung file `supabase/migrations/202612030001_init_schema.sql`.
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
   npx supabase functions deploy generate-story
   ```

## 2. Lấy Gemini API Key miễn phí
1. Truy cập [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Tạo API key miễn phí.
3. Chọn 1 trong 2 cách dùng:
   - **An toàn cho nhiều người:** Cấu hình vào Supabase Edge Function secret như mục 1.4.
   - **Nhanh gọn cho cá nhân:** Mở màn **Cài đặt** trong app → dán trực tiếp key vào mục *Gemini API Key (cá nhân)* (chỉ lưu trong `localStorage` máy bạn).

## 3. Build & Cài Android APK
Yêu cầu máy đã cài **Android SDK** (`ANDROID_HOME`) và **JDK 17 hoặc 21** (Android Studio tích hợp sẵn JDK phù hợp).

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

> **Lưu ý về phiên bản Java:** Nếu hệ thống đang mặc định JDK 25+ và Gradle báo lỗi tương thích, hãy trỏ `JAVA_HOME` tới JDK 17 hoặc JDK 21 (ví dụ JBR đi kèm Android Studio: `C:\Program Files\Android\Android Studio\jbr`) trước khi chạy `gradlew`.
