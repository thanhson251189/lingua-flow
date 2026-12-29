# Trình đọc & âm thanh

Màn đọc sách song ngữ liền mạch: chia câu/thành hàng, chạm từ tra nghĩa, nghe sách bằng MP3 có sẵn hoặc TTS, luyện nghe từng câu, chép chính tả (dictation), shadowing và luyện nói bằng micro.

## File chính

- [ReaderView.tsx:78-94](../../../src/features/reader/ReaderView.tsx#L78-L94) — component màn đọc lắp ghép 4 hook (`useReaderLookup`, `useReaderPlayback`, `useReaderPager`, `useChapterTranslation`) cùng các mảnh UI tách riêng: `ReaderHeader.tsx` (thanh header + banner), `ReaderPagesViewport.tsx` (khung lật trang ngang), `ReaderOverlays.tsx` (các sheet & toast).
- `useReaderLookup.ts` — gom toàn bộ luồng tra từ (hint → từ điển offline → AI), giải thích câu, lưu từ/cụm và đánh dấu `known`/`ignored` (kèm hoàn tác).
- `useReaderPlayback.ts` + `useBackgroundAudioSync.ts` — hợp nhất phát MP3 có sẵn (`useBookAudio`), dự phòng TTS, phiên luyện nghe/shadowing (`useListeningPractice` ở [useListeningPractice.ts:50](../../../src/features/reader/useListeningPractice.ts#L50), tự xin lại WakeLock khi `sentinel.released` hoặc tab hiện lại ở [useListeningPractice.ts:127-148](../../../src/features/reader/useListeningPractice.ts#L127-L148)) và vòng đời phát nền Android / Web `MediaSession` (do `useBackgroundAudioSync` sở hữu duy nhất, giữ trạng thái tạm dừng sau khi đã phát, nhãn động `-15s`/`+15s` hoặc `Nghe lại`/`Câu tiếp`).
- `usePracticeRecorder.ts` ([usePracticeRecorder.ts:48-61](../../../src/features/reader/usePracticeRecorder.ts#L48-L61)) — thu âm nhại bằng `MediaRecorder`, dùng `prepareSeqRef` ([usePracticeRecorder.ts:150-172](../../../src/features/reader/usePracticeRecorder.ts#L150-L172)) chống race khi hủy/bật micro liên tiếp.
- `useReaderPager.ts` + `readerPagination.ts` — phân trang cuộn ngang theo kích thước viewport, gộp/lưu tiến độ đọc, đồng bộ vị trí từ thiết bị khác và mục lục dự phòng.
- [useBookAudio.ts:5-38](../../../src/features/reader/useBookAudio.ts#L5-L38) — hợp đồng phát MP3: tua theo tỷ lệ/mili giây (`audioStart`), dùng `playSeqRef` hủy lần phát cũ khi đổi URL sách ([useBookAudio.ts:77-105](../../../src/features/reader/useBookAudio.ts#L77-L105)) và ưu tiên phát từ Blob URL trong CacheStorage qua `resolveCachedAudioObjectUrl()` ([useBookAudio.ts:97-105](../../../src/features/reader/useBookAudio.ts#L97-L105)).
- [offlineAudio.ts:90-149](../../../src/lib/offlineAudio.ts#L90-L149) — `downloadBookAudio()` lưu MP3 sách vào CacheStorage kèm callback tiến độ; [offlineAudio.ts:182-197](../../../src/lib/offlineAudio.ts#L182-L197) — `resolveCachedAudioObjectUrl()` tạo Blob URL để phát offline (người gọi thu hồi khi đóng thẻ audio).
- [tts.ts:86-90](../../../src/lib/tts.ts#L86-L90) — `listVoices()` liệt kê giọng đọc hệ thống (điểm vào của tính năng chọn giọng thật).
- [stt.ts:71-75](../../../src/lib/stt.ts#L71-L75) — kiểm tra hỗ trợ nhận giọng nói và kiểu handle phiên nghe.
- [stt.ts:102-170](../../../src/lib/stt.ts#L102-L170) — `startSpeechRecognition()` mở phiên nghe (Web Speech API kèm fallback timer 1,5s ở [stt.ts:205](../../../src/lib/stt.ts#L205); plugin gốc Android có `cancelTask` + guard hủy sau `addListener` ở [stt.ts:126-169](../../../src/lib/stt.ts#L126-L169)).
- [stt.ts:390-405](../../../src/lib/stt.ts#L390-L405) — `evaluateSpokenSentence()` chấm câu nói theo mức khớp từng từ.

## Ranh giới và luồng

- Thứ tự phát âm thanh: kiểm tra bản MP3 đã tải offline trong CacheStorage trước (`resolveCachedAudioObjectUrl` → Blob URL), chưa tải thì stream MP3 của EWA (đồng bộ câu theo mốc `audioStart`/`audioEnd`), lỗi hoặc thiếu MP3 thì rơi về TTS (`lib/tts.ts`, gồm cả plugin TTS của Capacitor trên Android). Trang cuối sách hiện banner gọi `onDiscussBook` để mở buổi thảo luận sách với Gia sư AI ([ReaderPagesViewport.tsx:136-148](../../../src/features/reader/ReaderPagesViewport.tsx#L136-L148)).
- Bấm ▶ cạnh một câu khi đang có phiên luyện: đúng câu đang luyện thì phát lại câu mẫu, giữ vòng/lần hiện tại; câu khác thì `jumpTo` chuyển phiên sang câu đó từ vòng/lần 1 mà không đóng phiên hay nhả micro (`useReaderPlayback.ts`, `listeningPracticeController.ts`). Phiên đã kết thúc (`finished`) thì bấm ▶ ở câu nào cũng mở lại phiên mới từ câu đó ở vòng/lần 1. Ngoài phiên luyện mới phát nghe thường.
- Tra từ trong lúc đọc đi qua hai tầng: gợi ý nghĩa có sẵn trong sách hiển thị ngay; cần sâu hơn mới gọi từ điển offline hoặc AI — thứ tự này do module tutor-ai và library-dictionary đảm nhận, `useReaderLookup` quản lý kết quả và gọi `onSaveWord`.
- Sách là một dòng đọc liền mạch, không chia chương để audio không lệch nội dung; tiến độ cũ khi còn chia chương được quy theo phần trăm ([ReaderView.tsx:95-99](../../../src/features/reader/ReaderView.tsx#L95-L99)).
- Các sheet phụ (luyện nghe, chép chính tả, giải thích câu, mục lục, cài đặt đọc) nằm cùng thư mục `features/reader/` và dùng chung state của `ReaderView` qua props nội bộ.
- **Theo dõi câu đang nghe**: khi `isPlayingNow` và `settings.readerFollowAudio !== false`, `useReaderPager` vừa lật trang ngang vừa cuộn dọc `section` đưa `readingHighlightIndex` ra giữa khung ([useReaderPager.ts:424-455](../../../src/features/reader/useReaderPager.ts#L424-L455)), chỉ cuộn `section` dọc nên không làm lệch `scrollLeft` ngang.
- **Chống kéo lùi câu MP3**: `playSentence`/`handlePracticeFocus` lưu mốc ms kỳ vọng vào `pendingAudioSeekRef` ([useReaderPlayback.ts:120-141](../../../src/features/reader/useReaderPlayback.ts#L120-L141)) để effect `timeupdate` bỏ qua `currentTime` cũ chưa kịp seek ([useReaderPlayback.ts:252-261](../../../src/features/reader/useReaderPlayback.ts#L252-L261)); `useBookAudio` đồng bộ `setCurrentTime` ngay sau `applySeek` ([useBookAudio.ts:204-214](../../../src/features/reader/useBookAudio.ts#L204-L214)).

## Quy ước riêng

- Tiếng/tốc độ đọc lấy từ `AppSettings` ([models.ts:161-168](../../../src/types/models.ts#L161-L168)); đổi giọng/tốc độ trong trình đọc ghi lại qua `onUpdateSettings`, không tự lưu riêng.
- Đánh dấu từ đã biết/bỏ qua ghi qua `onChangeWordStates` — trạng thái này đồng bộ cloud ở module storage-sync, trình đọc không tự gọi cloud.
- Ghi âm shadowing bằng `MediaRecorder` chỉ giữ trong phiên, không lưu DB; thiếu quyền micro không được chặn phiên luyện.

## Tách câu, tách từ và các sheet luyện tập

- [tokenizer.ts:18-30](../../../src/features/reader/tokenizer.ts#L18-L30) — `tokenizeSentence()` tách một câu thành các token bấm được để chạm từ tra nghĩa.
- [tokenizer.ts:64-75](../../../src/features/reader/tokenizer.ts#L64-L75) — `groupTokensForLineBreaks()` gom token thành từng dòng hiển thị, tránh vỡ từ giữa hai dòng.
- [dictation.ts:4-9](../../../src/lib/dictation.ts#L4-L9) — cấu hình chép chính tả: phiên 5 câu, nghe lại tối đa 3 lượt, tốc độ 0,75/1/1,25×, đạt từ 75% mới qua.
- [dictation.ts:58-70](../../../src/lib/dictation.ts#L58-L70) — `diffDictation()` so đáp án gõ với câu gốc theo từng từ (kiểu LCS) để chỉ yêu cầu gõ lại từ sai.
- [stt.ts:272-285](../../../src/lib/stt.ts#L272-L285) — kiểu kết quả chấm nói: từng từ khớp/sai và nhãn tốc độ nói chậm/vừa/nhanh.
- [tts.ts:133-145](../../../src/lib/tts.ts#L133-L145) — `stopSpeaking()` dừng mọi phát âm (cả TTS web lẫn plugin Android) trước khi chuyển sesi nghe.
- [tts.ts:257-267](../../../src/lib/tts.ts#L257-L267) — `speakWithSettings()` là đường đọc tắt dùng cài đặt đã lưu khi trình đọc không truyền tùy chọn riêng.

## Sheet phụ trong trình đọc

- `ListeningPracticeSheet` + `PracticeHud`: lặp câu theo mốc audio thật (lặp ×N/∞ kèm thời gian nghỉ giữa các lần lặp 0/1/2/3/5s có đếm ngược + nút **Lặp ngay**, shadowing nhiều vòng), công tắc **Tự ẩn chữ khi nghe** (`autoHideText`: ẩn chữ lúc câu mẫu đang phát và tự hiện lại câu vừa nghe khi vào pha nhại/tạm dừng hoặc nghỉ ≥ 1s — nghỉ 0s giữ mờ liên tục tránh chớp chữ; câu đang ẩn thì ẩn cả bong bóng dịch sẵn để không lộ đáp án; kèm nút bật/tắt nhanh **Ẩn chữ** trên HUD). Nút mắt ở header hiển thị theo trạng thái mờ thực tế (`hideTextMode || practiceAutoHide`): bấm khi đang mờ sẽ bỏ cả hai cờ ẩn; riêng chế độ nút mắt ẩn tay giữ nguyên các câu đã chạm mở tới khi bỏ ẩn, còn câu mở lén khi chỉ bật `autoHideText` bị ẩn lại khi chuyển pha/lượt mới, sang phiên khác hoặc khi bấm **Nghe lại**. Hàng nút đáy căn đều bằng chiều cao nhau (`items-stretch`, nhãn gọn `Nghe lại`), cấu hình lưu trên máy.
- `useBackgroundAudioSync` (gọi từ `useReaderPlayback`) đồng bộ trạng thái phát (MP3 / Luyện câu / TTS) sang `backgroundAudio.ts` để điều khiển Play/Pause/`±15s` (hoặc `Nghe lại`/`Câu tiếp`)/Stop ngay trên thanh thông báo Android và Web `MediaSession`.
- `ReaderBottomBar`: thanh điều khiển đáy tách riêng khỏi `ReaderView`, ở chế độ nghỉ chia 2 hàng (hành động học `Nghe`/`Luyện câu`/`Nghe chép` ở trên, phân trang rộng ở dưới) để dễ chạm trên màn 360px.
- `DictationSheet`: ẩn chữ, phát câu ở tốc độ chọn, chấm theo từ và gom từ sai vào Sổ từ.
- `SentenceExplainSheet`: giải thích cấu trúc câu và cụm từ bằng AI, có cache cục bộ.
- `ReaderOutlineSheet` và `ReaderProgressSlider`: mục lục theo tiêu đề mục/chương và thanh tiến độ kéo được để nhảy vị trí đọc.
- `ReaderSettingsPanel`: đổi theme, cỡ chữ, tốc độ và giọng đọc ngay trong lúc đọc, thêm 2 công tắc `readerFollowAudio` và `readerShowCurrentSentence` kèm `InfoTip` ([ReaderSettingsPanel.tsx:222-246](../../../src/features/reader/ReaderSettingsPanel.tsx#L222-L246)).
- `CurrentSentenceBar` ([CurrentSentenceBar.tsx:19](../../../src/features/reader/CurrentSentenceBar.tsx#L19)): thẻ phía trên `ReaderBottomBar` luôn hiện chữ câu đang phát, kèm nghe lại, bản dịch tùy chọn và nút `×` tắt nhanh; điều kiện hiện ở [ReaderView.tsx:380-386](../../../src/features/reader/ReaderView.tsx#L380-L386) (giữ khi tạm dừng, ẩn khi chưa từng phát, phiên luyện `finished` hoặc đang mở `Nghe chép`).
- `WordLookupSheet`: bottom sheet hiển thị kết quả tra từ (offline trước, AI sau) kèm nút lưu vào Sổ từ.
