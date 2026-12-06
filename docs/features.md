# Danh Sách Tính Năng & Lộ Trình Phát Triển

## Bản MVP (v1 — Đang triển khai)
- [x] **Lộ trình dạng đường đi như EWA (v0.25.0):**
  - **Bong bóng nhân vật:** mỗi bài trong chặng là ảnh nhân vật EWA trên đường nối chấm tím zíc zắc (6 vị trí lặp), đã học thì vòng vàng + dấu xanh, đang học có nhãn "HỌC TIẾP" và tự cuộn vào giữa màn hình, chưa mở thì xám + ổ khoá.
  - **Sao theo điểm:** 1–3 sao dưới mỗi bong bóng (≥60% một sao, ≥80% hai, ≥95% ba), giữ điểm cao nhất.
  - **Banner chủ đề:** nền tím, hiện tên chủ đề + mô tả, tên chặng, thanh tiến độ "x trong số N" màu vàng; hai nút tròn đổi kiểu xem (đường đi ↔ danh sách) và mở Hội thoại nhân vật.
  - **Dải chủ đề / dải chặng:** chuyển nhanh giữa 4 chủ đề của cấp đang chọn và giữa các chặng (chặng chưa mở bị khoá), mỗi chip hiện % hoàn thành.
  - **Dữ liệu:** index khóa học bổ sung `unit.title`, ảnh nhân vật từng bài và ảnh nền chặng (tăng ~8 KB nén).
- [x] **Rà soát toàn bộ EWA + game/hội thoại thật (v0.24.0):**
  - **Rà soát có bằng chứng:** trích mọi path trong bundle EWA, đối chiếu 25 nhóm API client rồi bật CDP `Network` đi qua 16 màn hình để lấy request thật. Bảng đối chiếu "đã lấy / bỏ qua vì sao" nằm ở [`appewa-analysis.md`](appewa-analysis.md) mục 10.
  - **Memento thật:** 102 màn của EWA (`memento/v2/levels` + `/cards`), sau khi ghép nghĩa tiếng Việt từ từ điển còn **100 màn / 716 thẻ** chơi được; 3 mức Dễ/Vừa/Khó, lọc theo mức, nhớ kỷ lục số lượt từng màn, chạm thẻ từ để nghe phát âm. Màn mà từ hiếm chưa có nghĩa thì ghép **từ với ảnh minh hoạ** của EWA.
  - **Hội thoại nhân vật:** 105 câu chuyện trong bundle `push:chats:en:vi` → **653 lượt hỏi–đáp**, mỗi lượt có audio câu hỏi, gợi ý tiếng Việt, 4 lựa chọn; lọc theo độ khó, chấm số lượt đúng và thưởng XP.
  - **Chủ đề gia sư AI:** crawl `tutor/v1` + từng `dialogues/{id}` được 9 khoá / **34 chủ đề** kèm mô tả, ảnh, độ khó và nhiệm vụ thảo luận (nội dung hội thoại do AI sinh khi chạy nên chỉ lưu metadata).
  - **Catalog tĩnh:** `extras/memento.json.gz`, `extras/chats.json.gz`, `extras/tutor.json.gz` (~575 KB nén), tải lười và cache như sách; `catalog:verify:public` kiểm tra luôn các file này.
- [x] **Khóa học EWA thật + trình chơi bài học (v0.23.0):**
  - **Crawl nguyên bộ khóa học:** `GET /courses/v1/roadmap` (19 section → unit → bài) và `GET /courses/v2/lessons/{id}?nativeLanguage=vi` cho từng bài; chuẩn hoá về 8 dạng exercise rồi nén thành catalog tĩnh. Kết quả: **19 section · 1.608 bài · 27.432 exercise** (66 bài `aiLesson` của EWA không có exercise tĩnh nên bị loại).
  - **Màn Lộ trình:** 4 tab cấp độ A1–B2, mỗi section hiện ảnh minh hoạ, số chặng, thanh tiến độ và phần trăm; mở section ra thấy từng chặng và từng bài kèm trạng thái (đã xong % điểm, đang mở, còn khoá). Thẻ "Học tiếp" nhảy thẳng vào bài chưa xong kế tiếp.
  - **Mở theo chặng như EWA:** chặng đầu của mỗi section mở sẵn, chặng sau mở khi học xong toàn bộ bài của chặng trước; trong một chặng đã mở thì học tự do.
  - **Trình chơi bài học 8 dạng:** thẻ giảng giải (video + câu + nghĩa + mô tả), thẻ từ vựng (IPA, nghĩa, ví dụ, audio), bài đọc ngắn, trắc nghiệm (2 chiều Việt↔Anh), ghép câu theo mảnh, ghép chữ/âm tiết, luyện nói (nghe mẫu rồi tự nói), hội thoại nhiều lượt (mỗi lượt có video riêng với `testChat`).
  - **Chấm điểm & thưởng:** chỉ tính câu đúng ngay lần đầu (thẻ giảng giải không tính), qua 60% là hoàn thành; 90% trở lên được thêm XP. Điểm cao nhất của mỗi bài được giữ lại, xong cả section thưởng thêm 50 XP + 20 coin đúng một lần.
  - **Dữ liệu & tải lười:** `learning/index.json.gz` (~64 KB nén) + `learning/lessons/<id>.json.gz` (~4 KB/bài), tải theo nhu cầu; media (video/poster/MP3) stream thẳng từ CDN EWA như sách.
  - **Không cần server:** tiến độ khóa học lưu `localStorage` (`linguaflow.course.v1`), dữ liệu hỏng tự rơi về mặc định thay vì crash.
- [x] **Sách mới tự động về app (v0.22.0):**
  - **Đồng bộ tăng dần:** `npm run catalog:sync` chỉ crawl sách/từ chưa có trong `data/appewa-full/`, xuất lại catalog, verify rồi mới tải audio/bìa/từ điển mới; `catalog:sync:push` tự commit + push `public/catalog/appewa` để GitHub Pages deploy.
  - **Lịch chạy ngầm:** `scripts/register-sync-task.ps1` tạo Windows Task Scheduler chạy 21:00 hằng ngày (bỏ lỡ thì chạy bù khi bật máy), log ở `data/appewa-full/logs/`, báo cáo ở `data/appewa-full/sync-report.json`, token cố định ở `data/appewa-full/token.txt`.
  - **APK thấy sách mới không cần cài lại:** khi có mạng, APK tải index/nội dung sách/từ điển/bộ từ từ GitHub Pages; mất mạng tự rơi về catalog đóng gói sẵn trong APK.
  - **Audio:** app vẫn stream MP3 từ CDN EWA nên sách mới nghe được ngay; file audio/bìa/từ điển mới được lưu trữ ngoài git trong `data/appewa-full/media/` (resume theo tên file, chỉ tải phần thiếu).
- [x] **Clone 1:1 design tokens EWA (v0.10.0):**
  - Phân tích lại bundle EWA bằng craft-anything: trích **design tokens** thật (typography SF Pro Rounded, cỡ chữ 11–34, radii 4–360, spacing 4–80, container 680) và **bảng màu light**: nền #FFFFFF, nền phụ #EFF3F6, chữ #000000/#75808F/#98A3B1, xanh brand #009FF5, tím #A45CFF, cam #F57200, đỏ #FF4C22.
  - Áp dụng token vào web + app: src/lib/designTokens.ts, Tailwind @theme (brand, accent, ink…), font UI dùng SF Pro Rounded/system-ui, không nhúng webfont.
  - Reader theo đúng EWA: cỡ chữ **12→26** (mặc định 20), tốc độ đọc **0.5x→1.5x** (mặc định 1x), nền trắng chữ đen mặc định, từ gạch chân màu muted, câu đang đọc highlight #D9F1FE, thanh tiến độ pill; header có nút phát + pill tốc độ cam như EWA.
  - Bottom sheet tra từ: nút chính **"Học từ này"** full-width màu xanh brand giống nút "Learn" của EWA.
- [x] **Cập nhật trong app & tinh chỉnh giao diện (v0.9.0):**
  - **Tải APK ngay trong app:** plugin native Android (`ApkUpdater`) dùng DownloadManager, bắn tiến trình % về giao diện, tự mở trình cài đặt khi tải xong; nếu chưa bật quyền cài thì mở thẳng trang cài đặt và có nút "Cài đặt lại".
  - **Tự xóa file cài:** plugin dọn file APK khi app khởi động lại (sau khi cài xong) và khi bắt đầu lượt tải mới.
  - **Bìa sách thẳng hàng trên Android:** giữ tỉ lệ 2:3 bằng padding-bottom thay CSS `aspect-ratio` (không bị lệch trên WebView cũ), tiêu đề cố định 2 dòng.
  - **Trình đọc kiểu EWA:** nút phát câu chuyển sang bên trái, mọi từ được gạch chân để chạm tra nghĩa, thanh tiến độ đọc mảnh dưới header, nút dịch nhanh bên phải mỗi câu.
- [x] **Gia sư AI (v0.8.0):**
  - **Hội thoại theo tình huống:** 4 kịch bản (quán cà phê, sở thích, khách sạn, phỏng vấn), mỗi kịch bản 4 lượt hỏi–đáp bằng tiếng Anh, có gợi ý tiếng Việt và nút xem câu mẫu.
  - **Nhận xét tức thì:** có Gemini key thì AI chấm điểm 0–10 và gợi ý câu tự nhiên hơn; không có key vẫn hoạt động offline (đánh giá độ dài câu + câu mẫu).
  - Hoàn thành tình huống nhận **+20 XP**, cộng vào chuỗi ngày và mục tiêu ngày.
- [x] **Mini-game & chi tiết từ (v0.7.0):**
  - **Word Race:** 60 giây chọn nghĩa đúng, combo nhân điểm, tổng kết và nhận XP.
  - **Memento:** lật thẻ ghép cặp từ–nghĩa (4 cặp/bàn), tính số lượt, chơi lại được.
  - **Đấu từ vựng (v0.21.0):** 8 câu đối đầu bot (bot đúng ~50%), thanh điểm trực tiếp, thắng nhận nhiều XP/coin hơn.
  - **Rắn từ (v0.21.0):** 60 giây nhìn nghĩa và ghép chữ cái thành từ đúng; sai chữ trừ 3 giây.
  - **Lộ trình khóa học (v0.21.0, thay bằng khóa học thật ở v0.23.0):** bản đầu tự biên soạn 4 cấp × 4 chủ đề × 3 buổi; từ v0.23.0 dùng nguyên lộ trình EWA (19 section · 1.608 bài).
  - **Cửa hàng coin (v0.21.0):** mua lượt gợi ý trắc nghiệm, nhân đôi XP 30 phút, khiên bảo vệ chuỗi; coin kiếm từ học/đọc/game.
  - **Gia sư AI (v0.21.0):** 6 kịch bản hội thoại, sắp theo trình độ, nghe câu mẫu/câu trả lời bằng TTS, điểm trung bình cuối buổi.
  - **Chi tiết từ:** chạm một từ trong Sổ từ mở bottom sheet hiển thị IPA, từ loại, nghĩa, câu ngữ cảnh, khoảng ôn/độ dễ/ngày ôn lại (dữ liệu SRS), đánh dấu đã thuộc hoặc xóa.
  - **Lộ trình hôm nay** trên Trang chủ: 4 mục gợi ý (ôn thẻ SRS, trắc nghiệm 10 câu, đọc sách theo trình độ onboarding, khóa học EWA theo cấp).
- [x] **Học tập kiểu EWA (v0.6.0):**
  - **Onboarding** 2 bước: chọn trình độ A1–C1 và mục tiêu phút/ngày (5/10/15/20), lưu cục bộ, hiện một lần.
  - **Gamification:** XP, coin, chuỗi ngày (streak), cấp độ (100 XP/cấp), thanh mục tiêu ngày; đọc 1 phút = +10 XP +1 coin (ghi nhận khi đóng trình đọc).
  - **Tab Luyện tập:** ôn thẻ từ theo lịch **lặp lại ngắt quãng (SM-2 rút gọn)** — nhớ thì giãn ngày ôn, quên thì ôn lại sớm; **trắc nghiệm 10 câu** chọn nghĩa từ bộ **3000 từ vựng phổ biến** trích từ thư viện EWA (`words.json`, 124 KB).
  - **Yêu thích sách:** nút tim trên bìa, tab **Yêu thích** trong thư viện, kệ "Yêu thích" trên trang chủ.
  - Thanh điều hướng 5 tab: Trang chủ · Thư viện · Luyện tập · Sổ từ · Cài đặt.
- [x] **Giao diện kiểu EWA (v0.5.0):**
  - **Trang chủ** mới: lời chào, thẻ thống kê (chuỗi ngày đọc, sách đang đọc, từ đã lưu), thẻ "Đọc tiếp" nổi bật, các kệ sách cuộn ngang (Mới thêm + kệ chủ đề) với **ảnh bìa sách thật** lấy từ EWA.
  - **Thư viện** dạng lưới bìa sách 2:3 (3 cột mobile / 4 cột desktop) thay cho thẻ gradient, tab **Tất cả / Sách / Bài viết**, lọc trình độ, phân trang "Xem thêm".
  - **Thanh điều hướng** 4 tab: Trang chủ · Thư viện · Sổ từ · Cài đặt; màu nhấn chuyển từ cam sang xanh dương (#3b82f6) và tím cho điểm nhấn, giống tông màu EWA.
- [x] **Thư viện truyện/bài song ngữ (A1–C1):**
  - Kho truyện Gutenberg và 4 truyện mẫu trước đây đã bị xóa; hiện chỉ còn thư viện EWA (xem mục dưới).
  - **Thư viện EWA (v0.3.0, mở rộng v0.19–0.20):** 744 tựa / **1.901 bản** song ngữ Anh–Việt (đủ mọi cấp độ A1–B2+ của từng bộ), đã có sẵn bản dịch từng câu của EWA, kèm từ điển theo từ (nghĩa, từ loại, IPA, vị trí ký tự) để tra nghĩa tức thì không cần AI. Mỗi sách là một file JSON nén gzip tải lazy theo nhu cầu; nhóm theo `bookSetId` của EWA.
  - Tìm kiếm theo tên truyện/tác giả, lọc trình độ kèm số lượng, phân trang 24 truyện/trang.
  - **Kệ sách chủ đề (v0.4.0):** 35 kệ từ `bookshelves` của EWA (EWA Reading Club 158 sách, Books Everyone Knows 88, Short Stories 64, Mystery & Horrors 45…), lọc kết hợp với trình độ và tìm kiếm.
  - **"Đang đọc" (v0.4.0):** dải gợi ý các sách đọc dở 1–99% ở đầu thư viện, bấm là mở tiếp đúng vị trí đang đọc.
  - Dịch song ngữ tự động phần còn thiếu (với sách EWA là cả sách vì không chia chương) bằng Gemini AI và lưu vĩnh viễn vào bảng `story_translations` trên Supabase.
  - Sinh truyện song ngữ theo chủ đề + trình độ bằng Gemini AI.
  - Dán đoạn văn bản tiếng Anh bất kỳ để tách câu (kèm AI dịch song ngữ từng câu hoặc tách câu thủ công nếu không dùng AI).
- [x] **Trình đọc song ngữ kiểu EWA:** đọc liền mạch (không chia chương), tiêu đề sách/chương hiển thị cỡ lớn trong dòng; audio MP3 đồng bộ **chính xác từng câu** bằng mốc thời gian `playmap` của EWA; khung tra từ có thêm nghĩa/định nghĩa/ví dụ dịch sẵn/phát âm chuẩn/ảnh từ **từ điển EWA**; TTS tự lật trang và tiến độ đọc được gộp lại (không ghi đĩa/gọi cloud mỗi câu).
  - Tách từ tương tác (giữ nguyên dấu câu, từ nối/viết tắt như `don't`, `well-known`).
  - Bật/tắt chế độ hiển thị bản dịch tiếng Việt dưới mỗi câu.
  - Chạm từ mở Bottom Sheet: phiên âm IPA, loại từ, nghĩa tiếng Việt theo ngữ cảnh, phát âm từ đó, lưu vào sổ từ.
  - Với sách EWA: nghĩa từ hiện ngay từ từ điển đóng gói sẵn (offline, 0 giây); chỉ gọi AI khi từ không có trong dữ liệu sách.
  - Highlight những từ đã lưu ngay trong văn bản.
  - Thanh nghe đọc TTS: đọc từng câu hoặc đọc liên tục (bỏ qua tiêu đề sách/chương như EWA — audio MP3 gốc cũng không đọc phần này), highlight câu đang phát, điều chỉnh tốc độ (`0.5x`–`1.5x`).
  - Tùy biến giao diện đọc: cỡ chữ + 3 nền bảo vệ mắt (**Sáng / Sepia / Tối**).
- [x] **Sổ từ vựng:**
  - Lưu từ, nghĩa, phiên âm, câu ngữ cảnh gốc.
  - Tìm kiếm, lọc theo trạng thái (Đang học / Đã thuộc), đánh dấu mức độ nhớ, nghe lại phát âm.
- [x] **Cài đặt & Đồng bộ:**
  - Chế độ dùng cục bộ (Guest) + đăng nhập Email qua Supabase.
  - Đồng bộ **hai chiều** khi đăng nhập: gộp sổ từ/tiến độ đọc giữa local và cloud (bản mới hơn thắng), tải sách cá nhân từ cloud và tự đẩy sách Guest chưa sync lên; xóa sách/từ cũng xóa trên cloud.
  - Cấu hình Gemini API key cá nhân (lưu cục bộ trên trình duyệt/thiết bị) & tốc độ giọng đọc mặc định.
  - Edge Functions yêu cầu user đã đăng nhập và giới hạn hạn mức AI theo ngày; khi AI lỗi/hết hạn mức, app tự rơi về cache và từ điển offline.
  - **Thông báo cập nhật (v0.4.0):** app tự kiểm tra bản mới trên GitHub Releases khi khởi động; banner hiện khi có bản cao hơn (bỏ qua được, nhớ theo version), nút **Tải APK mới** mở link tải trên Android/Web. Tab Cài đặt có thêm mục xem phiên bản hiện tại và kiểm tra cập nhật thủ công.
  - **Sửa lỗi 404 khi mở sách trên Android (v0.5.0):** AAPT tự giải nén file `.gz` và bỏ đuôi khi đóng gói APK, nên app tải song song hai đuôi `.json` (Android) / `.json.gz` (web); nhận biết nội dung nén hay thô bằng magic bytes.

---

## Lộ Trình Mở Rộng (Backlog)
### v2 — Ôn tập Flashcard lặp lại ngắt quãng (SRS)
- Thuật toán SM-2 / FSRS dựa trên các cột `next_review_at`, `interval_days`, `ease_factor` đã chuẩn bị sẵn trong DB.
- Mini-game ghép từ, điền từ vào câu ngữ cảnh gốc, nhắc lịch ôn tập hằng ngày (Local Notification trên Android).

### v3 — Học qua Video / YouTube phụ đề song ngữ
- Nhúng video YouTube kèm phụ đề song ngữ tự đồng bộ theo timestamp.
- Chạm từ trực tiếp trên phụ đề để tra nghĩa, lặp đoạn (A-B loop) để luyện nghe shadowing.

### v4 — Đa ngôn ngữ & Luyện nói
- Hỗ trợ thêm tiếng Nhật (Furigana), tiếng Trung (Pinyin), tiếng Hàn.
- Ghi âm & chấm phát âm theo từng câu bằng AI.
