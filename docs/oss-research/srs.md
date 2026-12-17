# SRS / FSRS & ôn từ vựng — nghiên cứu OSS cho LinguaFlow

> **Quan sát:** 2026-12-17 (Asia/Saigon) · **Phạm vi:** 8 repo lõi + 2 repo bổ sung (Lector, LingKuma) · **Không sửa** `src/` hay file khác.
> Cách làm: metadata + tree + file raw qua `gh api` tại đúng commit SHA ghi trong bảng; đọc code trực tiếp, không suy từ README. Repo lý thuyết FSRS chỉ có README — ghi rõ. Đã cài thử `ts-fsrs@5.4.2` và `ts-fsrs@6.0.1` trong scratch, chạy mô phỏng chuỗi Good/Again và đo bundle tree-shaken (không commit scratch).

## 1. Tóm tắt (8 bullet)

1. **Chốt kỹ thuật:** thay SM-2 rút gọn bằng **`ts-fsrs@5.4.2`** (FSRS-6, MIT, API cổ điển, 0 dependency runtime, Node ≥20). **Không tự viết FSRS-lite.** `ts-fsrs@6.0.1` (FSRS-7, API mới `DefaultScheduler`, Node ≥24, kéo `@open-spaced-repetition/srs-kit`) là hướng tương lai nhưng là breaking rewrite — để P2. Bundle tree-shaken đo được: v5 **21,3 KB min / 6,7 KB gzip**; v6 **61,5 KB / 16,8 KB**.
2. **Lỗ hổng lớn nhất hiện tại:** `countDueWords`/`selectDueWords` loại `masteryLevel >= 3` ⇒ từ “thành thạo” **không bao giờ quay lại** (`spacedRepetition.ts:26,36`). Chuỗi Good của SM-2 hiện tại: **3→8→22 ngày rồi dừng**; FSRS-6 (tắt short-term): **3→14→57→180 ngày** và vẫn tiếp tục ôn. Đây là lý do đủ để nâng cấp, độc lập với “thuật toán thông minh hơn”.
3. **Cấu hình P0:** `request_retention: 0.9`, `maximum_interval: 180`, `enable_fuzz: false`, `enable_short_term: false` (app không có hàng đợi theo phút). Từ mới preview: Again 1n / Hard 2n / Good 3n / Easy 8n. Nếu bật steps `["1m","10m"]`: 1p / 6p / 10p / 8n (v5.4.2). **Không dùng `DefaultScheduler()` mặc định của v6** (FSRS-7, `allowModelOverride: true`): Good thẻ mới nhảy **4,78 ngày**, Easy **53,87 ngày** — khác hẳn thói quen Anki.
4. **Dữ liệu:** thêm `SavedWord.srs?: SrsCardState` (ISO string), `srsUpdatedAt`, `srsSchema: 1`; đổi key local `saved_words.v1 → v2` (đọc v1 để migrate, giữ v1 read-only); log riêng `linguaflow.review_logs.v1` (cap 5000). Cloud: `saved_words.srs jsonb` + `srs_updated_at`, bảng mới `word_review_logs` (id uuid client, append-only). **Bỏ `pickFartherWord`**: card LWW theo `srsUpdatedAt`, log union theo id; key log = `normalized_word` vì `id` local/cloud khác nhau.
5. **Migration:** mượn `sm2ScheduleToFsrsCard` của obsidian: mastery 0 → New; mastery 1..3 → Review, `stability = intervalDays`, `difficulty = 10 − (ease−1.3)/1.7×9` (ease 2.5→3,65; 1.3→10; 3→1), `last_review = nextReviewAt − intervalDays`. Giữ 4 field cũ được derive để UI/Supabase cũ không vỡ; “thành thạo” đổi thành `state===Review && stability>=21`; **không lọc due theo mastery**.
6. **4 nút:** Flashcard tự chấm Again/Hard/Good/Easy + nhãn khoảng cách lấy từ `repeat()` (như word-atlas; AnkiDroid `AnswerButtonsNextTime`). Quiz/cloze P0 tự map **sai→Again, đúng→Good**; P1 mới thêm timing/hint (`gradeFor` của word-atlas). Trong phiên, Again re-queue sau ~4 câu, tối đa 2 lần, không chấm lại (word-atlas) — thay learning steps.
7. **P0/P1:** P0 = scheduler + log + migration + 4 nút + sync + test. P1 = undo trong phiên, leech (ngưỡng 8, chỉ gắn cờ **Từ khó**, **không auto-suspend**), retention thật/forecast/retrievability, daily limit (new 10–20, review 100–200), fuzz/retention setting, cloze card riêng. P2 = v6/FSRS-7, optimizer, optimal-retention simulation, sentence cards.
8. **License:** ts-fsrs, word-atlas, obsidian **MIT** — dùng được. Anki (**AGPL-3.0-or-later**), AnkiDroid (**GPL**), LinguaCafe (**GPL-3.0**), earthworm/Lector (**AGPL-3.0**) — **chỉ đọc ý tưởng, không copy code**. LinguaFlow hiện **không có file LICENSE ở root** (đã liệt kê ngày 2026-12-17; README không nêu license). Repo mạnh nhất để học: **ts-fsrs** (thuật toán) + **word-atlas** (cách ghép vào app React/localStorage).

## 2. Bảng so sánh repo

★, license, commit: `gh api repos/<owner>/<repo>` + `/commits?per_page=1` lúc 2026-12-17 (Asia/Saigon); quy mô = `size` (KB) của GitHub và số blob trong `git/trees?recursive=1` tại SHA. Commit ghi là commit đầu nhánh mặc định. `pushed_at` có thể khác (ts-fsrs 2026-12-17; obsidian 2026-12-05; LinguaCafe 2026-08-09 nhưng main dừng 2025-03-19).

| # | Repo | ★ | Ngôn ngữ | License (SPDX) | Commit mới nhất | Quy mô | Tương đồng | Đáng học gì |
|---|---|---:|---|---|---|---|---|---|
| 1 | [open-spaced-repetition/ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | 922 | TS | MIT | [`2877a0d`](https://github.com/open-spaced-repetition/ts-fsrs/commit/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39) · 2026-12-10 | ~7,4 MB; npm 6.0.1 848 KB/70 file; 5.4.2 706 KB | **5/5** thư viện lõi | API thật cho FSRS-3..7, Card/ReviewLog, steps, fuzz, leech, rollback, desired retention |
| 2 | [open-spaced-repetition/free-spaced-repetition-scheduler](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler) | 756 | — (chỉ README) | MIT | [`93ed713`](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler/commit/93ed713fd9c139fa12be9bba8c080a682a7c503d) · 2026-04-21 | ~45 KB; 3 file (README, README_CN, LICENSE) | 3/5 lý thuyết | Mô hình DSR (difficulty–stability–retrievability), 3 luật bộ nhớ; **không có code** |
| 3 | [ankitects/anki](https://github.com/ankitects/anki) | 33.558 | Rust | NOASSERTION → **AGPL-3.0-or-later** (LICENSE; phần BSD-3) | [`67e50ed`](https://github.com/ankitects/anki/commit/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3) · 2026-12-16 | ~54,8 MB; 2.661 file | 3/5 tham chiếu hành vi | Leech + tag/suspend, undo revlog/queue, steps, fuzz, intersperser, daily limits, optimal retention |
| 4 | [ankidroid/Anki-Android](https://github.com/ankidroid/Anki-Android) | 12.487 | Kotlin | GPL-3.0 (GitHub); header file: GPL-3.0-or-later | [`5f32cce`](https://github.com/ankidroid/Anki-Android/commit/5f32ccef51497473c874dda90a63f6e2c601c4f6) · 2026-12-14 | ~346 MB; 5.559 file | 2,5/5 Android UI | `AnswerButtonsNextTime` (nhãn khoảng cách 4 nút), undo Snackbar qua backend, Flag 1–7; phần lịch là backend Anki |
| 5 | [simjanos-dev/LinguaCafe](https://github.com/simjanos-dev/LinguaCafe) | 1.500 | Vue/PHP | GPL-3.0 | [`c1ea298`](https://github.com/simjanos-dev/LinguaCafe/commit/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8) · 2025-03-19 | ~96,2 MB; 864 file | 3/5 reader + review | Thang stage −7..−1, cân bằng tải ngày ôn, trộn từ + cụm từ, practice mode; không ease/FSRS |
| 6 | [designfuchen/word-atlas](https://github.com/designfuchen/word-atlas) | 6.049 | TS | MIT (dataset CC BY 4.0) | [`a921543`](https://github.com/designfuchen/word-atlas/commit/a921543afba6b9600030f85617ef0a11c6f4ac55) · 2026-12-17 | ~657 MB; 37.793 file | **5/5** gần nhất | ts-fsrs 5.4.2 trong React 19 + localStorage; serialize card, preview, auto-grade, revlog cap, validate backup |
| 7 | [st3v3nmw/obsidian-spaced-repetition](https://github.com/st3v3nmw/obsidian-spaced-repetition) | 2.641 | TS | MIT | [`298c19f`](https://github.com/st3v3nmw/obsidian-spaced-repetition/commit/298c19f699db4f66eb38c1775bfc7752d7c5963e) · 2026-11-16 | ~12,3 MB | 4/5 TS + migrate | Chạy song song SM-2/FSRS; `sm2ScheduleToFsrsCard`; postpone/note-level scheduling |
| 8 | [cuixueshe/earthworm](https://github.com/cuixueshe/earthworm) | 11.347 | TS | AGPL-3.0 | [`46fbdb2`](https://github.com/cuixueshe/earthworm/commit/46fbdb2b8bf388c3f6020d9aeffef28da1d86493) · 2026-11-30 | ~212 MB; 693 file | 1/5 (không SRS) | Active recall gõ câu; chỉ có `user_course_progress.statementIndex`, không có lịch ôn |
| 9 | [heuwels/lector](https://github.com/heuwels/lector) *(bổ sung)* | 65 | TS | AGPL-3.0 | [`228a7d3`](https://github.com/heuwels/lector/commit/228a7d39928a5cdec9cd1661869dc1a9396486f6) · 2026-12-16 | ~21 MB; 1.331 file | 3/5 reader+cloze | Cloze mastery 0/25/50/75/100 → 0/1/3/7/14 ngày; review row là source-of-truth; Anki sync |
| 10 | [lingkuma/LingKuma](https://github.com/lingkuma/LingKuma) *(bổ sung)* | 131 | JS | MIT | [`ce64e2d`](https://github.com/lingkuma/LingKuma/commit/ce64e2d1d77c32359037ce2328427602683e5556) · 2026-09-26 | ~58 MB; 615 file | 2,5/5 | `Word.status` 1..5 + `stateHistory` + timestamp từng state; **không thấy** `nextReview/interval` trong model/routes |

## 3. Hiện trạng LinguaFlow và SM-2 vs FSRS

### 3.1 Code hiện tại (đọc trực tiếp)

- `src/lib/spacedRepetition.ts` (69 dòng, không log):
  - `countDueWords` L25–27 và `selectDueWords` L30–39 **lọc `masteryLevel < 3`**; `selectDueWords` sort `nextReviewAt` cũ nhất, cắt `maxItems=20`.
  - `reviewWord` L42–69: nhớ → `ease + 0.1` (kẹp [1.3, 3]); quên → `ease − 0.2`; `intervalDays = round(prev * ease)` nếu nhớ, `1` nếu quên; `masteryLevel ± 1`; `nextReviewAt = now + interval`; trần 180 ngày.
- `src/types/models.ts:68–82` — `SavedWord` chỉ có `masteryLevel, nextReviewAt, intervalDays, easeFactor`; **không có** log/lastReview/difficulty/stability/updatedAt.
- `src/lib/text.ts:26–41` — từ mới: `masteryLevel: 0, nextReviewAt: now, intervalDays: 1, easeFactor: 2.5`.
- `src/lib/storage.ts:247–293` — `loadSavedWords` **map lại đúng các field đã biết** (field lạ bị rơi khi ghi lại); validate `easeFactor ∈ [1.3,3]`, `intervalDays ≥ 1`, `mastery ≤ 3`.
- `src/lib/syncMerge.ts:12–45` — `pickFartherWord`: **cho rằng `nextReviewAt` xa hơn = tiến độ cao hơn**, rồi mới so mastery/interval/createdAt; dùng cho mọi lần merge local↔cloud (`App.tsx:488`).
- `src/lib/cloudSync.ts:23–39` — `mapWordRow` chỉ map 5 field SRS cũ; `:185–206` batch upsert; `:208–240` upsert 1 từ; **không gửi `id`** (nên id local `word-<uuid>` khác id cloud).
- `supabase/migrations/202612030001_init_schema.sql:29–45` — bảng `saved_words` (unique `user_id, normalized_word`, `mastery_level 0..5`, `next_review_at`, `interval_days`, `ease_factor`), index `(user_id, next_review_at)` L74, RLS L123–126.
- UI 2 nút: `src/features/training/FlashcardSession.tsx:56–63,124–140` — “Chưa nhớ” / “Nhớ rồi”; quiz map `isCorrect` → `remembered` tại `src/features/vocabulary/VocabTrainingSession.tsx:139–141`; `src/lib/vocabTraining.ts:100–113` xoay vòng 5 kiểu quiz (meaning, cloze, word, listen, spell) theo vị trí.
- Không có undo, review log, retention, retrievability, leech, daily limit cho từ mới (chỉ `maxItems=20` mỗi phiên và `selectTrainingWords(total=10)`).

### 3.2 Bằng chứng đo được: chuỗi Good và preview

Cài thật `ts-fsrs@5.4.2`, chạy Node 24.16 với `fsrs({ request_retention: 0.9, maximum_interval: 180, enable_fuzz: false, enable_short_term: false })`, `now = 2026-12-17T08:00:00Z`; “Good tại mỗi lần đến hạn”:

| Sau lần | SM-2 hiện tại (mô phỏng đúng code `reviewWord`) | FSRS-6 (v5.4.2, short-term tắt) |
|---|---|---|
| 1 | 3 ngày (ease 2.6, mastery 1) | 3 ngày |
| 2 | 8 ngày (ease 2.7, mastery 2) | 14 ngày |
| 3 | 22 ngày (ease 2.8, mastery 3 → **hết due**) | 57 ngày |
| 4 | không bao giờ ôn | 180 ngày (chạm trần) |

Preview cho **từ mới** (cùng ngày, cùng tham số):

| Lựa chọn | SM-2 hiện tại | FSRS-6, short-term tắt | FSRS-6, steps `1m,10m` |
|---|---|---|---|
| Again (quên) | 1 ngày | 1 ngày | 1 phút |
| Hard | — | 2 ngày | 6 phút |
| Good (nhớ) | `round(1 × 2.6)` = 3 ngày | 3 ngày | 10 phút |
| Easy | — | 8 ngày | 8 ngày |

Ghi chú: 6 phút là số v5.4.2 in ra (Hard = trung bình 1m,10m = 5,5m, làm tròn hiển thị); v6 legacy in 5.5 phút. Với `DefaultScheduler()` v6 (FSRS-7, mặc định) preview là Again 1p / Hard 0,6 ngày / Good **4,78 ngày** / Easy **53,87 ngày** (`allowModelOverride = true` cho FSRS-7) — nếu dùng v6 phải chỉ định `version: "FSRS-6"` và/hoặc `allowModelOverride: false`.

### 3.3 Lợi ích thực tế vs chi phí

**Lợi ích đo được / chắc chắn:** (1) sửa lỗi “mastered không bao giờ trở lại” — kiểm chứng bằng test; (2) mỗi thẻ có `stability` + `difficulty` riêng, dùng `elapsed_days` thật thay vì chỉ 1 `ease`; (3) 4 mức phản hồi + `lapses` là tín hiệu mà SM-2 2 nút không có; (4) `request_retention` + `get_retrievability` cho phép “độ nhớ ước tính”; (5) `log` mở đường cho retention thật, leech, optimizer; (6) `rollback` có sẵn cho undo.

**Chi phí:** khoảng 3–5 ngày dev (mục 5.9); phần đắt nhất là **migration + sync** (không phải thuật toán); đổi UI 2→4 nút; phải chọn cách auto-grade quiz; thêm bảng/log; test; dependency ~6,7 KB gzip.

**Không nên hứa:** không có số liệu “giảm X% số lần ôn” cho LinguaFlow; muốn biết phải log ≥ 2–4 tuần rồi so sánh. Trước khi có log, lợi ích chắc chắn là sửa lỗi mastery + 4 mức + log. FSRS **không sửa** thẻ kém (nghĩa mơ hồ, cloze nhiều đáp án) và **không thay** chất lượng câu hỏi. SM-2 hiện tại không tệ ở đoạn đầu (3→8→22 khá hợp lý); vấn đề chính là dừng ở mastery 3, không log, không lapse/leech.

## 4. Phân tích sâu 3–5 dự án

### 4.1 ts-fsrs — thư viện lõi (MIT, 922★)

**Kiến trúc.** Monorepo: `packages/fsrs` (npm `ts-fsrs` 6.0.1), `packages/srs-kit` (framework scheduler), binding optimizer riêng (`@open-spaced-repetition/binding`). v6 hỗ trợ FSRS-3/4/4.5/5/6/7. Có **hai API song song**: classic (legacy, giữ nguyên từ v5) và scheduler mới (v6). API classic vẫn export từ `src/legacy/index.ts`; JSDoc đánh dấu `@deprecated` ([legacy/fsrs.ts:39–42, 90–93, 211–230](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/fsrs.ts#L39-L42)).

**Card và log (v5.4.2 — API khuyến nghị P0).** `createEmptyCard(now)` → `{ due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review? }` ([legacy/default.ts:81–94](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/default.ts#L81-L94); [legacy/models.ts:37–47](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/models.ts#L37-L47)). `ReviewLog` có `rating, state, due, stability, difficulty, elapsed_days, last_elapsed_days, scheduled_days, learning_steps, review` ([legacy/models.ts:14–23](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/models.ts#L14-L23) — bản v5 in ra đúng 10 field này). `Rating`: Again=1, Hard=2, Good=3, Easy=4, Manual=0; `State`: New=0, Learning=1, Review=2, Relearning=3 (chạy thử in ra).

**Hàm thật (v5.4.2, đã chạy):**

| Việc | API | Ghi chú |
|---|---|---|
| tạo scheduler | `fsrs(params?: Partial<FSRSParameters>): FSRS` | [legacy/fsrs.ts:468–470](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/fsrs.ts#L468-L470); mặc định: retention 0.9, max 36500, fuzz false, short-term true, steps `[1m,10m]` / relearn `[10m]` ([legacy/constant.ts:12–15](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/legacy/constant.ts#L12-L15)), **21 weights = FSRS-6** |
| tạo thẻ | `createEmptyCard(now)` | thẻ mới state New |
| xem trước 4 nút | `f.repeat(card, now): Record<Grade,{card,log}>` | gọi 4 lần next bên trong; dùng để in nhãn khoảng cách |
| ghi nhận | `f.next(card, now, grade): { card, log }` | **không mutate** card đầu vào; `log.state` = state *trước* review, `log.review` = lúc review |
| hoàn tác | `f.rollback(card, log): Card` | đã chạy thử: trả về card trước review; cần đúng log vừa tạo |
| xác suất nhớ | `f.get_retrievability(card, now, false): number` | vd. card sau Good 3 ngày, ở +2 ngày → 0,909 |
| quên chủ động | `f.forget(card, now, resetCount?)` | tạo log `Rating.Manual` |
| lập lịch lại | `f.reschedule(card, reviews?, options?)` | cho optimizer/backfill sau này |

**Learning steps** ([middlewares/learning-steps/core.ts:57–112](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/middlewares/learning-steps/core.ts#L57-L112)): với `learning_steps = [1m, 10m]`, Again = 1m (về step 0), Hard = trung bình 2 step đầu (5,5m), Good = step kế (10m), step cuối Graduating = 1 ngày; Easy đi thẳng Review (ở đây 8 ngày). Công thức Hard: `secondMinutes === undefined ? firstMinutes * 1.5 : (firstMinutes + secondMinutes) / 2` (L83–86).

**Fuzz** (`middlewares/fuzzing/core.ts`): chỉ áp khi interval ≥ 2.5 ngày (`withFuzzing` L77–79); `FUZZ_RANGES` L11–15: 2.5–7 ngày ±15%, 7–20 ±10%, >20 ±5% (+1 delta). v6 có seed tất định (`fnv1aMulberry32Rng`, L42–66), v5 không thấy tham số seed.

**Leech middleware** ([middlewares/leech/middleware.ts:27–40](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/middlewares/leech/middleware.ts#L27-L40)): chỉ khi `previousState === Review && grade === Again` mới tính lapse; `if (lapses % leechThreshold === 0) scheduleStatus = "suspended"`. `DEFAULT_LEECH_THRESHOLD = 0` ([leech/schema.ts:15](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/middlewares/leech/schema.ts#L15)) — **mặc định tắt**; muốn dùng phải cấu hình. Đây là lib policy, không phải app queue.

**Desired retention** là target, không phải optimizer: `request_retention` (mặc định 0.9) truyền vào công thức interval; Anki gọi tool mô phỏng “optimal retention” riêng (mục 4.3). v6 `DefaultScheduler` nhận `desiredRetention` (L127) và các middleware tương ứng.

**v6.0.1 — API mới (breaking).** `DefaultScheduler(options)` là **async**; mặc định `version = "FSRS-7"` (L121), `enableFuzz = false` (L131), `desiredRetention = 0.9` (L127), `allowModelOverride = isFSRS7` (L130). Card mới có dạng khác hẳn: `{ stability, stabilityFast, difficulty, state, scheduleStatus, dueAt, lastReviewAt, cardId, reps, lapses, scheduledDays, learningStep }`; `preview()` trả về object lặp được các `{grade, card, revlog}`; `review()` → `{card, revlog}`; `rollback({card, revlog})`; `forget({card, now})` trả card. Nguồn: [scheduler/default-scheduler.ts:114–156](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/scheduler/default-scheduler.ts#L114-L156), `legacy/default.ts`, và lần chạy thử. Nhanh gọn:

```ts
import { DefaultScheduler, Rating } from "ts-fsrs";
const scheduler = await DefaultScheduler({
  version: "FSRS-6", desiredRetention: 0.9, maximumInterval: 180,
  enableFuzz: false, enableShortTerm: false, learningSteps: [], relearningSteps: [],
});
const card = scheduler.newCard({ now });
const { card: next, revlog } = scheduler.review({ card, grade: Rating.Good, now });
// next.dueAt, next.scheduledDays, next.stability, next.stabilityFast, next.learningStep
```

> Nếu chọn v6: **set `version: "FSRS-6"`** cho parity với Anki/v5; nhớ `preview()` không phải array (`preview.map(...)` hoặc `for..of`). `package.json` của `packages/fsrs` ghi `"engines": {"node": ">=24.0.0"}` và dependency `@open-spaced-repetition/srs-kit`; v5.4.2 ghi Node ≥20, không dependency runtime.

**Ưu/nhược so với LinguaFlow:** ưu — thuần TS, nhỏ, MIT, test dày, API rõ, có sẵn rollback/fuzz/steps; nhược — **không** có hàng đợi, daily limit, stats, undo UI, sync; phải tự làm toàn bộ policy quanh nó; v6 vừa đổi API mạnh; tài liệu tiếng Anh, chưa có ví dụ “session-based app” ngoài README.

### 4.2 word-atlas — gần LinguaFlow nhất (MIT, 6.049★, TS, React 19)

**Kiến trúc.** React 19 + TS + Vite, static dataset; `ts-fsrs: ^5.4.2`; localStorage-first (có IndexedDB fallback khi quota lỗi — [store.ts:308–309](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L308-L309)), backup có validate. Toàn bộ SRS gói trong 2 file: `src/store/srs.ts` (98 dòng) và `src/store/session.ts` (247 dòng).

**Cách làm đáng bắt chước:**

1. **Serialize gọn** ([srs.ts:4–17](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/srs.ts#L4-L17)): `{due: number(ms), s, d, el, sd, ls, reps, lapses, st:0|1|2|3, last?, seen}`; map qua lại `Card` tại `toCard/fromCard` (L32–57). `seen` = lần đầu gặp (không có trong ts-fsrs).
2. **Scheduler cache theo retention** ([srs.ts:22–30](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/srs.ts#L22-L30)): `fsrs({request_retention, enable_fuzz:true, enable_short_term:true, learning_steps:["1m","10m"], relearning_steps:["10m"]})`. `review()` (L59–63) và `preview()` (L66–75) trả `due - now` (ms) cho **nhãn 4 nút**. `retrievability()` L77–79.
3. **“Thành thạo” không chặn lịch:** `isMastered = st === 2 && s >= 21` (`MASTERED_STABILITY = 21`, L81–84); `dueIds` ([session.ts:7–13](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L7-L13)) chỉ lọc `c.due <= now` — không lọc mastered ⇒ từ mastered vẫn quay lại khi đến hạn.
4. **Auto-grade quiz bằng thời gian** ([session.ts:182–190](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L182-L190)): sai→Again; có hint→Hard; quá chậm (spell >20s, khác >9s)→Hard; spell nhanh <6s→Easy; còn lại Good. Chỉ chấm lần đầu cho mỗi từ trong phiên (`answer`, L192–226); revlog `{id, g, at}` lưu tối đa `REVLOG_MAX=5000` (L202; [store.ts:44](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L44)).
5. **Sai thì chèn lại sau 4 câu ở dạng khác, tối đa 2 lần, không chấm lại** (L212–223) — thay cho learning steps trong app phiên.
6. **Daily new + kế hoạch ngày:** `dailyNew: 10` ([store.ts:81](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L81)), `newToday` ([session.ts:15–17](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L15-L17)), `todayPlan`: `due + new còn lại`, ước lượng phút ([session.ts:37–42](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L37-L42)).
7. **Validate dữ liệu backup/local** ([store.ts:128–181](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L128-L181)): `validCard` kiểm `due>=0, d 0..11, st∈0..3`...; `sanitizeProgress` bỏ card hỏng, cap revlog 5000, chỉ nhận `version===2`. `key = word-atlas:v2:<id>` (L109).

**Ưu/nhược so với LinguaFlow:** ưu — gần như cùng stack, cùng localStorage-first, chứng minh ts-fsrs v5 + React chạy tốt; thiết kế queue phiên rất khớp. Nhược — không undo, không leech, log quá mỏng (`{id,g,at}`) để tính retention thật/optimizer; không cloud sync; `isMastered` chỉ hiển thị; dataset minh hoạ IELTS (không phải từ vựng ngữ cảnh câu như LinguaFlow). **Nên mượn:** wrapper serialize, `preview`, `gradeFor`, re-queue sai, `sanitizeProgress`, daily new; **không nên mượn:** độ mỏng của revlog, việc bật fuzz ngay khi merge còn “farther due”.

### 4.3 Anki (Rust, 33.558★) + AnkiDroid (Kotlin, 12.487★) — tham chiếu hành vi

**Anki — scheduler Rust** (`rslib/src/scheduler/`). Đây là “chuẩn vàng” về ngữ nghĩa: state machine New/Learning/Review/Relearning, queue, revlog, bury/suspend, filtered deck, FSRS params. Những gì đáng học:

- **Leech** ([states/review.rs:292–301](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/states/review.rs#L292-L301)): `lapses >= threshold && (lapses - threshold) % ceil(threshold/2) === 0` → cờ `leeched` (L95–106); khi đó [answering/mod.rs:194–196](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/answering/mod.rs#L194-L196) đặt `CardQueue::Suspended` nếu config là Suspend, và L361–363 `add_leech_tag(card.note_id)` ghi tag `leech` (`:572–575`). Test ở [review.rs:328–353](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/states/review.rs#L328-L353) xác nhận ngưỡng 8 → true tại 8, 12, 16… Mặc định `leech_fails: 8` ([deckconfig/schema11.rs:267–278](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/deckconfig/schema11.rs#L267-L278)) và `leech_action`.
- **Defaults** ([deckconfig/schema11.rs:239–278, 312](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/deckconfig/schema11.rs#L239-L278)): new **20/ngày**, review **200/ngày**, steps `[1m, 10m]`, relearn `[10m]`, `maximum_interval 36500`, `leech_fails 8`, `desired_retention 0.9`. Có cả `new_mix`, `interday_learning_mix`, `review_order` (L302–306) — các knob trộn bài.
- **Fuzz** ([states/fuzz.rs:65–74, 120–140](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/states/fuzz.rs#L65-L74)): `with_review_fuzz(fuzz_factor, interval, min, max)`; short intervals 1–2.49 ngày không fuzz; seed lưu theo card (`get_fuzz_factor`).
- **Trộn new/review** ([queue/builder/intersperser.rs:4–36, 65–80](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/queue/builder/intersperser.rs#L4-L36)): `Intersperser` lấy `ratio = (one_len+1)/(two_len+1)`, rồi so `relative_idx2 = (idx2+1)*ratio < (idx1+1)` để chọn nguồn kế tiếp — **tỉ lệ đều**, không bốc ngẫu nhiên.
- **Undo** ([queue/undo.rs:30–72](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/queue/undo.rs#L30-L72), [revlog/undo.rs:13–35](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/revlog/undo.rs#L13-L35)): undo khôi phục queue entry + cutoff + learning requeue, lưu snapshot; revlog thêm/xoá cũng là undoable. Test `undo_counts` ([queue/undo.rs:207–257](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/queue/undo.rs#L207-L257)) khẳng định undo/redo trả counts về đúng.
- **Optimal retention** ([fsrs/retention.rs:17–37](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/fsrs/retention.rs#L17-L37)): mô phỏng `fsrs::optimal_retention(..., Some(cards))`, kết quả **clamp [0.7, 0.95]** — cần revlog + simulator, không phải một dòng config.

**AnkiDroid** (`AnkiDroid/src/main/java/com/ichi2/anki/`): phần lịch gần như gọi backend Anki (`undoableOp { undo() }`; [Undo.kt:20–31](https://github.com/ankidroid/Anki-Android/blob/5f32ccef51497473c874dda90a63f6e2c601c4f6/AnkiDroid/src/main/java/com/ichi2/anki/Undo.kt#L20-L31)), snackbar undo (L44–52). Đáng học UI: `AnswerButtonsNextTime.from(state)` gọi `sched.describeNextStates(state.states)` để in khoảng cách cho **Again/Hard/Good/Easy** ([ui/windows/reviewer/AnswerButtonsNextTime.kt:7–21](https://github.com/ankidroid/Anki-Android/blob/5f32ccef51497473c874dda90a63f6e2c601c4f6/AnkiDroid/src/main/java/com/ichi2/anki/ui/windows/reviewer/AnswerButtonsNextTime.kt#L7-L21)); [Flag.kt:26–65](https://github.com/ankidroid/Anki-Android/blob/5f32ccef51497473c874dda90a63f6e2c601c4f6/AnkiDroid/src/main/java/com/ichi2/anki/Flag.kt#L26-L65) định nghĩa cờ màu 1–7 (`RED(1)..PURPLE(7)`). AnkiDroid là **client mỏng** — không copy scheduler. **Không copy code** (AGPL/GPL); chỉ dùng làm spec hành vi.

**Ưu/nhược:** ưu — ngữ nghĩa hoàn chỉnh, test dày, source đọc được; nhược — AGPL-3.0-or-later, Rust, kiến trúc collection/queue/revlog khổng lồ; port sang LinguaFlow là overkill. Mượn: ngưỡng leech, true retention, intersperser, nhãn khoảng cách 4 nút, undo snapshot, giới hạn ngày.

### 4.4 obsidian-spaced-repetition — mẫu migration SM-2 → FSRS (MIT, 2.641★, TS)

**Kiến trúc.** Plugin Obsidian, TS; hai thuật toán song song OSR (SM-2 biến thể, `scheduling/algorithms/osr/`) và FSRS (`scheduling/algorithms/fsrs/`); mỗi note có lịch riêng (`RepItemScheduleInfo`), có postpone, due-date histogram. FSRS dùng API classic (`createEmptyCard, FSRS, fsrs, State` — [sr-algorithm-fsrs.ts:1](https://github.com/st3v3nmw/obsidian-spaced-repetition/blob/298c19f699db4f66eb38c1775bfc7752d7c5963e/src/scheduling/algorithms/fsrs/sr-algorithm-fsrs.ts#L1)).

**Điểm đáng giá nhất — `fsrs-helpers.ts`:**

```ts
// fsrs-helpers.ts:83–100 (rút gọn, giữ công thức)
export function sm2ScheduleToFsrsCard(schedule, now): CardInput {
  const interval = Math.max(1, Math.round(schedule?.interval ?? 1));
  const due = schedule?.dueDate ? schedule.dueDate.clone() : now.clone();
  const lastReview = due.clone().subtract(interval, "d");
  return { due: due.toDate(), stability: Math.max(0.1, interval),
    difficulty: easeToDifficulty(schedule?.latestEase),
    elapsed_days: Math.max(0, now.diff(lastReview, "days")),
    scheduled_days: interval, learning_steps: 0,
    reps: Math.max(1, Math.round(Math.log2(interval + 1))), lapses: 0,
    state: State.Review, last_review: lastReview.toDate() };
}
```

`easeToDifficulty` L54–62: `clamp(10 - ((ease-130)/(370-130))*9, 1, 10)` (ease legacy 130..370); `difficultyToEase` là nghịch đảo. `buildFsrsParameters` L19–25: `request_retention`, `maximum_interval`, `enable_short_term: true`. `cardCalcUpdatedSchedule` L100–117: card FSRS dùng tiếp; card SM-2 cũ thì `sm2ScheduleToFsrsCard` rồi `next()`. Postpone ([question-postponement-list.ts:37–60](https://github.com/st3v3nmw/obsidian-spaced-repetition/blob/298c19f699db4f66eb38c1775bfc7752d7c5963e/src/data/data-structures/card/questions/question-postponement-list.ts#L37-L60)): danh sách hoãn theo ngày (tự clear khi sang ngày mới).

**Ưu/nhược:** ưu — đúng bài toán migrate, có sẵn công thức; dual-run cho phép rollback; cùng TS. Nhược — scheduling theo note (không phải từng từ), phụ thuộc Obsidian/moment; `reps` bịa theo log2; difficulty từ ease cũng chỉ là xấp xỉ. Với LinguaFlow, **đây là nguồn chính cho mapping** (mục 5.4), nhưng phải ghi rõ là xấp xỉ và sửa `elapsed_days` theo timestamp ISO.

### 4.5 LinguaCafe — SRS “thang bậc” kiểu Leitner (GPL-3.0, 1.500★, Vue/PHP)

**Kiến trúc.** Laravel + Vue; SRS nằm ở model `EncounteredWord` (và `Phrase`) + `ReviewService` + `Review.vue`, không có bảng log. `stage` ∈ −7..−1 (đang học), `stage ≥ 0` = đã thuộc/không lên lịch; `relearning` boolean; `next_review` date-only.

- **Thang mặc định** ([database/seeders/SettingsSeeder.php:104–119](https://github.com/simjanos-dev/LinguaCafe/blob/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8/database/seeders/SettingsSeeder.php#L104-L119)): −7→[0], −6→[1], −5→[2,3], −4→[6,7,8], −3→[15..18], −2→[37..42], −1→[94..101] ngày. Không ease, không difficulty.
- **Cân bằng tải** ([app/Models/EncounteredWord.php:36–78](https://github.com/simjanos-dev/LinguaCafe/blob/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8/app/Models/EncounteredWord.php#L36-L78)): với `stage<0`, lấy list ngày ứng viên; **chọn ngày có ít từ đến hạn nhất** (`$possibleDates[$i]->count < $possibleDates[$nextReviewIndex]->count`, L66) rồi đặt `next_review`; set `relearning` khi tụt stage (chỉ trừ 1 bậc; lần miss lần đầu bật relearning L43–45); `added_to_srs` lần đầu (L72–74).
- **Chọn bài** ([app/Services/ReviewService.php:44–66,111–126](https://github.com/simjanos-dev/LinguaCafe/blob/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8/app/Services/ReviewService.php#L44-L66)): `stage < 0`; khi không practice: `whereDate("next_review","<=", today)` **hoặc** `relearning=true`; `inRandomOrder()`; gộp **words + phrases** vào một mảng (`type`), lọc theo book/chapter nếu có — trộn ôn từ và cụm từ trong cùng phiên.
- **Nút** ([resources/js/components/Review/Review.vue:575–590](https://github.com/simjanos-dev/LinguaCafe/blob/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8/resources/js/components/Review/Review.vue#L575-L590) nhớ; `:632–641` quên): nhớ → `stage+1`; quên → `stage−1` + `relearning=true` (chỉ khi stage > −7; nếu −6 thì không đặt relearning); practice mode không ghi DB.

**Ưu/nhược:** ưu — đơn giản, có **jitter/cân bằng tải ngày** (tránh dồn hàng nghìn từ vào một ngày), trộn word+phrase, practice mode, relearning marker; chạy được trên dữ liệu lớn. Nhược — **không phải SRS thích nghi**: 7 bậc cố định, không ease/difficulty, không log, phụ thuộc DB (mỗi lần chọn phải query count); `inRandomOrder` làm xếp hạng không tất định; date-only dính timezone. Không nên thay FSRS bằng thang này. **Mượn ý tưởng:** jitter khoảng cách (chọn ngày ít tải) — có thể thêm như “load balancing” P2; trộn word+phrase; practice không đổi lịch.

### 4.6 Bổ sung ngắn (theo gợi ý của lead)

- **Lector** (AGPL-3.0, 65★, TS; 2026-12-16). Cloze SRS rất đơn giản: `ClozeMasteryLevel` = 0/25/50/75/100 → `calculateNextReview` (0/1/3/7/14 ngày, [src/app/practice/utils.ts:100–111](https://github.com/heuwels/lector/blob/228a7d39928a5cdec9cd1661869dc1a9396486f6/src/app/practice/utils.ts#L100-L111)); sau khi chấm, `persistReview` ghi row `clozeSentences` trước (source-of-truth; nếu fail thì không tăng điểm/không sang câu), `updateWordState(..., "known")` chỉ khi mastery 100 ([src/app/practice/persist-review.ts:11–49](https://github.com/heuwels/lector/blob/228a7d39928a5cdec9cd1661869dc1a9396486f6/src/app/practice/persist-review.ts#L11-L49)); có Anki addon/sync. **Mượn:** mastery ladder cho cloze riêng, “review row là source of truth”, chỉ promote word state khi đạt mức cao. Không copy code (AGPL).
- **LingKuma** (MIT, 131★, JS; 2026-09-26). [server/models/Word.js:33–78](https://github.com/lingkuma/LingKuma/blob/ce64e2d1d77c32359037ce2328427602683e5556/server/models/Word.js#L33-L78): `status` string mặc định "1" (1..5), `statusHistory` Map + `state1..5CreateTime/UpdateTime`; không thấy trường `nextReview/interval` trong model/routes `words.js` (đã grep `review|interval|SRS`) — **không xác nhận được thuật toán SRS** từ code đã đọc. **Mượn:** lưu timestamp từng trạng thái để vẽ tiến trình; không dùng làm chuẩn SRS.
- **earthworm** (AGPL-3.0, 11.347★, TS). Không có SRS: `userCourseProgress` chỉ có `statementIndex` + unique `(userId, coursePackId)` ([packages/schema/src/schema/userCourseProgress.ts:4–25](https://github.com/cuixueshe/earthworm/blob/46fbdb2b8bf388c3f6020d9aeffef28da1d86493/packages/schema/src/schema/userCourseProgress.ts#L4-L25)); “words” chỉ là localStorage `showWordsWidth`. Đáng học UX active recall (gõ cả câu/dictation) chứ không phải lịch ôn.
- **free-spaced-repetition-scheduler** (MIT, 756★). Chỉ có README + LICENSE + README_CN (tree 3 file) — **không code**. README L15–25: FSRS gốc từ mô hình DHP/DSR (difficulty, stability, retrievability) với 3 luật: tài liệu phức tạp → tăng stability ít; stability cao → tăng ít; retrievability thấp → tăng nhiều. Dùng làm nền lý thuyết, không trích code.

## 5. Thiết kế tích hợp ts-fsrs (bắt tay làm được)

### 5.1 Chọn phiên bản, cài đặt, wrapper

```bash
npm i -E ts-fsrs@5.4.2   # pin exact; npm latest hiện là 6.0.1
```

Lý do chọn v5.4.2: API classic (đúng như word-atlas và obsidian đang dùng), `ReviewLog` có `elapsed_days`/`last_elapsed_days`, 0 dependency runtime, Node ≥20, MIT. `ts-fsrs@6.0.1` là `latest` và là tương lai (FSRS-7, API mới + srs-kit), nhưng breaking; chỉ nên spike sau P0. **Không** viết `FSRS-lite` (mục 8).

`src/lib/fsrs.ts` (mới) — wrapper tối thiểu, giữ `SavedWord` không phụ thuộc kiểu `Date` của ts-fsrs:

```ts
import { createEmptyCard, fsrs, State, type Card, type Grade } from "ts-fsrs";
import type { SavedWord, SrsCardState } from "../types/models";

export const srs = fsrs({
  request_retention: 0.9,
  maximum_interval: 180,
  enable_fuzz: false,
  enable_short_term: false,   // phiên học của app không có queue theo phút
  learning_steps: [],
  relearning_steps: [],
});

export function toFsrsCard(s: SrsCardState | undefined, now: Date): Card {
  if (!s) return createEmptyCard(now);
  return {
    due: new Date(s.due), stability: s.stability, difficulty: s.difficulty,
    elapsed_days: s.elapsedDays, scheduled_days: s.scheduledDays,
    learning_steps: s.learningSteps, reps: s.reps, lapses: s.lapses,
    state: s.state as State,
    last_review: s.lastReview ? new Date(s.lastReview) : undefined,
  };
}

export function fromFsrsCard(c: Card): SrsCardState {
  return {
    due: c.due.toISOString(), stability: c.stability, difficulty: c.difficulty,
    elapsedDays: c.elapsed_days, scheduledDays: c.scheduled_days,
    learningSteps: c.learning_steps, reps: c.reps, lapses: c.lapses,
    state: c.state as SrsCardState["state"],
    lastReview: c.last_review?.toISOString(),
  };
}

export function rateWord(word: SavedWord, grade: Grade, now: Date) {
  const { card, log } = srs.next(toFsrsCard(word.srs, now), now, grade);
  return { card, log }; // log: ReviewLog v5; card: trạng thái sau
}
```

Snippet trên đã chạy `tsc --strict --noUncheckedIndexedAccess --noUnusedLocals` với `ts-fsrs@5.4.2`: pass (snippet migrate cũng pass). Xem trước 4 nút: `srs.repeat(toFsrsCard(word.srs, now), now)` → `Record<Grade, { card, log }>`; nhãn = `preview[g].card.due.getTime() - now.getTime()` (mẫu code UI ở 5.5). `srs.rollback(card, log)` cho undo. `srs.get_retrievability(card, now, false)` cho “độ nhớ ước tính”. Lưu ý `Rating` và `State` là enum số; không lưu enum dạng chuỗi.

### 5.2 Tham số P0 và lý do

| Tham số | P0 | Vì sao / khi đổi |
|---|---|---|
| `request_retention` | `0.9` | mặc định Anki & ts-fsrs; P1 cho chọn 0.85/0.9/0.95 (clamp 0.7–0.97 như word-atlas [store.ts:189](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L189); Anki optimal clamp 0.7–0.95 [retention.rs:36](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/fsrs/retention.rs#L36)). Đổi retention **không cần migrate** card; interval đổi từ lần ôn kế tiếp |
| `maximum_interval` | `180` | parity với SM-2 hiện tại; sau 2–4 tuần có thể nâng 365/36500 (Anki để 36500). Đừng nâng ngay kẻo interval nhảy lớn bất ngờ |
| `enable_fuzz` | `false` | fuzz làm preview lệch due thực + phá `pickFartherWord`; **chỉ bật sau khi sync đổi sang LWW** (P1). Khi bật, ghi nhãn “~” |
| `enable_short_term` | `false` | app không có queue phút; Again = due sau 1 ngày (state vẫn Review), trong phiên xử lý bằng re-queue. Tránh phải thêm Learning steps/queue |
| `learning_steps` / `relearning_steps` | `[]` / `[]` | không dùng; nếu P1 muốn “Học lại sau 10 phút” mới bật `["1m","10m"]`/`["10m"]` (khi đó preview 1p/6p/10p/8n) |
| `enable_short_term: true` + steps | (P1) | Chỉ khi có timer/“ôn lại sau 10 phút”; cần xử lý state Learning/Relearning trong due/select + UI |

Cố định cấu hình này trong một chỗ (`src/lib/fsrs.ts`) để `preview` và `next` luôn cùng tham số. Nếu dùng v6, `version: "FSRS-6"` + `allowModelOverride: false` mới tương đương; mặc định v6 là FSRS-7 (khác hành vi, xem 3.2).

### 5.3 Schema đề xuất

```ts
// src/types/models.ts — thêm; 13 field cũ của SavedWord giữ nguyên
export type SrsState = 0 | 1 | 2 | 3; // New, Learning, Review, Relearning

export interface SrsCardState {
  due: string;              // ISO UTC — thay nextReviewAt làm nguồn due
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: SrsState;
  lastReview?: string;      // ISO UTC
}

export interface SavedWord {
  // ... id, word, normalizedWord, translation, ipa, partOfSpeech,
  // contextSentence, bookId?, masteryLevel, nextReviewAt, intervalDays,
  // easeFactor, createdAt: GIỮ NGUYÊN để UI/cloud cũ không vỡ
  srs?: SrsCardState;
  srsUpdatedAt?: string;    // ISO; LWW khi sync
  srsSchema?: 1;            // đánh dấu đã migrate khỏi SM-2
}

export interface WordReviewLog {
  id: string;               // crypto.randomUUID() — idempotency key khi sync
  wordKey: string;          // normalizedWord — KHÔNG dùng SavedWord.id (id local khác id cloud)
  reviewedAt: string;
  rating: 1 | 2 | 3 | 4;
  stateBefore: SrsState;
  dueBefore: string;
  scheduledDaysBefore: number;
  elapsedDays: number;
  stabilityBefore: number;
  difficultyBefore: number;
  stabilityAfter: number;
  difficultyAfter: number;
  dueAfter: string;
  scheduledDaysAfter: number;
  durationMs?: number;
  mode?: "flashcard" | "meaning" | "cloze" | "word" | "listen" | "spell";
  source: "manual" | "auto";
  early: boolean;           // true nếu now < due trước khi ôn
  undone?: boolean;
}
```

- **Log đủ giàu:** `srs.next()` trả `log` = snapshot **trước** review (`state`, `due`, `stability`, `difficulty`, `elapsed_days`, `last_elapsed_days`, `scheduled_days`, `learning_steps`, `review`) và `card` = **sau** review. `WordReviewLog` gộp cả hai + metadata UI; đủ cho retention/forecast/optimizer sau này. Đừng lưu log mỏng kiểu `{id,g,at}` như word-atlas.
- **Local key:** đổi `STORAGE_KEYS.savedWords` thành `"linguaflow.saved_words.v2"`; `loadSavedWords` đọc v2, nếu chưa có thì đọc v1 → migrate → ghi v2; **không xoá v1** (rollback). Thêm `reviewLogs: "linguaflow.review_logs.v1"` (mảng `WordReviewLog`), `srsMeta: "linguaflow.srs_meta.v1"` (`{schema, engine, migratedAt}`). Cap log 5000 (FIFO) như `REVLOG_MAX` của word-atlas ([store.ts:44](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L44)), và trim khi vượt. `App.tsx:242–253` `stateKeys` (storage event cross-tab) phải thêm key log.
- **Validate khi đọc:** với `srs`, yêu cầu `due` parse được, `stability≥0`, `difficulty 1..10` (hoặc 0 nếu New), `state∈0..3`, `reps/lapses≥0`, `scheduledDays≥0`, `elapsedDays≥0`; nếu hỏng → bỏ `srs` và chạy migration từ legacy (không crash). Đừng tin localStorage/backup: làm như `validCard` + `sanitizeProgress` của word-atlas ([store.ts:128–181](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/store.ts#L128-L181)).
- **SQL** (file mới `supabase/migrations/202612170001_word_srs.sql`):

```sql
alter table public.saved_words
  add column if not exists srs jsonb,
  add column if not exists srs_updated_at timestamptz;

create table if not exists public.word_review_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  word_key text not null,
  reviewed_at timestamptz not null,
  rating smallint not null check (rating between 1 and 4),
  state_before smallint not null check (state_before between 0 and 3),
  elapsed_days real not null default 0,
  scheduled_days real not null default 0,
  stability_after real not null default 0,
  difficulty_after real not null default 0,
  due_after timestamptz,
  duration_ms integer,
  mode text,
  source text not null default 'manual',
  early boolean not null default false,
  undone boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_word_review_logs_user_time
  on public.word_review_logs (user_id, reviewed_at desc);
alter table public.word_review_logs enable row level security;
create policy "word_review_logs_all_own" on public.word_review_logs
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

  (Cột mới để nullable → không cần backfill; app tự migrate lazy. `srs` jsonb chứa đúng `SrsCardState`; có thể thêm `srs_version` nếu muốn.)

### 5.4 Migration SM-2 → FSRS (mapping mastery/ease/interval)

**Nguyên tắc:** deterministic, idempotent, không mất từ; giữ `nextReviewAt` cũ làm `due`; chỉ tạo `srs` khi chưa có. Mapping mượn obsidian `sm2ScheduleToFsrsCard` ([fsrs-helpers.ts:83–100](https://github.com/st3v3nmw/obsidian-spaced-repetition/blob/298c19f699db4f66eb38c1775bfc7752d7c5963e/src/scheduling/algorithms/fsrs/fsrs-helpers.ts#L83-L100)), đổi thang ease của LinguaFlow (1.3..3.0 thay vì 130..370):

| Dữ liệu cũ | `srs` sau migrate |
|---|---|
| `masteryLevel === 0` | `state: 0 (New)`, `stability: 0`, `difficulty: 0`, `reps: 0`, `lapses: 0`, `scheduledDays: 0`, `due = nextReviewAt` (fallback now), `lastReview` undefined |
| `masteryLevel 1..3` | `state: 2 (Review)`; `stability = max(1, intervalDays)`; `difficulty = clamp(10 − ((ease − 1.3) / 1.7) × 9, 1, 10)`; `scheduledDays = intervalDays`; `elapsedDays = max(0, floor((now − (due − intervalDays)) / 86400000))`; `reps = max(1, masteryLevel)`; `lapses: 0`; `lastReview = nextReviewAt − intervalDays`; `due = nextReviewAt` |

Ví dụ số: ease 2.5 → difficulty **3,65**; ease 2.6 → **3,12**; ease 2.7 → **2,59**; ease 2.8 → **2,06**; ease 1.3 → **10**; ease 3.0 → **1**. interval 22, ease 2.8, mastery 3 → `{state: 2, stability: 22, difficulty: 2.06, scheduledDays: 22}`. `reps = masteryLevel` là ước lượng thô (không có log); chấp nhận vì `stability` mới là state chính. `lapses = 0` vì dữ liệu cũ không đếm.

```ts
// src/lib/fsrsMigration.ts (mới)
import { createEmptyCard } from "ts-fsrs";
import type { SavedWord } from "../types/models";
import { fromFsrsCard } from "./fsrs";

export function migrateLegacyWord(word: SavedWord, now: Date): SavedWord {
  if (word.srs) return word;
  const interval = Math.max(1, Math.round(Number.isFinite(word.intervalDays) ? word.intervalDays : 1));
  const ease = Math.min(3, Math.max(1.3, Number.isFinite(word.easeFactor) ? word.easeFactor : 2.5));
  const due = new Date(word.nextReviewAt);
  const dueMs = Number.isNaN(due.getTime()) ? now.getTime() : due.getTime();
  const mastery = Math.max(0, Math.min(3, Math.floor(Number.isFinite(word.masteryLevel) ? word.masteryLevel : 0)));
  if (mastery === 0) {
    const card = createEmptyCard(new Date(dueMs));
    return { ...word, srs: fromFsrsCard(card), srsSchema: 1, srsUpdatedAt: now.toISOString() };
  }
  const lastReviewMs = dueMs - interval * 86_400_000;
  const elapsedDays = Math.max(0, Math.floor((now.getTime() - lastReviewMs) / 86_400_000));
  const difficulty = Math.min(10, Math.max(1, 10 - ((ease - 1.3) / 1.7) * 9));
  return { ...word, srsSchema: 1, srsUpdatedAt: now.toISOString(), srs: {
    due: new Date(dueMs).toISOString(), stability: interval, difficulty,
    elapsedDays, scheduledDays: interval, learningSteps: 0,
    reps: mastery, lapses: 0, state: 2, lastReview: new Date(lastReviewMs).toISOString(),
  } };
}
```

Chạy migration trong `loadSavedWords()` (và cho row cloud chưa có `srs`), một lần cho mỗi từ; nếu `srs` đã có thì return ngay. Không lấy `now` cho phần lõi (chỉ `elapsedDays`/`srsUpdatedAt` dùng now; chấp nhận thay đổi giữa các máy — nội dung chính như nhau).

**Field cũ sau mỗi lần review** — derive để UI cũ + Supabase cột cũ vẫn có nghĩa (và để app cũ không thấy dữ liệu rác):

```ts
export function legacyFieldsFromCard(c: Card) {
  const mastered = c.state === State.Review && c.stability >= 21;
  return {
    nextReviewAt: c.due.toISOString(),
    intervalDays: Math.max(1, Math.round(c.scheduled_days)),
    masteryLevel: c.state === State.New ? 0 : mastered ? 3 : c.state === State.Review ? 2 : 1,
    easeFactor: Math.min(3, Math.max(1.3, 1.3 + ((10 - Math.min(10, Math.max(1, c.difficulty))) / 9) * 1.7)),
  };
}
```

**“Thành thạo”** không còn là `masteryLevel >= 3` (nghĩa cũ: không bao giờ ôn). Đổi hiển thị sang `state === Review && stability >= 21` như word-atlas `isMastered` ([srs.ts:81–84](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/srs.ts#L81-L84)), và **bỏ điều kiện `masteryLevel < 3`** khỏi `isDueForReview` dùng trong `countDueWords`/`selectDueWords`/`vocabTraining`. Từ cũ mastery 3 sẽ trở lại khi đến `nextReviewAt`; due count có thể tăng ngay sau nâng cấp — đó là hành vi đúng, cần ghi chú release.

### 5.5 Luồng review, 4 nút, auto-grade, UI

**Chữ ký handlers trong `App.tsx` (L1559–1591):** đổi `remembered: boolean` → `grade: Grade`; `handleReviewWord(word, grade)`; `handleReviewWordsBatch(results: Array<{ word: SavedWord; grade: Grade; mode?: ...; durationMs?: number }>)`. Nơi gọi: `FlashcardSession.tsx:11` (`onReview`), `TrainingView.tsx:52,79` (`onReviewWord`), `VocabTrainingSession.tsx:13–14,31,139–141` (`onReviewBatch`).

**Flashcard 4 nút** (`FlashcardSession.tsx:124–140`): thay grid 2 nút bằng grid 4 nút; mỗi nút lấy nhãn từ `repeat()`:

```tsx
const gradeOrder = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const;
const preview = srs.repeat(toFsrsCard(activeWord.srs, now), now);
const ms = (g: Grade) => preview[g].card.due.getTime() - now.getTime();
const label = (value: number) => value < 86_400_000
  ? `${Math.max(1, Math.round(value / 60_000))} phút`
  : `${Math.round(value / 86_400_000)} ngày`;
// nút: Again(label(ms(Rating.Again))) ... Easy; bấm → onReview(activeWord, grade)
```

Thêm phím tắt `1..4` (như Anki, `ReviewHotkeyInformationDialog` của LinguaCafe) là P1 nhỏ; không cần chờ. `now` nên tính một lần lúc render thẻ, lưu cùng `durationMs` khi bấm.

**Quiz/cloze (`VocabTrainingSession`)** — P0 map nhị phân:

```ts
const grade = isCorrect ? Rating.Good : Rating.Again;
```

P1: dùng timing/hint như word-atlas `gradeFor` ([session.ts:182–190](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L182-L190)):

```ts
function gradeFromQuiz(kind: VocabQuestionKind, correct: boolean, ms: number, hinted: boolean): Grade {
  if (!correct) return Rating.Again;
  if (hinted || ms > (kind === "spell" ? 20_000 : 9_000)) return Rating.Hard;
  if (kind === "spell" && ms < 6_000) return Rating.Easy;
  return Rating.Good;
}
```

Ghi `source: "auto"` và `mode` trong log để sau này biết điểm khác biệt giữa tự chấm và quiz. Không nên để auto-grade bằng thời gian ảnh hưởng lịch ngay từ P0 (dễ nhiễu); chỉ manual flashcard có 4 mức đầy đủ.

**Due/count/select:** `isDueForReview(word, now)` dùng `srs.due` (fallback `nextReviewAt` nếu chưa migrate); `countDueWords` đếm **toàn bộ** từ due (không lọc mastery, không cap 20 — giữ đúng ý test `bugfixes.test.ts:86–103`); `selectDueWords(words, maxItems=20, now)` sort `due` tăng dần; `vocabTraining.selectTrainingWords` bỏ fallback `masteryLevel < 3` (thay bằng “chưa mastered” hoặc shuffle toàn bộ). `selectDueWords` hiện dùng cho TrainingView & vocabTraining; `TrainingView.tsx:92–93` cần cập nhật type. `WordDetailSheet.tsx:29,80–91` hiển thị `mastered`, `intervalDays`, `easeFactor`, `nextReviewAt`: đổi sang `scheduledDays`, `difficulty`, `due`, `retrievability`; giữ “thành thạo” theo stability ≥ 21.

**XP/coin/streak:** giữ nguyên; `FlashcardSession` chỉ đếm “nhớ” (`rememberedCount`) — P0 có thể coi grade ≥ Good là nhớ; không đổi công thức XP để tránh ảnh hưởng cân bằng. Ghi log trước/sau khi XP; xem undo (5.7).

### 5.6 Sync Supabase: thay “farther due” bằng LWW card + union log

1. **Schema:** chạy SQL 5.3. `saved_words` hiện có `unique (user_id, normalized_word)`; `word_review_logs` khoá theo `word_key = normalized_word` (vì `id` local `word-<uuid>` không được gửi lên cloud — `cloudSync.ts:186–198`; `mapWordRow` lấy `String(row.id)`).
2. **`mapWordRow`** (`cloudSync.ts:23–39`): đọc thêm `row.srs` (validate như local) + `srs_updated_at`; `upsertCloudWordsBatch`/`upsertCloudWord` gửi thêm `srs`, `srs_updated_at`. `old app` không gửi các cột này nên chúng **không bị ghi đè** khi conflict (chỉ các cột trong payload được update); nhưng cột legacy vẫn bị old app sửa → phải ép mọi thiết bị cập nhật.
3. **`syncMerge.ts`:** bỏ `pickFartherWord`; thay bằng `pickNewerSrs(local, cloud)`: nếu một bên có `srs` → ưu tiên bên có `srs` (sau khi migrate legacy); nếu cả hai có → so `srsUpdatedAt` (bằng nhau: so `reps`, rồi `lastReview`, cuối cùng giữ cloud). `mergeReviewLogs(local, cloud)`: `Map<id, log>` union; trùng id thì giữ bản cloud (immutable); sort `reviewedAt`. Thêm `mergeWordLists` gọi cả hai; `App.tsx:488` dùng; `App.tsx:493–503` thêm so sánh `srs`/`srsUpdatedAt` vào điều kiện `toPush`.
4. **Đẩy log:** `pushReviewLogs(userId, logs)` → `supabase.from("word_review_logs").upsert(rows, { onConflict: "id", ignoreDuplicates: true })` từng chunk 500; **idempotent**; `fetchCloudReviewLogs` phân trang 1000 như `fetchCloudWords` (`cloudSync.ts:92–120`). Không cần Realtime cho log; chỉ cần khi sync.
5. **Thứ tự sync:** tải words + logs → merge words (LWW) → hợp nhất logs → ghi local → đẩy phần khác biệt (words + logs mới). Nếu log của local đã bị cloud nhận trước (cùng id) thì bỏ qua. Có thể giữ lại `saved_words` realtime hiện có (`cloudSync.ts:522,557`) — khi cloud word mới hơn `srsUpdatedAt`, cập nhật local; không ghi đè log.
6. **Undo + sync:** log chưa từng push → xoá local, không push gì. Log đã push → đặt `undone: true` (update theo `id`) và upsert lại card cũ; stats bỏ qua `undone`. Nếu chọn “chỉ đồng bộ log khi kết thúc phiên” (giống `handleReviewWordsBatch` hiện tại) thì undo trong phiên đơn giản hơn — nhưng mất log nếu app bị kill giữa phiên; ưu tiên push ngay + `undone`.
7. **Không** gửi `SavedWord.id`; **không** dùng `created_at` cloud thay `srsUpdatedAt`; **không** để `mergeWordLists` “xa hơn thắng” nữa (sai với FSRS: một lapse làm due gần lại, fuzz làm lệch ngày, mastered stability cao nhưng lịch có thể gần).

### 5.7 Undo, leech, thống kê retention, daily limit, interleaving, cloze

- **Undo (P1, S/M):** không có undo hiện tại. Thiết kế: mỗi lần review lưu snapshot trước (`prevSrs`, `prevLegacyFields`) + `logId` vào stack của phiên; Undo → `srs.rollback(currentCard, log)` (đã chạy thử, trả card trước) hoặc đơn giản gán lại snapshot, xoá log vừa thêm, đặt lại `savedWords`, rồi nếu đã sync thì `undone: true` + `upsertCloudWord` bản cũ. Chỉ undo được trong phiên hiện tại (chưa làm persistent undo/redo như Anki `Undo.kt`, [queue/undo.rs:30–72](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/queue/undo.rs#L30-L72)). Chính sách XP: giữ XP (ghi rõ) hoặc trừ bằng `stats` snapshot — chọn một và test. Anki test `undo_counts` ([undo.rs:207–257](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/queue/undo.rs#L207-L257)) là mẫu acceptance: undo nhiều lần trả count về đúng.
- **Leech (P1, S):** dùng `srs.lapses` có sẵn (`Again` từ state Review tăng lapses; đã thấy v5: lapse → `lapses: 1`, `scheduled_days: 1`). Ngưỡng **8** theo Anki (`leech_fails: 8`, [schema11.rs:272](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/deckconfig/schema11.rs#L272); `leeched` tính lại tại [review.rs:294–301](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/states/review.rs#L294-L301)). **Không auto-suspend** như Anki; chỉ tính `isLeech = lapses >= 8` (hoặc lưu `leechFlaggedAt`), hiện chip “Từ khó nhớ” + mục lọc; có thể gợi ý viết lại câu ví dụ / thêm vào phiên luyện. Nếu muốn đúng chu kỳ half-threshold của Anki, dùng `leech_threshold_met` ([review.rs:294–301](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/states/review.rs#L294-L301)) — không cần. Không dùng middleware leech của ts-fsrs (mặc định tắt, `scheduleStatus: suspended`; [leech/schema.ts:15](https://github.com/open-spaced-repetition/ts-fsrs/blob/2877a0da6668b6d2f0a1fb08ff8dc418ce936b39/packages/fsrs/src/middlewares/leech/schema.ts#L15)), vì app không có khái niệm suspend.
- **Thống kê retention (P1, M) — công thức từ log:**
  - `trueRetention = #{stateBefore === 2 && rating > 1} / #{stateBefore === 2}` (chỉ review state, loại New/Learning; loại `undone`) — giống “true retention” của Anki.
  - `againRate = #{rating === 1} / #{all}`; `reviewCount` theo ngày; `newLearned` = `stateBefore === 0`; `forecast(d)` = đếm `srs.due` theo ngày local trong 7 ngày tới.
  - `avgRetrievability = mean(srs.get_retrievability(card, now, false))` trên thẻ Review; hiển thị “độ nhớ ước tính”.
  - `leechCount = #{lapses >= 8}`; `avgInterval`; lịch sử 30 ngày cho biểu đồ (có thể dùng chung `readingStats.ts` pattern).
- **Daily limits (P1, M):** hiện chỉ `selectDueWords` mặc định 20/phiên, `selectTrainingWords(total=10)`; chưa có new/review per day. Đề xuất settings `{dailyNew: 10, dailyReview: 100, retention: 0.9, fuzz: false}` (Anki 20/200; word-atlas new 10). Đếm *today* từ logs (`stateBefore===0` cho new; `stateBefore===2` cho review) hoặc dùng `stats` ngày như `formatDayKey`; `newLeft`/`reviewLeft` cắt danh sách; **`countDueWords` vẫn trả tổng** (badge không nói dối).
- **Interleaving (P1, S/M):** `vocabTraining.ts:100–113` đã xoay vòng 5 kiểu quiz — giữ. Thêm (a) trộn new/due theo tỉ lệ đều như Anki `Intersperser` (`ratio=(newLen+1)/(reviewLen+1)`), tránh cùng từ liên tiếp; (b) sai → chèn lại sau 4 câu ở dạng khác, tối đa 2 lần, **không chấm lại log** (word-atlas [session.ts:212–223](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L212-L223)). Luôn hiển thị “ôn tập xen kẽ” giúp tránh học vẹt theo cụm.
- **Cloze + SRS / sentence cards (P1–P2, M/L):**
  - P0: giữ 1 thẻ FSRS/từ; `mode` ghi trong log (`cloze`/`meaning`/`spell`...); `buildClozeSentence` hiện thay từ trong `contextSentence` (kể cả biến thể s/es/ed/ing — `vocabTraining.ts:24–43`) và fallback `meaning`; `kinds` xoay vòng L100–113. Không tách state ngay.
  - P1: tách **cloze card riêng** theo `(wordKey, contextHash)` (hash contextSentence), ví dụ key `wordKey + ":" + hash(contextSentence)`; lý do: nhận diện từ và điền cloze là hai trí nhớ khác nhau; FSRS giả định 1 card = 1 “memory”. Có thể để `ClozeCardState` trong map `linguaflow.cloze_cards.v1` (hoặc bảng `cloze_cards`) và dùng chung `srs`; log thêm `mode: "cloze"`. Lector làm tương tự ở mức đơn giản: mỗi câu cloze có mastery/nextReview riêng, `persistReview` ghi row cloze trước, chỉ khi mastery 100 mới `updateWordState(..., "known")` ([persist-review.ts:11–49](https://github.com/heuwels/lector/blob/228a7d39928a5cdec9cd1661869dc1a9396486f6/src/app/practice/persist-review.ts#L11-L49); [utils.ts:100–111](https://github.com/heuwels/lector/blob/228a7d39928a5cdec9cd1661869dc1a9396486f6/src/app/practice/utils.ts#L100-L111)).
  - P2: **sentence card** là review unit riêng (`kind: "sentence"`, `ref = bookId/chapterId/sentenceIndex`, prompt = câu gốc, đáp án = nghĩa/nghe hiểu). Không dùng chung `SavedWord`; tạo type `ReviewUnit`/bảng `sentence_cards` nếu cần; dùng lại `SrsCardState` + `srsLog`. Đừng gộp sentence card vào word card.
  - Đừng dùng cloze có nhiều đáp án hợp lệ (cùng nghĩa) làm câu hỏi tự luận; nếu có, nên show đáp án + tự chấm thay vì auto-grade.

### 5.8 Timezone, fuzz, desired retention

- **Timezone:** mọi `due/lastReview/reviewedAt` lưu ISO UTC (giữ như `nextReviewAt` hiện tại). So due bằng `new Date(...).getTime()` như `isDueForReview` (`spacedRepetition.ts:14–17`) — không cắt theo ngày. `due` hiển thị và daily limit tính theo ngày local bằng `formatDayKey`/`parseDayKeyMs` (`storage.ts:37–73`). Anki dùng day-rollover (`next_day_at`) nhưng LinguaFlow chưa cần; nếu thêm, dùng chung một helper để không lệch giữa stats và limit.
- **Không lưu date-only** cho `due`/`lastReview`: `last_review = due − intervalDays` (tuyệt đối); `elapsedDays = max(0, floor((now − lastReview)/86_400_000))`. Khi người dùng đổi múi giờ, timestamp tuyệt đối không đổi; chỉ “hôm nay” đổi — chấp nhận (VN không DST).
- **Fuzz:** P0 tắt. P1 bật `enable_fuzz: true` sau khi sync đã LWW; khi bật, nhãn nút ghi “~”, test kiểm interval ∈ range (v5 dùng random nên preview/next có thể lệch — ghi nhận; v6 có seed). Không bật fuzz khi `pickFartherWord` còn (sẽ chọn sai bản).
- **Desired retention:** P0 fixed 0.9; P1 setting (0.7–0.97) tạo scheduler mới với `request_retention` tương ứng (cache theo retention như word-atlas [srs.ts:22–30](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/srs.ts#L22-L30)) — không cần migrate. Không tự động tối ưu retention (Anki `optimal_retention` cần sim + clamp 0.7–0.95; để P2; cần revlog nhiều).
- **get_retrievability** v5 trả `number | undefined` (0 với New); guard trước khi hiển thị.

### 5.9 Ước lượng khối lượng (dev-days, chưa kể QA thiết bị)

| File | Loại | TLOC ước tính | Ghi chú |
|---|---|---:|---|
| `src/lib/fsrs.ts` | mới | 120–180 | wrapper + hằng số + preview/format |
| `src/lib/fsrsMigration.ts` | mới | 60–90 | migrate + legacy derive |
| `src/lib/srsLog.ts` | mới | 60–100 | validate/append/cap/đổi sang row Supabase |
| `src/lib/spacedRepetition.ts` | sửa | 100–160 | due/count/select + wrapper; bỏ mastery<3 |
| `types/models.ts`, `storage.ts`, `text.ts` | sửa | 80–120 | schema, v2 key, validate, migrate |
| `cloudSync.ts`, `syncMerge.ts`, `App.tsx` | sửa | 150–220 | LWW, log sync, handlers 4 grade, cross-tab keys |
| UI: `FlashcardSession`, `VocabTrainingSession`, `TrainingView`, `WordDetailSheet`, `VocabularyView` | sửa | 150–250 | 4 nút + preview + hiển thị |
| tests | mới/sửa | 200–300 | xem mục 7 |
| `supabase/migrations/202612170001_word_srs.sql` | mới | 45–70 | bảng + RLS + index |
| **Tổng P0** | | **~700–1.000 LOC + 1 SQL** | **3–5 dev-days** (1 dev, đã quen code) |

P1 thêm khoảng 1,5–3 dev-days (undo, leech, retention stats, limits, cloze card tuỳ chọn). P2 không tính.

## 6. Bảng đề xuất áp dụng

### P0 — làm ngay trong 1 sprint

| # | Ý tưởng | Công sức | Phụ thuộc | Rủi ro / license | File LinguaFlow | Tiêu chí chấp nhận |
|---|---|---|---|---|---|---|
| P0.1 | `ts-fsrs@5.4.2` + wrapper `srs` (FSRS-6, retention .9, max 180, tắt ST/fuzz) | **S** | — | MIT; pin exact vì v6 breaking; bundle +6,7 KB gzip | `package.json`, `src/lib/fsrs.ts` (mới) | `npm run typecheck`; preview từ mới = 1/2/3/8 ngày; Good chain 3→14→57→180 (test cố định `now`) |
| P0.2 | `SrsCardState` + `srsUpdatedAt` + `srsSchema`; key v2; validate; log key riêng | **M** | P0.1 | dữ liệu cũ bị app cũ strip; quota log | `types/models.ts`, `storage.ts`, `text.ts` | round-trip v2; v1→v2 idempotent; field hỏng fallback; không mất từ; v1 còn nguyên |
| P0.3 | Migration SM-2→FSRS (bảng 5.4) + derive legacy fields | **S** | P0.1–2 | xấp xỉ stability/difficulty (không có log) | `src/lib/fsrsMigration.ts` (mới), `storage.ts` | mastery 0→New; 1..3→Review; ease 1.3→d=10, 2.5→3,65, 3→1; due giữ nguyên; chạy 2 lần cùng kết quả |
| P0.4 | Due/count/select dùng `srs.due`; bỏ lọc mastery; giữ count đầy đủ | **S** | P0.2 | due count có thể tăng sau nâng cấp (từ mastered cũ) | `spacedRepetition.ts`, `VocabularyView.tsx`, `TrainingView.tsx`, `vocabTraining.ts`, `App.tsx` | test: từ mastered (stability ≥21) khi due **vẫn** được trả; count không cap 20; invalid due fallback |
| P0.5 | 4 nút Flashcard + nhãn khoảng cách; quiz map sai→Again/đúng→Good | **S/M** | P0.1, P0.4 | UX đổi; auto-grade chưa tinh | `FlashcardSession.tsx`, `App.tsx`, `VocabTrainingSession.tsx`, `TrainingView.tsx` | 4 nút hiện interval; bấm gọi đúng `Grade`; quiz sai/correct map đúng; XP/streak không đổi hành vi cũ |
| P0.6 | Review log local (`linguaflow.review_logs.v1`, cap 5000) | **S** | P0.2 | localStorage quota; validate | `src/lib/srsLog.ts` (mới), `storage.ts`, `App.tsx` | mỗi lần chấm tạo 1 log đủ field; cap FIFO; round-trip; cross-tab key |
| P0.7 | Supabase: `srs`/`srs_updated_at` + `word_review_logs` + RLS; LWW + log union | **M** | P0.2, P0.6 | sync conflict, version skew — rủi ro cao nhất | SQL mới; `cloudSync.ts`, `syncMerge.ts`, `App.tsx` | 2 tab/máy: card mới nhất thắng; log cộng dồn không trùng; sync 2 lần idempotent; row không `srs` tự migrate |
| P0.8 | Test + feature flag `srsEngine: "sm2" \| "fsrs"`; release note due count | **S** | P0.1–7 | bỏ sót flag; rollback | tests; `types/models.ts` (AppSettings), `storage.ts`, `App.tsx` | `npm test`, `npm run typecheck`, `npm run build` pass; flag off = hành vi cũ; migration chạy 1 lần |

### P1 — sau khi P0 ổn (1–2 sprint)

| # | Ý tưởng | Công sức | Phụ thuộc | Rủi ro / license | File LinguaFlow | Tiêu chí chấp nhận |
|---|---|---|---|---|---|---|
| P1.1 | Undo trong phiên (snapshot + `rollback`); log `undone` | **M** | P0.5–7 | race sync; scope XP | `App.tsx`, `FlashcardSession.tsx`, `srsLog.ts` | undo trả card/due/mastery; log bị bỏ/đánh dấu; sync sau undo không hồi sinh; test 2 lần undo |
| P1.2 | Leech: `lapses ≥ 8` → cờ “Từ khó”; không auto-suspend | **S** | P0.5 | ngưỡng cứng; hiểu nhầm | `fsrs.ts`, `WordDetailSheet.tsx`, `VocabularyView.tsx` | lapse thứ 8 bật cờ; vẫn đến hạn bình thường; có mục lọc; test |
| P1.3 | Retention thật + forecast 7 ngày + `get_retrievability` | **M** | P0.6 | log chưa đủ; hiển thị sai | `src/lib/srsStats.ts` (mới), stats UI | fixture log: trueRetention chỉ stateBefore=2; `undone` loại; forecast khớp due; retrievability guard New |
| P1.4 | Daily limit (new 10–20, review 100–200) + interleave + re-queue sai | **M** | P0.4 | đổi trải nghiệm; queue phức tạp | `vocabTraining.ts`, `types/models.ts`, `storage.ts`, `App.tsx` | đếm theo ngày local; newLeft/reviewLeft đúng; trộn new/due; sai chèn +4 (max 2, không chấm lại); count badge vẫn tổng |
| P1.5 | Bật fuzz + setting retention 0.85/0.90/0.95 | **S/M** | P0.7, P1.3 | preview lệch due thực; sync due order | `fsrs.ts`, settings UI (AppSettings) | interval 1–2 ngày không fuzz; nhãn “~”; đổi retention không cần migrate |
| P1.6 | Cloze card riêng `(wordKey, contextHash)` + log `mode` | **M** | P0.2, P0.6 | tăng state; trùng lặp word/cloze | `vocabTraining.ts`, `srsLog.ts`, storage | key ổn định; 2 cloze cùng từ có state độc lập; thống kê tách mode |
| P1.7 | Phím tắt 1–4; “đánh dấu khó” thủ công (kiểu Anki flag) | **S** | P0.5 | — | `FlashcardSession.tsx`, `WordDetailSheet.tsx` | keyboard hoạt động khi không focus input; flag persist |

### P2 — để sau, cân nhắc khi có dữ liệu

| # | Ý tưởng | Công sức | Phụ thuộc | Rủi ro / license | File | Tiêu chí |
|---|---|---|---|---|---|---|
| P2.1 | Spike `ts-fsrs@6` / FSRS-7 + `DefaultScheduler` | **M** | P0 ổn định, ≥ 1 tháng log | churn API, Node ≥24, +10 KB gz | `src/lib/fsrs.ts` (phiên bản 2) | test parity FSRS-6; benchmark; quyết định bằng số liệu, không vội |
| P2.2 | Optimizer weights từ log (`@open-spaced-repetition/binding` / fsrs-rs WASM, offline) | **L** | P0.6, ≥ ~1.000 log | cần dữ liệu; không gửi log lên server; license MIT của lib | script offline + `srs` weights | train từ log export; so sánh retention; chạy offline, không thêm server |
| P2.3 | Optimal retention simulator (clamp 0.7–0.95) | **L** | P2.2 | cần revlog lớn; Anki làm bằng Rust | `srsStats.ts` | chỉ là gợi ý; A/B trước khi đổi default |
| P2.4 | Sentence-level SRS (review unit riêng) | **L** | cloze tách | phình schema; UX mới | `src/lib/sentenceSrs.ts` (mới) | không dùng chung word card; test riêng |
| P2.5 | Export CSV kiểu Anki (word-atlas `anki.ts`) | **S** | P0.2 | chỉ export; không sync 2 chiều | `src/lib/ankiExport.ts` (mới) | CSV UTF-8 BOM; không thay SRS |

## 7. Test / acceptance criteria và rủi ro migration

### 7.1 Unit tests bắt buộc (Vitest hiện có)

- **`srs.test.ts` (mới), `now` cố định:** preview từ mới (ST=false) Again 1d, Hard 2d, Good 3d, Easy 8d; Good chain 3→14→57→180; `state` Review; lapse (Again trên Review) → `lapses=1`, `scheduled_days=1`, state vẫn Review; `preview[g].card.due` bằng `next(...).card.due` khi fuzz off; `rollback(next, log)` deep-equal card trước; `get_retrievability` trả 0..1.
- **`fsrsMigration.test.ts`:** mastery 0→New; mastery 1/2/3→Review; ease 2.5→d 3.65 (sai số 1e-9), 1.3→10, 3→1; stability=intervalDays; `reps=mastery`; due giữ nguyên; idempotent (chạy 2 lần không đổi); `nextReviewAt` hỏng → due=now, không crash; `easeFactor` ngoài range → kẹp; `srs` hỏng → bỏ và migrate lại.
- **`spacedRepetition.test.ts` (sửa):** từ `state===Review, stability=30` (mastered) có `due<=now` **phải** được `selectDueWords` trả về + `countDueWords` đếm — regression test cho lỗi mastery≥3; sort theo due; vẫn giữ test “count không bị cắt bởi 20” (`bugfixes.test.ts:86–103`); due invalid → coi như due (giữ fallback hiện tại cho dữ liệu hỏng).
- **`storage.test.ts` (sửa):** v1→v2 migrate idempotent; round-trip `srs`; field `srs` hỏng bị loại mà không mất word; key v1 còn; cap 5000; từ lạ không làm mất dữ liệu.
- **`syncMerge.test.ts` (sửa):** `srsUpdatedAt` mới hơn thắng (kể cả khi due gần hơn — **đảo** test “farther” cũ); bằng nhau → deterministic; một bên chưa có srs → migrate rồi so; `mergeReviewLogs` union theo id, không nhân đôi; bản cloud cũ không đè bản local mới; logs `undone` giữ nhưng stats loại.
- **`srsLog.test.ts`:** log rating/stateBefore/elapsedDays/after; timestamp ISO; `mode`, `source`, `early`; cap FIFO; `toRow`/`fromRow` round-trip.
- **`srsStats.test.ts` (P1):** trueRetention chỉ tính `stateBefore===2`; loại `undone`; forecast đếm đúng ngày local; average retrievability bỏ New.
- **UI test (nếu có Testing Library) / thủ công:** 4 nút hiện 4 nhãn; bấm “Again” → log rating 1; quiz sai → Again; đúng → Good; `onReviewBatch` chỉ gọi 1 lần/thẻ (không log retry).

### 7.2 Acceptance criteria (release)

1. **Không mất từ:** trước/sau migrate, `new Set(savedWords.map(normalizedWord))` bằng nhau; đếm word bằng nhau; JSON backup mở lại vẫn đủ.
2. **Số học:** với `now` cố định, chuỗi Good cho [3,14,57,180] ngày (theo fixture); preview khớp due thực khi fuzz off; độ nhớ ước tính in ra hợp lệ.
3. **Sửa lỗi mastered:** từng mastered cũ (stability ≥21) không còn bị loại khỏi due; `countDueWords`/`selectDueWords` trả nó khi đến hạn; test hồi quy chạy.
4. **4 nút:** flashcard 4 mức; quiz auto Again/Good; mỗi lần chấm sinh **đúng 1** log; log có đủ trường; `savedWords` cập nhật đúng `srs`, legacy fields; XP/coin/streak không đổi ngoài dự kiến.
5. **Sync:** 2 thiết bị (hoặc 2 tab) cùng ôn offline → sau sync: card = bản `srsUpdatedAt` mới hơn; log = union; không mất log, không trùng; sync lại lần 2 không ghi thêm; row cloud chưa có `srs` được migrate local; app cũ không phá cột `srs`.
6. **Không thêm server/AI:** mọi thứ local-first; sync chỉ Supabase hiện có; không gọi AI/Edge Function mới; chạy được offline hoàn toàn (cloud là optional).
7. **Chất lượng:** `npm run typecheck`, `npm test`, `npm run build` pass; `npm run lint` (biome) pass; APK/WebView smoke trên Android (mở sổ từ, ôn 4 nút, reload, sync).
8. **Hiệu năng:** chọn due 5.000 từ < 50ms (đo trong test hoặc console); `repeat()` cho 4 nút không gọi mạng; log cap 5000 không làm phình localStorage quá mức.
9. **Rollback:** tắt flag `srsEngine` → hành vi SM-2 cũ (v1 key còn); nếu đã ghi v2 thì nêu rõ quy trình quay lại (restore backup / export).

### 7.3 Rủi ro migration và giảm thiểu

| Rủi ro | Bằng chứng / vì sao | Giảm thiểu |
|---|---|---|
| **App cũ xoá `srs`** | `loadSavedWords` map thủ công các field (`storage.ts:256–292`) → field lạ bị strip khi ghi lại; app cũ còn ghi đè cột legacy. | Bump key v2 + giữ v1; yêu cầu cập nhật mọi thiết bị trước khi bật FSRS; `srs` là nguồn chính, legacy chỉ derive; nếu app cũ ghi, `srsUpdatedAt` vẫn bảo toàn card mới. Có thể mirror `srs` sang key phụ để khôi phục. |
| **`pickFartherWord` sai với FSRS** | `syncMerge.ts:17–29` “xa hơn = cao hơn” chỉ đúng với SM-2; FSRS lapse làm due gần lại, fuzz làm lệch, mastered stability cao nhưng due có thể gần. | Bỏ hẳn; LWW theo `srsUpdatedAt`; log union id; test đảo chiều (bản mới hơn thắng dù due gần hơn). |
| **`mastered` cũ không bao giờ due** → sau migrate due tăng đột ngột | Lỗi hiện tại ở `countDueWords`/`selectDueWords` L26,36; từ mastery 3 có thể có interval tới 180 ngày. | Đây là fix có chủ đích; release note + đếm trước/sau; chỉ hiện lại các từ đã quá `nextReviewAt`; theo dõi số due; UI có thể nhóm “cần ôn lại”. |
| **Log trùng khi sync / retry** | upsert word có thể chạy lại; mạng lỗi; app bị kill. | `id = crypto.randomUUID()` client; `onConflict:"id", ignoreDuplicates:true`; union log theo id; không đổi id khi retry. |
| **Xung đột LWW mất review đồng thời** | Hai thiết bị cùng ôn một từ offline; card LWW bỏ một bản; log vẫn còn nhưng card không replay. | Chấp nhận P0 (hiếm); log đầy đủ cho phép `reschedule`/replay sau (P2); hiển thị cảnh báo nếu `srsUpdatedAt` lệch. Không dùng `pickFarther`. |
| **`id` local vs cloud** | `upsertCloudWordsBatch` không gửi `id` (`cloudSync.ts:186–198`); `mapWordRow` lấy `row.id` cloud → id khác local. | Log dùng `word_key = normalized_word`, không dùng `SavedWord.id`; không làm khoá join theo id. |
| **localStorage quota** | 5000 log × ~250 B ≈ 1,25 MB + saved_words + cache; quota ~5 MB; `getLastStorageQuotaExceededAt` đã có. | Cap log (5000; giảm 2000 nếu cần), prune log cũ, nén bớt field, bắt lỗi ghi và cảnh báo; không lưu full card snapshot trong log (chỉ field cần). |
| **Clock skew / thời gian thiết bị sai** | `now` lấy từ máy; due/elapsed tính từ đó; reviewTime < lastReview gây elapsed âm. | Clamp `elapsedDays >= 0`; nếu `now < lastReview` đặt `now = lastReview + 1000ms` hoặc từ chối; ghi `reviewedAt`; test. |
| **Timezone / đổi ngày** | due là timestamp; daily limit dùng `formatDayKey` local; app cũ `nextReviewAt` ISO. | Không lưu date-only cho due; dùng chung helper ngày local; test cùng thời điểm ở UTC và +07; không áp Anki day-rollover nếu chưa cần. |
| **Undo + sync race** | Push ngay từng review; undo sau khi đã push → log/card lệch. | `undone: true` + upsert card cũ (update theo id); hoặc batch push cuối phiên; test 2 tab; không xoá log đã sync. |
| **`srs` hỏng từ backup / version lạ** | Backup cũ hoặc JSON lỗi; word-with-srs-thiếu field. | Validator như `validCard`; loại `srs` hỏng, chạy lại migration legacy; thêm `srsSchema`; không crash toàn bộ sổ từ. |
| **Từ “thành thạo” mất nghĩa cũ** | UI `WordDetailSheet`, `VocabularyView` dùng `masteryLevel>=3`; count `masteredCount` (`App.tsx:988`). | Đổi sang `isMasteredWord(word)` (state Review && stability ≥ 21); giữ `masteryLevel` derive để tương thích; test UI. |
| **V6/FSRS-7 bất ngờ** | `DefaultScheduler()` mặc định FSRS-7, `allowModelOverride:true`, Good 4,78d; Node ≥24; API mới. | P0 pin v5.4.2; nếu v6: `version:"FSRS-6"`, `allowModelOverride:false`, đọc kỹ shape dueAt/scheduledDays; spike riêng. |
| **License** | Anki AGPL, AnkiDroid GPL, LinguaCafe GPL, earthworm/Lector AGPL; LinguaFlow không có LICENSE root. | Chỉ đọc code copyleft để lấy ý tưởng; viết lại độc lập; ts-fsrs/word-atlas/obsidian MIT (giữ copyright notice nếu copy thật). Không copy đoạn code nào từ repo copyleft. |

## 8. Cái KHÔNG nên copy (và vì sao)

- **Không copy code Anki/AnkiDroid/LinguaCafe/earthworm/Lector** — AGPL/GPL; repo LinguaFlow chưa có LICENSE → rủi ro giấy phép. Chỉ học hành vi/ý tưởng; nếu copy từ MIT (ts-fsrs, word-atlas, obsidian) thì giữ notice và ghi nguồn.
- **Không port scheduler Rust/queue của Anki** (New/Learning/Review/Relearning + filtered deck + bury/suspend + load balancer + day rollover). Overkill cho app phiên học; AGPL; 2.661 file. Chỉ lấy ngưỡng leech, intersperser, undo snapshot, nhãn 4 nút.
- **Không đưa FSRS optimizer / optimal retention vào P0.** Cần hàng trăm–nghìn log; `@open-spaced-repetition/binding`/WASM; Anki phải chạy simulator Rust ([retention.rs:17–37](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/fsrs/retention.rs#L17-L37)). Chưa có log thì vô nghĩa.
- **Không dùng thang stage −7..−1 của LinguaCafe** thay FSRS: 7 bậc cố định, không ease/difficulty, không log; chọn ngày bằng `count()` DB + `inRandomOrder()` ([ReviewService.php:111–126](https://github.com/simjanos-dev/LinguaCafe/blob/c1ea298ce40c65b9dd33e9b26fd2e52fae66f2c8/app/Services/ReviewService.php#L111-L126)) — server-coupled, không tất định; `whereDate` date-only. Chỉ mượn ý tưởng jitter/load-balancing + trộn word+phrase + practice mode.
- **Không auto-suspend leech** như Anki ([answering/mod.rs:194–196](https://github.com/ankitects/anki/blob/67e50ed0ec3875c7fa98229bd7c339aa9b165ef3/rslib/src/scheduler/answering/mod.rs#L194-L196)): trong sổ từ học tiếng, ẩn từ khó là phản tác dụng; chỉ gắn cờ “Từ khó” + gợi ý sửa câu ví dụ. Không dùng middleware leech ts-fsrs với `scheduleStatus:"suspended"` khi app chưa có khái niệm suspend.
- **Không bật fuzz ngay** khi `mergeWordLists` còn `pickFartherWord`; không để “due xa hơn thắng” cho FSRS.
- **Không lưu log mỏng `{id,g,at}`** như word-atlas ([session.ts:202](https://github.com/designfuchen/word-atlas/blob/a921543afba6b9600030f85617ef0a11c6f4ac55/src/store/session.ts#L202)): không tính được retention thật/forecast/optimizer; không đủ để debug. Dùng `WordReviewLog` đầy đủ (5.3).
- **Không copy `masteryLevel >= 3` làm “đã thuộc → không bao giờ ôn”**; không copy `countDueWords`/`selectDueWords` filter hiện tại.
- **Không copy dataset CC BY 4.0 / nội dung hình ảnh của word-atlas**; không copy UI text tiếng Trung.
- **Không copy FSRS-lite tự viết**: 21 weights FSRS-6 + công thức stability/difficulty + short-term + fuzz + migrate; ts-fsrs đã test, MIT, 6,7 KB gzip. Viết lại chỉ để tiết kiệm 1 dependency = rủi ro toán học + test mãi mãi. Nếu muốn “đơn giản hơn FSRS”, Anki-style SM-2 cải tiến (steps + leech + lapse) cũng đã là vài trăm dòng; nhưng FSRS đã sẵn.
- **Không dùng mặc định `DefaultScheduler()` v6 (FSRS-7, `allowModelOverride:true`)** mà chưa quyết định UX: Good thẻ mới 4,78 ngày, Easy 53,87 ngày — khác kỳ vọng người dùng Anki (1m/10m).
- **Không copy toàn bộ `fsrs-helpers.ts`** mà không sửa `elapsed_days`/`reps`: mapping obsidian là xấp xỉ cho note; LinguaFlow cần `elapsedDays` theo ISO và `reps` theo mastery; ghi rõ là heuristic.

## 9. Nguồn đã đọc + độ tin cậy

**Cách đọc:** `gh api repos/*`, `git/trees?recursive=1`, raw file tại SHA; npm registry; cài `ts-fsrs@5.4.2` và `6.0.1` vào scratch, chạy script Node (sim + đo bundle bằng esbuild của repo + gzip). Đã grep source LinguaFlow để xác nhận trạng thái. Không chạy Anki/AnkiDroid/LinguaCafe (không build).

| Nguồn | Đã đọc | Độ tin cậy |
|---|---|---|
| ts-fsrs @ `2877a0d` | README, `packages/fsrs/package.json`, `legacy/default.ts`, `legacy/models.ts`, `legacy/fsrs.ts`, `legacy/constant.ts`, `middlewares/learning-steps/core.ts`, `fuzz/core.ts`, `leech/{middleware,schema}.ts`, `desired-retention/middleware.ts`, `scheduler/default-scheduler.ts`, `scheduler/preset.ts`, `legacy/index.ts`; npm metadata; chạy thử 5.4.2 & 6.0.1 | **Cao** (code + thực nghiệm) |
| word-atlas @ `a921543` | `package.json`, `src/store/srs.ts`, `src/store/session.ts`, `src/store/store.ts`, `src/store/anki.ts`, `srs.test.ts`; repo description | **Cao** (code + test) |
| Anki @ `67e50ed` | `scheduler/states/{review,fuzz,mod}.rs`, `scheduler/answering/mod.rs`, `scheduler/queue/undo.rs`, `scheduler/queue/builder/{intersperser,sorting}.rs`, `scheduler/fsrs/retention.rs`, `scheduler/fsrs/params.rs` (đã tải), `deckconfig/schema11.rs`, `revlog/undo.rs`, LICENSE | **Cao** (source; chưa chạy) |
| AnkiDroid @ `5f32cce` | `Undo.kt`, `AnswerButtonsNextTime.kt`, `Flag.kt` | **Trung bình–cao** (chỉ đọc file chọn lọc) |
| LinguaCafe @ `c1ea298` | `ReviewService.php`, `ReviewController.php`, `EncounteredWord.php`, `Review.vue`, `SettingsSeeder.php`, migration 7 | **Cao** cho phần SRS; lưu ý main dừng 2025-03-19 |
| obsidian-spaced-repetition @ `298c19f` | `fsrs-helpers.ts`, `sr-algorithm-fsrs.ts`, `srs-algorithm-osr.ts`, `question-postponement-list.ts`, `serialized-schedule-data.ts` (đã tải) | **Cao** (đọc; chưa chạy) |
| Lector @ `228a7d3` | `persist-review.ts`, `use-cloze-round.ts`, `utils.ts`, `types.ts` (đã tải) | **Trung bình** (chỉ phần cloze) |
| LingKuma @ `ce64e2d` | `server/models/Word.js`, `server/routes/words.js` (grep) | **Trung bình** — không xác nhận được thuật toán SRS (không thấy `nextReview/interval`); không kết luận ngoài những gì thấy |
| earthworm @ `46fbdb2` | `userCourseProgress.ts`, `words.ts`; tree | **Trung bình** — xác nhận không có SRS |
| free-spaced-repetition-scheduler @ `93ed713` | tree 3 file, README.md toàn bộ | **Cao** cho README; **không có code** |
| LinguaFlow local | `spacedRepetition.ts`, `types/models.ts`, `storage.ts`, `cloudSync.ts`, `syncMerge.ts`, `text.ts`, `vocabTraining.ts`, `FlashcardSession.tsx`, `VocabTrainingSession.tsx`, `App.tsx` (đoạn liên quan), schema SQL, `package.json`, `tsconfig.json` | **Cao** (đọc trực tiếp) |

**Giới hạn / điều chưa kiểm chứng:** (1) chưa benchmark trên Android WebView / APK; (2) chưa test sync 2 thiết bị thật — mới thiết kế + test ý tưởng; (3) chưa đọc hết Anki (chỉ các file liệt kê); (4) chưa đọc optimizer `fsrs-rs`/binding; (5) chưa đo dung lượng localStorage thực tế với sổ từ lớn; (6) số liệu ★/commit là ảnh chụp 2026-12-17; (7) chưa biết giấy phép LinguaFlow vì không có file LICENSE ở root.

**Kết luận một dòng:** dùng **ts-fsrs@5.4.2 (FSRS-6, tắt short-term)**, lưu `srs` + log đầy đủ, migrate từ mastery/ease/interval kiểu obsidian, sửa sync sang LWW+union log, rồi mới bàn tới FSRS-7/optimizer. Học nhiều nhất từ **ts-fsrs** (thuật toán) và **word-atlas** (cách ghép), đối chiếu hành vi với **Anki**; không copy code từ repo AGPL/GPL.

