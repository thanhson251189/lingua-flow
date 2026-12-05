# Audit codebase LinguaFlow — v0.17.0

Tài liệu này giải thích bằng ngôn ngữ thường (không cần biết lập trình) những gì đã soi
lại trong toàn bộ mã nguồn, sau khi sửa hiệu ứng chuyển trang. Thứ tự ưu tiên khi sửa:
**xóa trước — đơn giản hóa sau — chỉ tối ưu khi thật cần — không tự động hóa thêm**.

Ba nhóm kết quả: **(1) Xóa được**, **(2) Đơn giản hóa được**, **(3) Rủi ro/lỗi tiềm ẩn**.
Mỗi mục ghi: nó là gì · vì sao nên đổi · mức rủi ro khi đổi (thấp/trung bình/cao) · trạng thái.

---

## 0. Việc đầu tiên: hiệu ứng chuyển trang “không mượt như EWA”

**Đã sửa.** Có hai chỗ gây cảm giác giật:

1. **Lật trang trong trình đọc** trước đây chỉ đổi nội dung ngay lập tức (vuốt xong mới nhảy
   trang), không có chuyển động theo tay. EWA đo được là các trang nằm cạnh nhau và cuộn
   ngang (trang 2 bắt đầu ở toạ độ x = 1277 khi màn hình rộng 1034), nên ngón tay kéo nội
   dung đi và nhả ra thì trang tự bắt vào gần nhất.
   - Sửa: trình đọc dùng pager ngang native thiết kế đúng như vậy — mỗi trang rộng đúng
     một màn hình, kéo theo tay, tự bắt trang, lật được bằng nút trên máy tính, tự lật khi
     nghe audio, và chỉ dựng nội dung quanh trang đang xem để máy yếu vẫn mở nhanh.
   - Đã sửa luôn một lỗi ẩn phát hiện trong lúc làm: vùng nội dung chặn sự kiện cuộn ngang
     nên trên điện thoại thật sẽ **không vuốt được** — đây có thể chính là lý do cảm giác
     "không mượt".
2. **Chuyển màn hình** (Trang chủ → chi tiết sách → trình đọc → quay lại, đổi tab) trước đây
   đổi tức thì, không có chuyển động nào. Sửa: màn hình mới trượt vào từ bên phải khi mở sâu,
   trượt về bên phải khi quay lại, mờ dần khi đổi tab (dùng View Transitions của trình duyệt;
   máy không hỗ trợ hoặc người dùng bật "giảm chuyển động" thì đổi ngay như cũ).
   - Kiểm chứng trên Chrome thật: ảnh chụp giữa lúc chuyển cho thấy trang đang trượt, không
     nhảy; đo được hiệu ứng lật trang 234→390px mượt theo từng khung hình.

---

## 1. NHÓM 1 — Có thể xóa hẳn

| # | Nó là gì | Vì sao nên xóa | Rủi ro khi đổi | Trạng thái |
|---|---|---|---|---|
| 1.1 | 3 họ Google Font (Inter, Nunito, Newsreader) trong `index.html` | Không màn hình nào dùng; app dùng font hệ điều hành nên mỗi lần mở còn phải chờ tải font vô ích (nhất là offline trong APK) | Thấp | ✅ Đã xóa |
| 1.2 | Bảng màu/chữ "EWA_TYPOGRAPHY, EWA_TOKENS" trong `designTokens.ts` | Không ai dùng (56/70 dòng), còn ghi sai font hiện tại | Thấp | ✅ Đã xóa |
| 1.3 | Hàm tính "chuỗi ngày đọc" thứ hai (`computeReadingStreak`) | Chỉ test gọi; giao diện dùng số liệu khác → 2 nguồn sự thật | Thấp | ✅ Đã xóa |
| 1.4 | Các biến giao diện chết trong `index.css` (8 thang chữ, 4 màu) | Không class nào dùng; trùng giá trị với token khác | Thấp | ✅ Đã xóa |
| 1.5 | Script `translate-library.mjs` | Đọc file không còn tồn tại → chạy là lỗi ngay | Thấp | ✅ Đã xóa |
| 1.6 | Prop `showTitle` (BookCover) và `subtitle` (BookShelf) | Không nơi nào truyền vào | Thấp | ✅ Đã xóa |
| 1.7 | Trường dữ liệu `isSample`, `origin`, `chapterCount`, `textEnd` | Chỉ được ghi, không nơi nào đọc (dữ liệu thừa ~272KB trong danh mục) | Thấp | ✅ Đã xóa (dữ liệu cũ vẫn đọc được) |
| 1.8 | ~9 export chỉ dùng nội bộ (`DEFAULT_SETTINGS`, `APP_REPO`, `TutorReview`…) | Làm tưởng còn dùng ở nơi khác, khó dọn sau này | Thấp | ✅ Đã bỏ export |
| 1.9 | 5 hàm audio không ai gọi (`play`, `toggle`, `seekBy`, `seekToRatio`, `formatAudioTime`) | Code chết trong trình đọc | Thấp | ✅ Đã xóa |
| 1.10 | Cấu hình Android chết: plugin Firebase Google Services, proguard khi minify tắt, đường dẫn chia sẻ file quá rộng | Không dùng, làm bản APK phức tạp và mở quyền thừa | Thấp | ✅ Đã xóa |
| 1.11 | Nút/lọc cấp độ C1 trong Thư viện | Danh mục hiện **0 sách C1** → bấm vào luôn rỗng | Thấp | ✅ Đã xóa |
| 1.12 | Bản sao danh sách cấp độ (A1–C1) ở 5 file | Sửa một chỗ quên chỗ khác, nhãn B2/C1 từng bị trùng | Thấp | ✅ Gom về `CEFR_LEVELS` |

**Đã kiểm tra nhưng KHÔNG xóa:** `builtinDictionary.ts` vẫn được dùng làm từ điển dự phòng
khi offline (đã xác nhận khóa tra đúng, giữ lại là có lý); thư mục ảnh bìa/danh mục sách là
dữ liệu thật đang chạy.

---

## 2. NHÓM 2 — Đơn giản hóa (sau khi đã bỏ thứ thừa)

| # | Nó là gì | Vì sao nên đổi | Rủi ro khi đổi | Trạng thái |
|---|---|---|---|---|
| 2.1 | 8 chỗ tự ghép tham số đọc thành tiếng | Thêm một tham số phải sửa 8 nơi, dễ lệch | Thấp | ✅ Gom thành `speakWithSettings` |
| 2.2 | Thanh tốc độ đọc ở 3 nơi dùng 3 dải khác nhau (0.65–1.4 / 0.5–1.5 / mặc định 0.95) | Bấm nút đổi tốc bị nhảy về 0.5x; số liệu không khớp giữa các màn | Thấp | ✅ Dùng chung một dải |
| 2.3 | `App.tsx` 690 dòng, lặp khối báo lỗi 2 lần, đọc lại "onboarding" từ bộ nhớ máy mỗi lần vẽ | Khó bảo trì, đọc/ghi bộ nhớ thừa mỗi lần cập nhật giao diện | Thấp | ✅ Đã gộp khối lỗi + giữ onboarding trong state |
| 2.4 | Khung "bottom sheet" và khung phiên luyện tập bị copy 4–5 lần | Sửa hành vi (Esc, khoá cuộn, aria) phải sửa 5 nơi | Trung bình | ⏸ **Hoãn** (gộp UI 5 file, không có test UI — rủi ro làm hỏng thao tác đang chạy) |
| 2.5 | Tài liệu sai 8 chỗ (README nói 4 tab trong khi có 5, docs nói font Nunito, JDK 17…) | Người sau làm theo tài liệu sai sẽ build lỗi | Thấp | ✅ Đã sửa README + 3 tài liệu |
| 2.6 | Thêm lệnh npm cho quy trình cập nhật thư viện EWA | Trước đây phải gõ tay 3 script đúng thứ tự | Thấp | ✅ Đã thêm `catalog:crawl/export/words` |
| 2.7 | Version phải sửa tay 4 nơi (package.json, `versionCode`, `versionName`, tag) | Quên `versionCode` là Android **không cài đè được** dù banner vẫn mời cập nhật | Trung bình | ✅ APK giờ tự đọc version từ `package.json` |
| 2.8 | Bí mật/API key đặt sai chỗ hoặc thiếu hướng dẫn | Dễ lộ key khi deploy công khai | Thấp | ✅ `.env.example` ghi rõ Pages/APK/Guest Mode |

---

## 3. NHÓM 3 — Rủi ro hoặc lỗi tiềm ẩn

### 3.1 Đã sửa (có người dùng thật sẽ gặp)

| # | Nó là gì | Hậu quả với người dùng | Rủi ro khi đổi | Trạng thái |
|---|---|---|---|---|
| 3.1.1 | Danh mục sách bị "cache" cả khi tải lỗi | Mở app lúc mạng chập chờn → thư viện trống đến khi khởi động lại | Thấp | ✅ Chỉ cache khi tải thành công |
| 3.1.2 | Bản dịch chương AI ghi ra bộ nhớ nhưng **không có đường đọc lại** | Đóng sách/mở lại là mất bản dịch, phải dịch lại (tốn hạn mức AI) — dù màn hình hứa "lưu lại" | Thấp–trung bình | ✅ Đọc lại + ghép bản dịch khi mở sách (giữ cả gợi ý từ điển sau khi dịch) |
| 3.1.3 | Mọi lời gọi mạng không có giới hạn thời gian | Mạng yếu → quay loading mãi, không rơi về từ điển offline | Thấp | ✅ Thêm timeout 15 giây |
| 3.1.4 | Đăng nhập làm mất tiến độ ôn từ đã học offline | Từ đã ôn bị bản cloud cũ ghi đè | Trung bình | ✅ Gộp theo tiến độ xa hơn + đẩy lại lên cloud |
| 3.1.5 | Dịch chương nhận thiếu câu vẫn ghép theo thứ tự | Chương bị lệch câu/trộn ngôn ngữ | Thấp | ✅ Bắt buộc đúng số câu mới nhận |
| 3.1.6 | 2 nút kế hoạch ở Trang chủ làm sai việc (bấm "Trắc nghiệm" chỉ mở tab Luyện tập) | Người dùng phải tự tìm lại đúng nút | Thấp | ✅ Mở thẳng phiên tương ứng; "Đọc sách trình độ B" lọc đúng cấp |
| 3.1.7 | Flashcard **bỏ sót từ** và tổng kết sai | Mất ~nửa số từ đến hạn ôn | Thấp | ✅ Chốt danh sách lúc mở phiên |
| 3.1.8 | Sách có audio (511/557 sách) **không có đường sang chương 2+** | Chỉ đọc được chương 1 của 364 sách nhiều chương | Thấp | ✅ Thêm hàng "Chương x/y" khi tạm dừng |
| 3.1.9 | Word Race cộng thêm thời gian mỗi câu đúng | Ván 60 giây thực tế dài hơn, điểm không so sánh được | Thấp | ✅ Đúng 60 giây |
| 3.1.10 | Tra từ nhanh: kết quả cũ về muộn đè kết quả mới | Hiện nghĩa sai từ | Thấp | ✅ Bỏ kết quả không còn hiệu lực |
| 3.1.11 | Cỡ chữ 26px làm trang tràn, cỡ 12px thừa chỗ | Phải cuộn dọc dù thiết kế lật ngang | Thấp | ✅ Số ký tự mỗi trang co theo cỡ chữ |
| 3.1.12 | Đọc bằng giọng máy có thể treo mãi (không có sự kiện kết thúc) | Nút đọc quay mãi, không thoát | Thấp | ✅ Thêm thời gian chờ tối đa |
| 3.1.13 | Xáo đáp án sai cách (`sort(random-0.5)`) | Đáp án đúng xuất hiện lệch bất thường | Thấp | ✅ Xáo đúng chuẩn (Fisher–Yates) |
| 3.1.14 | So sánh thời gian dạng chuỗi ('Z' vs '+00:00') | Chọn nhầm bản tiến độ cũ/mới | Thấp | ✅ So bằng giá trị thời gian thật |
| 3.1.15 | Lưu sách cloud nửa chừng (sách tạo xong, chương lỗi) | Sách mồ côi/trùng lần đồng bộ sau | Trung bình | ✅ Hoàn tác bản ghi dở, thử lại sau |
| 3.1.16 | Nút Back Android thoát app giữa phiên luyện tập/gia sư | Mất tiến trình, tưởng app crash | Trung bình | ✅ Back đưa về màn Luyện tập trước |
| 3.1.17 | Nút Back Android đóng trình đọc **không dừng đồng hồ đọc** | Cộng XP sai (đọc rất lâu dù chỉ mở vài giây) | Thấp | ✅ Đã sửa |
| 3.1.18 | Dữ liệu trong bộ nhớ máy bị đọc "mù" | Dữ liệu hỏng/phiên bản cũ làm `NaN` XP, cỡ chữ lạ, theme lạ | Trung bình | ✅ Kiểm tra kiểu/khoảng, sai thì về mặc định |
| 3.1.19 | Browser APK release có thể **không được ký** mà không báo | Người dùng không cài đè được bản mới (lỗi cực khó truy) | Trung bình | ✅ Thiếu keystore là build release báo lỗi ngay |
| 3.1.20 | Banner cập nhật xóa file APK vừa tải khi mở/đóng sách | Tải 37MB xong bấm "Mở lại trình cài đặt" bị lỗi | Thấp | ✅ Không xóa ở banner nữa (plugin tự dọn khi khởi động) |
| 3.1.21 | Tính năng dịch chương qua máy chủ luôn báo lỗi 400 | Sách mới (`appewa-…`) bị chặn trong khi chỉ nhận mã sách cũ | Thấp | ✅ Nhận đúng mã sách hiện tại |
| 3.1.22 | Nút yêu thích nằm trong nút mở sách (HTML không hợp lệ) | Bấm tim dễ mở nhầm sách; trình đọc màn hình đọc rối | Thấp | ✅ Tách thành nút riêng |

### 3.2 Rủi ro đã biết nhưng **chưa sửa** (cần quyết định riêng, không nên làm ẩu)

| # | Rủi ro | Vì sao chưa sửa | Mức |
|---|---|---|---|
| 3.2.1 | Nội dung/âm thanh lấy từ thư viện EWA (~31,8MB catalog, audio stream từ CDN của họ) chưa thấy giấy phép kèm theo | Đây là vấn đề bản quyền/điều khoản, không phải lỗi code; cần người có thẩm quyền xác minh trước khi thương mại hóa. Về kỹ thuật có thể tách catalog khỏi APK để giảm 37MB và giảm rủi ro | Cao (pháp lý) |
| 3.2.2 | Phát hành vẫn làm tay (bump version → build APK → tạo release) | Nên có quy trình tự động; nhưng thêm CI ký APK cần cấu hình secret keystore — làm gấp dễ hỏng bản phát hành. Đã giảm rủi ro bằng version tự lấy từ `package.json` + chặn thiếu keystore | Trung bình |
| 3.2.3 | Danh sách model Gemini lặp ở client và máy chủ (Supabase) | Hai môi trường chạy khác nhau (trình duyệt vs Deno) nên không import chung đơn giản; gộp sẽ đổi cách deploy máy chủ | Thấp |
| 3.2.4 | Ghi tiến độ mỗi câu khi nghe (1 lần ghi máy + 1 lần gọi cloud/câu) | Cần đo và đổi nhịp lưu; đổi sai có thể mất tiến độ khi mất mạng | Trung bình |
| 3.2.5 | `App.tsx` vẫn còn nhiều state; phần đồng bộ cloud nên tách file riêng | Tách file lúc này không đổi hành vi nhưng dễ tạo lỗi khó kiểm vì không có test giao diện; ưu tiên xóa trước (đã làm) | Thấp |
| 3.2.6 | Khung bottom sheet/phiên luyện tập vẫn lặp (mục 2.4) | Gộp UI 5 nơi, rủi ro làm hỏng thao tác đang chạy; cần một vòng phát hành riêng có kiểm thử tay | Trung bình |

---

## 4. Kiểm tra sau khi sửa

- `npm run typecheck` ✅ · `npm run lint` ✅ · `npm test` ✅ 51/51 · `npm run build` ✅
- Chrome thật (khổ điện thoại 390×844): mở tab, mở sách, lật trang, đổi chương sách audio,
  đổi cỡ chữ 12↔26px, quay lại — không có lỗi JavaScript nào; ảnh chụp giữa lúc chuyển màn
  hình xác nhận hiệu ứng trượt.
- Build APK release có ký bằng keystore của dự án, `versionName` khớp `package.json`.
