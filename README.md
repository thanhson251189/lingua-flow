# LinguaFlow

Ứng dụng đọc sách/bài viết song ngữ, chạm từ để tra nghĩa theo ngữ cảnh, lưu từ vựng và nghe đọc (TTS) chạy chung 1 codebase cho **Web** và **Android APK** (tham khảo trải nghiệm EWA).

## Công nghệ chính
- **Frontend:** React 19, Vite, TypeScript (`strict`), Tailwind CSS v4
- **Android Wrapper:** Capacitor (`@capacitor/android`, `@capacitor-community/text-to-speech`)
- **Backend & Sync (tùy chọn):** Supabase (PostgreSQL + Auth + RLS + Edge Functions)
- **AI & Nghe đọc:** Gemini API (tra nghĩa theo ngữ cảnh & tạo/dịch bài đọc song ngữ) + Web Speech API / Android Native TTS
- **Chất lượng code:** Biome (lint + format), Vitest (unit test)

## Cấu trúc thư mục
```text
LEARN_LANGUAGE/
├── docs/                  # Ghi chú kiến trúc, tính năng, hướng dẫn setup
├── public/catalog/        # Danh mục thư viện tải lazy (chỉ còn thư viện EWA)
│   └── appewa/            # Thư viện EWA: index.json (2.093 bản / 794 nhóm) + books/*.json.gz + dictionary/*.json.gz
│       └── learning/      # Khóa học EWA: index.json.gz (19 section) + lessons/*.json.gz (1.608 bài + 66 bài AI)
│       └── extras/        # Memento (102 màn), hội thoại nhân vật (105), chủ đề gia sư AI (34)
├── scripts/               # Crawl/export/verify/đồng bộ tự động dữ liệu EWA (sách, từ điển, khóa học)
├── src/
│   ├── components/        # UI dùng chung (thanh điều hướng, badge...)
│   ├── data/              # Từ điển cục bộ nhanh (builtinDictionary.ts)
│   ├── features/
│   │   ├── library/       # Thư viện sách, tạo truyện AI & nhập văn bản song ngữ
│   │   ├── reader/        # Trình đọc song ngữ, tách từ, bottom sheet tra từ, thanh TTS
│   │   ├── vocabulary/    # Sổ từ vựng đã lưu, lọc & ôn tập nhanh
│   │   └── settings/      # Cài đặt tài khoản Supabase, Gemini key cá nhân, giọng đọc
│   ├── lib/               # Client Supabase, TTS đa nền tảng, gọi AI, lưu trữ cục bộ
│   └── types/             # Kiểu dữ liệu dùng chung
├── supabase/
│   ├── migrations/        # SQL khởi tạo bảng & chính sách bảo mật RLS
│   └── functions/         # Edge Functions (translate-word, translate-chapter, generate-story)
└── android/               # Project Android sinh bởi Capacitor
```

## Chạy và kiểm tra
```bash
# Cài dependencies
npm install

# Chạy bản Web dev
npm run dev

# Kiểm tra type, lint, format, unit test, E2E
npm run typecheck
npm run lint
npm run format
npm test
npm run test:e2e

# Build bản Web production
npm run build

# Đồng bộ sang Android & mở Android Studio
npm run cap:sync
npm run android:open

# Build APK release (đã ký). Cần JAVA_HOME trỏ JDK 21: Android lint hiện chưa chạy trên JDK 25.
cd android && ./gradlew assembleRelease
```

## Cập nhật dữ liệu thư viện (EWA catalog)
Crawl cần phiên đăng nhập EWA (session token trong biến môi trường `APPEMA_TOKEN` hoặc file
`%TEMP%\appewa\token.txt`). Chạy đúng thứ tự:
```bash
npm run catalog:crawl           # EWA -> data/appewa-full/ (metadata, mọi bản cấp độ, catalog đầy đủ, playmap, từ điển)
npm run catalog:export          # data/appewa-full/ -> public/catalog/appewa/ (index, books, dictionary, shelves, words)
npm run catalog:learning        # khóa học: roadmap + 1.608 bài -> public/catalog/appewa/learning/
npm run catalog:extras          # memento + hội thoại nhân vật + chủ đề gia sư -> public/catalog/appewa/extras/
npm run catalog:verify          # đối chiếu toàn bộ sách gốc + từ điển, kiểm tra mốc audio từng câu
npm run catalog:verify:public   # kiểm tra nhanh catalog đã commit (chạy được ở CI, không cần data/)

# Dữ liệu tần suất & độ khó đọc (asset đã commit sẵn trong public/catalog/appewa/)
npm run catalog:frequency       # wordfreq top 50k → frequency/en-top50k.json.gz (cần: pip install wordfreq)
npm run catalog:stats           # → book-stats.json.gz cho toàn bộ sách
```

### Backup audio sách nói (chỉ lưu máy — KHÔNG commit/push)
Audio EWA hiện là URL ngoài (`storage.appewa.com`), app không giữ bản sao MP3. Nếu muốn phòng khi EWA xoá URL, chạy:
```bash
npm run catalog:backup-audio    # tải toàn bộ 1.985 audio (~26,9 GB) vào data/appewa-audio/
# tuỳ chọn: node scripts/backup-appewa-audio.mjs --concurrency=4 --retries=3 --limit=20
```
- Ghi `manifest.json` (kích thước + SHA-256 + audioUrl); chạy lại sẽ resume, bỏ qua file đã tải.
- Sinh thêm `audio-index.tsv` (cột `title · level · id · file · bytes · sha256`, có BOM UTF-8 để mở Excel, xếp theo level rồi title) để biết sách nào ứng với file audio nào.
- Thư mục `data/appewa-audio/` đã nằm trong `.gitignore`. **Không** đưa audio lên repo public: là nội dung có bản quyền của EWA, và 27 GB vượt xa giới hạn GitHub (file < 100 MB, repo nên < 5 GB).
- Nên copy backup sang ổ ngoài/cloud riêng. App chưa tự phát từ bản backup — cần thêm code map `audioUrl` → file local nếu muốn nghe offline.
Chỉ commit `public/catalog/appewa/`; `data/appewa-full/` đã nằm trong `.gitignore`.
Crawl đầy đủ hiện tại: **2.093 bản sách** (794 nhóm, đủ mọi cấp độ EWA A1–B2),
**17.652 từ** trong từ điển (nghĩa, định nghĩa, ví dụ kèm bản dịch, phát âm, ảnh), mỗi câu nội
dung có **mốc audioStart chính xác** lấy từ `playmap` của EWA.
Khóa học: **19 section · 1.608 bài tĩnh + 66 bài AI cuối chặng · 27.459 exercise** trong `learning/` (4 MB nén), tải lười từng
bài giống sách, hỗ trợ đủ 10/10 dạng exercise (kèm `judge`/`write`).
Nội dung phụ trong `extras/`: **Memento 102 màn/875 thẻ**, **105 hội thoại nhân vật/653 lượt**,
**34 chủ đề gia sư AI** (metadata + nhiệm vụ) — cùng một file `verify` kiểm tra trước khi phát hành.

### Tự động lấy sách mới hằng ngày
`catalog:sync` chỉ crawl phần **chưa có** (sách/từ mới), xuất catalog, verify rồi tải media mới;
`--push` tự commit + push để GitHub Pages deploy, nhờ đó web và APK đều thấy sách mới:
```bash
npm run catalog:sync            # đồng bộ, chưa push
npm run catalog:sync:push       # đồng bộ + tự commit/push catalog
```
Đăng ký lịch chạy 08:00 hằng ngày trên Windows (chạy 1 lần, sửa giờ trong script nếu cần):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\register-sync-task.ps1
```
Token nên lưu cố định ở `data/appewa-full/token.txt` (ngoài `%TEMP%`) để lịch chạy ngầm luôn đọc
được; token hết hạn thì script thoát mã 2 và ghi rõ trong log. Kết quả mỗi lượt ở
`data/appewa-full/sync-report.json`, log ở `data/appewa-full/logs/` (giữ 60 lượt gần nhất).
Audio/bìa/từ điển mới chỉ nằm trên ổ máy (`data/appewa-full/media/`, resume theo tên file), không
đưa lên GitHub và không nhét vào APK — app vẫn stream MP3 từ CDN EWA nên nghe được ngay.

Muốn lưu trữ toàn bộ file media (không đưa vào app/APK) chạy
`node scripts/appewa-download-media.mjs all`: audio sách (~24 GB), bìa (~0,9 GB), phát âm + ảnh
từ điển (~18 GB) nằm trong `data/appewa-full/media/` (đã gitignore, có resume).

> Lưu ý: sách/âm thanh/từ điển lấy từ EWA thuộc bản quyền của EWA và các bên cấp phép. Dùng cho
> mục đích học tập cá nhân; trước khi phân phối công khai cần kiểm tra quyền sử dụng.

## Tăng version phát hành
Chỉ sửa `"version"` trong `package.json` (dạng `major.minor.patch`, mỗi phần 0–99):
- **Web:** `vite.config.ts` đọc version này lúc build.
- **Android:** `android/app/build.gradle` đọc cùng file, tự đặt `versionName = version` và
  `versionCode = major*10000 + minor*100 + patch` — không sửa tay trong build.gradle nữa.

## Quyết định thiết kế chính
- **Bản v0.38.2 — Phát nền Android 15 ổn định, vá sync/FSRS/media/Supabase/Android, lọc 34 kệ chủ đề & tách CI:**
  - **Phát nền Android + MediaSession:** bổ sung `AudioPlaybackPlugin`/`AudioPlaybackService` giữ phiên phát khi tắt màn hình/chuyển app; bỏ tranh chấp `AudioFocus` nội bộ trên Android 15 (Chromium WebView tự quản lý).
  - **Đồng bộ 2 chiều & FSRS:** tách `useLearningProgressState`, thêm FSRS Ngày nhẹ & Giãn tải; thêm tombstone `deletedWords` chống hồi sinh từ/sách, `migrateProgressForBook`, hàng đợi cập nhật chương tuần tự, Realtime cho `chapters` + `word_review_logs`, dọn `fsrsWeights`/`fsrsOptimizedAt`/`dailyReviewLimit` khi đăng xuất, sửa nhãn backup `favorites`/`mistakes` và giữ cache tra từ.
  - **Vá race media/STT/WakeLock & Android native:** bổ sung `prepareSeqRef`, `playSeqRef`, lắng nghe `sentinel.released`, guard hủy sau `addListener` và fallback Web Speech 1.5s; `ApkUpdaterPlugin` kiểm tra URI kép, `stateLock`, xác minh chữ ký trên luồng nền và fallback `SharedPreferences`; `SpeechRecognizerPlugin` kiểm tra null và reject `pendingCall`; `StudyReminderReceiver` nhận `MY_PACKAGE_REPLACED`/`TIME_SET`/`TIMEZONE_CHANGED` và lọc chặt `ACTION_REMIND`; thu hẹp `res/xml/file_paths.xml`.
  - **Backend Supabase:** `translate-word` hỗ trợ `mode: "explain"`, `generate-story` hỗ trợ `mode: "review"`, `translate-chapter` xác thực sách công khai + giới hạn 36.000 ký tự, `parseJsonObjectLoose` & ẩn chi tiết lỗi upstream; thêm migration `202612260001_realtime_chapters_and_review_logs.sql` (đã áp dụng cùng `202612170001_word_srs.sql` và deploy 3 Edge Functions).
  - **Thư viện, AI & CI:** lọc 34 kệ chủ đề EWA (`fetchCatalogShelves`) và cấp độ `A1–B2`, đồng bộ 66 bài AI sang `courseProgress` và loại khỏi mẫu số bài tĩnh, lưu kỷ lục Memento (`saveMementoScores`), truyền `savedWords` khi tạo truyện ôn từ, tách CI GitHub Pages thành 2 job (`verify-and-build` read-only / `deploy` write-only); mở rộng lên 454 unit test + 10 E2E mobile.
- **Bản v0.38.1 — Nghỉ giữa lần lặp câu, sửa nút Nghe lại, reset cuộn, lazy-load Supabase & E2E:**
  - **Sửa nút Nghe lại bị phình cao:** rút gọn nhãn hiển thị còn `Nghe lại` (`aria-label="Nghe lại câu"`), chống xuống dòng (`whitespace-nowrap`) và căn đều `items-stretch` để 3 nút đáy trong `PracticeHud` cao bằng nhau trên màn điện thoại.
  - **Thời gian nghỉ giữa các lần lặp câu:** thêm tùy chọn `0s (ngay)`, `1s`, `2s`, `3s`, `5s` trong chế độ **Lặp câu**, có đếm ngược, thanh tiến độ và nút **Lặp ngay**.
  - **Reset vị trí cuộn khi chuyển tab/màn con:** thêm `useLayoutEffect` đặt `window.scrollTo(0, 0)` khi đổi tab/màn con/chi tiết sách (chạy trước `useEffect` tự cuộn của `CourseView` và không đụng `ReaderView`), và bấm lại tab gốc sẽ cuộn mượt lên đầu trang.
  - **Tối ưu tải & bảo trì:** lazy-load `@supabase/supabase-js` (~229 KB) ở Guest Mode; tách `useVocabularyState` & `useLibraryState` khỏi `App.tsx` (1.940 → ~920 dòng); bổ sung kiểm thử E2E mobile bằng Playwright (`npm run test:e2e`).
- **Bản v0.38.0 — Hoàn thiện đủ 12 game, 10/10 dạng bài học, Audio offline, Thảo luận sách & tối ưu UI/code:**
  - **Sửa 4 lỗi thật:** đồng hồ 60s của `Bubbles` không còn bị reset khi bắn trúng và đã lọc trùng nghĩa tiếng Việt; `playGameWordAudio` chống chồng giọng đọc TTS khi bấm nhanh và dừng audio khi rời game; tải audio MP3 offline hỗ trợ nút **Hủy**, `AbortController` chống race khi đổi cấp độ, báo lỗi rõ khi đầy bộ nhớ (`QuotaExceededError`) và gộp khóa `offlineAudio` vào `STORAGE_KEYS`; `InfoTip` (`ⓘ`) render qua portal `document.body` để không bị cắt khung/tràn mép trên điện thoại, tự đóng khi chạm ngoài/bấm Esc/cuộn.
  - **Gọn bố cục & giải thích `ⓘ`:** `SettingsView` chia 4 nhóm rõ ràng (thu gọn mặc định khu **Nâng cao & Bộ nhớ đệm**: FSRS, Harper, audio offline, giấy phép); `LibraryView` bỏ banner lặp khi đã có dải “Đọc tiếp” và thu gọn dải Tuyển tập & Thể loại; bổ sung `ⓘ` cho FSRS-6, Harper, Sao lưu, Kiểm tra đầu vào, i+1/Flesch-Kincaid, Xuất Anki, Từ khó, Luyện câu, Nghe chép; tách `ReaderBottomBar` chia 2 hàng thoáng dễ bấm trên màn 360px.
  - **Thảo luận sách thông minh hơn & refactor:** `bookDiscussion.ts` tự chọn từ đã lưu gắn với chính cuốn sách đưa vào câu hỏi thảo luận 3 và làm `focusWords` ghi nhận SRS; tách dùng chung `useSpeechDraft` + `TutorCorrectionsList` cho Gia sư AI; tách `ExerciseCards.tsx` thành 4 module theo nhóm dạng bài (`cardPrimitives`, `InfoExerciseCards`, `ChoiceExerciseCards`, `InteractiveExerciseCards`); tách `useAccountSync.ts` khỏi `App.tsx`.
  - **Catalog EWA:** 2.093 bản sách, 17.652 từ điển sạch, 29 thể loại, tuyển tập, 10/10 dạng bài tập khóa học + 66 bài AI cuối chặng, 12/12 mini-game (pool 23.273 thẻ) và 9 câu thoại `ai-daily`.
- **Bản học sâu v0.37.0 — P0–P2 (chi tiết trong `docs/oss-research-v2/`):**
  - **Tutor ↔ SRS:** Gia sư AI nhận tối đa 4 từ đến hạn hôm nay; câu trả lời chỉ được ghi bằng chứng khi đúng từ mục tiêu, có trích dẫn trong câu và không dùng từ ở gợi ý/mẫu. Người học bấm “Ghi nhận” mới chấm Good vào SRS.
  - **Sao lưu / khôi phục + quota:** Cài đặt → Sao lưu & khôi phục dữ liệu: xuất JSON (không gồm khóa API/Supabase), xem trước số lượng rồi **Khôi phục & thay thế** có rollback khi ghi lỗi; nếu đang đăng nhập sẽ đăng xuất cục bộ trước khi khôi phục để dữ liệu cloud không ghi đè; banner khi localStorage đầy dẫn tới Cài đặt.
  - **Kiểm tra đầu vào thích ứng:** 48 câu A1–B2 (15 câu/lượt, bắt đầu A2, 2 đúng lên cấp / 2 sai xuống cấp, có “Không biết”); kết quả gồm cấp độ và hồ sơ 3 kỹ năng, mở từ Onboarding và Cài đặt.
  - **Harper tải rời:** Nút “Kiểm tra nhanh (Harper)” trong Gia sư chấm chính tả/ngữ pháp cơ học trên máy; WASM ~8 MB chỉ tải khi cần, cache CacheStorage, có Tải/Xóa gói trong Cài đặt; không gọi AI.
  - **Import Workbench:** Nút **Nhập tệp** trong Thư viện nhận TXT/MD, EPUB (chỉ chữ), SRT/VTT (tối đa 10 MB / 4.000 câu); xem lại tên, cấp độ, chương và câu trước khi tạo sách; SRT/VTT giữ mốc thời gian. Không upload file.
  - **FSRS cá nhân hoá:** Thống kê có dự báo tải 7 ngày + từ khó; hoàn tác lần chấm gần nhất (đánh dấu log `undone`); tối ưu 21 trọng số FSRS-6 bằng fsrs-browser WASM khi có ≥400 lượt / ≥40 từ (≥2 lần ôn) / ≥30 ngày, có khôi phục mặc định; Nấc C **Ngày nhẹ / Giãn tải** (`LoadReliefSection.tsx` + `fsrsPlan.ts`).
  - **Truyện ôn từ & họ từ:** tab **Truyện ôn từ** trong “Tạo bài” đưa tối đa 8 từ đang đến hạn vào prompt AI (có bản dịch); Sổ từ hiện chip **Từ cùng họ** đã đối chiếu top 50k tần suất.
- **Bản học sâu v0.36.0 — kết quả nghiên cứu OSS (chi tiết trong `docs/oss-research/`):**
  - **Trạng thái từ & độ phủ:** chạm từ chọn “Đã biết/Đã bỏ qua”; từ đã biết không tô, đang học gạch chân; Mục lục hiện % từ đã biết và nút **Đánh dấu từ mới còn lại** (kèm Hoàn tác); trạng thái từ đồng bộ qua `user_state`; tra từ thử lemma (went→go, studies→study, running→run) và khớp sổ từ theo lemma.
  - **Nghe chép (Dictation):** nút Nghe chép trong trình đọc — 5 câu, ẩn chữ, nghe lại tối đa 3 lượt, tốc độ 0.75/1/1.25×, chấm LCS theo từ; dưới 75% chỉ gõ lại từ sai (Fix mode); cuối phiên lưu từ sai vào Sổ từ.
  - **FSRS-6:** thay SM-2 rút gọn bằng `ts-fsrs@5.4.2` — 4 mức Quên/Khó/Được/Dễ kèm nhãn ngày; review log cục bộ + bảng `word_review_logs`; migration SM-2→FSRS; sửa lỗi từ đã thuộc không quay lại lịch ôn; sync LWW theo `srsUpdatedAt`. Nếu dùng Supabase: chạy `supabase/migrations/202612170001_word_srs.sql`.
  - **Shadowing report:** 4 chỉ số Khớp từ / Chuẩn từ / Trôi chảy / Tốc độ, weak words và tốc độ nói; vẫn là ước lượng theo từ nhận dạng được, không phải điểm âm vị.
  - **Tutor contract:** sửa tối đa 1 lỗi chính (`corrections` gồm original/correction/explanation/type), giữ CEFR/register, thêm `note`; validate/clamp JSON và retry 1 lần khi thiếu feedback.
  - **Spell:** feedback từng ký tự khi gõ, diff đáp án, chấp nhận biến thể Anh–Anh/Anh–Mỹ (colour/color, centre/center, organise/organize…).
  - **Tần suất & độ khó:** asset wordfreq offline top 50.000 từ (Zipf), `book-stats` cho 2.093 sách (tokens/types/Flesch-Kincaid/Flesch Reading Ease/coverage), gợi ý sách **i+1 95–98%**, xếp từ theo Zipf, lọc **Vừa sức** trong Thư viện, thẻ độ khó trong chi tiết sách, mục Giấy phép dữ liệu.
  - **Anki:** **Xuất Anki** trong Sổ từ — MiningDialog xem/sửa nghĩa, câu ngữ cảnh, tags; tải TSV 6 cột (`#separator:Tab`, cột Tags ở cột 6) hoặc sao chép; chống trùng bằng dấu `mined` lưu máy.
- **Luyện nghe theo phiên & điều hướng đọc:** thanh tiến độ ở đầu trình đọc kéo được để nhảy tới đoạn muốn đọc; nút **Mục lục** liệt kê tiêu đề mục/chương (sách không có tiêu đề mục thì liệt kê từng trang). **Luyện câu** (MP3 & TTS) dùng mốc `audioStart`/`audioEnd` thật: **Lặp câu** ×N/∞, **Shadowing** nhiều vòng (nghe mẫu → đếm ngược để nhại → nghe lại, hoặc chờ bấm “Tiếp ngay”), HUD hiển thị câu/vòng/trạng thái và tạm dừng giữ nguyên thời gian; cấu hình được lưu trên máy. Có tùy chọn **Ghi âm khi nhại** (MediaRecorder): thu giọng trong khoảng nhại, nghe lại bản ghi ngay cạnh câu mẫu, xoá bản ghi; không lưu DB, không chặn phiên nếu thiếu quyền micro. Phiên đang chạy tự giữ màn hình sáng để không đứt đếm ngược.
- **5 tính năng học tập chủ động (v0.34.0):**
  - **Luyện nghe chủ động & Shadowing:** trình đọc có thêm nút lặp từng câu, chế độ Shadowing tự dừng sau mỗi câu để nhại lại và chế độ ẩn chữ để luyện nghe trước khi xem chữ.
  - **Luyện nói bằng Micro (Web + Android):** tích hợp nhận diện giọng nói (`SpeechRecognizerPlugin` trên Android + Web Speech API) vào `SpeakCard` (chấm khớp từng từ xanh/đỏ) và ô nhập của Gia sư AI / Chủ đề EWA.
  - **Hợp nhất SRS & Cloze Deletion:** phiên luyện từ vựng ưu tiên từ đến hạn SRS, tự động cập nhật lịch `reviewWord` theo lô sau phiên, bổ sung dạng điền từ vào câu ngữ cảnh gốc và nút lưu từ 1 chạm ngay trên thẻ từ mới của khóa học.
  - **Giải thích câu & cụm từ AI:** phân tích cấu trúc ngữ pháp ngắn gọn và trích xuất cụm động từ/thành ngữ trong câu kèm lưu cả cụm vào sổ từ (có cache cục bộ).
  - **Nhắc học hệ thống Android:** `StudyReminderPlugin` + `StudyReminderReceiver` gửi thông báo đúng giờ qua `AlarmManager`, tự dời sang ngày hôm sau khi hôm nay đã học và tự khôi phục lịch sau khi khởi động lại máy.
- **Sửa 38 lỗi toàn hệ thống, dịch AI theo đợt và đồng bộ 2 chiều (v0.32.0):** chia nhỏ chương dài
  thành nhiều đợt dịch AI (cấu hình 20–120 câu trong Cài đặt, lưu dần từng đợt), đồng bộ tài khoản
  2 chiều Web/App đầy đủ (sổ từ, tiến độ đọc mọi sách, khóa học, XP/coin/streak, yêu thích, kho đồ,
  truyện cá nhân) và xóa sạch dữ liệu cục bộ khi đăng xuất; sửa 2.677 bài tập ghép chữ/câu, từ điển,
  TTS/MP3, 12 mini-game, hạn mức AI tách theo tính năng và trình cập nhật APK Android.
- **Giao diện bám sát EWA (v0.31.0):** thanh chỉ số trên cùng (cờ, XP, chuỗi, coin), sidebar icon màu,
  kho game thẻ lớn có ảnh nhân vật và tiến độ, gia sư AI header tím + nút "Bắt đầu buổi học", danh sách
  trò chuyện dạng dòng có chấm đỏ, thư viện có hàng nút nhanh + banner tím, nút "Tiếp tục" nổi giữa đáy.
- **Chủ đề gia sư EWA + đồng bộ tiến độ khóa học (v0.30.0):** màn Gia sư AI có thêm **34 chủ đề thật
  của EWA** (mỗi chủ đề 2–3 nhiệm vụ, người học viết câu trả lời tiếng Anh, chấm bằng Gemini hoặc
  offline). Tiến độ khóa học được **đồng bộ lên Supabase** qua bảng `user_state` (migration
  `202612060001_user_state.sql`, RLS theo user): khi đăng nhập gộp điểm cao nhất từng bài, học xong bài
  thì đẩy lên; chưa cấu hình Supabase vẫn lưu máy như trước.
- **Hồ sơ cá nhân + nhắc học + học từ điển (v0.29.0):** Cài đặt có **tên hiển thị và ảnh đại diện emoji**
  (hiện ở sidebar/hồ sơ), **nhắc học trong app** (chọn giờ, hết giờ mà chưa học thì hiện banner một
  lần/ngày) và màn **Học từ điển** với 4 bộ từ A1–B2 (818 từ gom từ kho từ vựng khóa học EWA) — thêm
  cả bộ vào sổ từ hoặc luyện ngay.
- **Ôn lỗi, làm mới, Wordcraft, đổi trình độ (v0.28.0):** mỗi bài lưu **câu làm sai** để mở phiên
  "Ôn câu sai (N)" riêng; nút "Làm mới bài đã học" mở lại bài cũ; thêm game **Wordcraft** (ghép mảnh
  âm tiết); Cài đặt cho **đổi trình độ** ngay trong app; hộp thoại **đánh giá 5 sao** sau 30 phút học.
- **Luyện từ vựng + bộ từ + thách đấu (v0.27.0):** Sổ từ có thêm **"Luyện từ"** (phiên 10 câu trộn
  chọn nghĩa / chọn từ / nghe / gõ lại, chấm theo lần đầu) và **"Thêm bộ từ"** (102 bộ từ EWA theo
  chủ đề Memento, thêm cả bộ vào sổ, bỏ qua từ đã có). Tab Hãy chơi có **Thách đấu hằng ngày** (10 câu,
  đạt 70% nhận 50 XP + coin, thưởng một lần/ngày, lưu điểm cao nhất theo ngày).
- **Bố cục và điều hướng theo EWA (v0.26.0):** 5 mục đúng như app gốc — **Hãy học** (lộ trình),
  **Hãy đọc** (thư viện), **Hãy chơi** (kho game), **Gia sư AI**, **Hồ sơ của tôi**. Màn hình lớn có
  **sidebar trái** (logo, 5 mục, khối người dùng với chuỗi ngày/coin/XP); điện thoại có **thanh đầu
  trang** (logo + chuỗi ngày + coin) và thanh tab đáy. Bấm lại tab đang mở thì quay về màn gốc của tab.
- **Kho game đủ bộ EWA (v0.26.0):** Memento 102 màn, Word Race, Đấu từ vựng, Rắn từ, **Spin It** (quay
  vòng chọn kiểu câu: nghĩa/từ/nghe), **Word Corn** (9 bắp ngô từ vựng, 60 giây, combo), **Pairfect**
  (ghép 6 cặp trong 60 giây) và Hội thoại nhân vật.
- **Hồ sơ kiểu EWA (v0.26.0):** thẻ cấp bậc + XP + chuỗi/coin/từ, và các mục con **Thống kê** (12 chỉ
  số), **Thành tích** (14 mốc suy ra từ dữ liệu thật), **Xếp hạng** (thang cấp bậc theo XP), **Sổ từ**,
  **Từ điển** (tra 17.652 từ EWA, nghe phát âm, lưu thẳng vào sổ), **Cửa hàng coin**, **Cài đặt**.
- **Thư viện có "Đọc tiếp":** dải sách đang đọc dở nằm ngay đầu thư viện (trước đây ở trang chủ đã gộp
  vào tab Hãy đọc đúng như EWA).
- **Đọc liền mạch như EWA, không chia chương:** toàn bộ sách là một dòng đọc; tên sách/tên chương hiển thị cỡ lớn ngay trong dòng và không được đọc thành tiếng. Audio là một file MP3 cho cả sách nên phải đồng bộ theo toàn bộ nội dung — trước đây chia chương làm audio lệch hẳn nội dung khi sang chương khác.
- **Giao diện theo phong cách EWA:** trang chủ có chuỗi ngày đọc + thẻ "Đọc tiếp" + kệ sách cuộn ngang với ảnh bìa thật; thư viện dạng lưới bìa sách 2:3, tab Tất cả/Sách/Bài viết; thanh tab 5 mục (Trang chủ · Thư viện · Luyện tập · Sổ từ · Cài đặt); màu nhấn xanh dương + tím.
- **Một nguồn thư viện duy nhất — EWA:** **2.093 bản** / 794 nhóm (mỗi tựa có nhiều bản cấp độ A1–B2), đã có bản dịch từng câu + từ điển theo từ. Kho truyện Gutenberg và sách mẫu trước đây đã bị xóa. Nội dung lưu thành từng file JSON nén gzip trong `public/catalog/appewa/books/`, tải lazy khi mở sách nên không làm nặng bundle khởi động. Nhóm sách theo `bookSetId` của EWA nên các bản cấp độ luôn nằm chung một thẻ; kệ sách, yêu thích và tiến độ tính theo cả bộ nên đọc bản cấp độ nào cũng không bị mất.
- **Tra từ ưu tiên offline:** sách EWA mang sẵn nghĩa/IPA/từ loại theo đúng vị trí ký tự trong câu, nên chạm từ là có kết quả ngay. Kèm theo là **từ điển EWA đầy đủ** (nghĩa theo từ loại, định nghĩa, ví dụ kèm bản dịch, file phát âm chuẩn, ảnh minh hoạ) chia theo chữ cái và tải lười; AI chỉ được gọi khi cả hai nguồn đều không có từ đó.
- **Kệ sách & đọc tiếp:** 34 kệ chủ đề lấy từ `bookshelves` của EWA; dải "Đang đọc" gom các sách đọc dở 1–99% và mở đúng bản cấp độ đang đọc dở.
- **Lộ trình dạng đường zíc zắc như EWA (v0.25.0):** mỗi bài là một bong bóng nhân vật EWA trên
  đường nối chấm tím; bài đã học có vòng vàng + dấu xanh + 1–3 sao theo điểm (≥60% một sao, ≥80% hai,
  ≥95% ba), bài đang học có nhãn "HỌC TIẾP" và tự cuộn vào giữa màn hình, bài chưa mở bị làm xám và
  khoá. Banner trên cùng hiện tên chủ đề, tên chặng, thanh tiến độ "x trong số N" và hai nút: đổi
  kiểu xem (đường đi ↔ danh sách) và mở Hội thoại nhân vật; bên dưới là dải chủ đề + dải chặng có %
  hoàn thành.
- **Lộ trình khóa học lấy nguyên từ EWA, không tự biên soạn (v0.23.0):** crawl `courses/v1/roadmap`
  + `courses/v2/lessons/{id}` thành **19 section · 1.608 bài · 27.459 exercise**; app chia 4 tab cấp độ
  (A1–B2) → section → chặng (unit) → bài. Chặng đầu mở sẵn, chặng sau mở khi xong chặng trước; qua 60%
  một bài nhận 10–15 XP + 2–3 coin, xong cả section thưởng thêm 50 XP + 20 coin (một lần). Danh mục
  `learning/index.json.gz` (~71 KB nén) tải một lần, mỗi bài là một file
  `learning/lessons/<id>.json.gz` (~4 KB nén) tải khi mở nên mở app không bị nặng. Bài học dùng lại
  đúng media của EWA (video webm + poster, MP3 từng câu) nên không phải thu âm lại.
- **Trình chơi bài học theo 10 dạng exercise của EWA:** thẻ giảng giải, thẻ từ vựng, bài đọc ngắn,
  trắc nghiệm, ghép câu, ghép chữ/âm tiết, luyện nói (chấm khớp từng từ qua `SpeechRecognizerPlugin`
  Android / Web Speech API), hội thoại nhiều lượt (video riêng từng lượt như `testChat`), `judge` (Đúng/Sai) và `write` (viết/nói tự chấm). Điểm chỉ tính câu trả lời đúng ngay lần đầu; thẻ giảng giải không tính điểm.
- **Game lấy nội dung thật của EWA (v0.24.0):** **Memento** dùng 102 màn chơi EWA (3 mức Dễ/Vừa/Khó,
  875 thẻ có nghĩa tiếng Việt, phát âm và ảnh minh hoạ của EWA) và nhớ kỷ lục
  số lượt từng màn; **Hội thoại nhân vật** phát lại 105 câu chuyện EWA (Superman, Yoda, Harry Potter…)
  với 653 lượt hỏi–đáp có audio câu hỏi, gợi ý tiếng Việt và đáp án đúng/sai.
- **Gia sư AI dùng chủ đề thật:** 34 chủ đề hội thoại AI của EWA (du lịch, kinh doanh, đời sống…) được
  crawl về làm metadata; nội dung từng lượt do AI sinh khi chạy nên app vẫn dùng kịch bản + chấm điểm
  sẵn có.
- **Cửa hàng coin (v0.21.0):** đổi coin kiếm được thành lượt gợi ý trắc nghiệm, nhân đôi XP 30 phút và khiên bảo vệ chuỗi; không bán bằng tiền thật.
- **Game & gia sư (v0.21.0):** thêm **Đấu từ vựng** (8 câu với bot), **Rắn từ** (ghép chữ 60 giây), cùng Word Race/Memento cũ; gia sư AI có 6 kịch bản, sắp theo trình độ, nghe câu mẫu và câu trả lời bằng TTS.
- Trang chi tiết sách theo bố cục EWA: bìa + trình độ, mô tả, số từ mới, thời gian đọc, hai nút **Đọc** / **Nghe** (Nghe phát luôn từ câu đang đọc dở).
- **Dịch theo từng câu:** mỗi câu có nút dịch riêng, bấm mới hiện bản dịch của đúng câu đó dưới dạng bong bóng xanh — không bung cả bài như trước.
- Khi nghe, câu đang đọc được tô sáng và tự cuộn vào giữa màn hình, nên luôn biết đang nghe tới đâu.
- **Chọn giọng đọc thật của máy:** liệt kê toàn bộ giọng hệ thống, xếp giọng neural/natural lên trước, chọn được ngay trong trình đọc và ghi nhớ theo thiết bị.
- **Tự thông báo cập nhật:** app so sánh version đang chạy (Android: `build.gradle`, web: version lúc build) với bản mới nhất trên GitHub Releases; có bản mới thì hiện banner kèm nút tải APK. Phân tích kiến trúc EWA để tham khảo ở [`docs/appewa-analysis.md`](docs/appewa-analysis.md).
- **Sách mới tự về app:** Windows Task Scheduler chạy `catalog:sync` hằng ngày; crawl chỉ phần mới, tải audio/bìa mới vào archive ngoài git, verify rồi push catalog lên Pages. APK ưu tiên catalog trên Pages khi có mạng nên **không cần cài lại APK** để thấy sách mới; offline tự rơi về catalog đóng gói sẵn.
- **Guest Mode mặc định:** App chạy ngay không cần cấu hình backend (lưu sách cá nhân, từ vựng và tiến độ ở `localStorage`). Khi cấu hình `.env` cho Supabase và đăng nhập, dữ liệu được đồng bộ **hai chiều**: gộp sổ từ/tiến độ, tải sách cá nhân từ cloud và đẩy sách Guest chưa sync lên.
- **Gamification không cần server:** XP/coin/streak/lộ trình/cửa hàng lưu cục bộ; dữ liệu hỏng đều được kiểm tra và rơi về mặc định thay vì crash.
- **Giọng đọc: file MP3 có sẵn trước, TTS sau:** app stream thẳng MP3 từ CDN của EWA (`audioUrl` nằm ngay trong `index.json`, không lưu bản sao trong app), có tốc độ, tua ±15 giây. Mỗi câu nội dung có **mốc audioStart thật** từ `playmap` nên tô sáng và nút nghe lại câu khớp chính xác với file đọc (không còn ước lượng theo độ dài chữ). Sách không có bản thu (hoặc mạng lỗi) tự quay về Web Speech API trên web và TTS của Android; lỗi audio hiện nút **Thử lại** thay vì kẹt.
- **AI có kiểm soát:** Edge Functions xác thực user thật, giới hạn hạn mức gọi AI/ngày (bảng `ai_usage` + RPC `consume_ai_quota`); lỗi/quota không chặn người dùng vì luôn có cache và từ điển offline dự phòng.
- **Sẵn sàng mở rộng v2:** Bảng `saved_words` đã thiết kế sẵn các trường lặp lại ngắt quãng (`next_review_at`, `interval_days`, `ease_factor`) để gắn thêm Flashcard SRS mà không phải sửa schema.

Xem chi tiết trong thư mục [`docs/`](./docs/architecture.md).
