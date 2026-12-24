# Khóa học, trò chơi & cửa hàng

Tab "Hãy học" và "Hãy chơi": lộ trình khóa học EWA dạng đường zíc zắc theo bài (8 dạng exercise), kho mini-game dùng nội dung EWA thật, hội thoại nhân vật, thách đấu hằng ngày và cửa hàng đổi coin lấy vật phẩm.

## File chính

- [course.ts:175-203](../../../src/lib/course.ts#L175-L203) — `fetchCourseIndex()`: tải `learning/index.json.gz`, cache cả phiên, trả `null` khi hỏng để UI tự xử lý thay vì crash.
- [course.ts:205-214](../../../src/lib/course.ts#L205-L214) — `loadCourseLesson()`: tải nội dung một bài `learning/lessons/<id>.json.gz`, giữ vài bài gần nhất trong RAM.
- [course.ts:68-76](../../../src/lib/course.ts#L68-L76) — các dạng exercise của bài học (thẻ giảng giải, thẻ từ vựng...) định nghĩa bằng kiểu dữ liệu dùng chung.
- [wordBank.ts:14-36](../../../src/lib/wordBank.ts#L14-L36) — kho 3.000 từ EWA kèm nghĩa/IPA dùng cho trắc nghiệm và các mini-game; tải một lần rồi cache trong RAM.
- [wordBank.ts:1-10](../../../src/lib/wordBank.ts#L1-L10) — kiểu `WordEntry` (word/pos/translation/ipa) là đầu vào chung của các session game.
- [TrainingView.tsx:31-45](../../../src/features/training/TrainingView.tsx#L31-L45) — `TrainingMode` liệt kê mọi màn con trong tab Luyện tập (hub, khóa học, từng game...).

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

- [course.ts:147-157](../../../src/lib/course.ts#L147-L157) — `CourseLessonContent` gồm điểm đạt (`passScore`), câu mẫu kèm audio và danh sách exercise của một bài.
- [challenge.ts:31-40](../../../src/lib/challenge.ts#L31-L40) — `saveChallengeScore()`: lưu điểm thách đấu cao nhất theo ngày để thưởng một lần/ngày.
- [challenge.ts:52-64](../../../src/lib/challenge.ts#L52-L64) — `challengeReward()` tính XP/coin theo số câu đúng; `claimedToday()` chặn nhận thưởng trùng trong ngày.
- [shop.ts:19-35](../../../src/lib/shop.ts#L19-L35) — `SHOP_ITEMS` định nghĩa vật phẩm cửa hàng (token gợi ý, nhân đôi XP 30 phút, khiên chuỗi).
- [shop.ts:110-127](../../../src/lib/shop.ts#L110-L127) — `consumeHintToken()` và `activateXpBoost()` là các phép biến đổi kho đồ thuần, trả inventory mới thay vì sửa tại chỗ.
- [shop.ts:128-145](../../../src/lib/shop.ts#L128-L145) — `buyItem()` kiểm tra số coin trước khi trừ và kích hoạt vật phẩm trong cùng một phép biến đổi.
- [wordBank.ts:38-55](../../../src/lib/wordBank.ts#L38-L55) — `QuizQuestion` và bộ sinh câu hỏi trắc nghiệm dùng chung cho Quiz, Word Race, Đấu từ vựng.

## Tổ chức màn hình

- `TrainingView` là hub điều phối: chọn khóa học, mở từng mini-game (`MementoGame`, `WordRaceSession`, `DuellingSession`, `WordSnakeSession`, `SpinItSession`, `WordCornSession`, `PairfectSession`, `WordcraftSession`), phiên luyện từ (`FlashcardSession`, `QuizSession`, `ChallengeSession`) và `ShopView`.
- `CourseView` vẽ lộ trình zíc zắc: bài đã học hiện sao theo điểm, bài chưa mở bị khóa, tự cuộn tới bài đang học.
- `LessonSession` + thư mục `lesson/` phát 8 dạng exercise; `ChatsView` phát hội thoại nhân vật theo lượt hỏi–đáp có audio.
