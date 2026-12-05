# Số đo giao diện EWA (đo trực tiếp trên bản đã đăng nhập)

Khác với [appewa-analysis.md](appewa-analysis.md) (bóc từ bundle JS), tài liệu này ghi **số đo thật**
lấy bằng CDP (`Runtime.evaluate` + `getComputedStyle`) trên chính giao diện EWA đang đăng nhập,
viewport 1034×869, DPR 1. Dùng làm chuẩn khi chỉnh giao diện LinguaFlow.

## 1. Font

| Vai trò | Giá trị |
|---|---|
| UI | `"SF Pro Rounded", system-ui, sans-serif` |
| Trình đọc | `Charter, Georgia, serif` |

EWA **không nhúng webfont**: máy macOS/iOS có SF Pro Rounded và Charter, Windows rơi về Segoe UI và Georgia.
Vì vậy LinguaFlow dùng đúng stack này, không tải font ngoài.

## 2. Thang chữ (đo từ DOM)

| Loại | Cỡ / dòng | Đậm | Dùng ở |
|---|---|---|---|
| body | 17px / 20px | 400 | mô tả sách, nhãn phụ, chữ thường |
| body đậm | 17px / 20px | 600 | nhãn dòng thông tin, nút phụ |
| headline | 17px / 20px | 700 | số liệu streak/coin (màu riêng) |
| subheadline | 15px / 18px | 400–600 | giá trị dòng thông tin, nút nhỏ |
| footnote | 13px / 16px | 400–600 | nhãn mục, tên series, đếm trang |
| caption | 12px / 14px | 700 | nhãn in hoa, letter-spacing 1.2px |
| title2 | 20px / 24px | 700 | tiêu đề sách ở trang chi tiết, tiêu đề kệ |
| title1 | 22px / 26px | 700 | tiêu đề khối, trạng thái lỗi |
| chapter | 32px / 35px | 700, căn giữa | tiêu đề chương trong trình đọc |

## 3. Khổ và khoảng cách

- Cột đọc: **544px**, chữ bắt đầu cách lề 4px; câu cách câu **37px**, dòng trong câu **29px** (chữ 20px).
- Cột chi tiết sách: **520px**; nút Đọc/Nghe và header rộng **680px** toàn khung.
- Danh sách/thư viện: **680px**, sidebar trái **250px**.
- Radii: 4 / 8 / 10 / 12 / 16 / 20 / 22 (nút) / 360 (viên thuốc).

## 4. Trang chi tiết sách

- Bìa **116×160**, bo 8, đổ bóng nhẹ.
- Tiêu đề 20/700; phụ đề 17/400 `#98A3B1`; trình độ 13/400 `#98A3B1` + icon 4 vạch xanh `#77C93C`.
- Nút bookmark **44×44**, bo 12, viền `#E5EAF0`, icon xanh `#009FF5`.
- Nhãn "Về cuốn sách" 13/400 `#75808F`; mô tả 17/400 đen, dòng 22px.
- Ba dòng thông tin: icon 24px `#C6CFDA`, nhãn 17/600, giá trị 15/400 `#98A3B1`, đường kẻ `#EFF3F6`, mỗi dòng ~62px.
- Hai nút **Đọc / Nghe**: cao 44, bo 22, chữ 17/600 trắng, nền `#009FF5`.

## 5. Trình đọc

- Header: nút back 20px, thanh tiến độ cao **6px** (bo 3) với núm tròn **14px**, icon tai nghe, icon "Aa", ô số trang **36×36** bo 10 nền `#F5F5F5`, chữ 15/700 `#98A3B1`.
- Mỗi câu: chữ 20/29, từ điển gạch chân mảnh `#C5D2E0` cách chân chữ 5px.
- Nút dịch mỗi câu: **36×36**, bo 10, nền `#F5F8FA`, icon xanh 18px.
- Bản dịch hiện thành bong bóng xanh `#009FF5`, chữ 15, bo 20, có đuôi chỉ sang nút.
- Đáy: dòng "x trong số y" cỡ 13, màu `#98A3B1`, căn giữa.

## 6. Khác biệt có chủ đích của LinguaFlow

- Thêm cụm điều khiển phát (tốc độ · câu trước · phát/dừng · câu sau · chuyển chương) ở đáy trình đọc,
  vì EWA phát audio bằng file HLS còn LinguaFlow đọc bằng TTS hệ thống.
- Thêm bảng "Giọng đọc & hiển thị" (EWA mở popup riêng "Aa").
- Chưa làm: sidebar trái và bố cục kệ sách của trang Thư viện.
