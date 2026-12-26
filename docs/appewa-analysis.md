# Appewa: kiến trúc và cách vận hành (phân tích có bằng chứng)

Tài liệu này ghi lại những gì quan sát được từ **web bundle** của `app.appewa.com`
(`_expo/static/js/web/__common-*.js` dài 15,4 MB) và từ **network capture** khi đăng nhập,
mở thư viện và mở trình đọc. Mọi kết luận dưới đây đều dựa trên file/HTTP thực tế, không suy đoán
từ giao diện.

## 1. Nền tảng

- **Expo Router + React Native Web**: HTML chỉ có `#root`, 3 bundle JS (`__expo-metro-runtime`,
  `__common`, `index`). Toàn bộ giao diện do JS dựng, không render server.
- Cùng codebase React Native dùng cho app iOS (`app-id=1200778841`) và web.
- Có Sentry (replay/session), OpenTelemetry và kênh analytics riêng.

## 2. Lớp API (quan sát từ bundle + request thật)

| Host / path | Vai trò |
|---|---|
| `api.appewa.com/api/v29/*` | API chính cho user, thư viện, sách, profile |
| `api.appewa.com/api/v25/plan` | Bảng giá/gói mua (version cũ hơn cho payments) |
| `learning.appewa.com/api/v{N}` | Nội dung học, chọn theo môi trường |
| `api.appewa.com/words/api/v2` | Từ điển |
| `wordcraft.appewa.com/api/v29` | Game |
| `api.appewa.com/sync/v1/sync` | Đồng bộ event log offline-first |
| `api.appewa.com/analytics/v1/events` | Tracking |
| `api.appewa.com/store/v1/*` | Ví coins, sản phẩm |
| `storage.appewa.com/api/v1/files/{id}` | CDN file: ảnh bìa, mp3, bundle sách |
| `video.appewa.com/.../{id}.mp3.m3u8` | Audio dạng HLS |
| `speech.appewa.com/ws/stream` | WebSocket cho AI tutor (speech) |

Mọi response API bọc trong `{ "result": ... }`; request luôn có header phiên bản và nền tảng:

```
X-Session-Id: <JWT HS384>
X-Application-Version: 26.1204.14344
X-Platform-Id: <uuid cài đặt>
X-Client-Stack: expo
X-Timezone: +0700
Accept-Language: vi
```

## 3. Xác thực

- Session là **JWT HS384** (`sub`, `name`, `role`, `lang`, `iat`) lưu trong localStorage
  (`ewa-app:ewa_user_snapshot_v2`), gửi qua header `X-Session-Id` — không dùng cookie.
- Đăng nhập: email, Google, Facebook, Apple, VK + magic-link (`/auth/magic`, `/magic-link/consume`).
- Có guest/onboarding trước khi đăng nhập, và cơ chế `handoff/consume` để chuyển phiên giữa web/app.

## 4. Mô hình thư viện và nội dung

**Danh mục** `GET /api/v29/library?_fields=...` trả 4 nhóm:

- `books` — sách/truyện đọc dài
- `articles` — bài viết ngắn
- `compilations` — tuyển tập
- `bookshelves` — **34 kệ sách chủ đề** (chứa `materials`), ví dụ "Books Everyone Knows" (88 sách),
  "Mystery & Horrors" (45), "Adventure and Travel" (34)

Mỗi material có: `_id, bookId, bookSetId, origin, title{lang}, image, cefrLevel, annotation,
isFree, isOriginal, authorName, hasAudio, duration, infographic, form, subform, contentLength,
textLength, meta` — và `form`/`subform` phân loại nội dung: `dictor` (đọc), `topic`, `article`.

**Nội dung sách** lấy 2 bước:

1. `GET /api/v29/books/{id}?_fields=_id,meta&variant=reader` → trả `meta.bundleURL` (CDN),
   `meta.audioMP3`, `meta.audioM3U8`, `revision`.
2. Tải `bundleURL` — đây là **file ZIP** gồm nhiều phần `{bookId}_{lang}_v2_1_000`, `_001`…
   mỗi phần là JSON `{ "sentences": [...] }`.

**Câu (sentence)** — đơn vị lõi:

```json
{
  "id": "...",
  "text": "She is tolerable; but not handsome enough to tempt me.",
  "translation": "Cô ấy cũng được, nhưng không đủ xinh đẹp để thu hút tôi.",
  "words": [
    { "origin": "tolerable", "pos": "adj", "translation": "chấp nhận được",
      "transcription": "ˈtɒlərəbl", "textStart": 7, "textEnd": 16, "audioURL": "...",
      "hasExamples": true, "meaningId": "...", "exampleIds": ["..."] }
  ],
  "playmap": [{ "start": 0, "end": 18, "audioStart": 0, "audioEnd": 0 }],
  "isChapterHeader": true,
  "markdown": [{ "attribute": "h1", "start": 0, "end": 19 }]
}
```

Ba điểm đáng chú ý:

- **Từ điển neo theo ký tự** (`textStart`/`textEnd`) và đã có nghĩa + IPA + audio từng từ ngay trong
  dữ liệu → chạm từ là trả kết quả tức thì, không gọi API.
- **`playmap`** ánh xạ câu → đoạn audio (karaoke highlight) đã tính sẵn ở server.
- **`markdown`** đánh dấu tiêu đề đoạn để render đúng cấp bậc.

EWA **không chia sách thành chương**: toàn bộ sách là một dòng câu liền mạch, câu có
`isChapterHeader: true` chỉ là tiêu đề được render cỡ lớn ngay trong dòng (kèm `markdown`
h1/h2), còn audio là **một file MP3 cho cả sách**. Vì vậy client không được cắt thành chương
và không được đọc tiêu đề thành tiếng — làm vậy sẽ khiến audio lệch nội dung.

## 5. Trình đọc và tiến độ

- Route `/library/books/[bookId]/reader`; nội dung nạp lazy theo sách, cache theo `revision`.
- Đồng bộ tiến độ bằng **event log**: `GET /sync/v1/sync?since=<ms>` trả mảng event; client đẩy
  event mới lên cùng endpoint. Event dạng `content_id`, `content_type` (`book`), `action_type`
  (`reader_opened`, `reader_closed`, `completed`), `value_integer`, `extra_json`, `created_at`.
- Snapshot user/profile lưu localStorage và refresh qua `/api/v29/me`.

## 6. Các mảng chức năng khác

/roadmap (lộ trình theo unit), /lesson/* (bài tương tác, mistakes, refresh), /vocabulary
(+`add-words`, `training`), games (`word-corn`, `word-race`, `memento`, `spin-it`), `/coins`,
subscription (`/plan`, `/store/v1`), streak (`/user/streaks`), profile/settings đầy đủ.

**Endpoint khóa học (xác nhận bằng network capture, dùng cho v0.23.0):**

| Endpoint | Nội dung |
|---|---|
| `GET https://api.appewa.com/courses/v1/roadmap?included=texts,chatTests` | Toàn bộ lộ trình: `result.content[]` là 19 section, mỗi section có `languageLevel`, `units[]`, mỗi unit có `lessons[]` (id, title, kind, số exercise, ảnh). Chọn khoá học đích bằng header `Accept-Language` (en = tiếng Anh). |
| `GET https://api.appewa.com/courses/v2/lessons/{lessonId}?nativeLanguage=vi` | Một bài: `result.lesson` + `result.exercises[]` + `phrases[]` + `words[]`. |
| `GET https://learning.appewa.com/api/v29/courses/v1/roadmap` | Host riêng của learning service; từ ngoài trả 403, còn client web gọi qua `api.appewa.com` không có tiền tố `/api/v29`. |

`result.exercises[]` là nơi chứa toàn bộ nội dung tương tác, phân biệt bằng `type` và `layout.family`:

| `type` | family / hình thức | Dữ liệu chính |
|---|---|---|
| `explanationCardVideo` | explain | `original.text/description` (spans) + bản dịch + `media.video` + `media.voice` |
| `wordCard` | external | `words[]` (origin, transcription, meanings, audio, examples) |
| `passageCard` | external | `passage.content` + ảnh chèn theo `layout.attribute=image` |
| `pick*FromVideo/Text/Passage` | pick, choose | `original.answer` + `original.distractors.options` + đáp án dịch + media câu hỏi |
| `buildPhrase*` / `buildWord*` | build, assemble | `original.answer.segments` (blank/fixed, `parts`) + `distractors.words` |
| `spellWord*` / `fill*` | spell, assemble | segments + `distractors.letters` (ghép chữ/âm tiết) |
| `speakStudiedFromText` | speak, speech | `original.answer.text` + `referenceIpa` + `media.voice` |
| `dialog` | conversation | `original.messages[]` (prompt/answer/distractors/avatar) |
| `testChat` | conversation | `original.messages[]` + `media.messages[i].video` (video riêng từng lượt) |

## 7. Áp dụng vào LinguaFlow

**Đã áp dụng (v0.3.0):**

- Danh mục metadata tách khỏi nội dung; mỗi sách một file **JSON nén gzip** tải lazy (541 sách,
  30,9 MB) — thay vì nhồi toàn bộ vào bundle khởi động.
- Chuẩn hoá sentence song ngữ + `words` neo theo vị trí ký tự → tra từ offline 0 giây trong
  [ReaderView.tsx](../src/features/reader/ReaderView.tsx).
- Giữ `isChapterHeader`/`markdown` để **đánh dấu tiêu đề sách/chương** (không chia chương), xuất thành một dòng đọc duy nhất với cờ `isHeading`/`headingLevel`; app hiển thị tiêu đề cỡ lớn, bỏ qua khi đọc audio/TTS.

**Bổ sung (v0.4.0):**

- **Kệ sách chủ đề** lấy từ `bookshelves` của EWA (34 kệ) — lọc nhanh thay vì chỉ lọc theo level.
- **"Đang đọc"** (continue reading) trên đầu thư viện, dựa trên tiến độ đã lưu.
- **Thông báo cập nhật**: web và bản Android tự kiểm tra bản mới trên GitHub Releases, hiện banner
  cho người dùng tải APK ngay trong app.

**Khác biệt có chủ đích:** LinguaFlow không có server riêng nên không dùng JWT/sync event log;
catalog là file tĩnh trên GitHub Pages và phát hành qua GitHub Releases.


## 8. Crawl đầy đủ cho LinguaFlow v0.19.0

Bản crawl đầy đủ dùng lại phiên đăng nhập EWA và lấy thêm những phần trước đây bị bỏ:

| Dữ liệu | Nguồn | Dùng ở đâu |
|---|---|---|
| `playmap` từng câu (`audioStart`/`audioEnd`, mili giây) | sentence trong bundle sách | đồng bộ audio chính xác từng câu, thay cho ước lượng theo ký tự |
| Toàn bộ bản cấp độ | `bookSetLevels` trong metadata sách | 1.985 bản (767 nhóm) thay vì chỉ bản có trong kệ thư viện |
| Từ điển đầy đủ | `words/api/v2` (`dict/words/list`, `list`) | nghĩa theo từ loại, định nghĩa, ví dụ + bản dịch, phát âm, ảnh minh hoạ |
| `isChapterHeader`, `markdown`, words đầy đủ | sentence trong bundle | đánh dấu tiêu đề (không chia chương), gợi ý nghĩa từ điển |
| `meta.audioMP3`, `audioM3U8`, `duration`, `revision` | `/books/{id}?variant=reader` | stream audio, biết nội dung có cập nhật không |
| `bookSetId`, `infographic` (readTime/wordsCount), ảnh 4 cỡ | library + metadata sách | nhóm sách đúng bộ, hiện đúng thời gian đọc/số từ của EWA, bìa nét hơn |

Catalog ẩn (bổ sung v0.20.0): ngoài kệ trang chủ, EWA còn API `GET /library/catalogs/materials`
(tham số bắt buộc `subform` = dictor | topic | article, `limit`/`skip`, `_fields=items(...)`)
và `GET /library/catalogs/genres`. Quét hết 3 subform hiện được **767 material**; mở rộng tiếp
qua `bookSetLevels` thành **1.985 bản**. Catalog có `genres`/`annotation`; hiện `createdAt` và
`updatedAt` API trả về null nên ngày tạo trong index là giá trị fallback, không phải ngày xuất bản.

Lưu ý: `playmap` là mốc thời gian do EWA tính sẵn cho từng đoạn câu trong file MP3;
các câu tiêu đề sách/chương thường có `audioEnd = 0` vì EWA không đọc tiêu đề thành tiếng.

## 9. Khóa học EWA trong LinguaFlow (v0.23.0)

Cùng cách làm với sách: crawl một lần, chuẩn hoá, xuất catalog tĩnh, app tải lười theo nhu cầu.

- `scripts/appewa-crawl-learning.mjs`: lấy roadmap, duyệt **1.674 bài** rồi tải chi tiết từng bài
  (`--kind=` để tải lại một nhóm, `--limit=`, `--concurrency=`); lưu vào `data/appewa-full/learning/`
  (`roadmap.json`, `lessons/<id>.json.gz`, `crawl-report.json`).
- Chuẩn hoá mỗi exercise về 8 `kind` nội bộ (`explain`, `word`, `passage`, `pick`, `build`, `spell`,
  `speak`, `dialog`); text nhiều `spans` gộp thành chuỗi, phần nhấn giữ bằng `*...*`; media chỉ giữ
  video webm (hoặc mp4 dự phòng), poster và một URL voice/audio.
- `scripts/appewa-export-learning.mjs`: xuất `public/catalog/appewa/learning/index.json.gz`
  (section → unit → bài, bỏ bài không crawl được) + `lessons/<id>.json.gz`.
- `scripts/verify-public.mjs` kiểm tra tiếp: đủ file cho mọi bài trong index, không file thừa, mọi
  exercise thuộc 8 kind hợp lệ, exercise `pick` có đáp án và ≥2 lựa chọn.
- App: `src/lib/course.ts` (kiểu dữ liệu, tải catalog, tiến độ, luật mở theo chặng, tính thưởng),
  `src/features/training/CourseView.tsx` (lộ trình) và `src/features/training/lesson/` (trình chơi).

Khác EWA có chủ đích: không có streak-theo-bài, không chấm điểm phát âm bằng micro (trình duyệt
không có ASR offline ổn định) — bài luyện nói vẫn nghe câu mẫu và để người học tự xác nhận.

## 10. Rà soát toàn bộ API EWA (v0.24.0)

Cách rà: trích mọi chuỗi path trong bundle web EWA, đối chiếu với 25 nhóm `createXxxApi`, rồi bật
CDP `Network` đi qua các màn `/roadmap`, `/library`, `/vocabulary`, `/ai-tutor`, `/coins`, `/games`,
`/games/memento`, `/games/spin-it`, `/games/word-corn`, `/games/word-race`, `/games/duelling`,
`/vocabulary/training`, `/dictionary/learning`, `/achievements`, `/ranks`, `/chats` để lấy request thật.

| Nhóm dữ liệu | Endpoint | Trạng thái trong LinguaFlow |
|---|---|---|
| Sách/bài/tuyển tập + kệ + thể loại | `/api/v29/library`, `/library/catalogs/materials`, `/library/catalogs/genres`, `/books/{id}` | **đã lấy** (2.093 bản, 34 kệ, 1 tuyển tập `compilations.json`, 29 thể loại `genres.json`) |
| Nội dung sách + audio | bundle ZIP trong `meta.bundleURL`, `playmap` | **đã lấy** (436.979 câu, 97,0% có mốc audio; 2.093 MP3 đã backup ở cả `media/audio/` và `data/appewa-audio/`) |
| Từ điển | `words/api/v2/dict/words/list`, `words/api/v2/list` | **đã lấy** (18.204 từ gốc từ sách + memento + khóa học + 8 game; 17.652 từ có nghĩa trong catalog public; đủ audio/ảnh + 1.823/1.836 audio câu ví dụ) |
| Khóa học | `/courses/v1/roadmap`, `/courses/v2/lessons/{id}`, `/api/v29/lessons/{id}` | **đã lấy** (19 section, 1.608 bài / 27.459 exercise + **66 bài AI** `ai-lessons.json.gz` + **374 extra** `judge`/`write` trong `extra-exercises.json.gz`; đủ raw JSON + toàn bộ media video/thumb/audio/ảnh cục bộ) |
| Grammar Cards | `/courses/v1/grammar-cards`, `/courses/v1/sections/{id}/materials` | **đã theo dõi trong sync** (đã quét 19 section, server EWA hiện trả rỗng `0` thẻ) |
| Memento | `/memento/v2/levels`, `/memento/v2/levels/{id}/cards` | **đã lấy** (102 màn / 875 thẻ + đủ audio/ảnh cục bộ) |
| Hội thoại nhân vật | bundle tĩnh `storage.appewa.com/api/v1/files/push:chats:en:vi` | **đã lấy** (105 câu chuyện, 653 lượt + đủ audio/ảnh cục bộ) |
| Gia sư AI + AI Daily | `/tutor/v1`, `/tutor/v1/dialogues/{id}`, `/tutor/v1/ai-daily`, `/api/v29/tutor/ai-daily` | **đã lấy metadata** (9 khoá, 34 chủ đề + nhiệm vụ, **9 câu thoại `ai-daily.json.gz`** + đủ media cục bộ); nội dung hội thoại do AI sinh khi chạy |
| Deck tĩnh 8 game từ vựng | `words/api/v2/dict/games/{gameId}/words` | **đã lấy** (8 game, **23.273 thẻ / 4.564 wordId duy nhất** + đủ 4.564 audio và 4.564 ảnh cục bộ) |
| Cấu hình/ngôn ngữ | `/api/v29/langs`, `/properties/localization`, `internal-api-prod/api/v1/config`, `ab/split` | **bỏ qua** — chuỗi UI và bật/tắt tính năng phía EWA, không phải nội dung học |
| Cửa hàng coin | `/store/v1/customer/products`, `customer/accounts` | **bỏ qua** — LinguaFlow dùng ví coin riêng, không bán bằng tiền thật |
| Gói trả phí | `/api/v29/plan`, `/api/v25/plan`, `/upsales`, `subscriptions/*`, `checkout/paddle/*` | **bỏ qua** — không kinh doanh, app miễn phí |
| Tài khoản/bạn bè/báo cáo | `auth/*`, `user/*` (settings, language, support), `users/{id}/followers`, `/profiles/{id}`, `friendship` | **bỏ qua** — cần server tài khoản; app dùng Supabase tuỳ chọn riêng |
| Đồng bộ tiến độ | `/sync/v1/sync`, `/sync/v1/validate` | **bỏ qua** — tiến độ lưu `localStorage`, đồng bộ qua Supabase khi đăng nhập |
| Analytics/đánh giá | `/analytics/v1/events`, `ratings.svc.appewa.com/api/v1/ratings` | **bỏ qua** — không thu thập dữ liệu người dùng |

Kết luận: toàn bộ **nội dung học tĩnh** và **media cục bộ** của EWA (sách, tuyển tập, thể loại, từ điển,
khóa học + raw lessons + 66 bài AI + 374 bài `judge`/`write`, memento, hội thoại, chủ đề gia sư +
`ai-daily`, deck tĩnh 8 game từ vựng) đã được cào đầy đủ và lưu vào catalog/kho media; `appewa-sync.mjs`
đã sửa để luôn làm mới danh mục khóa học/extras và kéo từ điển từ tất cả nguồn. Phần chưa có dữ liệu
duy nhất từ phía EWA là `grammar-cards` (server hiện trả rỗng) và các tính năng realtime/tài khoản/trả phí.
