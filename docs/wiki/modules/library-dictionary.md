# Thư viện & từ điển

Tải lười (lazy) toàn bộ học liệu EWA: danh mục sách, nội dung từng sách, từ điển theo chữ cái, tần suất từ và độ khó đọc; hiển thị thư viện/kệ sách/màn chi tiết, tra từ điển, học từ điển theo bộ và nhập tệp ngoài (TXT/MD/EPUB/SRT/VTT) thành sách cá nhân.

## File chính

- [catalog.ts](../../../src/lib/catalog.ts) — `fetchCatalogIndex()`, `fetchCatalogGenres()`, `fetchCatalogCompilations()` và `fetchCatalogShelves()` (34 kệ chủ đề EWA, [catalog.ts:241](../../../src/lib/catalog.ts#L241)) cùng dùng `createCachedLoader()` để gộp request trùng và cache RAM khi tải hợp lệ.
- [catalog.ts:266-290](../../../src/lib/catalog.ts#L266-L290) — `loadAppewaBookChapters()`: tải nội dung một sách, cache tối đa 3 sách gần nhất, ghép bản dịch đã lưu cục bộ mỗi lần trả ra.
- [catalog.ts:360-369](../../../src/lib/catalog.ts#L360-L369) — `loadBookChapters()`: điểm vào duy nhất khi mở sách; sách đã có nội dung thì trả ngay.
- [catalogSource.ts:21-33](../../../src/lib/catalogSource.ts#L21-L33) — thứ tự URL catalog: APK thử bản GitHub Pages trước, offline rơi về file đóng gói trong APK (kèm dự phòng bỏ đuôi `.gz` vì AAPT tự cắt `.gz`).
- [catalogSource.ts:63-91](../../../src/lib/catalogSource.ts#L63-L91) — `fetchCatalogFile()`: thử từng nguồn với timeout riêng, trả `null` khi mọi nguồn hỏng để tầng gọi quyết định.
- [dictionary.ts:159-180](../../../src/lib/dictionary.ts#L159-L180) — `lookupDictionaryWordDetailed()`: khớp chính xác trước, rồi thử lemma ứng viên (`went` → `go`...), phân biệt rõ "không có từ" và "mất mạng".
- [dictionary.ts:187-193](../../../src/lib/dictionary.ts#L187-L193) — `lookupDictionaryWord()` trả entry hoặc `null`; `playDictionaryAudio()` phát file phát âm có sẵn, lỗi thì trả `false` để UI dùng TTS dự phòng.
- [models.ts:16-29](../../../src/types/models.ts#L16-L29) — `Sentence` mang sẵn `words[]` (nghĩa/IPA/từ loại theo vị trí ký tự) và mốc `audioStart`/`audioEnd`.
- [wordBank.ts:14-36](../../../src/lib/wordBank.ts#L14-L36) — dù nằm ở module training, kho 3.000 từ phổ biến tải qua chính `fetchCatalogFile("words.json")` của module này.

## Ranh giới và luồng

- Catalog là file tĩnh do pipeline (`scripts/`) xuất vào `public/catalog/appewa/`; module này chỉ đọc qua `catalogSource.ts` (có helper `createCachedLoader()` dùng chung cho `catalog.ts`, `courseCatalog.ts`, `extras.ts`, `bookStats.ts`, `wordFrequency.ts`, `wordPacks.ts`), **không** crawl hay ghi dữ liệu gốc. `LibraryView` (tách phần bộ lọc sang `LibraryFilterBar.tsx` và lưới sách sang `LibraryBookGrid.tsx`) nạp thêm `genres.json` (29 thể loại), `compilations.json` (tuyển tập) và `shelves.json` (34 kệ chủ đề) qua `fetchCatalogGenres()` / `fetchCatalogCompilations()` / `fetchCatalogShelves()` ([LibraryView.tsx:94](../../../src/features/library/LibraryView.tsx#L94)), hỗ trợ lọc theo cấp độ `A1–B2` ([LibraryFilterBar.tsx:9](../../../src/features/library/LibraryFilterBar.tsx#L9)) và theo kệ (`activeShelfIds`, [LibraryView.tsx:129-188](../../../src/features/library/LibraryView.tsx#L129-L188)). `CreateStoryModal` nhận `savedWords` để chọn tối đa 8 từ đến hạn cho tab **Truyện ôn từ** ([CreateStoryModal.tsx:11-26](../../../src/features/library/CreateStoryModal.tsx#L11-L26)).
- `BookDetailView` (tách thẻ phủ từ/độ khó, hàng metadata và bảng chọn cấp độ sang `BookDetailInfoCards.tsx`; tách tải/xóa MP3 offline sang `useOfflineBookAudio.ts`) ghi chú rõ giọng đọc ở mục "Giọng đọc": nhãn "Có giọng đọc sẵn" kèm loại bản thu MP3 khi có `book.audioUrl`, ngược lại nhãn "Chưa có giọng đọc sẵn" và giọng máy TTS, cùng `InfoTip` giải thích khác biệt và fallback khi lỗi mạng ([BookDetailInfoCards.tsx:187-205](../../../src/features/library/BookDetailInfoCards.tsx#L187-L205)). Màn này cũng cung cấp nút tải/xóa MP3 offline (`useOfflineBookAudio`, [useOfflineBookAudio.ts:13](../../../src/features/library/useOfflineBookAudio.ts#L13)) và mở trực tiếp buổi thảo luận sách bằng `TutorDialogueSession` + `buildBookDiscussionDialogue(book)` ([BookDetailView.tsx:180](../../../src/features/library/BookDetailView.tsx#L180)).
- Nội dung sách tải khi mở, không tải trước hàng loạt: `App` ủy quyền tải trước chương cho `useBookSession` và `useLibraryState` (nạp lại cả `deletedBookIds` khi `reloadFromStorage()` và đẩy `saveCloudBook`/migrate qua `syncCloudWrite`).
- Từ điển offline chia theo chữ cái và tải đúng gói của từ cần tra ([dictionary.ts:52-56](../../../src/lib/dictionary.ts#L52-L56)); tra từ theo ngữ cảnh (kèm câu) thuộc module tutor-ai, module này chỉ trả nghĩa tĩnh theo từ.
- Import Workbench (`importContent.ts`) biến tệp người dùng chọn thành sách cá nhân trong máy — không upload đi đâu, xem trước rồi mới tạo.

## Quy ước riêng

- Mọi payload tải về đều decode phòng thủ: một câu hỏng không được làm trắng cả trình đọc ([catalog.ts:290-305](../../../src/lib/catalog.ts#L290-L305)).
- Cache trong RAM có giới hạn cố định (danh mục 1 lần, chương tối đa 3 sách, gói từ điển tối đa 6 chữ cái) để máy yếu không phình bộ nhớ.
- URL catalog phải đi qua `fetchCatalogFile` — không tự `fetch` thẳng đường dẫn `catalog/appewa/...` trong feature, vì sẽ mất cơ chế ưu tiên bản web trên APK.

## Gom bộ sách, độ phủ và nhập tệp

- [bookSets.ts:42-52](../../../src/lib/bookSets.ts#L42-L52) — `bookSetKeyOf()` suy khóa bộ sách (ưu tiên `bookSetId` của EWA) để mọi bản cấp độ chung một thẻ.
- [bookSets.ts:53-76](../../../src/lib/bookSets.ts#L53-L76) — `groupBooksInto()` gom danh mục phẳng thành từng bộ kèm danh sách bản cấp độ.
- [bookSets.ts:77-79](../../../src/lib/bookSets.ts#L77-L79) — `pickDisplayVariant()` chọn bản đại diện hiển thị ở kệ/thư viện; tiến độ và yêu thích quy về bản này.
- [wordCoverage.ts:46-60](../../../src/lib/wordCoverage.ts#L46-L60) — `buildCoverageSets()` dựng tập từ đã biết/đang học để tính độ phủ của một cuốn sách.
- [wordCoverage.ts:75-90](../../../src/lib/wordCoverage.ts#L75-L90) — `computeWordCoverage()` tính phần trăm từ đã biết trong sách cho màn chi tiết.
- [wordCoverage.ts:134-138](../../../src/lib/wordCoverage.ts#L134-L138) — `coverageDifficultyLabel()` gán nhãn độ khó "Dễ / Vừa sức / Khó" từ độ phủ đã tính.
- [importContent.ts:28-33](../../../src/lib/importContent.ts#L28-L33) — trần nhập tệp: tối đa 10 MB, 4.000 câu, EPUB giải nén tối đa 64 MB.
- [importContent.ts:141-150](../../../src/lib/importContent.ts#L141-L150) — `parsePlainText()` tách văn bản TXT/MD (kèm tiêu đề mục bằng Markdown) thành tài liệu để xem trước.
- [importContent.ts:234-245](../../../src/lib/importContent.ts#L234-L245) — `parseSubtitle()` đọc SRT/VTT và giữ mốc thời gian cho từng câu.
- [importContent.ts:323-340](../../../src/lib/importContent.ts#L323-L340) — `parseEpub()` trích chữ từ EPUB (bỏ hình), dùng chung đường kiểm tra trần dung lượng.
- [importContent.ts:442-455](../../../src/lib/importContent.ts#L442-L455) — `buildImportedBook()` đóng gói tài liệu đã xem trước thành `Book` cá nhân lưu cục bộ.
- [builtinDictionary.ts:1-10](../../../src/data/builtinDictionary.ts#L1-L10) — từ điển cứng tối thiểu trong bundle, là chặng cuối khi mọi nguồn khác đều vắng.
