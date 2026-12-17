# Các dự án mã nguồn mở tương tự LinguaFlow — so sánh cách triển khai & đề xuất áp dụng

**Khảo sát:** 17/12/2026 (Asia/Saigon) · **LinguaFlow:** v0.35.1 (`c6265f8`) · **Quy mô:** 68 repo GitHub được nhắc tới (43 repo trong bảng tổng hợp), ~25 repo đọc code-level, 6 báo cáo chuyên đề.

> Báo cáo tổng hợp. 6 báo cáo chuyên đề nằm cạnh file này: [đọc sách & tra từ](reading.md) · [immersion & Anki mining](immersion.md) · [SRS/FSRS](srs.md) · [nghe/nói & AI tutor](speaking-ai.md) · [gamification & active recall](gamification.md) · [dữ liệu mở & công cụ](ecosystem.md).
> Mọi bằng chứng code trong báo cáo chuyên đề là permalink pin theo commit SHA. Khảo sát chỉ đọc code/tài liệu, **không chạy app, không benchmark**; ★/license/commit là ảnh chụp ngày 17/12/2026 và sẽ thay đổi. Không sửa mã nguồn app.

## TL;DR — nên làm gì trước

| # | Việc | Học từ | Vì sao đáng làm | Công sức |
|---|---|---|---|---|
| 1 | **Word state + % từ đã biết + “đánh dấu còn lại là biết” + Undo** | Lute, Lector, LingKuma, LWT fork | Lấp khoảng trống lớn nhất của reader: hiện chỉ tô từ đã lưu, không biết mình đã biết bao nhiêu % một cuốn sách. Thuần TS + localStorage, không server, không AI. Là nền cho gợi ý “vừa sức”. | M |
| 2 | **Dùng lemma hint có sẵn của EWA + wordfreq offline + book-stats + xếp từ mới theo Zipf** | wordfreq, textstat, LWT, Readest | Đo trên catalog: `Sentence.words` chứa **lemma** (`was→be`, `lived→live`), phủ 94,31% token; coverage từ điển tăng 83,9% → **94,8%**. Bundle top-50k Zipf + precompute 1.985 sách (≤500 KB gz) → xếp hạng “sách vừa sức” 95–98% (290/1.985 sách với top-5k). | S–M |
| 3 | **Nghe chép câu (Dictation) + chấm theo từ + Fix mode + lưu từ sai vào Sổ từ** | Lector, earthworm, word-atlas, Echo Loop | Dùng đúng MP3 + `audioStart/audioEnd` đã có; lấp khoảng trống “đầu ra cấp câu / phản hồi cấp từ” mà 12 game hiện tại không có. 2 nhóm nghiên cứu độc lập cùng đề xuất P0. | M |
| 4 | **Lemma/variant lookup** (`went→go`, `studies→study`, `running→run`) | Readest, SubTap, Yomitan | Rẻ, sửa ngay lỗi tra trượt từ biến thể; làm `isSaved` sáng đúng từ đã lưu dạng khác. Exact match vẫn thắng trước. | S |
| 5 | **Xuất Anki: MiningDialog xem/sửa trước → TSV/CSV (chống trùng, dấu đã xuất)** | asbplayer AnkiDialog, word-atlas CSV, Lute/LinguaCafe | Nối sổ từ với Anki mà không cần server; bắt đầu bằng TSV từ Sổ từ, nâng dần thành dialog mining. | S–M |
| 6 | **FSRS-6 (`ts-fsrs@5.4.2`) + 4 nút + review log + migration** | ts-fsrs, word-atlas, obsidian-SRS | Sửa lỗi thật: từ `masteryLevel ≥ 3` bị loại khỏi `countDueWords`/`selectDueWords` **vĩnh viễn**. Good chain hiện tại 3→8→22 ngày rồi dừng; FSRS-6 3→14→57→180 và vẫn ôn. | M (3–5 ngày) |
| 7 | **Shadowing report: align từ (lemma) + completeness + pace + weak words** | SpeakCoach, Echo Loop | Không gọi AI; nâng `evaluateSpokenSentence` (đang chỉ có score/word match) thành báo cáo có 4 chỉ số, chip từ yếu. Không được gọi là “điểm phát âm” khi chưa có phoneme. | S |
| 8 | **Tutor contract + JSON validation**: CEFR/register bất biến, trả lời trước – sửa ≤1 lỗi, correction tách riêng, schema validate | dialekt, sprigo, LexiLingo | Prompt hiện chỉ xin `score/feedback/improved`; thêm cấu trúc lỗi + ví dụ sửa + kiểm tra span. Rẻ, chỉ sửa prompt/schema/UI. | S–M |
| 9 | **Spell feedback từng ký tự + diff + chấp nhận biến thể UK/US** | qwerty-learner, word-atlas | `spell` hiện so khớp `===` sau Enter; sửa nhỏ nhưng tăng chất lượng phản hồi lỗi rõ rệt. | S–M |
| 10 | **SRT/VTT + audio local + offset/extend/link-next** | SubTap, Echo Loop | Mở rộng nội dung ngoài EWA mà không cần server; dùng lại reader + luyện nghe. P1 nếu cần “mang nội dung của bạn vào”. | M–L |
| 11 | **AnkiConnect + audio clip + offline queue** | asbplayer, Fushi, VocabSieve | Nâng cấp sau TSV: preflight trùng, dialog 4 lựa chọn, gắn clip câu; fallback TSV. | M |

**Không nên làm ngay:** browser extension ([immersion](immersion.md) §5), local LLM/STT/TTS hay chấm phoneme bằng model nặng ([speaking-ai](speaking-ai.md) §4), thêm coin/streak/leaderboard (đã đủ dày — [gamification](gamification.md) §5), self-host stack kiểu LinguaCafe/Lector.

---

## 1. LinguaFlow đang ở đâu so với OSS

### 1.1 Điểm mạnh (khó repo OSS nào có đủ)

- **Nội dung:** 1.985 sách song ngữ / 405.933 câu; 17.159 từ điển EWA; ~97% câu có mốc `audioStart/audioEnd` + MP3 stream; 19 section / 1.608 bài / 27.459 exercise; Memento 102 màn; 105 hội thoại; 34 chủ đề AI tutor.
- **Học tập:** đọc song ngữ + tap-to-lookup (offline → AI fallback); dịch câu; giải thích câu AI; TTS/MP3 đồng bộ câu; luyện nghe lặp câu / shadowing / ghi âm; SRS + cloze; 4 kiểu luyện từ; 12 mini-game; XP/coin/streak/thành tích; tutor AI; nhắc học Android.
- **Kỹ thuật:** React 19 + TS strict, local-first (localStorage), Supabase tuỳ chọn (RLS, Edge Functions, sync 2 chiều), Capacitor Android + native plugin (TTS, SpeechRecognizer, nhắc học), catalog tĩnh remote-first, cập nhật APK, pipeline crawl/verify hằng ngày.
- **Kết luận:** đa số repo OSS chỉ làm tốt 1–2 mảng (reader, mining, SRS, listening). Không repo nào trùng toàn bộ. LinguaFlow mạnh về nội dung + gamification + AI + mobile, yếu về **chiều sâu học tập**: trạng thái từ, đầu ra luyện câu, SRS, phản hồi lỗi từng từ.

### 1.2 Khoảng trống so với OSS (đã kiểm bằng đọc code)

| Khoảng trống | LinguaFlow hiện tại | OSS đã giải |
|---|---|---|
| Trạng thái từ ngoài sổ từ | chỉ `SavedWord` + `masteryLevel 0–3`; chưa có known/ignored; chưa có % bao phủ | Lute status 0/1–5/98/99 + `%unknown`; Lector `knownWords` 7 state + “mark remaining”; LingKuma status 0–5; asbplayer tô token theo trạng thái Anki |
| Tra biến thể từ | `normalizeWord` + exact key; “went”, “studies”, “running” dễ trượt | Readest `buildLookupCandidates` (lemma/hoa-thường/NFC); SubTap lemmatizer 2 tầng; Yomitan deinflection tiếng Anh |
| Nghe chép câu | chỉ `repeat` + `shadowing` | Lector dictation (LCS diff, pass 0.75); earthworm gõ câu + Fix mode; word-atlas; Echo Loop |
| Xuất Anki | chưa có | asbplayer `AnkiDialog` preview; Fushi/Lute/LinguaCafe AnkiConnect; word-atlas CSV |
| SRS | SM-2 rút gọn, 2 nút, không log; từ mastery ≥3 bị loại khỏi due **vĩnh viễn** (`spacedRepetition.ts:26,36`) | FSRS-6 (`ts-fsrs`), 4 nút, review log, leech, undo (Anki, word-atlas, obsidian-SRS) |
| Phát âm | `evaluateSpokenSentence` = LCS word-match (`score`/`passed`) | Echo Loop & SpeakCoach cũng word-match nhưng có completeness/pace/weak words; Azure/Gemini audio/Pronunciada cho phoneme |
| Tutor AI | 1 prompt → `score/feedback/improved`; không memory, không hợp đồng CEFR | dialekt (CEFR/register), sprigo (schema + memory), LexiLingo (answer-first, ≤1 lỗi), nihongo-dojo (memory) |
| Nhập nội dung | chỉ text dán + dịch AI; không phụ đề/EPUB/PDF | SubTap SRT/VTT; Lector/Readest EPUB/web; Echo Loop audio/video |
| Tiện ích đọc | tô từ đã lưu, dịch câu, outline | word explosion (LingKuma), WordLens gloss (Readest), hotkeys (Lute/Lector), occurrences history (Readest) |
| Gamification / active recall | đã rất dày | thiếu chủ yếu **đầu ra cấp câu** + **phản hồi lỗi cấp từ** (spell từng ký tự, Error Book, retry trong phiên) |

> Bằng chứng cho từng dòng nằm ở báo cáo chuyên đề tương ứng; riêng lỗi “mastered không bao giờ đến hạn” xem [srs.md](srs.md) §3.1–3.2.

---

## 2. Bản đồ các dự án OSS

### 2.1 Nhóm đọc sách / LingQ-like (so sánh trực tiếp nhất)

| Dự án | ★ | Stack | License | Đáng học gì | Chi tiết |
|---|---:|---|---|---|---|
| [LuteOrg/lute-v3](https://github.com/LuteOrg/lute-v3) | 1.668 | Python · Flask · SQLite | MIT | Term status 0/1–5/98/99, coverage mẫu 5 trang, multiword Aho-Corasick, hotkey toàn luồng, Anki export theo tiêu chí | [reading](reading.md) §3.1 |
| [heuwels/lector](https://github.com/heuwels/lector) | 65 | TS · Next.js · Hono · SQLite | AGPL-3.0 | `knownWords` 7 state, “mark remaining + Undo”, cloze→known, dictation LCS, offline queue, sync LWW | [reading](reading.md) §3.3 · [srs](srs.md) §4.6 |
| [simjanos-dev/LinguaCafe](https://github.com/simjanos-dev/LinguaCafe) | 1.500 | Vue · Laravel · MySQL · Redis · spaCy | GPL-3.0 | Stage −7..−1/0/1/2, SRS cân tải theo ngày, lemma spaCy, auto new→known khi xong chương | [reading](reading.md) §3.2 |
| [readest/readest](https://github.com/readest/readest) | 27.420 | TS · Tauri v2 · Next.js · foliate-js | AGPL-3.0 | WordLens inline gloss theo CEFR, lookup variant + lemma, vocab state, occurrences merge | [reading](reading.md) §3.4 |
| [lingkuma/LingKuma](https://github.com/lingkuma/LingKuma) | 131 | JS · MV3 extension | MIT | Status 0–5 + tô bằng CSS Custom Highlight, “word explosion” gom từ chưa biết trong câu, WebDAV sync | [reading](reading.md) §3.5 |
| [hajisensai/Fushi](https://github.com/hajisensai/Fushi) | 1.202 | Dart · Flutter · SQLite · FFI | GPL-3.0 | Immersion mobile-first: EPUB/video/audiobook, mining queue, Yomitan dict, ASR/OCR, Anki | [immersion](immersion.md) §3.3 |
| [ZuodaoTech/everyone-can-use-english](https://github.com/ZuodaoTech/everyone-can-use-english) | 40.101 | TS · Electron · React | GPL-3.0 | Lookup popover có history + context, AI lookup, chấm phát âm | [reading](reading.md) §3.6 |
| [HugoFara/learning-with-texts](https://github.com/HugoFara/learning-with-texts) | 257 | PHP | Unlicense | Công thức coverage: mẫu 2.000 token, unique, known = 5/98/99; ngưỡng ≥95 dễ / ≥85 vừa | [reading](reading.md) §3.6 |
| [koodo-reader/koodo-reader](https://github.com/koodo-reader/koodo-reader) | 29.207 | JS · Electron | AGPL-3.0 | Đọc đa định dạng, PopupDict nhiều nguồn, sync nhiều backend | [reading](reading.md) §3.6 |
| [GabrielDrapor/ovid](https://github.com/GabrielDrapor/ovid) | 67 | TS · Worker/D1/R2 | MIT | Đọc song ngữ theo đoạn, giữ HTML gốc, XPath alignment | [reading](reading.md) §3.6 |

### 2.2 Nhóm nghe/nói/shadowing, mining & AI tutor

| Dự án | ★ | Stack | License | Đáng học gì | Chi tiết |
|---|---:|---|---|---|---|
| [echo-loop/Echo-Loop](https://github.com/echo-loop/Echo-Loop) | 5.208 | Dart · Flutter | **PolyForm-NC** | LearningPlan 4 bước: 精听 → 跟读 → 盲听 → 复述; review 0/1/2/4/7/14/28; retell rubric; VAD thích nghi | [speaking-ai](speaking-ai.md) §3.1 |
| [asbplayer/asbplayer](https://github.com/asbplayer/asbplayer) | 1.565 | TS · WXT extension | AGPL-3.0 | `AnkiDialog` preview→export, 4 export mode, token status theo Anki, auto-pause, audio clip | [immersion](immersion.md) §3.1 |
| [yomidevs/yomitan](https://github.com/yomidevs/yomitan) | 3.000 | JS · extension | GPL-3.0 | Deinflection tiếng Anh, zip dictionary schema, Anki note builder, duplicate indicator | [immersion](immersion.md) §3.2 |
| [cuixueshe/earthworm](https://github.com/cuixueshe/earthworm) | 11.347 | TS · Nuxt/Vue + NestJS | AGPL-3.0 | Gõ cả câu, chấm từng từ, Fix mode chỉ bắt gõ lại từ sai, gợi ý sau 3 lần sai, dictation tốc độ | [gamification](gamification.md) §3.1 |
| [designfuchen/word-atlas](https://github.com/designfuchen/word-atlas) | 6.049 | TS · React 19 · Vite | MIT (code), CC BY 4.0 (data) | FSRS-6 bằng ts-fsrs, rating theo thời gian/gợi ý, retry 4 câu sau, diff LCS, UK/US, Anki CSV | [srs](srs.md) §4.2 · [gamification](gamification.md) §3.3 |
| [RealKai42/qwerty-learner](https://github.com/RealKai42/qwerty-learner) | 24.222 | TS · React + Vite | GPL-3.0 | So ký tự tức thời, lưu `LetterMistakes`, Error Book, review 60/40, ẩn chữ kiểu dictation | [gamification](gamification.md) §3.2 |
| [HaujetZhao/SubTap](https://github.com/HaujetZhao/SubTap) | 38 | JS · PWA | MIT | SRT/VTT/ASS, click-to-read, lemmatizer 2 tầng, 7 cấp từ vựng, offset/extend/link-next | [immersion](immersion.md) §3.5 |
| [FreeLanguageTools/vocabsieve](https://github.com/FreeLanguageTools/vocabsieve) | 559 | Python · Flask | GPL-3.0 | Dialog chống trùng 4 lựa chọn, AnkiConnect audio/picture, lemmatizer | [immersion](immersion.md) §3.6 |
| [tangshimin/MuJing](https://github.com/tangshimin/MuJing) | 4.986 | Kotlin · Compose Desktop | GPL-3.0 | Auto-pause theo caption, replay; APKG creator có nhưng chưa nối UI | [immersion](immersion.md) §3.4 |
| [TideSparrow/shadowing-english](https://github.com/TideSparrow/shadowing-english) | 60 | Dart | MIT | Ghi PCM + waveform, so bản ghi/câu mẫu, daily review | [speaking-ai](speaking-ai.md) §3.2 |
| [alisolphp/EchoTalk](https://github.com/alisolphp/EchoTalk) | 31 | TS | MIT | Chia cụm câu, tăng tốc, auto-skip trong vòng shadowing | [speaking-ai](speaking-ai.md) §3.3 |
| [cristianodabc/dialekt](https://github.com/cristianodabc/dialekt) | 23 | Elixir | Apache-2.0 | Hợp đồng CEFR/register, phân loại input, feedback 3 nhánh | [speaking-ai](speaking-ai.md) §3.4 |
| [ozerozdas/sprigo](https://github.com/ozerozdas/sprigo) | 69 | TS | MIT | JSON schema, memory `{add,update,forget}`, handsfree voice commands, CEFR local | [speaking-ai](speaking-ai.md) §3.5 |
| [InfinityZero3000/LexiLingo](https://github.com/InfinityZero3000/LexiLingo) | 51 | Python | MIT | Answer-first, ≤1 lỗi/lượt, correction card riêng, difficulty ramp | [speaking-ai](speaking-ai.md) §3.6 |
| [ayameira/nihongo-dojo](https://github.com/ayameira/nihongo-dojo) | 18 | Python | AGPL-3.0 | Memory 2 tầng (facts + compaction), Anki sync | [speaking-ai](speaking-ai.md) §3.7 |
| [OpenPronounce/OpenPronounce](https://github.com/OpenPronounce/OpenPronounce) | 282 | Python | AGPL-3.0 | Chấm âm vị self-hosted, 7 ngôn ngữ (nhưng Wav2Vec2 1,2 GB/checkpoint) | [speaking-ai](speaking-ai.md) §4 |
| [moglearn/pronunciada](https://github.com/moglearn/pronunciada) | 83 | Python/C++/WASM | Apache-2.0 | Chấm âm vị on-device, model 52 MB, 10 ngôn ngữ — ứng viên R&D duy nhất | [speaking-ai](speaking-ai.md) §4 |

### 2.3 Thư viện & dữ liệu dùng trực tiếp

| Dự án | ★ | License | Dùng để |
|---|---:|---|---|
| [open-spaced-repetition/ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | 922 | MIT | FSRS-3..7 scheduler; bản 5.4.2 (FSRS-6) bundle 6,7 KB gzip, 0 runtime dep |
| [open-spaced-repetition/free-spaced-repetition-scheduler](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler) | 756 | MIT | Lý thuyết DSR (chỉ README, không code) |
| [ankitects/anki](https://github.com/ankitects/anki) | 33.558 | AGPL-3.0-or-later | Spec hành vi: leech, undo, steps, fuzz, daily limit |
| [ankidroid/Anki-Android](https://github.com/ankidroid/Anki-Android) | 12.487 | GPL-3.0 | Nhãn khoảng cách trên 4 nút, undo Snackbar |
| [st3v3nmw/obsidian-spaced-repetition](https://github.com/st3v3nmw/obsidian-spaced-repetition) | 2.641 | MIT | `sm2ScheduleToFsrsCard` — mẫu migration SM-2 → FSRS |
| [mengxi-ream/read-frog](https://github.com/mengxi-ream/read-frog) | 10.732 | GPL-3.0 | AI translation/reading aid (không phải mẫu local-first; chỉ tham khảo) |
| [rspeer/wordfreq](https://github.com/rspeer/wordfreq) | 1.787 | Apache-2.0 (code) + CC-BY-SA-4.0 (data) | Zipf 0–8 + top-N list; dữ liệu đóng băng 2021; bundle top-50k (~vài trăm KB gz) |
| [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) | 1.615 | MIT (code) + CC-BY-SA-4.0 (data) | `en_50k.txt` 622 KB — baseline nhẹ nếu không dùng wordfreq |
| [textstat/textstat](https://github.com/textstat/textstat) | 1.397 | MIT | Flesch-Kincaid / Flesch Reading Ease / ASL; chỉ cần port 2–3 công thức sang TS |
| [cmusphinx/cmudict](https://github.com/cmusphinx/cmudict) | 844 | CMU BSD-style | 126.052 headword; đếm âm tiết; fallback ARPAbet (không phải IPA) |
| [openlanguageprofiles/olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj) | 239 | không có file LICENSE; cite + thương mại; C1/C2 CC-BY-SA-4.0 | 8.845 headword; chỉ lấp 1.083/6.635 từ EWA thiếu CEFR — không ghi đè nhãn EWA |
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | 16.680 | Apache-2.0 | Runtime TTS/ASR/aligner offline cho Android; AAR 53,2 MB + model — chỉ P2, tải rời |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | 56.191 | MIT | ASR offline; tiny 75 MiB / ~273 MB RAM; không phải chấm phát âm |
| [tatuylonen/wiktextract](https://github.com/tatuylonen/wiktextract) | 1.315 | MIT (code) + CC-BY-SA-4.0/GFDL (data) | Nguồn từ điển giàu nhưng kaikki English JSONL 3,2 GB — chỉ ETL offline |
| [first20hours/google-10000-english](https://github.com/first20hours/google-10000-english) | 4.513 | LDC — chỉ học tập/cá nhân/nghiên cứu | **Không bundle**; sao cao ≠ license rõ |
| [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | — | GPL-3.0 | Không nhúng APK; nếu dùng giọng Piper thì qua sherpa-onnx (Apache-2.0) + kiểm license model |

### 2.4 Nhận xét nhanh

- **Không có đối thủ OSS trùng toàn bộ LinguaFlow.** Gần nhất về reader/LingQ là Lector + LingKuma + Lute; về nghe/nói là Echo Loop; về active recall là earthworm + word-atlas; về SRS là Anki/ts-fsrs. Tất cả đều thiếu catalog khóa học + game + AI tutor như LinguaFlow.
- **Đa số OSS là self-host web, desktop hoặc app video** (LinguaCafe, Lector, Lute, Readest, everyone-can-use-english, Fushi) — không hợp kiến trúc static-catalog + Android WebView của LinguaFlow. Chỉ nên học **ý tưởng/thuật toán**, không bê kiến trúc.
- **Repo nhiều sao không đồng nghĩa đáng copy**: Readest/Koodo (27–29k★) là ebook reader chung, không có word-state/learning loop; earthworm 11k★ nhưng bản OSS tại commit khảo sát chỉ có 2 mode (README nhắc FSRS/6 mode nhưng code không có); Echo Loop 5k★ nhưng license Noncommercial.
- **Mỏ neo chất lượng thấp nhưng ý tưởng cao**: Lector (65★), LingKuma (131★), SubTap (38★), shadowing-english (60★), sprigo (69★) — nhỏ, mới, đọc code nhanh; nhiều idea tốt.

---

## 3. So sánh cách triển khai — 7 bài học lớn

### 3.1 Trạng thái từ & độ phủ: “biết từ nào” quan trọng hơn “lưu từ nào”

| Hệ thống | Mô hình trạng thái | Đo coverage |
|---|---|---|
| Lute | 0 unknown; 1–5 new→learned; 98 ignored; 99 well-known; key lowercase surface + multiword riêng | mẫu 5 “trang” quanh vị trí đọc, đếm unique, `%unknown`; cache `bookstats` |
| LinguaCafe | stage −7..−1 đang học, 0 learned, 1 ignored, 2 new | đếm unique theo chương/sách (known/highlighted/new), không % |
| Lector | `knownWords` 7 trạng thái (new, level1–4, known, ignored) **tách** khỏi `vocab` | đếm theo state; “mark remaining as known” + Undo; cloze 100 → known |
| Readest | vocab: none/learning/mastered; WordLens theo hạng tần suất | không phải known-word coverage; có occurrences (tối đa 20 câu) merge LWW |
| LingKuma | 0 mới, 1–4 đang học, 5 known | tô màu theo status; không coverage |
| LWT fork | 1–5, 98 ignored, 99 known | mẫu 2.000 token, unique; `known/total`; ≥95 dễ, ≥85 vừa; ignored tính là known (đừng bê nguyên) |
| asbplayer | trạng thái từ lấy từ Anki/WaniKani/local, tô token + thống kê hiểu | comprehension stats theo media |
| **LinguaFlow** | `SavedWord` + `masteryLevel 0–3`; không có known/ignored | chưa có; `mastery≥3` chỉ dùng để đếm “đã thuộc” |

**Điểm chung:** app LingQ-like đều có một tập trạng thái từ **riêng khỏi sổ từ**, reader tô màu theo trạng thái, người dùng đổi trạng thái bằng một phím/bấm, và từ mới tự có trạng thái “chưa biết” ngay khi render (Lute tạo term status 0 khi gặp từ lần đầu).

**Ba lựa chọn cho LinguaFlow:**
1. Gắn state vào `SavedWord` (chỉ biết từ đã lưu) — không đủ, vì “đã biết” không đồng nghĩa “muốn lưu”.
2. Tạo `wordStates` riêng, `SavedWord` = đang học; state `known`/`ignored` có timestamp; LWW + tombstone như Lector/Readest.
3. Bê nguyên mô hình 99 trạng thái của Lute — thừa cho một cặp Anh→Việt.

→ Chọn (2). **Key nên là lemma** (không phải surface): EWA `Sentence.words` đã cho lemma (`was→be`, `lived→live`, `said→say`), phủ 94,31% token, 99,5% câu có hint. Coverage theo lemma: từ điển EWA 94,8% thay vì 83,9%. Lưu ý hint nhiều từ (phrasal/idiom, 3,1% token) được bỏ qua khi đo; 5,7% token không hint → fallback surface.

**Công thức đề xuất** (chốt từ [ecosystem.md](ecosystem.md) §4):
```text
known(t) = wordState[lemmaHint(t) ?? surface(t)] == known
coverage(B) = Σ token known / Σ token
i+1 band     = 95% ≤ coverage ≤ 98%; rank = inBand first, |cov − 0.965|, FK, tokens
```
- Mẫu 2.000 token trải đều (LWT) cho tính động nhanh; precompute `book-stats` cho toàn bộ 1.985 sách (tokens, types, cov2k/3k/5k, FK/FRE/ASL) (ecosystem §4 P0).
- Ngưỡng nhãn: ≥95% “Dễ”, ≥85% “Vừa sức” (LWT) — hoặc dải i+1 95–98%.
- **Đừng** tính `ignored` là known (LWT gộp 98/99 — nếu bê nguyên sẽ thổi phồng coverage); tách riêng.
- **Đừng** tự động new→known khi xong chương (LinguaCafe); chỉ “mark remaining” sau confirm, có Undo (Lector).
- **Khai thác sẵn:** WordLens/Readest cho thấy inline gloss theo tần suất; nhưng pack en-vi 9.679 mục là CC-BY-SA-4.0 → nếu dùng phải attribution + share-alike; có thể bắt đầu bằng field `cefr` có sẵn của EWA (10.524/17.159 mục).
- Liên kết vòng đời: `masteryLevel === 3` → ghi `known` (trừ ignored) (Lector). `ignored` có thể filter khỏi due.

### 3.2 Lịch ôn: SM-2 rút gọn đang có lỗi; FSRS là đường nâng cấp đã có sẵn

**Hiện trạng** (`src/lib/spacedRepetition.ts`): 2 nút nhớ/quên; ease ±0,1/−0,2; `interval *= ease`; mastery 0–3; trần 180 ngày; không log/undo/leech. **Lỗi:** `countDueWords` và `selectDueWords` lọc `masteryLevel < 3` ⇒ từ “thành thạo” **không bao giờ quay lại**. Ngoài ra `syncMerge.pickFartherWord` giả định “due xa hơn = tiến độ cao hơn”.

| Sau lần | SM-2 hiện tại (mô phỏng đúng code) | FSRS-6 (`ts-fsrs@5.4.2`, short-term off) |
|---|---|---|
| 1 | 3 ngày (ease 2.6, mastery 1) | 3 ngày |
| 2 | 8 ngày (ease 2.7) | 14 ngày |
| 3 | 22 ngày (ease 2.8, mastery 3 → **hết due**) | 57 ngày |
| 4 | không bao giờ ôn | 180 ngày (chạm trần) |

Preview từ mới: Again 1 ngày · Hard 2 · Good 3 · Easy 8. Các cách làm khác: LinguaCafe dùng thang stage −7..−1 và chọn ngày ôn **ít từ nhất**; Lector cố định 0/25/50/75/100 → 0/1/3/7/14 ngày; word-atlas dùng `ts-fsrs` + tự chấm theo thời gian/gợi ý; obsidian-SRS có `sm2ScheduleToFsrsCard` để migration; Anki là spec hành vi (leech, undo, steps, fuzz).

**Chọn gì:** `ts-fsrs@5.4.2` (FSRS-6, MIT, 0 runtime dep, **6,7 KB gzip**). Không lấy v6.0.1 mặc định: API mới, FSRS-7, Node ≥24, 16,8 KB gzip, Good thẻ mới 4,78 ngày/Easy 53,87 ngày — để P2. Cấu hình: `request_retention: .9`, `maximum_interval: 180`, `enable_fuzz: false`, `enable_short_term: false`.
- **Migration:** mastery 0→New; 1..3→Review; stability = intervalDays; difficulty = clamp(10 − ((ease−1.3)/1.7)×9, 1, 10); last_review = due − interval; giữ 4 field cũ được derive; bump `saved_words` local v2 + giữ v1 read-only; idempotent.
- **Schema/log:** `SavedWord.srs` + `srsUpdatedAt` + `srsSchema`; `linguaflow.review_logs.v1` (cap 5000); cloud: cột `srs jsonb`, `srs_updated_at`, bảng `word_review_logs` (uuid client, append-only). **Bỏ `pickFartherWord`**: FSRS lượt quên làm due gần lại → “xa hơn = tốt hơn” sai; dùng LWW theo `srsUpdatedAt` + union log theo id; log key `normalized_word` (id local ≠ id cloud).
- **4 nút** Again/Hard/Good/Easy + nhãn interval từ `repeat()`; quiz bản đầu map sai→Again, đúng→Good; P1 timing/hint; re-queue từ sai sau 4 câu, tối đa 2 lần (word-atlas).
- **P1:** undo (`rollback`), leech `lapses ≥ 8` chỉ gắn cờ “Từ khó” (không auto-suspend), trueRetention/forecast/retrievability, daily limit (new 10–20, review 100–200), fuzz + retention setting, cloze card riêng.
- **Công sức:** 3–5 dev-days cho P0 (700–1.000 LOC + 1 migration); rủi ro nhất là migration + sync. Dùng feature flag `srsEngine: "sm2" | "fsrs"` để rollback.
- **Không nên:** tự viết FSRS-lite; dùng v6 mặc định; tin FSRS sửa được thẻ kém/cloze mơ hồ.

### 3.3 Tra từ & tiện ích đọc: “candidate pipeline” thay vì exact match

- **Readest** (`buildLookupCandidates`): original → lower → Capitalize → UPPER → NFC/NFD → lemma tiếng Anh → bỏ dấu Latin; exact thắng trước. Lemmatizer = bảng bất quy tắc + suffix, cố tình “over-generate” để từ điển kiểm chứng.
- **SubTap**: lemmatizer 2 tầng + xử lý nhập nhằng `put/pull/putt`; **Yomitan**: bộ deinflection tiếng Anh (past/-ing/3rd person/plural/comparative/phrasal verb).
- **LinguaFlow**: `lookupDictionaryWordDetailed` chỉ tra `normalizeWord(raw)` exact → “went/studies/running” trượt nếu không có hint. Đề xuất: thử exact → candidates (hoa/thường/NFC/NFD) → lemma rules → strip dấu; **exact luôn trước**; không cần thêm thư viện (SubTap MIT để tham khảo, hoặc tự viết bảng bất quy tắc + suffix).
- **Đừng quên lemma hint**: 94,31% token trong câu EWA đã có lemma → dùng cho `isSaved` (từ đã lưu `run` sáng cả `running`), wordStates, coverage. `SavedWord` có thể thêm `lemma` + alias (P1).
- **Word explosion** (LingKuma): bấm câu → gom mọi từ chưa biết (status 0–4) + nghĩa + dịch cả câu trong một popup. LinguaFlow đã có `SentenceExplainSheet`; thêm danh sách “Từ mới trong câu” dùng `Sentence.words` + từ điển offline, không gọi AI thêm.
- **Lịch sử ngữ cảnh** (Readest): mỗi từ lưu tối đa 20 occurrence (câu, sách, vị trí) merge union; hiện “Xuất hiện ở N câu”. LinguaFlow mới có một `contextSentence` + `bookId`.
- **WordLens** (Readest): inline gloss theo CEFR A1–C2 → cutoff hạng `[1000, 2000, 4000, 8000, 14000, 24000]`; `known/ignored` không gloss, `learning` luôn gloss; data en-vi 9.679 mục/0,65 MB (CC-BY-SA 4.0) hoặc dùng field `cefr` sẵn có của EWA. Cân nhắc P1/P2; đừng gắn nhãn “đã biết” cho gloss.
- **Hotkey** (Lute/Lector): K=known, X=ignore, S=lưu, Esc=đóng, 1–5 đổi level; bỏ qua khi focus input/textarea. Rẻ, tăng tốc đọc desktop.
- **Multiword** (Lute Aho-Corasick, LingKuma, Readest phrase hint): quét cụm đã lưu dài nhất; P2.

### 3.4 Nghe/nói/shadowing: thiếu “đầu ra” và phản hồi có cấu trúc

**Echo Loop là sách giáo khoa** (5.208★, PolyForm-NC — chỉ học ý tưởng): LearningPlan 4 bước **精听 → 跟读 → 盲听 → 复述** (nghe kỹ → nhại → nghe mù → kể lại), review câu theo mốc 0/1/2/4/7/14/28 ngày, `KeywordRatio` giảm dần theo giai đoạn, retell rubric 5 loại lỗi, state machine `Idle → PlayingPrompt → Recording → WaitingInterval → WaitingForUser → SentenceCompleted`, VAD thích nghi.

**LinguaFlow đang có:** `repeat`, `shadowing` (gap = 1,3× thời lượng câu, clamp 2–20 s; tối đa 5 lượt/2 vòng), ẩn chữ, ghi âm MediaRecorder 1 take, pause/resume, wake lock.
**Thiếu:** dictation, blind listening, retell, ôn câu khó/ngắt quãng, resume phiên nghe, VAD/waveform, weak-word report.

| Việc | Cách làm | Repo |
|---|---|---|
| Nghe chép | gõ cả câu; LCS diff theo từ; pass ≥75%; 3 lần nghe lại; tốc độ 1/0,75/0,5; từ sai gõ lại (Fix mode); sai 3 lần hiện đáp án | Lector, earthworm, word-atlas |
| Chấm nói | `evaluateSpokenSentence` hiện chỉ `score` + `words[].matched` (LCS) | SpeakCoach: aligned words (lemma), completeness, pace, overall 0,4/0,25/0,2/0,15; weak words; **không tuyên bố phoneme** |
| Ghi âm | frame 20 ms RMS, 36 bin, threshold `max(0.015, 0.14×peak)`, pause ≥200 ms, auto-stop sau 1–1,5 s im lặng; waveform | SpeakCoach, shadowing-english |
| Phát âm | Web Speech (mặc định, word match) · Gemini audio BYOK (nhận xét định tính) · Azure BYOK (phoneme/IPA, F0 5h/tháng) · Pronunciada 52 MB on-device (R&D) · OpenPronounce/GOPT/HuBERT (quá nặng) | speaking-ai §4 |

**Đề xuất:** (a) thêm mode **dictation** vào `listeningMode.ts` + sheet; (b) mở rộng `evaluateSpokenSentence` thành report 4 chỉ số + weak words, nhãn trung thực “ước lượng theo từ”; (c) P1: blind listen + retell + câu khó SRS + VAD/waveform; (d) giữ boundary rAF hiện có của `useListeningPractice` (tốt hơn polling caption của MuJing); (e) không copy VAD ONNX/auto-align vì catalog đã có `audioStart/audioEnd` cho ~97% câu.

### 3.5 AI tutor: “hợp đồng” + JSON validation + memory

- Hiện tại `ai.ts#reviewTutorAnswer` chỉ một prompt xin `score/feedback/improved`; không có schema validation; các hàm khác dùng `JSON.parse` tự do.
- **dialekt**: CEFR bất biến (A1 ~500 từ, câu ngắn…), register formal/informal, phân loại input, giữ câu gốc + Correction riêng.
- **LexiLingo**: “trả lời điều người học vừa nói trước”, sửa tối đa 1 lỗi/lượt, correction card riêng, difficulty ramp; nhưng README nói HuBERT còn route chấm trả `phoneme_scores: {}` → phải đọc code, đừng tin README.
- **sprigo**: JSON schema, loose parse, retry 1 lần, timeout ngắn; memory `{add, update, forget}` (cap 50, inject 10, evict theo hits); `handsfree.ts` voice commands thuần local (`repeat`, `slower`, `stop`, `what does X mean`), khớp cả câu, không gọi model.
- **nihongo-dojo**: memory 2 tầng — facts + compaction 30 message → tóm tắt 10 cũ; cảnh báo vì nhồi toàn vocab vào prompt.
- **Đề xuất P0:** thêm validator/loose-parse (zod hoặc tự viết; Gemini `responseSchema` nếu khả dụng), clamp score, cắt field dài, retry 1 lần khi JSON hỏng; prompt contract (level + register; answer → correction → note; ≤1 lỗi; span phải khớp câu).
- **P1:** memory (opt-in, localStorage, xoá được); voice commands; retell review (keyPoints + corrections 5 loại); quiz lỗi lặp; recap cuối phiên 1 call; cache theo hash.
- **Không:** gửi toàn bộ history, để LLM tự chấm level/phát âm, ghi âm/cloud không consent.

### 3.6 Active recall & gamification: “phần thưởng” đã dư, thiếu “đầu ra câu + sửa lỗi từ”

- **earthworm**: gõ cả câu → chấm từng từ → Fix mode bắt gõ lại đúng từ sai → gợi ý sau 3 lần sai; dictation 0,5–2x; course JSON câu tăng dần. Bản OSS tại commit khảo sát chỉ 2 mode (README nhắc FSRS/6 mode không có trong code).
- **word-atlas**: FSRS-6 + rating theo thời gian/gợi ý, chỉ tính lần trả lời đầu, câu sai chèn lại sau 4 câu ở dạng khác, diff LCS từng ký tự, chuẩn UK/US, Anki CSV, placement 18 câu.
- **qwerty-learner**: so ký tự tức thời, `LetterMistakes`, Error Book; ôn theo trọng số 0,6×lỗi + 0,4×gần đây; ẩn chữ kiểu dictation.
- **LinguaFlow** đã có 12 game, combo, XP/coin/streak, daily challenge, achievements, shop, rank, onboarding CEFR. `mistakes` chỉ lưu index exercise; `spell` so `===`; `VocabTrainingSession` so exact; không retry trong phiên.
- **Đề xuất:** Dictation (3.4) + **Fix mode**; nâng `spell` (feedback từng ký tự, diff, UK/US; sai 1 chữ vẫn chưa qua nhưng hiện gợi ý); **lưu từ sai vào Sổ từ**; retry trong phiên sau 4 câu; Error Book; Today plan “ôn trước – 5 từ mới”; placement 15–18 câu (P2). **Không** thêm coin/streak/leaderboard.

### 3.7 Dữ liệu tần suất, CEFR/readability & tiếng nói offline

**Phát hiện lớn nhất:** EWA `Sentence.words` có **lemma**, không phải surface: 4.119.434/4.368.166 token (94,31%) khớp; 403.869/405.933 câu (99,5%) có `words`. Coverage từ điển EWA tăng 83,89%→94,75%; top-3.000 wordfreq 85,53%→87,50%. → Không cần lemmatizer ngoài cho coverage; nhưng vẫn nên có lemma fallback cho dictionary và `SavedWord`.

| Thứ | Nguồn | Số liệu / đề xuất |
|---|---|---|
| Tần suất | **wordfreq** (1.787★; Apache-2.0 code, **CC-BY-SA-4.0 data**, frozen 2021) | top-50k Zipf; bundle tĩnh ≤500 KB gz; xếp từ mới theo Zipf; baseline topN theo level (A1 3k, A2/B1 5k, B2 10k) |
| i+1 | công thức coverage | dải 95–98%; top-3.000 → 86 sách; top-5.000 → 290 sách (105 A1, 116 A2, 52 B1, 17 B2); median 23 từ mới/sách |
| Readability | **textstat** (MIT) + **CMUdict** | port FK/FRE/ASL; FK trung bình tăng A1 1,76 → B2 6,18; Pearson với level 0,707 — chỉ là “độ khó ước tính”, **không phải CEFR**; CMUdict 126.052 headword; bù 229/413 từ thiếu IPA → phủ 98,9% hợp lại — ARPAbet, không phải IPA |
| CEFR | EWA có sẵn 10.524/17.159; **CEFR-J** (239★) chỉ lấp 1.083/6.635 | CEFR-J có điều khoản cite/thương mại; C1/C2 CC-BY-SA-4.0; không ghi đè nhãn EWA (khớp 43,9% đúng / 88,1% ±1) |
| TTS/ASR offline | **sherpa-onnx** (16.680★, Apache-2.0), whisper.cpp (56.191★, MIT) | chỉ P2, native plugin + voice pack tải riêng: AAR 53,2 MB, Piper int8 21,1 MB, Kokoro int8 103,2 MB, whisper tiny 75 MiB/~273 MB RAM; APK hiện 95,3 MB → **không nhồi vào base APK** |
| Từ điển | EWA 17.159 mục (16.746 IPA) | wiktextract/kaikki 3,2 GB quá nặng; Tatoeba chỉ 23.285 cặp eng–vie; google-10000 license LDC — không bundle |

**Readability & xếp hạng “vừa sức”** dùng được để sắp thư viện, gợi ý sách; không gọi FK là CEFR. **Wordfreq/CMUdict/CEFR-J** cần thêm mục ghi công trong app (P0: trang “Giấy phép dữ liệu” + NOTICE offline).

---

## 4. Đề xuất áp dụng — backlog hợp nhất

Ưu tiên theo giá trị/công sức cho LinguaFlow 0.35.1. Công sức: S ≤ 1 ngày · M 2–4 ngày · L ≥ 1 tuần (một dev quen code). Tiêu chí chấp nhận chi tiết nằm trong bảng của từng báo cáo chuyên đề.

### 4.1 Đợt 1 — P0: làm ngay (1–2 tuần; chủ yếu TS/localStorage, không đổi schema sync)

| # | Việc | Nguồn | Công sức | File chính |
|---|---|---|---|---|
| A1 | **Word state + coverage**: `wordStates {known, ignored}` tách khỏi `SavedWord`; key = lemma hint (fallback surface); tô/nhãn theo trạng thái; `known%` ở BookDetail/Library | reading P0-1/2 · ecosystem #2 · LingKuma/asbplayer | M | `src/lib/wordStates.ts` (mới), `storage.ts`, `syncMerge.ts`, `cloudSync.ts`, `SentenceRow.tsx`, `ReaderView.tsx`, `BookDetailView.tsx`, `LibraryView.tsx` |
| A2 | **“Đánh dấu từ mới còn lại là đã biết” + Undo** (confirm số unique; không tạo SavedWord; trả snapshot khi Undo) | reading P0-3 | S | `ReaderView.tsx`, `ReaderOutlineSheet.tsx`, `storage.ts` |
| A3 | **wordfreq offline + book-stats + Zipf + trang giấy phép dữ liệu**: top-50k (≤500 KB gz) + precompute 1.985 sách (tokens/types/cov2k-3k-5k/FK/FRE/ASL) + sort từ mới theo Zipf + NOTICE | ecosystem P0 #1,3,4,5 | S–M | `scripts/` (mới), `public/catalog/appewa/`, `dictionary.ts`, `BookDetailView.tsx`, Settings |
| A4 | **Lemma/variant lookup**: exact → hoa/thường/NFC/NFD → lemma rules → strip dấu; `isSaved`/wordStates khớp theo lemma; exact thắng trước | immersion P0-1 · reading P1-1 | S | `src/lib/text.ts`, `dictionary.ts`, `tokenizer.ts`, `WordLookupSheet.tsx`, `SentenceRow.tsx` |
| A5 | **Dictation + Fix mode + lưu từ sai**: nghe câu → gõ lại → LCS diff theo từ → chỉ xoá từ sai → gõ lại; pass ≥75%; replay giới hạn; tốc độ 0,5–1,25×; lưu từ sai vào Sổ từ | gamification P0 #1–3 · Lector | M | `listeningMode.ts`, `useListeningPractice.ts`, `useBookAudio.ts`, `ListeningPracticeSheet.tsx`, `DictationSheet.tsx` (mới), `src/lib/dictation.ts` (mới) |
| A6 | **Shadowing report**: align từ (lemma, LCS) + completeness + pace + weak words; giữ `score` cũ tương thích; không gọi mạng | speaking-ai P0 #1 | S | `stt.ts`, `ExerciseCards.tsx`, `TutorView.tsx`, `PracticeHud.tsx` |
| A7 | **Tutor contract + JSON validation**: CEFR/register bất biến; trả lời trước – sửa ≤1 lỗi – correction tách riêng; span khớp câu; loose-parse/clamp/retry 1 | speaking-ai P0 #2–3 | S–M | `ai.ts`, `tutor.ts`, `TutorView.tsx`, `ai.test.ts` |
| A8 | **Spell feedback từng ký tự + diff + biến thể UK/US** (`colour/color`…); gõ thiếu 1 chữ chưa qua nhưng hiện vị trí sai | gamification P0 #4 | S–M | `VocabTrainingSession.tsx`, `ExerciseCards.tsx`, `src/lib/typing.ts` (mới) |
| A9 | **MiningDialog + TSV Anki**: preview/sửa field trước khi xuất; chống trùng local; dấu `minedAt`; TSV UTF-8 + escape tab/newline/HTML | immersion P0-2 · word-atlas CSV | M | `MiningDialog.tsx` (mới), `src/lib/mining.ts` (mới), `VocabularyView.tsx`, `WordLookupSheet.tsx`, `ReaderView.tsx` |

**Nếu chỉ được chọn 3 việc:** A1–A3 (word state + coverage + dữ liệu tần suất), A5 (dictation + Fix mode + lưu từ sai), B1 (FSRS + sửa lỗi mastered). **Nếu chỉ có 1 ngày:** A4 (lemma lookup) + A6 (shadowing report) + A8 (spell feedback) — toàn việc S, sửa trải nghiệm ngay.

### 4.2 Đợt 2 — P1: đợt tới (2–4 tuần; có migration/Supabase hoặc nhiều file)

| # | Việc | Nguồn | Công sức | Ghi chú |
|---|---|---|---|---|
| B1 | **FSRS-6 + 4 nút + review log + migration + sửa bug mastered + sync** | srs P0 (8 mục) | M (3–5 ngày) | `ts-fsrs@5.4.2`; `spacedRepetition.ts`, `types/models.ts`, `storage.ts`, `cloudSync.ts`, `syncMerge.ts`, `App.tsx`, migration SQL, UI 4 nút; flag `srsEngine` |
| B2 | **AnkiConnect + audio clip + offline queue** | immersion P1-3/4/8 | M | `findNotes` preflight; dialog Add anyway/Cancel/View/Update; clip từ `audioStart/audioEnd` (pad ~100 ms); fallback TSV |
| B3 | **SRT/VTT + audio local + offset/extend/link-next** | immersion P1-6/7 · SubTap | M–L | `subtitleImport.ts`, `ImportSubtitleModal`, lưu Blob IndexedDB, `computeEffectiveRanges` |
| B4 | **Occurrence history + SRS→known** | reading P1-2/3 | S–M | `occurrences[]` tối đa 20, merge union; mastery 3 → ghi known (trừ ignored); setting tắt được |
| B5 | **Blind listening + retell + câu khó SRS** | speaking-ai #6–8 · Echo Loop | M–L | thêm mode vào state machine; `sentenceHash` + due; `retell` 1 call AI (keyPoints, corrections); keyword fade |
| B6 | **Memory học viên + voice commands + recap** | speaking-ai #4/10/18 | M | `{add, update, forget}`, cap 50, inject 10, xoá được; matcher local; 1 call recap cuối phiên |
| B7 | **WordLens inline gloss** | reading P1-5 · Readest | L | dùng field `cefr` EWA trước; pack en-vi CC-BY-SA-4.0; slider A1–C2; `learning` luôn gloss |
| B8 | **i+1 “sách vừa sức” + readability FK/FRE + CEFR-J + CMUdict fallback** | ecosystem P1 #6–9 | M | xếp `abs(cov−0,965)`; FK chỉ “độ khó ước tính”; CEFR-J chỉ điền thiếu, không ghi đè |
| B9 | **Retry sau 4 câu + Error Book + Today plan** | gamification P1 #8–9/11 | M | câu sai chèn lại dạng khác, max 2, không chấm lại; `wrongCount/lastWrongAt`; “ôn trước – 5 từ mới” |
| B10 | **Word explosion + hotkeys + multiword + import danh sách known** | reading P1-4, P2-1/2 · LingKuma | S–M | “Từ mới trong câu” từ `Sentence.words`; K/X/S/Esc; longest-match; CSV kiểu LingQ |
| B11 | **SRS P1**: undo, leech, retention, forecast, daily limit, fuzz/retention setting, cloze card riêng | srs P1 | M | `rollback`; lapses ≥8 → cờ “Từ khó”; trueRetention; new 10–20/review 100–200 |

### 4.3 Đợt 3 — P2: cân nhắc khi có nhu cầu rõ / cần spike

- **Nhập EPUB/PDF** (Readest/Lector/Fushi) — L; làm sau SRT/VTT; cẩn thận bản quyền; PDF ROI thấp.
- **Browser extension** (asbplayer/read-frog/LingKuma) — L; Android WebView không chạy extension; thay bằng import phụ đề/audio + share/file handler.
- **Chấm phát âm tuỳ chọn** — Gemini audio BYOK (nhận xét định tính, cần consent), Azure BYOK (phoneme/IPA, F0 5h/tháng), Pronunciada on-device 52 MB (R&D); không gọi là “chấm phát âm” khi chỉ có transcript.
- **TTS/ASR offline** qua sherpa-onnx (AAR 53,2 MB + voice pack tải rời) — chỉ sau spike; không tăng base APK (hiện 95,3 MB); whisper.cpp tiny 75 MiB/~273 MB RAM.
- **Placement 15–18 câu**, **word-atlas dataset chọn lọc** (CC BY 4.0, cần bản địa hoá nghĩa), **FSRS-7/v6**, **optimizer**, **retention stats/forecast**, **audio-load WPM**, **MCP server** (Lector), **Anki 2 chiều**.

---

## 5. License & những thứ không nên copy

### 5.1 License — lưu ý khi phân phối (bối cảnh: dùng cá nhân)

> **Cập nhật 17/12/2026 — người dùng xác nhận chỉ dùng cá nhân:** rào cản license giảm mạnh. GPL/AGPL chỉ kích hoạt nghĩa vụ copyleft khi **phân phối**; dùng riêng, không chia sẻ thì không phải tuân thủ điều kiện phân phối. PolyForm Noncommercial cho phép dùng phi thương mại (Echo Loop, thirtytutors); repo không có LICENSE (SpeakCoach, SprechMate…) vẫn không cấp quyền tái sử dụng nhưng rủi ro thực tế với bản cá nhân không phân phối là rất thấp — nên ghi nguồn nếu tiện. **Lưu ý duy nhất còn đáng kể:** repo LinguaFlow đang **public** — đẩy code GPL/AGPL/NC lên đó là phân phối công khai; khi đó hoặc để repo private / chỉ giữ máy, hoặc viết lại phần code copyleft. Dữ liệu CC-BY-SA chỉ cần attribution (và share-alike nếu phát tán lại dữ liệu). Không phải tư vấn pháp lý.

- **LinguaFlow đang không có file `LICENSE`** ở root (đã kiểm tra): mặc định all rights reserved. Trước khi tái dùng mã/dữ liệu OSS, nên chọn license cho repo (ví dụ MIT nếu muốn permissive) và thêm `LICENSE` + `NOTICE` cho dữ liệu.
- **MIT / Apache-2.0 / Unlicense — có thể tham khảo/port kèm attribution**: ts-fsrs (MIT), Lute v3 (MIT), LingKuma (MIT), SubTap (MIT), Manatan (MIT), obsidian-spaced-repetition (MIT), word-atlas (MIT code; data CC BY 4.0), LWT fork (Unlicense), sprigo (MIT), dialect (Apache-2.0), EchoTalk (MIT), shadowing-english (MIT), Mimora (MIT), pronunciada (Apache-2.0), LexiLingo (MIT), textstat (MIT), wordfreq (Apache-2.0 code + CC-BY-SA-4.0 data).
- **GPL / AGPL — chỉ học ý tưởng, viết lại**: LinguaCafe (GPL-3.0), Readest (AGPL-3.0), Lector (AGPL-3.0), Fushi (GPL-3.0), Koodo (AGPL-3.0), asbplayer (AGPL-3.0), Yomitan (GPL-3.0), VocabSieve (GPL-3.0), MuJing (GPL-3.0), LLPlayer (GPL-3.0), DashPlayer (AGPL-3.0), qwerty-learner (GPL-3.0), earthworm (AGPL-3.0), LibreLingo (AGPL-3.0), read-frog (GPL-3.0), kana-dojo (AGPL-3.0), OpenPronounce (AGPL-3.0), AnkiDroid (GPL-3.0), nihongo-dojo (AGPL-3.0), LinguaClip (AGPL-3.0), engclaw (GPL-3.0).
- **Không phải open-source / không có license**: Echo Loop (PolyForm Noncommercial 1.0.0), thirtytutors (Noncommercial), SpeakCoach/SprechMate/Good-Scriber (không có LICENSE → all rights reserved) — không copy code dù public.
- **Dữ liệu có license riêng**: wordfreq/FrequencyWords CC-BY-SA-4.0 (ghi công + share-alike), WordLens en-vi CC-BY-SA-4.0, CEFR-J cite + C1/C2 CC-BY-SA-4.0, word-atlas content CC BY 4.0, CMUdict BSD-style, google-10000 LDC (không dùng thương mại), Tatoeba CC-BY-2.0-FR. Phải ghi nguồn + giấy phép trong app (trang “Giấy phép dữ liệu”).

### 5.2 Những thứ không nên copy (vì sao)

- **Kiến trúc self-host** (MySQL+Redis+Laravel+spaCy của LinguaCafe; Next+Hono+SQLite của Lector; Tauri/Next của Readest; Flutter/FFI của Fushi; Electron của ECAE) — trái local-first/static-catalog/Android WebView, thêm chi phí vận hành. Chỉ học ý tưởng.
- **Browser extension** (asbplayer/read-frog) — MV3, tabCapture/offscreen, nhiều site adapter, permission rộng; Android WebView không cài Chrome extension.
- **Model nặng trong WebView**: local LLM/STT/TTS (Ollama, whisper.cpp, Piper, onnxruntime-node 1,5–8,5 GB), phoneme self-host (OpenPronounce 1,2 GB/checkpoint, GOPT/HuBERT), Kokoro-js 82–88 MB — chưa có bằng chứng chạy mượt; chỉ xét dạng voice pack tải riêng.
- **Thêm gamification** (coin/streak/leaderboard/achievement): LinguaFlow đã dư; chiều sâu nằm ở đầu ra câu và sửa lỗi từ.
- **Mặc định `allowDuplicate: true` + poll Anki 10 giây** (asbplayer/Yomitan): dùng preflight + dialog + trạng thái SRS local.
- **`pickFartherWord` / “due xa hơn = tốt hơn”** cho FSRS: sai logic; dùng LWW theo `srsUpdatedAt` + union log.
- **Đếm `ignored` là known**, tự động new→known khi xong chương, hoặc coi Flesch-Kincaid là CEFR.
- **Tự động dịch cả sách / LLM phân loại từng từ / AI note từng câu** (Ovid, Lector fluency radar, LingKuma): tốn quota, cần server; giữ AI fallback + cache + dịch theo yêu cầu.
- **Gửi whole history / toàn bộ vocab vào prompt**, để LLM tự chấm level hay phát âm, upload audio không consent (EchoTalk/Doubao).
- **APKG creator / Anki sync 2 chiều / Yomitan ZIP / EPUB** ở giai đoạn đầu — nặng; TSV + AnkiConnect + SubTap là đủ cho nhu cầu trước mắt.
- **Tin README thay vì code**: earthworm README nhắc FSRS/6 mode (code không có); LexiLingo README nói HuBERT (`phoneme_scores: {}`); Echo Loop license Noncommercial (không phải OSS).

---

## 6. Phương pháp, độ tin cậy & hạn chế

- **Cách làm:** GitHub API (`gh api`) lấy metadata (stars, license, pushed_at, commit SHA) ngày 17/12/2026; đọc source tại commit đã pin (raw GitHub). Mỗi báo cáo chuyên đề ghi rõ đã đọc file nào, chưa đọc gì, độ tin cậy từng repo; các trích dẫn là permalink pin commit.
- **Tự đo trên catalog (ecosystem):** script tạm đọc 1.985 sách + 26 file từ điển; tokenize; map hint lemma; tính coverage top-N, FK/FRE, CMUdict; không sửa repo. Đây là mô phỏng “known = top-N”, không phải người học thật.
- **Không chạy app/test nào**, không benchmark runtime, chưa kiểm chứng CORS AnkiConnect, MediaRecorder/Capacitor, APKG, model on-device — các điểm này ghi “cần spike”.
- **Hạn chế:** ★/commit sẽ đổi; một số kết luận “không có X” dựa trên tree/README của repo cực lớn (Fushi 37k file, Readest 3.8k file) chứ chưa full-text; repo mới 2026 ít sao nên không đảm bảo bảo trì. Các con số hiệu năng/chi phí cần đo lại khi làm thật.
- **Tệp chuyên đề:**
  - [reading.md](reading.md) — 10 repo, 55 KB: Lute, Lector, Readest, LinguaCafe, LingKuma, Fushi, LWT, ECAE, Koodo, Ovid. Status/coverage, lookup/lemma, WordLens, occurrences.
  - [immersion.md](immersion.md) — 13 repo, 67 KB: asbplayer, Yomitan, Fushi, MuJing, SubTap, VocabSieve, Manatan, LLPlayer, read-frog, jidoujisho… Anki mining, subtitle sync, import, lookup.
  - [srs.md](srs.md) — 10 repo, 85 KB: ts-fsrs, FSRS theory, Anki, AnkiDroid, word-atlas, obsidian-SRS, LinguaCafe, Lector, LingKuma, earthworm; thiết kế tích hợp FSRS, schema, migration, test.
  - [speaking-ai.md](speaking-ai.md) — 74 KB — Echo Loop, EchoTalk, shadowing-english, dialekt, sprigo, LexiLingo, nihongo-dojo, earthworm, SpeakCoach; state machine nghe, ghi âm, phát âm, hợp đồng tutor, memory.
  - [gamification.md](gamification.md) — 53 KB — earthworm, qwerty-learner, word-atlas, kana-dojo, LibreLingo, read-frog; active recall, typing, Error Book, dữ liệu CEFR.
  - [ecosystem.md](ecosystem.md) — 42 KB — wordfreq, FrequencyWords, textstat, cmudict, CEFR-J, sherpa-onnx, whisper.cpp, wiktextract…; số đo tự chạy trên catalog, công thức coverage/i+1, license.

*Báo cáo được tổng hợp từ 6 nhánh nghiên cứu song song. Mọi trích dẫn code nằm trong các file chuyên đề; file này chỉ chứa kết luận và liên kết.*



