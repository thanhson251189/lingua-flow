# Pipeline dữ liệu EWA (scripts)

Chuỗi Node/Python chạy trên máy (không phải runtime của app): crawl học liệu từ EWA bằng phiên đăng nhập sẵn có, xuất thành catalog nén trong `public/catalog/appewa/`, kiểm chứng trước khi phát hành, và đồng bộ tăng dần hằng ngày để web/APK có sách mới không cần phát hành lại.

## File chính

- [appewa-sync.mjs:1-11](../../../scripts/appewa-sync.mjs#L1-L11) — mô tả luồng tăng dần và cách đọc token EWA: biến môi trường `APPEMA_TOKEN` → `%TEMP%\appewa\token.txt` → `data/appewa-full/token.txt`.
- [appewa-sync.mjs:17-30](../../../scripts/appewa-sync.mjs#L17-L30) — thư mục dữ liệu tạm (`data/appewa-full/`), catalog công khai đích đến và các hằng số khóa/report.
- [appewa-sync.mjs:59-74](../../../scripts/appewa-sync.mjs#L59-L74) — `acquireLock()`: chặn hai lượt sync chạy chồng nhau bằng file khóa kèm pid.
- [package.json:18-30](../../../package.json#L18-L30) — toàn bộ lệnh `catalog:*`: crawl, export, learning, extras, frequency, stats, backup-audio, sync và pipeline đầy đủ theo đúng thứ tự.
- [appewa-export-full.mjs:10-12](../../../scripts/appewa-export-full.mjs#L10-L12) — import `node:fs/promises`, `node:path`, `node:zlib` và helper gzip; nén từng file sách bằng `zlib.gzipSync(raw, { level: 9 })` trực tiếp ([appewa-export-full.mjs:444-450](../../../scripts/appewa-export-full.mjs#L444-L450)).
- [_appewa-common.mjs:1-20](../../../scripts/_appewa-common.mjs#L1-L20) — hằng số API EWA, dựng header và đọc token dùng chung cho mọi script crawl.

## Ranh giới và luồng

- Ba giai đoạn tách bạch: crawl (EWA → `data/appewa-full/`, thư mục này nằm trong `.gitignore`) → export (`data/` → `public/catalog/appewa/`, phần này mới commit) → verify đối chiếu sách gốc và mốc audio trước khi coi là phát hành được.
- `catalog:sync` là bản rút gọn hằng ngày: chỉ lấy sách/từ chưa có, export, verify, tải media mới; cờ `--push` chạy `git add` và `git commit` giới hạn đúng đường dẫn `public/catalog/appewa` rồi `git push` ([appewa-sync.mjs:278-281](../../../scripts/appewa-sync.mjs#L278-L281)), nên không cuốn theo thay đổi chưa commit ở thư mục khác. Web trên GitHub Pages được deploy qua push lên `main` ([deploy-pages.yml:1-8](../../../.github/workflows/deploy-pages.yml#L1-L8)) và APK (ưu tiên bản web khi có mạng, [catalogSource.ts:21-28](../../../src/lib/catalogSource.ts#L21-L28)) thấy dữ liệu mới ngay sau khi web deploy xong.
- Audio/bìa/media chỉ lưu trên máy trong `data/appewa-full/media/` (resume theo tên file) — không commit, không nhét vào APK; app stream MP3 từ CDN của EWA.
- `verify-public.mjs` là bản kiểm tra chỉ đọc catalog đã commit, chạy được ở CI không cần dữ liệu crawl ([deploy-pages.yml:31-37](../../../.github/workflows/deploy-pages.yml#L31-L37)).

## Quy ước riêng

- Token hết hạn phải thoát mã 2 và ghi rõ vào log/report thay vì crawl rỗng rồi ghi đè catalog tốt — xem `TOKEN_HINT` và `SyncError` trong [appewa-sync.mjs:32-43](../../../scripts/appewa-sync.mjs#L32-L43) và lệnh throw tại [appewa-sync.mjs:297](../../../scripts/appewa-sync.mjs#L297).
- `appewa-export-full.mjs` chạy hoàn toàn offline từ `data/appewa-full` (đọc `books/*.json.gz` và `catalog-pages.json` cho ngày tạo, [appewa-export-full.mjs:411-426](../../../scripts/appewa-export-full.mjs#L411-L426)). Script này **xoá rồi tạo lại** cả thư mục từ điển đích (`fs.rm(OUT_DICT)`, [appewa-export-full.mjs:367-368](../../../scripts/appewa-export-full.mjs#L367-L368)) lẫn thư mục sách đích (`fs.rm(OUT_BOOKS)`, [appewa-export-full.mjs:415-416](../../../scripts/appewa-export-full.mjs#L415-L416)) trước khi ghi lần lượt từng file. Vì vậy nếu bước export lỗi giữa chừng, `public/.../books` hoặc `dictionary` trên ổ cứng có thể bị trống/thiếu file cục bộ dù dữ liệu crawl gốc vẫn đủ; cách khôi phục offline (không cần crawl lại) là chạy lại tuần tự `catalog:export` → `catalog:stats` → `catalog:verify` → `catalog:verify:public`.
- Chỉ `public/catalog/appewa/` được commit; hai thư mục `data/appewa-full/` và `data/appewa-audio/` là kho cục bộ (audio toàn bộ ~27 GB, có SHA-256 trong manifest riêng).
- Nội dung EWA thuộc bản quyền của EWA và bên cấp phép: pipeline phục vụ học tập cá nhân, không phát hành công khai khi chưa kiểm tra quyền dùng.

## Các script trong thư mục scripts/

- Crawl: `appewa-crawl-full.mjs` (sách + từ điển gom `wordId` từ sách, Memento, khóa học và 8 game; hỗ trợ `--refresh-catalog` để làm mới riêng `catalog-pages.json` không tải lại sách cũ), `appewa-crawl-learning.mjs` (lưu `raw-lessons/`, cào 1.608 bài thường + 66 `aiLesson`, tách `judge`/`write` vào `extraExercises`, gom `word-ids.json.gz`, theo dõi `grammar-cards` & `section-materials` và luôn làm mới `roadmap.json` trừ khi truyền `--cached-roadmap`, [appewa-crawl-learning.mjs:414-431](../../../scripts/appewa-crawl-learning.mjs#L414-L431)), `appewa-crawl-extras.mjs` (luôn làm mới Memento/Chats/Tutor, thêm pool 8 game `game-decks.json.gz` và `ai-daily.json`, [appewa-crawl-extras.mjs:189-345](../../../scripts/appewa-crawl-extras.mjs#L189-L345)) — đều đọc token qua `_appewa-common.mjs`.
- Export: `appewa-export-full.mjs` (xuất thêm `genres.json` và `compilations.json`), `appewa-export-learning.mjs` (xuất thêm `ai-lessons.json.gz`, `extra-exercises.json.gz`, `grammar-cards.json.gz`), `appewa-export-extras.mjs` (xuất thêm `game-decks.json.gz`, `ai-daily.json.gz`) biến dữ liệu thô thành `.json` / `.json.gz` trong `public/catalog/appewa/`.
- Verify: `verify-catalog.mjs` đối chiếu toàn bộ sách gốc và từ điển, kiểm tra mốc audio từng câu; `verify-public.mjs` chỉ đọc catalog đã commit nên chạy được ở CI (kiểm tra thêm `compilations.json`/`genres.json` ở [verify-public.mjs:170-184](../../../scripts/verify-public.mjs#L170-L184), `extras/game-decks.json.gz` ở [verify-public.mjs:328-330](../../../scripts/verify-public.mjs#L328-L330), `learning/ai-lessons.json.gz` ở [verify-public.mjs:355-358](../../../scripts/verify-public.mjs#L355-L358), và `book-stats.json.gz`/`frequency/en-top50k.json.gz` ở [verify-public.mjs:428-448](../../../scripts/verify-public.mjs#L428-L448)).
- Media cục bộ: `appewa-download-media.mjs` tải audio/bìa sách, media từ điển (kèm `words/example-audio`), toàn bộ media `learning` (`audios`/`images`/`thumbs`/`videos`) và `extras` (`memento`/`chats`/`tutor`/`ai-daily`/`games`/`compilations`) về `data/appewa-full/media/` với timeout 45s ([appewa-download-media.mjs:30](../../../scripts/appewa-download-media.mjs#L30)) và fallback bỏ `?size=` khi CDN resize lỗi ([appewa-download-media.mjs:160-170](../../../scripts/appewa-download-media.mjs#L160-L170)), tách lỗi `404/410` từ CDN sang `notFound` (vẫn log & ghi `sampleNotFound`, không làm fail exit code); `backup-appewa-audio.mjs` sao lưu riêng toàn bộ audio sách nói kèm manifest SHA-256.
- Dữ liệu phái sinh: `build-word-frequency.py` xuất tần suất top 50k từ, `build-book-stats.mjs` tính độ khó đọc cho từng sách.
- Đồng bộ hằng ngày: `appewa-sync.mjs` chạy theo 6 bước (crawl sách với `--force` cho `library` và `--refresh-catalog` cho `catalog` → crawl learning + extras → crawl từ điển từ cả 4 nguồn → export + `build-book-stats` → `verify-public` → tải media, [appewa-sync.mjs:301-351](../../../scripts/appewa-sync.mjs#L301-L351)) và được Windows Task Scheduler gọi qua `appewa-sync-scheduled.ps1`; đăng ký lịch bằng `register-sync-task.ps1`.
- Thứ tự chạy tay đúng một đường thẳng: `catalog:crawl` → `catalog:export` → `catalog:learning` → `catalog:extras` → `catalog:stats` → `catalog:verify` ([package.json:18-30](../../../package.json#L18-L30)).

## Đầu ra phục vụ runtime

- App chỉ đọc ba nhóm đầu ra: `books/` + `index.json` cho thư viện ([catalog.ts:153-160](../../../src/lib/catalog.ts#L153-L160)), gói từ điển theo chữ cái cho tra từ offline ([dictionary.ts:88-90](../../../src/lib/dictionary.ts#L88-L90)), và `learning/` cho khóa học ([courseCatalog.ts:209](../../../src/lib/courseCatalog.ts#L209)).
- Vì đầu ra là file tĩnh trên GitHub Pages/app bundle, sửa pipeline không cần sửa code app trừ khi đổi định dạng payload.
- [appewa-sync.mjs:23-31](../../../scripts/appewa-sync.mjs#L23-L31) — các hằng số đường dẫn dùng chung: thư mục dữ liệu, catalog công khai, file khóa và file báo cáo của lượt sync.
- Lịch chạy ngầm đăng ký bằng `register-sync-task.ps1` (08:00 hằng ngày), wrapper `appewa-sync-scheduled.ps1` là đầu vào mà Task Scheduler gọi.
