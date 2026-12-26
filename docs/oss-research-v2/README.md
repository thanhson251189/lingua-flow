# Nghiên cứu OSS vòng 2 cho LinguaFlow — sau v0.36.0

**Khảo sát:** 18/12/2026 (Asia/Saigon) · **App:** v0.36.0, HEAD `30dcf5e` · **Vòng 1:** [docs/oss-research/README.md](../oss-research/README.md) (v0.35.1).

Báo cáo **read-only** của baseline v0.36.0: không sửa mã nguồn, không chạy benchmark runtime. Vòng 1 đã đề xuất 11 việc, v0.36.0 đã thực thi 9 việc; báo cáo này tập trung vào **repo mới, cách triển khai khác và các việc còn đáng làm**. ★/license là ảnh chụp ngày 18/12/2026; link code pin theo commit SHA. Các nhận xét về hiệu năng/độ chính xác chưa được kiểm chứng trên thiết bị thật trừ khi ghi rõ.

> **Cập nhật triển khai v0.37.0 (18/12/2026):** đã làm P0-1 (Tutor ↔ SRS), P0-2 (backup/khôi phục + cảnh báo quota; tận dụng retry đồng bộ online/foreground hiện có thay vì outbox theo thao tác), P1-1 (placement), P1-2 (Harper tải rời), P1-3 (Import Workbench), P2-1 (dự báo 7 ngày, undo, leech, optimizer FSRS Nấc B; **Nấc C Ngày nhẹ & Giãn tải đã triển khai ở bản sau v0.38.1**) và P2-2 (truyện ôn từ, họ từ). Changelog: [README](../../README.md) mục “Quyết định thiết kế chính”.

## TL;DR — nên làm gì tiếp

| # | Đề xuất | Học từ | Vì sao đáng làm | Công sức |
|---|---|---|---|---:|
| 1 | **P0 — Tutor ↔ SRS: đưa từ đến hạn vào hội thoại, xác thực bằng chứng sử dụng** | Mural | Nối hai mảng mạnh nhất của app; không thêm model/nội dung; biến câu trả lời tự do thành tín hiệu ôn từ | M — 2–4 ngày |
| 2 | **P0 — Sao lưu / khôi phục toàn bộ dữ liệu học tập + cảnh báo bộ nhớ** | Mural, Orbit | 23 khóa localStorage; chưa có backup; cảnh báo quota chưa được UI dùng; guest đổi máy là mất dữ liệu | S — 1–2 ngày |
| 3 | **P1 — Bài kiểm tra đầu vào thích ứng** | FreeLingo | Onboarding chỉ tự chọn A1–B2; level đó chi phối thư viện, khóa học, tutor, quiz | M — 2–4 ngày + ngân hàng câu |
| 4 | **P1 — Kiểm tra viết bằng Harper (WASM tải rời)** | Harper | Feedback cơ học tức thì, offline, không tốn quota; bổ khuyết Gemini; **không nhét vào APK nền** | M–L — 3–5 ngày |
| 5 | **P1 — Import Workbench: TXT/EPUB/SRT/VTT** | EchoType, Readest, LLPlayer | Hiện chỉ dán text; nội dung ngoài EWA chưa vào được app | L — 5–8 ngày |
| 6 | **P2 — FSRS cá nhân hoá + dự báo tải ôn** | fsrs-browser, fsrs4anki-helper | Log ôn đã có 5000 dòng nhưng chưa được dùng; tránh dồn thẻ và thấy trước khối lượng | S cho forecast → M–L cho optimizer |
| 7 | **P2 — Truyện ôn từ đến hạn / word family** | WordLink | Tận dụng AI story + SRS; cần kiểm data license trước khi bundle dữ liệu | M–L |

**Chốt:** nếu chỉ làm một việc, làm **P0-1** (giá trị học tập cao nhất, ít rủi ro). Nếu muốn thay đổi nhỏ, an toàn, có lợi ngay: làm **P0-2**. **P1-2 (Harper)** chỉ nên làm dạng gói tải rời: WASM đo được **19,67 MB thô / 8,08 MB gzip** (npm 3.2.0), không nhét vào APK nền. Hai mục còn nợ từ vòng 1 vẫn đáng làm khi có nhu cầu: **SRT/VTT + audio local**, **AnkiConnect + audio clip**.

## 1. App đang ở đâu sau v0.36.0

Trong 11 mục chính của vòng 1, **1–9 đã có code** (trạng thái từ, coverage/lemma, wordfreq/book-stats, dictation, shadowing report, tutor contract, spell feedback, Anki TSV, FSRS-6); **10 (SRT/VTT + audio local)** và **11 (AnkiConnect + audio clip)** chưa thấy trong `src`. Đây là baseline để tránh đề xuất trùng.

### 1.1 Khoảng trống thực tế còn lại (đọc code)

| Khoảng trống | Bằng chứng trong app | Hệ quả |
|---|---|---|
| Tutor tách khỏi SRS | `App.tsx:1904–1913` chỉ truyền `geminiApiKey, level, voice, speechRate` cho `TutorView`; prompt tại `src/lib/ai.ts:594–625` không có từ đến hạn; response `TutorReview` (`ai.ts:530–537`) không có bằng chứng từ | Người học có thể dùng đúng từ đã lưu trong hội thoại mà FSRS không biết; tutor không chủ động tái sử dụng từ sắp quên |
| Không có kiểm tra đầu vào | `OnboardingModal.tsx:35–40` để tự chọn A1–A2–B1–B2; `App.tsx:1798, 1906, 1996` dùng `onboarding.level` cho thư viện/khóa học/tutor/quiz | Chọn sai cấp → gợi ý i+1, khóa học và tutor đều lệch; sửa bằng test ngắn, rẻ |
| FSRS mới ở mức lịch từng thẻ | `src/lib/fsrs.ts:26–33` khởi tạo một scheduler mặc định; `REVIEW_LOG_LIMIT = 5000` (`reviewLogs.ts:4`); chưa có dự báo tải, optimizer, leech hay UI hoàn tác (`undone` có trong model nhưng không thấy UI đặt) | Có dữ liệu nhưng chưa biến thành kế hoạch học; người dùng thấy “quá nhiều thẻ” sau kỳ nghỉ nhưng không có cách xử lý |
| Chưa có sao lưu / phục hồi | `STORAGE_KEYS` có 23 khóa (`storage.ts:14–38`); `getLastStorageQuotaExceededAt` chỉ được định nghĩa (`storage.ts:85`), không có UI gọi; không có module backup; `syncCloudWrite` chỉ log lỗi (`App.tsx:1284–1289`); đã có retry đồng bộ toàn bộ khi online/foreground (`App.tsx:437–448, 789–808`), nhưng chưa có outbox riêng | Guest mất dữ liệu khi xóa site/đổi máy; bộ nhớ đầy chỉ ghi console + trả `false`, không có UI; lỗi đồng bộ dễ bị bỏ qua |
| Chỉ nhập bằng cách dán text | `CreateStoryModal.tsx:46–48` yêu cầu `rawText`; không có file input/EPUB/SRT/VTT | Người học không mang được nội dung của mình vào reader, luyện nghe, mining |
| Feedback viết phụ thuộc AI | Không có key thì `reviewTutorAnswer` trả `{review:null}` ngay (`ai.ts:605–608`); fallback offline chỉ đánh giá độ dài | Không có kiểm tra chính tả/ngữ pháp cơ học tức thì; quota Gemini dùng cho cả lỗi vặt |
| Gợi ý “vừa sức” ở thư viện vẫn theo CEFR tĩnh | `LibraryView.tsx:141–151` dùng baseline CEFR; `BookDetailView.tsx:135` dùng `coverageForLevel`; chỉ coverage thực tế trong reader/chi tiết mới dùng `wordStates` (`App.tsx:994`, `ReaderView.tsx:282`) | Cùng một level nhưng người có vốn từ khác nhau vẫn nhận gợi ý như nhau — cơ hội cá nhân hoá sau khi có placement/evidence |
| Tutor viết chưa có bộ lọc cơ học | Như trên; `TutorCorrection` chỉ tối đa 1 lỗi chính từ AI (`ai.ts:530–537, 619–624`) | Một lỗi chính/turn là đúng cho hội thoại, nhưng thiếu lớp kiểm tra nhanh trước khi gửi |

> Ghi chú: những dòng trên là **khoảng trống**, không phải bug. Không có kết luận nào dựa trên việc chạy app thật.

## 2. Repo mới đáng chú ý (metadata 18/12/2026)

★/license lấy qua GitHub API; commit là HEAD tại thời điểm khảo sát. Hầu hết repo chưa có trong 68 repo của vòng 1; riêng **LLPlayer** đã được vòng 1 khảo sát sơ lược — vòng này chỉ dùng ở góc độ media-first, không tính là đề xuất mới.

| Repo (pin commit) | ★ | License | Cơ chế / điều đáng học |
|---|---:|---|---|
| [Chuloo/mural](https://github.com/Chuloo/mural/tree/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a) | 1.842 | MIT | Học qua hội thoại có **bằng chứng được kiểm chứng**: duyệt quote/word form trong chính câu người học; phân biệt *independent* với *assisted*; 3 mức strength cần ngày + ngữ cảnh; pace tạm thời; JSON backup |
| [artcc/freelingo](https://github.com/artcc/freelingo/tree/00f83501e465b9d204550a0ae739e1e180eb536d) | 383 | AGPL-3.0 | Placement quiz 15 câu, bắt đầu A2, 2 đúng lên / 2 sai xuống, “Không biết”; chấm CEFR deterministic + skill profile; study plan; voice role-play |
| [Talljack/echo-type](https://github.com/Talljack/echo-type/tree/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc) | 352 | MIT | **Import Workbench**: nguồn → xử lý → sửa/xem lại → publish; nhiều định dạng; trạng thái lỗi rõ; review forecast; đánh giá thích ứng kiểu phân bổ câu |
| [Automattic/harper](https://github.com/Automattic/harper/tree/5d024a8b8cfc0113e715baa1e3cabe76ded0525b) | 18.485 | Apache-2.0 | Grammar checker Rust → WASM chạy on-device; API `lint / applySuggestion / ignoreLints / importWords / setDialect`; có WorkerLinter |
| [open-spaced-repetition/fsrs-browser](https://github.com/open-spaced-repetition/fsrs-browser/tree/3537fea5ef9cb8024a4e370884fe4d6f0b13a72b) | 60 | BSD-3-Clause | Bản WASM chính thức của fsrs-rs: optimizer + scheduler; package 6.6.0, wasm 330 KB thô / 0,12 MB gzip; `computeParameters`, `nextStates` |
| [open-spaced-repetition/fsrs4anki-helper](https://github.com/open-spaced-repetition/fsrs4anki-helper/tree/854cd4aeaf1ef4d1492015696d3fe4f102922c91) | 328 | MIT | Flatten tải, easy days, postpone/advance, schedule break, disperse siblings; rất đáng học cho kế hoạch tải ôn |
| [andymatuschak/orbit](https://github.com/andymatuschak/orbit/tree/ed5a530750b6e96e86ea725ef3990c9209fc0028) | 1.846 | core Apache-2.0; app AGPL/BUSL | Sync theo **event log** với cursor sent/received, batch, 3 lượt gửi–nhận–đối soát; nền tảng “mnemonic medium” |
| [eudoxia0/hashcards](https://github.com/eudoxia0/hashcards/tree/987e06b737bb1ee3145c6f55796d15d270d5558c) | 1.200 | Apache-2.0 | SRS thuần văn bản, card ID = hash nội dung; 4 nút; **undo** lần chấm; kết thúc phiên khi mọi thẻ ≥ Good |
| [umlx5h/LLPlayer](https://github.com/umlx5h/LLPlayer/tree/da101d87681bb4d1d87a59884bca95043dd1158b) | 4.900 | GPL-3.0 | Media player học ngôn ngữ: dual subtitle, ASR, dịch theo ngữ cảnh, subtitle sidebar, tra từ tức thì, tìm câu tăng dần |
| [bpwhelan/GameSentenceMiner](https://github.com/bpwhelan/GameSentenceMiner/tree/f9fed70f4b59d1a54fe06af83fd355fb414b2c76) | 984 | GPL-3.0 | Mining từ game: VAD cắt audio theo câu + screenshot + OCR; lịch sử câu; “mine from history”; minh hoạ việc context đa phương tiện nên đi cùng từ |
| [orionsheep/wordlink](https://github.com/orionsheep/wordlink/tree/9fcd1ae84276fa8fed2db64a4e1d87e16f1ced53) | 497 | MIT (data: nhiều nguồn) | Word graph 326k liên kết (từ đồng/nghĩa gần, word family, look-alike); mỗi review ôn cả từ lân cận; truyện có từ đang ôn bằng model 1.5B |
| [ahpxex/Aictionary](https://github.com/ahpxex/Aictionary/tree/1e7cef5ecbfa426ffed9431e6eba57d3ce3e3a4f) | 864 | MIT | Từ điển 80k mục hướng người học (nghĩa theo ngữ cảnh/collocation), Zipf, AI điền từ thiếu, audio cache, AnkiConnect |

**Tham khảo ở mức README/kiến trúc (chưa đọc code sâu):** [languagetool-org/languagetool](https://github.com/languagetool-org/languagetool/tree/db756385829e8e7eb8d16755d5ac2d78f2daa43d) (15.380★, LGPL-2.1, Java server); [mozilla/readability](https://github.com/mozilla/readability/tree/ab4027a8b37669745016869a37a504727992b2ba) (11.581★, Apache-2.0, tách bài viết); [vito-go/mywords](https://github.com/vito-go/mywords/tree/adad387bf059e67312d54557edc20c56b2e1597e) (284★, MIT, URL → từ + câu ngữ cảnh); Aictionary (đã ở bảng trên); [SYuan03/Skill-Anything](https://github.com/SYuan03/Skill-Anything/tree/3cdc1c1f11dc8e0fc8d816b99d7ca0728b0ab098) (356★, MIT, nguồn → gói học); [ripose-jp/Memento](https://github.com/ripose-jp/Memento/tree/27b786b7cfca54220ae38e1919cd1b7f850106ab) (1.525★, GPL-2.0, player học tập); [xiaochong/hi-kid](https://github.com/xiaochong/hi-kid/tree/e3c78992743cd4d2934fa6bad59c12ca5ac7a325) (1.246★, MIT, bạn đồng hành nói tiếng Anh cho trẻ).

## 3. So sánh cách triển khai

### 3.1 Placement, quiz thích ứng và bằng chứng hội thoại là ba bài toán khác nhau

| Cách làm | Cách điều chỉnh | Điểm mạnh | Điểm yếu | Nên dùng ở đâu |
|---|---|---|---|---|
| **LinguaFlow hiện tại** | Người học tự chọn A1–B2 | 0 chi phí; vào học ngay | Chủ quan; sai level làm lệch thư viện, khóa học, tutor, quiz | Giữ làm mặc định; thêm lối tắt “kiểm tra nhanh” |
| **FreeLingo** | Ngân hàng tĩnh; 15 câu; bắt đầu A2; 2 đúng liên tiếp lên 1 cấp, 2 sai xuống 1 cấp; nút “Không biết” tính như sai; dừng khi đủ 15 câu hoặc hết câu ở level hiện tại | Deterministic, không gọi LLM; có skill profile grammar/vocabulary/reading; “không biết” tách khỏi đoán mò | Chỉ là state machine theo chuỗi đúng/sai, **không phải IRT**; cần ngân hàng câu được duyệt; 15 câu có thể chưa đủ tin cậy | **Placement ban đầu** (P1) |
| **EchoType** | 30 câu cố định; lần đầu phân bổ A1:5, A2:5, B1:6, B2:6, C1:5, C2:3; thi lại tập trung quanh level ±1; câu do LLM sinh từ prompt; điểm theo % | Dễ triển khai; đủ 3 kỹ năng; tần suất câu theo cấp | Không thích ứng theo từng câu; phụ thuộc LLM; không có ngân hàng cố định để kiểm chứng; 30 câu/10–15 phút là nặng cho onboarding | Chỉ học **cách phân bổ câu**; không bê nguyên |
| **Mural** | Từng lượt hội thoại: LLM đề xuất từ/bằng chứng → server/kiểm tra quote có thật trong câu người học → chỉ nhận nếu `quote` và `form` xuất hiện trong đúng đoạn nguồn, confidence 0.8–1.0, ≤12 từ; *assisted* nếu có nghĩa/gõ chữ hoặc trợ lý vừa dùng từ trong 90 giây; 3 bar cần ngày/ngữ cảnh khác nhau; due 1/1/4/14 ngày; pace tạm thời | Bằng chứng có thể truy vết; chống ảo giác bằng substring; tách “hiểu khi có trợ giúp” khỏi “dùng độc lập”; pace không ghi đè trình độ | Không phải phép đo xác suất quên (README của họ nói rõ); cần LLM trả cấu trúc và UI xác nhận; mới là heuristic sản phẩm | **Bằng chứng trong tutor** (P0-1), không dùng làm scheduler |

**Bằng chứng OSS:** [LearningEngine.kt#L17-L39](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/LearningEngine.kt#L17-L39) (validate evidence), [#L65-L80](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/LearningEngine.kt#L65-L80) (bars/due/lapse), [TeachingPolicy.kt#L9-L16](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/TeachingPolicy.kt#L9-L16) (từ đến hạn trong prompt, tối đa 5), [ConversationPace.kt#L17-L31](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/ConversationPace.kt#L17-L31) (gentle/natural/extended); [FreeLingo page.tsx#L92-L115](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/frontend/src/app/%28app%29/assessment/page.tsx#L92-L115) và [#L369-L420](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/frontend/src/app/%28app%29/assessment/page.tsx#L369-L420); [assessment.py#L26-L90](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/backend/app/services/assessment.py#L26-L90); [EchoType adaptive-design](https://github.com/Talljack/echo-type/blob/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc/docs/plans/2026-03-01-adaptive-assessment-design.md); [Mural README#L79-L84](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/README.md#L79-L84) (ghi rõ bars là heuristic, không phải xác suất quên/xác nhận năng lực).

**Kết luận so sánh.** FreeLingo đúng cho **placement ban đầu** vì bạn cần một kết quả duy nhất, rẻ, không gọi AI; nhưng nên dùng ngân hàng câu tĩnh đã duyệt và giảm xuống 12–15 câu. EchoType cho thấy một bài test cố định, phân bổ câu và quy trình review tài liệu, không phải bằng chứng học tập liên tục. Mural đúng cho **vòng cập nhật sau mỗi lượt tutor**: không thay FSRS mà tạo một lớp bằng chứng và gợi ý từ đến hạn. Không nên trộn hai thứ: test đầu vào đo trình độ; hội thoại cập nhật kế hoạch ôn.

### 3.2 Chấm viết: AI toàn diện, rule engine offline hay server tự host?

| Cách làm | Thế mạnh | Giới hạn | Tích hợp vào LinguaFlow |
|---|---|---|---|
| **Gemini hiện tại** (`ai.ts:594–625`) | Hiểu ngữ cảnh, sửa 1 lỗi chính, giữ CEFR/register, giải thích tiếng Việt | Cần key/mạng/quota; không bắt được nhiều lỗi cơ học nếu chỉ trả 1 correction; offline không chấm được | Giữ làm lớp “hội thoại/ngữ dụng”; không thay |
| **Harper** (Rust → WASM) | On-device, nhanh, có span + gợi ý thay thế; `lint`, `applySuggestion`, `ignoreLints`, `importWords`, `setDialect`; hỗ trợ Anh–Mỹ/Anh–Anh; có WorkerLinter | WASM 19,67 MB thô / **8,08 MB gzip** (npm 3.2.0 đo bằng gzip level 9); package npm unpacked 95,8 MB vì chứa nhiều bản inline → phải tải rời, không bundle thô; chủ yếu lỗi cơ học, không chấm ý nghĩa | **P1 — gói tùy chọn**: tải khi người dùng bật “Kiểm tra nhanh”, cache local; offline sau lần tải đầu; fallback y nguyên |
| **LanguageTool** | 25+ ngôn ngữ; bộ luật/style phong phú; cộng đồng lớn; LGPL-2.1 | Java server; cần vận hành backend; không chạy on-device; trái ưu tiên local-first | Chỉ cân nhắc nếu viết luận trở thành mảng sản phẩm chính, hoặc dùng làm dịch vụ thứ cấp do người dùng tự host |
| **Tự viết regex/rule nhỏ** | Nhỏ, kiểm soát | Nhanh mục nát, bỏ sót nhiều, dễ báo sai | Không làm |

**Bằng chứng Harper:** [Linter.ts#L14-L31](https://github.com/Automattic/harper/blob/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/Linter.ts#L14-L31) (setup/lint/applySuggestion), [#L89-L124](https://github.com/Automattic/harper/blob/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/Linter.ts#L89-L124) (ignore/import từ/dialect); [LocalLinter.ts#L37-L86](https://github.com/Automattic/harper/blob/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/LocalLinter.ts#L37-L86); WorkerLinter ở [packages/harper.js/src/WorkerLinter](https://github.com/Automattic/harper/tree/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/WorkerLinter); package tại pin ghi **3.4.0** trong khi npm latest kiểm được là **3.2.0** — khi tích hợp phải pin đúng phiên bản và đo lại.

**Kết luận so sánh.** Pipeline hợp lý là **hybrid**: Gemini trả lời ngữ cảnh + sửa 1 lỗi chính; Harper (nếu đã tải) chạy song song, hiện các lỗi chính tả/ngữ pháp cơ học kèm vị trí và gợi ý, không gọi thêm AI. Với câu trả lời tutor ngắn, chỉ cần 1–3 gợi ý nổi bật; không nên biến hội thoại thành bảng chấm đỏ. Nếu không muốn tăng dung lượng, giữ Harper ở P1 và làm placement trước.

### 3.3 Nhập nội dung: renderer-first, extractor + workbench, hay media-first?

- **EchoType — extractor + workbench (đáng học nhất cho app).** Quy trình 4 bước: chọn nguồn → xử lý → **xem lại/sửa** → publish; tách “bản gốc chỉ đọc” khỏi “bản biên tập”; mỗi định dạng có giới hạn rõ (ví dụ tài liệu 20 MiB); lỗi từng file không chặn cả hàng đợi; không công bố khi chưa xem lại; chuyển text → nguồn nhập; giữ ID khối để sửa mà không làm lại. Đây là bài học **UX + ranh giới dữ liệu**, không cần bê backend Node. [Import V2](https://github.com/Talljack/echo-type/blob/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc/docs/design/import-v2/README.md), [extract-text route](https://github.com/Talljack/echo-type/blob/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc/src/app/api/import/extract-text/route.ts).
- **Readest — renderer-first.** Một engine EPUB đầy đủ (Tauri/Next) giữ nguyên bố cục, ảnh, chú thích. Đổi lại là bề mặt rất lớn; vòng 1 đã khảo sát. Với nhu cầu “đưa text vào reader hiện có”, **không cần renderer**: chỉ cần giải nén EPUB, đọc OPF/spine, lấy text + tên chương; giữ đường lùi nếu file quá phức tạp.
- **LLPlayer — media-first.** Điểm mạnh là dual subtitle + subtitle sidebar + ASR + dịch ngữ cảnh + tra từ ngay trên phụ đề. Đây là hướng P2 nếu sau này làm video/YouTube; hiện app chưa có player, không nên mở mặt trận này ngay. [README#L24-L37](https://github.com/umlx5h/LLPlayer/blob/da101d87681bb4d1d87a59884bca95043dd1158b/README.md#L24-L37).
- **GameSentenceMiner — context-first.** Cắt audio theo VAD, screenshot, OCR để làm thẻ giàu ngữ cảnh; đáng tham khảo cho P2 “Anki clip”, nhưng là desktop/game và GPL-3.0 — không hợp để tích hợp sớm. [README#L41-L49](https://github.com/bpwhelan/GameSentenceMiner/blob/f9fed70f4b59d1a54fe06af83fd355fb414b2c76/README.md#L41-L49).
- **LinguaFlow hiện tại.** `CreateStoryModal` chỉ nhận textarea; chưa có file picker. Đề xuất v1: **TXT/MD + EPUB text + SRT/VTT**, parse local trong Web Worker, màn xem lại chương/câu trước khi tạo custom book; chưa làm PDF scan/OCR, video, YouTube trong cùng đợt. Với URL, để P2 dùng Readability trong Edge Function hoặc “chia sẻ vào app” vì CORS.

### 3.4 SRS: giữ FSRS, thêm lớp bằng chứng và kế hoạch tải

| Hướng | Cơ chế | Ưu | Nhược | Quyết định |
|---|---|---|---|---|
| **ts-fsrs 5.4.2 (đang dùng)** | FSRS-6 từng thẻ; 4 mức; log trước/sau; 5000 dòng | Đã ổn định, có migration/sync; 0 dep runtime | Chưa có dự báo/optimizer/undo; tham số mặc định cho mọi người | **Giữ** |
| **fsrs-browser 6.6.0** | WASM fsrs-rs: `computeParameters(ratings, delta_ts, lengths, …)` + scheduler; 330 KB thô / 0,12 MB gzip | Có thể tối ưu trọng số ngay trên máy; không server; package nhỏ | Cần đủ log; cần kiểm chứng tương thích `w` với ts-fsrs 5.4.2; training có thể tốn CPU | P2 — chỉ bật sau khi spike parity |
| **fsrs4anki-helper** | Flatten khi vượt trần/ngày; easy days; postpone/advance; schedule break phân bổ thẻ theo chi phí; disperse sibling | Giải đúng bài toán “kỳ nghỉ rồi dồn thẻ” | Port cả bộ là quá nhiều; app không có sibling/reverse card; tự động dời lịch dễ gây bất ngờ | P2 — chỉ port flatten/easy days đơn giản, có xác nhận |
| **Mural 3 bars** | Bằng chứng ngày + ngữ cảnh; 1/1/4/14 ngày; lapse hạ bar | Gắn với hành vi dùng từ thực tế | Không phải xác suất quên; trùng vai trò scheduler | **Chỉ làm evidence layer**, không thay FSRS |
| **hashcards / Anki** | Undo; 4 nút; kết thúc phiên khi thẻ ≥ Good | Nhỏ, dễ học; undo là động tác sửa lỗi quan trọng | Không dùng trực tiếp runtime khác | Lấy **undo** (P2 quick win) |
| **EchoType forecast** | Gom số thẻ theo ngày thành biểu đồ | Rẻ, dễ hiểu | Chỉ là hiển thị; cần định nghĩa “nếu không ôn gì hôm nay” cho đúng | P2 — làm bằng CSS bar, không cần chart lib |

**Bằng chứng OSS:** [fsrs-browser npm](https://www.npmjs.com/package/fsrs-browser/v/6.6.0) + [README](https://github.com/open-spaced-repetition/fsrs-browser/blob/3537fea5ef9cb8024a4e370884fe4d6f0b13a72b/README.md) (tác giả ghi 24.394 revlog ≈3,5 giây trên máy họ — **chưa phải máy Android của app**); [fsrs4anki-helper flatten](https://github.com/open-spaced-repetition/fsrs4anki-helper/blob/854cd4aeaf1ef4d1492015696d3fe4f102922c91/schedule/flatten.py#L22-L49), [break allocation](https://github.com/open-spaced-repetition/fsrs4anki-helper/blob/854cd4aeaf1ef4d1492015696d3fe4f102922c91/schedule/schedule_break.py#L167-L206) (chọn ngày có chi phí `|day − original_due| / original_interval` nhỏ nhất), [easy days](https://github.com/open-spaced-repetition/fsrs4anki-helper/blob/854cd4aeaf1ef4d1492015696d3fe4f102922c91/schedule/easy_days.py); [Hashcards README](https://github.com/eudoxia0/hashcards/blob/987e06b737bb1ee3145c6f55796d15d270d5558c/README.md); [EchoType forecast](https://github.com/Talljack/echo-type/blob/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc/src/components/analytics/review-forecast.tsx).

**Lưu ý kỹ thuật khi làm optimizer.** Hiện scheduler là biến module `const` (`fsrs.ts:26–33`), không nhận trọng số theo người dùng. Muốn optimizer phải (a) tạo `createScheduler(weights)` hoặc truyền `w`; (b) lưu trọng số + phiên bản vào settings/Cloud; (c) chỉ áp dụng khi người dùng bấm, có nút khôi phục mặc định; (d) kiểm tra thứ tự `ratings/delta_ts/lengths` từ `WordReviewLog` (log có before/after stability, difficulty, due, scheduledDays; cần map đúng đặc tả fsrs-rs). Không nên gọi optimizer trước khi có đủ mẫu; con số an toàn cần spike, không có ngưỡng chuẩn trong repo.

### 3.5 Local-first: đừng thay LWW bằng CRDT; hãy bịt lỗ hổng sao lưu trước

| Hướng | Cơ chế | Phù hợp? |
|---|---|---|
| **LWW hiện tại** | Merge từng từ theo `srsUpdatedAt`, wordStates theo `updatedAt`, review logs theo union id, progress theo thời điểm | **Giữ.** Đã xử lý đúng ca “quên làm due gần lại” và tránh conflict phức tạp; không cần CRDT cho 1 người dùng nhiều thiết bị |
| **JSON snapshot (Mural)** | Export/import toàn bộ dữ liệu học; `AtomicFile`; giới hạn kích thước; không gồm retry ledger | **P0.** Rẻ, người dùng hiểu, cứu được guest; URL/local file/Share sheet |
| **Event log (Orbit)** | Append-only event; cursor `latestSentEventID`/`latestReceivedEventID`; batch 200/1000; 3 lượt send–receive–reconcile | Học ý tưởng **idempotent + cursor** cho outbox; không chuyển cả schema ngay ([sync.ts#L20-L81](https://github.com/andymatuschak/orbit/blob/ed5a530750b6e96e86ea725ef3990c9209fc0028/packages/sync/src/sync.ts#L20-L81)) |
| **CRDT (Automerge 6.799★, Yjs 23.198★)** | Merge tự động không cần server trung tâm; giải quyết conflict theo cấu trúc | Không làm ngay: phải viết lại model/merge cho 23 khóa, tăng size, khó gỡ lỗi; Supabase đã là backend hiện tại |
| **Sync engine / DB local (TinyBase, PowerSync, Evolu, Dexie)** | Thay lớp store/local DB + sync | Không làm ngay: đổi cả storage + backend; Dexie chỉ cân nhắc khi localStorage chạm trần thường xuyên |
| **Outbox tối thiểu** | Ghi op thất bại (key/id) vào hàng đợi; flush khi online/foreground/login; upsert idempotent | **P1 sau backup (không làm v0.37.0).** Hiện `syncCloudWrite` chỉ `console.warn` + cờ lỗi; đã có retry đồng bộ toàn bộ khi online/foreground (`App.tsx:437–448, 789–808`) nên v1 chưa cần outbox theo thao tác. Muốn hiển thị “còn N thay đổi chưa đồng bộ” mới cần hàng đợi |

**Bằng chứng Mural backup:** README [#L84](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/README.md#L84) (export/import JSON learning backup, xoá toàn bộ), [#L18](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/README.md#L18) (local records + iPhone-compatible JSON backups); [LearningRepository.kt#L23-L62](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/LearningRepository.kt#L23-L62) (`AtomicFile`, kiểm tra `MAXIMUM_ENCODED_BYTES`). **Không thấy** cơ chế backup trong app hiện tại (không có file/module backup; 23 khóa localStorage). 

## 4. Đề xuất chi tiết (đủ để lên việc)

### 4.1 [P0-1] Tutor ↔ SRS — “Từ cần dùng hôm nay” + bằng chứng sử dụng

**Vấn đề.** `TutorView` nhận level, key, giọng nói nhưng không nhận `savedWords`/từ đến hạn (`TutorView.tsx:30–36`, `App.tsx:1904–1913`). `reviewTutorAnswer` chỉ nhận `question, answer, level, geminiApiKey` và trả `score, feedback, improved, corrections, note` (`ai.ts:530–537, 594–625`). Vì vậy tutor không biết từ nào sắp quên, và câu trả lời tự do không tạo tín hiệu ôn tập nào.

**Học từ OSS.** Mural đưa **tối đa 5 từ đang đến hạn** vào prompt như gợi ý tùy chọn (“Words to revisit when relevant”), không bắt chủ đề; sau từng lượt, LLM đề xuất bằng chứng từ nhưng phải qua `LearningEngine.validate`: quote và form phải có thật trong câu người học và đúng source fragments, confidence 0.8–1.0, ≤12 từ; nếu nghĩa đang hiện, người học gõ chữ, hoặc trợ lý vừa dùng chính từ đó trong 90 giây trước → hạ từ *independent* xuống *assisted*. Mức strength dựa trên số ngày + số ngữ cảnh, due 1/1/4/14 ngày, lapse hạ mức. [Mural evidence code](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/LearningEngine.kt#L17-L39), [prompt due words](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/core/TeachingPolicy.kt#L9-L16).

**Thiết kế.**
1. Thêm hàm thuần `selectTutorFocusWords(savedWords, now, limit=4)`: lọc từ đến hạn (`srs.due <= now`), sắp quá hạn lâu nhất trước; loại từ đã `known/ignored` nếu có; trả tối đa 3–5 từ. Ở đầu màn tutor hiển thị một hàng chip “Từ nên dùng hôm nay” (có thể bấm ẩn). Không ép người học dùng nếu chủ đề không hợp.
2. Thêm tham số tùy chọn `focusWords` vào `reviewTutorAnswer` và prompt: “Đây là các từ người học đang đến hạn. Chỉ gợi ý dùng khi tự nhiên; không đổi chủ đề; không liệt kê đáp án.” Mở rộng JSON contract thêm `usedWords: [{word, quote}]`, giữ tương thích ngược (vắng mặt = rỗng).
3. `normalizeTutorReview` kiểm tra: `word` thuộc focus list; `quote` là chuỗi con nguyên văn trong câu trả lời (cùng cách đã làm với `corrections` ở `ai.ts:567–582`); tối đa 3; bỏ trùng. Đánh dấu `assisted` nếu `showHint` đang bật, từ vừa xuất hiện trong câu hỏi/câu mẫu của trợ lý, hoặc người học dán lại câu mẫu. Không tự động tuyên bố “dùng đúng” chỉ vì LLM nói vậy.
4. UI dưới câu trả lời: “Bạn đã dùng đúng ‘…’ trong câu …” + nút **Ghi nhận vào SRS**. Chỉ khi người dùng bấm mới gọi `reviewWordWithFsrs(word, 3 /* Good */, now, {source:"auto", mode:"tutor"})` — thêm `"tutor"` vào `ReviewMode` (hoặc dùng `flashcard` nếu muốn tránh đổi type) — rồi append log và `syncCloudWrite` như luồng hiện có. Không tự chấm, không tự thay đổi level.
5. Pha 2 (tuỳ chọn): pace tạm thời kiểu Mural — sau 2 lượt có bằng chứng độc lập thì tăng “natural/extended” trong prompt; gặp câu yếu hoặc người học xin giúp thì về “gentle”. Chỉ là guidance trong phiên, không ghi vào hồ sơ.

**Tiêu chí chấp nhận.**
- Không có từ đến hạn → prompt giống hệt hiện tại. Có → chỉ 3–5 từ; prompt vẫn giữ chủ đề, CEFR, sửa tối đa 1 lỗi.
- `quote` không có trong câu trả lời → không có candidate; từ không thuộc focus → loại; câu mẫu/câu hỏi trước có từ → không tính *độc lập*.
- Bấm “Ghi nhận” đúng 1 lần → `srs.reps` +1, có đúng 1 `WordReviewLog` mới; bấm 2 lần hoặc lỗi mạng không tạo 2 log; không bấm → không đổi gì.
- AI lỗi/không có key → fallback offline cũ giữ nguyên; app không treo.
- Có unit test cho validate (quote giả, trùng, assisted) và test luồng xác nhận/không xác nhận.

**Công sức / rủi ro.** M — 2–4 ngày; file chính: `ai.ts`, `types/models.ts`, `TutorView.tsx`, `TutorTopics.tsx`, `App.tsx`, tests. Rủi ro chính là LLM “thấy” từ không có hoặc sửa sai ngữ cảnh; substring + xác nhận thủ công + nhiều tiêu chí *assisted* giảm rủi ro, nhưng không thay thế được đánh giá của giáo viên. Không nên gọi đây là “bằng chứng thành thạo” chắc chắn.

### 4.2 [P0-2] Sao lưu / khôi phục + cảnh báo bộ nhớ + outbox

**Vấn đề.** Toàn bộ dữ liệu guest nằm trong 23 khóa localStorage (`storage.ts:14–38`), gồm sổ từ, wordStates, review logs, tiến độ, khóa học, custom books, favorites… `reclaimStorageSpace` chỉ xoá cache (`storage.ts:101–138`); nếu vẫn đầy, `writeJson` trả `false` (`storage.ts:182–204`) nhưng `getLastStorageQuotaExceededAt` không được UI dùng. Không có file/module backup. Khi đăng nhập, một số write là fire-and-forget, lỗi chỉ log (`App.tsx:1284–1289`).

**Học từ OSS.** Mural xem backup là chức năng hạng nhất: export/import JSON learning backup, xoá dữ liệu; ghi bằng `AtomicFile` (`learning.json`) và kiểm tra giới hạn byte trước khi lưu. [README#L84](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/README.md#L84), [LearningRepository.kt#L23-L62](https://github.com/Chuloo/mural/blob/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a/apps/android/app/src/main/java/chat/mural/LearningRepository.kt#L23-L62). Orbit cho mẫu sync có cursor/idempotent/ba lượt send–receive–reconcile — dùng làm mẫu cho outbox sau này, không cần chuyển cả event log.

**Thiết kế.**
1. `src/lib/backup.ts` (hàm thuần + không phụ thuộc React): hằng `BACKUP_FORMAT = "linguaflow-backup"`, `version: 1`. Envelope:
~~~json
{ "format": "linguaflow-backup", "version": 1, "appVersion": "0.36.0", "exportedAt": "2026-…Z", "data": { "savedWords": [], "wordStates": {}, "reviewLogs": [], "progress": {}, "course": {}, "stats": {}, "customBooks": [], "favorites": [], "shop": {}, "mistakes": {}, "memento": {}, "chats": {}, "challenge": {}, "mined": {}, "onboarding": {}, "identity": {}, "reminder": {} } }
~~~
   - Bắt buộc gồm dữ liệu học không tái tạo được: `savedWords, wordStates, reviewLogs, progress, course, stats, favorites, customBooks, shop, mistakes, memento, chats, challenge, mined, onboarding, identity, reminder`.
   - Tuỳ chọn: `chapterTranslations` (có thể lớn; cảnh báo kích thước). Loại: `wordCache, sentenceExplainCache, updateDismissed`; **tuyệt đối loại** `geminiApiKey` khỏi `settings`, session Supabase (`sb-*`), dữ liệu thiết bị.
2. Xuất file: tên `linguaflow-backup-v1-YYYYMMDD-HHmm.json`, Blob + anchor download (tái sử dụng cách `MiningDialog.tsx:132` đang làm); hiển thị kích thước/cảnh báo. Trước khi xuất, chạy `migrate/normalize` các loại chính để tránh backup chứa dữ liệu hỏng.
3. Khôi phục: file input; đọc giới hạn (ví dụ 20 MB), validate format/version; hiển thị **bảng đếm trước khi ghi** (số từ, log, sách…). v1 chỉ cần chế độ **Thay thế** có xác nhận, tự tạo bản snapshot hiện tại trong bộ nhớ/cho tải lại trước khi ghi; nếu bất kỳ bước ghi nào lỗi, không xoá bản cũ. “Gộp” để v1.1 dùng `mergeWordLists, mergeWordStates, mergeReviewLogs, mergeProgress, mergeUserStats` đã có.
4. Hạ tầng phụ: khi `getLastStorageQuotaExceededAt() > 0` → banner “Bộ nhớ cục bộ đã đầy — xuất bản sao lưu / dọn cache”; nút “Sao lưu ngay” trong Cài đặt → Hồ sơ. Không tự động upload file: người dùng chọn nơi lưu.
5. Outbox (P1 follow-up, **không làm v0.37.0**): khi `syncCloudWrite` lỗi, ghi `pendingSync` (id op/key; review log id vốn đã idempotent); flush khi đăng nhập lại / online / foreground. App đã có retry đồng bộ toàn bộ khi online/foreground (`App.tsx:437–448, 789–808`) nên v1 dùng lại cơ chế đó; chỉ khi cần hiển thị “còn N thay đổi chưa đồng bộ” mới cần outbox theo thao tác.

**Tiêu chí chấp nhận.**
- Export → xoá sạch localStorage (hoặc mở profile trình duyệt mới) → Import cho ra đúng số lượng và nội dung của `savedWords/wordStates/reviewLogs/progress/course/stats/customBooks/favorites`; roundtrip không mất dữ liệu.
- File không chứa `geminiApiKey`/`sb-*`; JSON hỏng/thiếu trường → không thay đổi dữ liệu hiện tại + báo lỗi cụ thể.
- Số hiển thị ở preview khớp dữ liệu sau khi import; log trùng id không nhân đôi.
- Khi quota vượt ngưỡng, người dùng thấy ít nhất một đường dẫn tới Export; không có lỗi console đơn thuần.
- Test roundtrip, malformed backup, merge/replace, redaction; test Android download/share ít nhất thủ công.

**Công sức / rủi ro.** S — 1–2 ngày cho export/import + UI; outbox theo thao tác là P1 follow-up (chưa làm v0.37.0; đã tận dụng retry toàn bộ khi online/foreground). Rủi ro: file chứa nội dung cá nhân (sách, câu người học) — ghi rõ trong UI; kích thước lớn; Android WebView tải file cần kiểm thủ công (dùng đúng pattern đã có cho Anki TSV). Không dùng `JSON.stringify` toàn bộ localStorage vì sẽ kéo cả secret/cache.

### 4.3 [P1-1] Bài kiểm tra đầu vào thích ứng (không gọi AI)

**Học từ OSS.** FreeLingo dùng ngân hàng tĩnh, `MAX_QUESTIONS = 15`, bắt đầu A2, 2 đúng liên tiếp lên cấp, 2 sai liên tiếp xuống cấp; “Không biết” được tính như sai để định hướng và ghi “khoảng trống” cho skill; chấm deterministic: level cao nhất có ≥2 câu và ≥60% đúng, tạo `skill_profile` grammar/vocabulary/reading (`assessment.py:26–90`). [page.tsx#L92-L115](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/frontend/src/app/%28app%29/assessment/page.tsx#L92-L115), [#L369-L420](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/frontend/src/app/%28app%29/assessment/page.tsx#L369-L420), [AdaptiveQuizCard.tsx](https://github.com/artcc/freelingo/blob/00f83501e465b9d204550a0ae739e1e180eb536d/frontend/src/components/assessment/AdaptiveQuizCard.tsx). Đây là **logic luồng**, không phải IRT; hoàn toàn port lại được bằng TS, không cần copy code AGPL.

**Thiết kế.**
- Tạo `public/catalog/appewa/placement.json.gz` (versioned) gồm 40–60 câu A1–B2, 3 skill (vocabulary/grammar/reading), mỗi câu có `id, skill, difficulty, question, options[4], answer, explain?`. Sinh nháp từ EWA word packs/lessons + dictionary CEFR, người duyệt tay; **không đưa đáp án vào prompt AI**. Level A1–B2 để khớp nội dung EWA; C1 để sau.
- Không bắt buộc: sau bước chọn level hiện tại, thêm nút “Kiểm tra nhanh ~2 phút” cạnh “Bỏ qua”. Có lối “Tôi mới bắt đầu” → A1. Bắt đầu A2 (hoặc level hiện tại nếu > A2, tùy chọn), 12–15 câu; 2 đúng lên / 2 sai xuống; nút “Không biết” riêng; không hiện đúng/sai để tránh học vẹt, chỉ hiện tiến độ.
- Chấm bằng hàm thuần `evaluatePlacement(answers, bank)` → `{ level, score, skillProfile, weakSkills, answered }`; quy tắc giống FreeLingo (level cao nhất có ≥2 câu, ≥60% đúng), cộng điều kiện tối thiểu để tránh “lên B2 nhờ 2 câu”; làm tròn/tối đa theo bank.
- Kết quả: “Trình độ ước lượng: B1 · Từ vựng 0.72 · Ngữ pháp 0.55 · Đọc hiểu 0.60”; cho người học giữ/đổi; lưu `{level, skillProfile, completedAt, bankVersion}` (có thể ở key mới `linguaflow.placement.v1`) rồi cập nhật `onboarding.level` theo luồng `saveOnboarding`. **Không tự đánh dấu từ đã biết** chỉ vì một câu đúng — nếu muốn, gợi ý “thêm N từ hay sai vào sổ từ”, người dùng chọn.
- Tests: bank đủ câu mỗi level/skill; tăng/giảm cấp đúng; “Không biết”; không có câu → fallback level hiện tại; JSON hỏng → bỏ qua kiểm tra, onboarding cũ chạy.

**Tiêu chí chấp nhận.** Offline hoàn toàn; ≤2 phút; kết quả tất định với cùng câu trả lời; không gọi AI; không tự thêm/xoá từ; hoàn tất đổi `onboarding.level` được dùng ngay cho thư viện/khóa học/tutor; có nút làm lại; không chặn người dùng bỏ qua. 

**Công sức / rủi ro.** M — 2–4 ngày code + 1–2 ngày biên soạn/duyệt câu. Rủi ro: ngân hàng câu nhỏ, thiên lệch; nhãn CEFR EWA không hoàn hảo; gọi đúng là “ước lượng” và cho phép người dùng sửa. License: chỉ học logic (AGPL), không copy code.

### 4.4 [P1-2] “Viết đúng trước khi gửi” — Harper offline, tải rời

**Học từ OSS.** `harper.js` cung cấp `lint(text)` trả các `Lint` có span/suggestion, `applySuggestion`, `ignoreLints`, `importWords`, `setDialect`; có `WorkerLinter` để không chặn UI. Dữ liệu: npm 3.2.0, license Apache-2.0, WASM 19,67 MB thô / **8,08 MB gzip** (tôi đo bằng zlib level 9 trên file package, không phải đo trên app), package unpacked 95,8 MB do bản inline lặp; repo main ghi 3.4.0. [Linter.ts](https://github.com/Automattic/harper/blob/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/Linter.ts#L14-L31), [LocalLinter.ts#L37-L86](https://github.com/Automattic/harper/blob/5d024a8b8cfc0113e715baa1e3cabe76ded0525b/packages/harper.js/src/LocalLinter.ts#L37-L86).

**Thiết kế.**
1. **Không** bundle WASM vào APK nền. Tạo mục “Kiểm tra chính tả/ngữ pháp (tải thêm ~8 MB)” trong Cài đặt/Trình soạn; tải file `harper_wasm_bg.wasm` + loader JS đã build lên Pages, cache bằng Cache Storage/IndexedDB; UI trạng thái: chưa tải / đang kiểm tra / sẵn sàng / lỗi.
2. Chạy trong Web Worker (`WorkerLinter`); giới hạn 2.000–2.500 ký tự/câu trả lời; timeout ~2s; kết quả lints lưu DOM state, không đưa lên mạng. Map `start/end` theo đúng đơn vị offset mà API trả (kiểm với tiếng Anh/Unicode trước khi tô); hiện tối đa 3 gợi ý nổi bật.
3. UX: nút “Kiểm tra nhanh” cạnh ô trả lời (hoặc tự chạy sau 800 ms khi đã có pack, không tự sửa). Panel nhỏ: câu gốc gạch chân, mô tả, nút “Dùng: …” → thay đúng span, giữ con trỏ; “Bỏ qua” ghi ignore.
4. Tích hợp Gemini: **không thay** contract; local lints là lớp cơ học trước khi gửi. Khi Gemini trả `corrections`, ẩn/không lặp lại lỗi trùng `original` (so span/chuỗi). Không có pack/không mạng: ẩn nút, luồng hiện tại y nguyên.
5. Tùy chọn: `setDialect` theo cài đặt Anh–Mỹ/Anh–Anh; `importWords` từ danh sách tên riêng/từ đã lưu để giảm báo sai; ghi license/NOTICE.

**Tiêu chí chấp nhận.** Bật pack lần đầu cần mạng; lần sau offline vẫn chạy; không gửi text ra ngoài; câu “I has a apple.” sinh ít nhất một gợi ý áp dụng được (kiểm bằng fixture trước khi cam kết); bấm “Dùng” thay đúng chuỗi; “Bỏ qua” không lặp lỗi; tắt pack/không có pack → UI và kết quả Gemini không đổi; đo cold start/RAM trên Android trước khi bật mặc định.

**Công sức / rủi ro.** M–L — 3–5 ngày (loader/cache + Worker + UI + test); rủi ro chính là dung lượng và độ chính xác trên câu người Việt (tên riêng, code-switch) — vì vậy phải thử 20–50 câu thật trước khi phát hành. Nếu không chấp nhận 8 MB gzip, hạ xuống P2 hoặc dùng LanguageTool self-host.

### 4.5 [P1-3] Import Workbench cho nội dung ngoài EWA

**Học từ OSS.** EchoType làm đúng thứ tự: **nguồn → xử lý → xem lại/sửa → publish**; tách bản gốc và bản biên tập; mỗi file lỗi độc lập; nêu rõ giới hạn thay vì hứa “mọi định dạng”; chỉ công bố sau review ([Import V2](https://github.com/Talljack/echo-type/blob/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc/docs/design/import-v2/README.md)). App hiện chỉ có textarea dán (`CreateStoryModal.tsx:46–48`). Readest/LLPlayer cho thấy đừng trộn “đọc đầy đủ” với “nhập text”.

**Thiết kế v1 (không cần server).**
1. Thêm lối “Nhập tệp” trong `CreateStoryModal` (hoặc modal mới): chọn TXT/MD, EPUB, SRT/VTT; ≤10 MB; một file/lần; báo lỗi thân thiện; xử lý trong Web Worker.
2. Parser thuần: TXT/MD đọc UTF-8; EPUB = giải nén ZIP (fflate, MIT) → `META-INF/container.xml` → OPF → spine → XHTML → text/heading (bỏ script/style/nav, giữ tiêu đề chương); SRT/VTT = regex cue → giữ start/end ms. Kết quả trung gian `ImportedDoc { title, chapters: [{title, blocks}], cues? }`.
3. Màn xem lại: tên sách, level, danh sách chương có checkbox, preview; nút “Tạo sách” mới ghi `Book` + `Chapter` + `Sentence` vào `customBooks` qua đường hiện có. Không publish ngay khi parse; đóng giữa chừng không lưu gì (hoặc draft RAM).
4. Tận dụng pipeline hiện có: `sentences` tạo bằng bộ tách câu hiện tại; bản dịch bỏ trống, nút dịch AI chạy theo cơ chế `translateChapterSentences` hiện có (theo đợt); với SRT/VTT đặt `audioStart/audioEnd` (ms) để dành cho luyện nghe **khi có audio**; v1 chưa bind audio (object URL không sống qua reload). Không cố tạo `WordHint` EWA; tra từ đi qua lemma + từ điển hiện có.
5. Bỏ khỏi v1: PDF scan/OCR, DOCX, video/YouTube, gắn audio local (Capacitor Filesystem/IndexedDB) — mỗi thứ để vòng sau; URL (Readability) chỉ thêm khi có Edge Function proxy hoặc luồng chia sẻ, vì CORS có thể chặn.
6. Giới hạn & lưu ý: custom book không có EWA hints/book-stats; độ phủ đếm theo surface fallback; cảnh báo quyền tác giả khi nhập sách; dung lượng customBooks/localStorage — nhắc backup ở 4.2.

**Tiêu chí chấp nhận.** Fixture EPUB 3 chương giữ đúng thứ tự spine, tên chương, nội dung, không còn thẻ HTML; SRT/VTT giữ mốc thời gian; file hỏng/không hỗ trợ → không tạo sách và thông báo rõ; hủy giữa chừng không tạo bản ghi; tạo sách xong mở đọc/tra từ được; nhập lại cùng file không tạo trùng (so hash/tiêu đề + nút xác nhận); test parse thuần + 1 luồng UI.

**Công sức / rủi ro.** L — 5–8 ngày (EPUB robust là phần lớn); có thể cắt TXT + SRT/VTT trước (~2 ngày) để có giá trị sớm. Rủi ro: EPUB dị dạng, XHTML lỗi, dung lượng lớn; bắt đầu bằng fixture thật + giới hạn file; không hứa “mọi EPUB”. License: EchoType MIT (có thể tham chiếu/giữ notice), Readest AGPL (chỉ học ý tưởng); LLPlayer GPL-3.0 (không copy).

### 4.6 [P2-1] FSRS cá nhân hoá và kế hoạch tải ôn

**Vấn đề.** Log ôn đã có đầy đủ before/after (`WordReviewLog`, `models.ts:88–108`), giới hạn 5000 dòng (`reviewLogs.ts:4`), nhưng scheduler mặc định cho tất cả (`fsrs.ts:26–33`), chưa có dự báo, optimizer, hoặc undo; `lapses` đã lưu nhưng chưa dùng để nhận diện từ khó. `StatisticsView` chỉ có số hiện tại (`StatisticsView.tsx:9–77`).

**Học từ OSS.**
- **fsrs-browser 6.6.0** (BSD-3): WASM chính thức từ fsrs-rs, 330 KB thô / **0,12 MB gzip**, hỗ trợ `computeParameters`, `nextStates`, `nextInterval`, `DEFAULT_PARAMETERS`, `memoryState`. Tác giả ghi 24.394 revlog ≈3,5 giây trên máy họ (chưa thử Android). Gói npm rất nhỏ → đáng thử hơn fsrs-rs Python/Rust. [README](https://github.com/open-spaced-repetition/fsrs-browser/blob/3537fea5ef9cb8024a4e370884fe4d6f0b13a72b/README.md), [npm 6.6.0](https://www.npmjs.com/package/fsrs-browser/v/6.6.0).
- **fsrs4anki-helper** (MIT): `flatten` xử lý ngày vượt trần; `schedule_break` phân bổ thẻ bằng chi phí `|day − original_due| / original_interval` sau khi sắp theo interval; `easy_days`; (`disperse_siblings` không cần vì app chưa có reversed/sibling card). [flatten.py](https://github.com/open-spaced-repetition/fsrs4anki-helper/blob/854cd4aeaf1ef4d1492015696d3fe4f102922c91/schedule/flatten.py#L22-L49), [schedule_break.py](https://github.com/open-spaced-repetition/fsrs4anki-helper/blob/854cd4aeaf1ef4d1492015696d3fe4f102922c91/schedule/schedule_break.py#L167-L206).
- **hashcards** nhắc rằng undo là hành vi bắt buộc khi tự chấm; **EchoType** có biểu đồ review forecast đơn giản từ mảng `{date, count}`.

**Thiết kế theo nấc.**
1. **Nấc A (S — 1–2 ngày): Dự báo 7 ngày + undo.**
   - Hàm thuần `forecastReviewLoad(savedWords, now, days=7)`: gom theo ngày địa phương (dùng `formatDayKey`), tất cả thẻ quá hạn dồn vào “Hôm nay”; trả mảng `{dayKey,label,count}`. Hiển thị 7 cột + tổng, nhãn rõ “theo lịch hiện tại, chưa tính thay đổi nếu bạn ôn thêm”. Không cần thư viện chart.
   - Undo: lưu snapshot `SavedWord` ngay trước khi chấm (trong state/ref); sau khi chấm hiện toast “Đã chấm Được · Hoàn tác”. Bấm hoàn tác → khôi phục word cũ, gắn `undone: true` cho log (field đã có ở `models.ts:107`), đẩy lại word/log theo đường sync hiện có. Chỉ undo được lần chấm gần nhất trong phiên; nếu muốn bền qua reload cần lưu snapshot nhỏ (P2). Không dùng `pickFartherWord`; giữ nguyên LWW.
2. **Nấc B (M–L — 3–5 ngày, cần spike): Tối ưu trọng số FSRS.** Load `fsrs-browser` trong Worker; lọc log `undone != true`; group theo word, sort `reviewedAt`; map `ratings` (1–4), `delta_ts` (ngày), `lengths`; gọi `computeParameters(..., enable_short_term=false)`; chỉ cho người dùng bật “Tối ưu cho tôi” khi đủ dữ liệu (ví dụ ban đầu ≥400 review, ≥40 từ, ≥30 ngày — **chưa chốt**, cần thử trên log thật). Lưu `w` + phiên bản + thời điểm; `createScheduler(w)` thay cho hằng số; cho xem trước khoảng cách 4 nút trước/sau; nút “Khôi phục mặc định”. Không tự động bật, không upload log.
   - **Bắt buộc kiểm chứng parity:** fsrs-browser 6.6.0 dùng fsrs-rs 6.x; app dùng ts-fsrs 5.4.2. Cùng FSRS-6 nhưng phải so `w`, decay, `enable_short_term`, thứ tự mảng, đơn vị `delta_ts`. Nếu không khớp, chỉ dùng optimizer để **gợi ý** hoặc hoãn.
3. **Nấc C (P2 — 3–5 ngày): Giảm tải.** Chỉ sau khi có forecast: tùy chọn “ngày nhẹ cuối tuần” hoặc “giãn bớt khi tồn đọng”, thao tác có xác nhận + hoàn tác; dùng ý tưởng `flatten` / chọn ngày gần due nhất theo tỉ lệ chi phí; không đụng thẻ interval <3 ngày (Anki helper cũng lưu ý vậy). Không tự dời lịch âm thầm.
4. **Leech/Từ khó (S):** `lapses` đã có; khi ≥ ngưỡng (ví dụ 4–8, có thể cấu hình) gắn nhãn “Từ khó”, gợi ý tạo cloze/câu ví dụ mới hoặc học lại; không tự treo thẻ. Kèm filter trong Sổ từ.

**Tiêu chí chấp nhận.** Forecast cộng đúng số thẻ due theo ngày; đổi múi giờ/ngày không làm sai; undo khôi phục đúng `due/stability/difficulty/reps/lapses` và log bị đánh dấu; optimizer chỉ chạy khi bấm và đủ ngưỡng, lỗi/timeout/không đủ dữ liệu → giữ trọng số cũ; reset về mặc định; không gọi mạng; có test cho mapping log→optimizer. **Công sức:** A 1–2 ngày, B 3–5 ngày + spike, C 3–5 ngày. **Rủi ro:** overfit khi ít log, sai parity, CPU/RAM máy yếu, người dùng hoảng khi thấy lịch xa; feature flag + dry-run + nút khôi phục là bắt buộc.

### 4.7 [P2-2] Truyện ôn từ đến hạn (và word family)

**Học từ OSS.** WordLink dùng word graph 326k liên kết (đồng nghĩa, gần nghĩa, word family, look-alike); mỗi lần ôn không chỉ gặp một từ mà gặp cả “hàng xóm”; model WordLink-Edge 1.5B sinh truyện ngắn **có các từ đang ôn**. [README#L24-L45](https://github.com/orionsheep/wordlink/blob/9fcd1ae84276fa8fed2db64a4e1d87e16f1ced53/README.md#L24-L45). Lưu ý: code MIT nhưng `data/` gom nhiều nguồn (ECDICT MIT và nguồn khác); **không bundle dữ liệu khi chưa kiểm từng nguồn** ([README#L167-L171](https://github.com/orionsheep/wordlink/blob/9fcd1ae84276fa8fed2db64a4e1d87e16f1ced53/README.md#L167-L171)).

**Thiết kế rẻ nhất — “Truyện ôn từ”.** Thêm chế độ thứ ba vào `CreateStoryModal`: chọn 5–8 từ đến hạn (+mức CEFR); dùng `createStoryBook` hiện có với prompt yêu cầu truyện ngắn song ngữ có các từ đó, in đậm/kèm danh sách từ mục tiêu; sau khi tạo, hiển thị chip “Bài đọc này chứa từ đến hạn” và liên kết về Sổ từ. Không cần fine-tune model; không thay FSRS; có thể dùng cùng AI quota. Đo lường: % từ mục tiêu thực sự xuất hiện; nếu thấp, sửa prompt. Đây là cách nối “đọc mở rộng” với “từ sắp quên” với chi phí thấp.
**Word family/graph** (P2 xa hơn): thêm panel “Từ cùng họ” trong `WordDetailSheet` bằng `expandWordForms` hiện có (`src/lib/lemma.ts`) + dữ liệu từ điển; chưa cần đồ thị 326k cạnh. Nếu muốn graph, phải khảo sát license dữ liệu + kích thước (326k edges không nhỏ). **Watchlist:** Aictionary (80k mục hướng người học, Zipf, AI điền nghĩa, AnkiConnect) gợi ý nâng độ sâu từ điển, nhưng app đã có 17k mục EWA + wordfreq — không ưu tiên hơn 6 việc trên.

## 5. Không nên làm (trong vòng này)

- **Thay FSRS bằng “3 bar” của Mural hoặc SRS tự viết.** Mural nói rõ bars là heuristic, không phải xác suất quên; app đã có FSRS-6 + log. Chỉ dùng evidence như lớp bổ sung.
- **Đưa CRDT/event sourcing/PowerSync vào ngay.** LWW hiện đã đúng cho bài toán; đổi sẽ lan ra 23 khóa, Supabase, merge và migration. Làm backup + outbox trước; CRDT chỉ xét nếu sau này có nhu cầu collaboration/multi-device write đồng thời thực sự.
- **Nhét Harper 8,08 MB gzip vào APK nền.** Tải rời, lazy, có fallback. Không import bản inline (26 MB JS) vào bundle.
- **Copy code AGPL/GPL**: FreeLingo (AGPL-3.0), Readest (AGPL-3.0), LLPlayer/GameSentenceMiner (GPL-3.0), Orbit app (AGPL/BUSL). Học ý tưởng/thuật toán; nếu dùng code, kiểm license + attribution trước. Harper (Apache-2.0), fsrs-browser (BSD-3), EchoType/Mural/WordLink/fsrs4anki-helper (MIT) dễ hơn nhưng vẫn phải giữ notice.
- **Mở mặt trận video/YouTube/OCR/game mining ngay.** LLPlayer/GSM hay nhưng là desktop/game, scope lớn; app chưa có player. Để P2/sau import text.
- **Thêm gamification/leaderboard.** App đã dày; vòng 1 đã kết luận không ưu tiên.
- **Hứa chấm phát âm theo âm vị.** Không có ứng viên nhẹ mới đủ chín trong vòng này; giữ shadowing report word-match hiện có, tiếp tục trung thực như vòng 1.
- **Bundle dữ liệu WordLink hoặc bộ từ điển ngoài khi chưa kiểm license nguồn.**

## 6. Thứ tự triển khai & câu hỏi spike

| Đợt | Việc | Kết quả |
|---|---|---|
| **1 — an toàn** | 4.2 backup/import + banner quota; 4.1 focus words (phần prompt/chip trước) | Guest có đường lui; tutor bắt đầu dùng từ đến hạn; rủi ro thấp |
| **2 — đầu vào & viết** | 4.3 placement; spike Harper (tải thử, chạy 20–50 câu, đo RAM/cold start Android) | Level cá nhân hoá; quyết định go/no-go cho gói viết 8 MB |
| **3 — nội dung & nhịp** | 4.5 TXT + SRT/VTT trước, EPUB sau; 4.6 nấc A forecast + undo | Mở nội dung ngoài EWA; người học thấy trước khối lượng |
| **4 — cá nhân hoá sâu** | 4.6 nấc B optimizer (sau parity); 4.7 truyện ôn từ; 4.6 nấc C | Lịch ôn theo dữ liệu của chính người học; ôn từ trong ngữ cảnh mới |

**Spike bắt buộc trước khi cam kết:**
1. **Harper:** 20–50 câu trả lời thật của người Việt; đo báo sai (tên riêng, code-switch), cold load, RAM, kích thước cache; nếu sai quá nhiều → kiểm rule config hoặc hoãn.
2. **fsrs-browser:** cùng một bộ log, so `w`/decay/interval với ts-fsrs 5.4.2; thời gian trên 5000 log và máy Android cấu hình thấp; cần ngưỡng tối thiểu + tỉ lệ lỗi.
3. **Placement:** thử 12–15 câu với 5–10 người; so level tự chọn vs kết quả; ngân hàng câu phải có người duyệt.
4. **Import:** fixture EPUB thật (nhiều chương, entity, XHTML lỗi), SRT/VTT; kiểm byte size và hành vi khi quota gần đầy.
5. **Backup:** tải file trong Android WebView/Capacitor; import trên máy mới; thử file 10–20 MB và log 5000 dòng.

## 7. Phương pháp, độ tin cậy và nguồn

- **Đọc code/tài liệu:** Mural (LearningEngine, TeachingPolicy, ConversationPace, README, LearningRepository); FreeLingo (page.tsx, assessment.py, schema, AdaptiveQuizCard); EchoType (Import V2, import-workbench, extract-text route, review-forecast, adaptive design); Harper (Linter, LocalLinter, package.json, npm metadata); fsrs-browser (README, .d.ts, npm metadata); fsrs4anki-helper (README, flatten, schedule_break, easy_days, disperse_siblings function list); Orbit (README, sync.ts, scheduler.ts); LLPlayer/GSM/WordLink/Aictionary/Hashcards (README + tree). Các thư viện CRDT/sync chỉ đọc metadata mô tả (Automerge, Yjs, TinyBase, Evolu, PowerSync, Dexie) — **không** đọc code sâu, nên chỉ so sánh kiến trúc.
- **Số đo tự làm ngày 18/12/2026:** Harper WASM 19,67 MB thô / 8,08 MB gzip (npm 3.2.0, gzip level 9); fsrs-browser 330 KB thô / 0,12 MB gzip (npm 6.6.0); app: 23 khóa localStorage, 39 file test, 158 file TS/TSX, HEAD `30dcf5e`. Các số này tái lập được bằng gzip trên tarball/wasm; **không** phải benchmark runtime.
- **Chưa làm:** không build/chạy thử các repo OSS; không đo độ chính xác Harper/FreeLingo/Mural; không chạy optimizer; không test Android thật; không kiểm tra mọi license của dữ liệu WordLink. ★/license là ảnh chụp, có thể đổi.
- **Độ tin cậy:** cao cho mô tả code/đường dẫn cụ thể (có link pin commit); trung bình cho hiệu quả sản phẩm/công sức (ước lượng từ độ phức tạp, chưa có người dùng thật); thấp hơn cho repo chỉ đọc README (đã đánh dấu).
- **Link chính:** [Mural](https://github.com/Chuloo/mural/tree/607c3bbc28f22cfbc3b109fff28cb4d2f62ace9a) · [FreeLingo](https://github.com/artcc/freelingo/tree/00f83501e465b9d204550a0ae739e1e180eb536d) · [EchoType](https://github.com/Talljack/echo-type/tree/9aaa49e0f300ffbbeb1ddde71dd7ffa8f5c60cfc) · [Harper](https://github.com/Automattic/harper/tree/5d024a8b8cfc0113e715baa1e3cabe76ded0525b) · [fsrs-browser](https://github.com/open-spaced-repetition/fsrs-browser/tree/3537fea5ef9cb8024a4e370884fe4d6f0b13a72b) · [fsrs4anki-helper](https://github.com/open-spaced-repetition/fsrs4anki-helper/tree/854cd4aeaf1ef4d1492015696d3fe4f102922c91) · [Orbit](https://github.com/andymatuschak/orbit/tree/ed5a530750b6e96e86ea725ef3990c9209fc0028) · [WordLink](https://github.com/orionsheep/wordlink/tree/9fcd1ae84276fa8fed2db64a4e1d87e16f1ced53). Vòng 1: [../oss-research/README.md](../oss-research/README.md).
