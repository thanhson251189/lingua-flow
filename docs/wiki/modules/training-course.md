# Khóa học, trò chơi & cửa hàng

Tab "Hãy học" và "Hãy chơi": lộ trình khóa học EWA dạng đường zíc zắc theo bài (10 dạng exercise + bài AI cuối chặng), kho 12 mini-game dùng nội dung EWA thật, hội thoại nhân vật, thách đấu hằng ngày và cửa hàng đổi coin lấy vật phẩm.

## File chính

- [courseCatalog.ts](../../../src/lib/courseCatalog.ts) — `fetchCourseIndex()`, `loadCourseLesson()` (tự gộp bài tập `judge`/`write`), `fetchAiLessons()` (66 bài `"Luyện tập với AI"`), `evaluateWriteAnswer()` và union `CourseExercise` (đủ 10 dạng bài học).
- [courseProgress.ts](../../../src/lib/courseProgress.ts) — quản lý tiến độ khóa học (`CourseProgress`), chế độ xem lộ trình (`loadCourseViewMode()`/`saveCourseViewMode()`), tính sao, mở khóa bài/chặng, `completeCourseLesson()`, `mergeCourseProgress()`.
- [extras.ts](../../../src/lib/extras.ts) — `loadGameDecks()` tải pool thẻ từ `extras/game-decks.json.gz`, `pickGameDeckItems()` rút thẻ theo cấp độ/chủ đề, cùng bộ đếm `loadChatsCompleted()`/`incrementChatsCompleted()`, `saveMementoScores()` và `countCompletedMementoLevels()` ([extras.ts:289-296](../../../src/lib/extras.ts#L289-L296)). `MementoGame` ghi kỷ lục qua `saveMementoScores` ([MementoGame.tsx:8-33](../../../src/features/training/MementoGame.tsx#L8-L33)).
- [newGames.ts:68-174](../../../src/lib/newGames.ts#L68-L174) — bộ sinh vòng chơi cho 4 mini-game mới (`buildImposterRound`, `buildSorterRound`, `buildBubblesRound`, `buildRhythmRound`) và phát audio có fallback TTS (`playGameWordAudio`, [newGames.ts:179-208](../../../src/lib/newGames.ts#L179-L208)).
- [wordBank.ts:14-36](../../../src/lib/wordBank.ts#L14-L36) — kho 3.000 từ EWA kèm nghĩa/IPA dùng cho trắc nghiệm và các mini-game; tải một lần rồi cache trong RAM.
- [wordBank.ts:1-10](../../../src/lib/wordBank.ts#L1-L10) — kiểu `WordEntry` (word/pos/translation/ipa) là đầu vào chung của các session game.
- [TrainingView.tsx:30-48](../../../src/features/training/TrainingView.tsx#L30-L48) — `TrainingMode` liệt kê mọi màn con trong tab Luyện tập (hub, khóa học, từng game...).

## Ranh giới và luồng

- Nội dung bài học và game đều là catalog tĩnh tải lazy qua `fetchCatalogFile` của module library-dictionary — cùng cơ chế remote-first/offline như sách ([catalogSource.ts:63-91](../../../src/lib/catalogSource.ts#L63-L91)). Module này không tự chứa dữ liệu bài học.
- Tiến độ khóa học (`courseProgress`) do `App` giữ và đồng bộ cloud qua `user_state`; module này tính sao/xem chặng mở khóa từ dữ liệu đó qua props, không tự ghi cloud.
- Câu làm sai trong bài được lưu lại (module `mistakes`) để mở phiên "Ôn câu sai" riêng; từ vựng ôn trong game ghi bằng chứng SRS qua callback lên `App` như các module khác.
- Hội thoại nhân vật (`features/chats/`) và dữ liệu phụ (Memento, chủ đề gia sư) đọc từ loader `extras.ts` dùng chung với tutor-ai và vocabulary.

## Quy ước riêng

- Điểm chỉ tính câu đúng ngay lần đầu; thẻ giảng giải không tính điểm — áp dụng nhất quán cho mọi dạng exercise.
- Thưởng XP/coin đi qua `grantReward`/shop ở tầng `App` chứ game con không tự cộng; cửa hàng coin chỉ tiêu coin đã kiếm, không bán bằng tiền thật.
- Game con (Word Race, Memento, Spin It...) nhận bộ từ qua `loadWordBank()` — không hardcode danh sách từ trong từng game.

## Thưởng, thách đấu và cửa hàng

- [courseCatalog.ts](../../../src/lib/courseCatalog.ts) — `CourseLessonContent` gồm điểm đạt (`passScore`), câu mẫu kèm audio và danh sách exercise của một bài.
- [challenge.ts:31-40](../../../src/lib/challenge.ts#L31-L40) — `saveChallengeScore()`: lưu điểm thách đấu cao nhất theo ngày để thưởng một lần/ngày.
- [challenge.ts:52-64](../../../src/lib/challenge.ts#L52-L64) — `challengeReward()` tính XP/coin theo số câu đúng; `claimedToday()` chặn nhận thưởng trùng trong ngày.
- [shop.ts:19-35](../../../src/lib/shop.ts#L19-L35) — `SHOP_ITEMS` định nghĩa vật phẩm cửa hàng (token gợi ý, nhân đôi XP 30 phút, khiên chuỗi).
- [shop.ts:110-127](../../../src/lib/shop.ts#L110-L127) — `consumeHintToken()` và `activateXpBoost()` là các phép biến đổi kho đồ thuần, trả inventory mới thay vì sửa tại chỗ.
- [shop.ts:128-145](../../../src/lib/shop.ts#L128-L145) — `buyItem()` kiểm tra số coin trước khi trừ và kích hoạt vật phẩm trong cùng một phép biến đổi.
- [wordBank.ts:38-55](../../../src/lib/wordBank.ts#L38-L55) — `QuizQuestion` và bộ sinh câu hỏi trắc nghiệm dùng chung cho Quiz, Word Race, Đấu từ vựng.

## Tổ chức màn hình

- `TrainingView` là hub điều phối (`GamesHub`, [GamesHub.tsx:66-92](../../../src/features/training/GamesHub.tsx#L66-L92)), tách nhánh render 16 phiên luyện/game sang `TrainingSessionRouter.tsx` ([TrainingSessionRouter.tsx:149](../../../src/features/training/TrainingSessionRouter.tsx#L149)): chọn khóa học, mở 12 mini-game (`MementoGame`, `ImposterSession`, `SorterSession`, `BubblesSession`, `RhythmWordsSession`, `WordRaceSession`, `DuellingSession`, `WordSnakeSession`, `SpinItSession`, `WordCornSession`, `PairfectSession`, `WordcraftSession`), phiên luyện từ (`FlashcardSession`, `QuizSession`, `ChallengeSession`) và `ShopView`. Bốn game mới dùng pool từ `loadGameDecks()` (`DECK_KEY_BY_MODE`, [TrainingSessionRouter.tsx:26-31](../../../src/features/training/TrainingSessionRouter.tsx#L26-L31)).
- `CourseView` ([CourseView.tsx:71](../../../src/features/training/CourseView.tsx#L71)) tách phần đầu (`CourseHeaderCard.tsx`: tab cấp độ, thẻ gradient, chủ đề/chặng) và thân lộ trình (`CoursePathContent.tsx`: đường zíc zắc SVG, danh sách bài, bài AI cuối chặng): bài đã học hiện sao theo điểm, bài chưa mở bị khóa, tự cuộn tới bài đang học; cuối mỗi chặng có nút mở bài `"Luyện tập với AI"` (`aiLessonsByUnit`, [CourseView.tsx:154](../../../src/features/training/CourseView.tsx#L154), [CourseView.tsx:483](../../../src/features/training/CourseView.tsx#L483)) — 66 bài AI đồng bộ sang `courseProgress` nhưng tách riêng khỏi mẫu số tiến độ bài tĩnh. Cả `LessonSession` lẫn `TutorDialogueSession` đều được nạp lười bằng `React.lazy` + `Suspense` để màn lộ trình ban đầu không kéo theo 10 dạng bài tập và Gia sư AI.
- `LessonSession` + thư mục `lesson/` phát đủ 10 dạng exercise (8 dạng gốc + `judge` và `write` tự gộp từ `learning/extra-exercises.json.gz` trong `loadCourseLesson()`); thẻ bài tập đã tách theo nhóm trong `cardPrimitives.tsx`, `InfoExerciseCards.tsx`, `ChoiceExerciseCards.tsx`, `InteractiveExerciseCards.tsx` (import trực tiếp từng nhóm, đã bỏ barrel `ExerciseCards.tsx`). `ChatsView` phát hội thoại nhân vật theo lượt hỏi–đáp có audio.
