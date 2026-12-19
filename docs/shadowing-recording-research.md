# Nghiên cứu: ghi âm & nghe lại khi Shadowing

Khảo sát mã nguồn mở ngày 17/12/2026 trước khi thêm tính năng ghi âm cho LinguaFlow.
Mục tiêu: chọn cách thu giọng trong khoảng nhại, nghe lại ngay cạnh câu mẫu, không thêm dependency và không làm gián đoạn buổi luyện.

## Các hướng đã đọc

| Dự án | Cách làm đáng chú ý | Bài học cho LinguaFlow |
|---|---|---|
| [EchoTalk](https://github.com/alisolphp/EchoTalk) — [audio.service.ts](https://github.com/alisolphp/EchoTalk/blob/main/src/services/audio.service.ts) | `getUserMedia` + `MediaRecorder`; mở stream + AudioContext một lần đầu phiên; ưu tiên codec Opus, fallback mặc định; ghi từ lúc mẫu đọc xong; lưu nhiều bản trong IndexedDB; tạo/revoke object URL mỗi lần phát. | Tái dùng stream suốt phiên, thu tự động khi hết câu mẫu, revoke URL sau khi phát và tự động hoá vòng lặp. |
| [DashPlayer](https://github.com/solidSpoon/DashPlayer) — [useDubbingRecorder.ts](https://github.com/solidSpoon/DashPlayer/blob/main/src/fronted/features/player/dubbing/useDubbingRecorder.ts) | Thử `audio/webm;codecs=opus` rồi `audio/webm`; `start(200)`; kiểm tra blob rỗng/quá ngắn; mỗi câu một take, ghi đè; dọn stream khi unmount; lỗi micro không làm chết luồng học. | Chọn MIME theo `isTypeSupported`, kiểm tra take rỗng/quá ngắn, một bản mới nhất, cleanup chặt. |
| [shadowing-english](https://github.com/TideSparrow/shadowing-english) — [pronunciation_assessment_dialog.dart](https://github.com/TideSparrow/shadowing-english/blob/main/lib/features/player/presentation/widgets/pronunciation_assessment_dialog.dart) | Ghi PCM, giới hạn 60 giây, sau khi dừng mới xử lý; một bản hiện tại; so waveform bản ghi với câu mẫu; xoá file tạm khi đóng/background. | Cần trạng thái rõ (đang ghi / đã có bản ghi / lỗi), không để nhiều URL rò rỉ; waveform để sau vì cần thêm code. |
| [everyone-can-use-english](https://github.com/ZuodaoTech/everyone-can-use-english) — [media-shadow-provider.tsx](https://github.com/ZuodaoTech/everyone-can-use-english/blob/main/enjoy/src/renderer/context/media-shadow-provider.tsx) | Record theo từng câu, cho phép pause/resume/cancel, tự dừng 60 giây; lịch sử nhiều bản; nghe lại bản ghi trong modal riêng. | Pause/resume trong lúc ghi; giới hạn thời lượng; lỗi chỉ báo nhẹ, không khóa nút luyện. |
| [Mimora](https://github.com/vikonix/Mimora) — [recorder.py](https://github.com/vikonix/Mimora/blob/main/mimora/recorder.py) | Tự dừng khi im lặng sau khi đã có tiếng; max 20 giây; chỉ take mới nhất trong RAM; phát lại phải dừng trước khi ghi lại. | Chưa cần VAD/AI trong bản này; chỉ giữ take mới nhất trong bộ nhớ; một player duy nhất. |

## Cách đã chọn cho LinguaFlow

- **Tùy chọn, mặc định tắt:** `recordingEnabled` nằm trong cấu hình luyện; chỉ áp dụng cho Shadowing. Bật trong sheet “Luyện câu”.
- **Xin quyền trước khi bắt đầu:** bấm “Bắt đầu luyện” xin `getUserMedia` một lần (không gọi giữa lúc đếm ngược). Nếu từ chối/không có micro, phiên vẫn chạy bình thường và HUD báo lý do.
- **Một stream cho cả phiên:** tái dùng cho mọi gap; nhả track khi dừng/kết thúc/unmount. Manifest có `RECORD_AUDIO` + `MODIFY_AUDIO_SETTINGS` để Capacitor WebView cấp quyền `AUDIO_CAPTURE`.
- **Vòng đời ghi:** tự động ghi khi bắt đầu khoảng nhại; dừng khi hết giờ/bấm Tiếp ngay, hoặc sớm hơn khi bấm **Dừng thu âm** giữa gap; `MediaRecorder.start(250)`; ưu tiên WebM Opus; `pause/resume` theo nút Tạm dừng; bản ghi < 400 ms hoặc rỗng bị coi là chưa có tiếng.
- **Chỉ bản mới nhất trong RAM:** object URL được thay và revoke khi có take mới, khi xoá, khi dừng phiên hoặc unmount. Không IndexedDB/backend.
- **Nghe lại:** nút “Nghe bản ghi” xuất hiện khi có take; bấm vào sẽ tạm dừng audio/TTS/đồng hồ rồi phát bản ghi (không phát chồng lên câu mẫu); hết bản ghi vẫn ở trạng thái tạm dừng để người học chủ động “Tiếp tục”. Có nút “Xoá bản ghi”. Nếu take thuộc câu trước, HUD ghi rõ “Bản ghi câu X”.
- **Tách “dừng ghi” khỏi “sang câu”:** nếu chỉ có nút Tiếp ngay thì chốt bản ghi luôn kéo theo câu mẫu kế tiếp phát ngay, người học không kịp nghe lại. `stopTakeForReview()` vì vậy chỉ dừng `MediaRecorder` và giữ nguyên pha `gap`, đồng thời đặt `gapDurationMs = 0` để khoảng nhại tự động chuyển thành chờ người bấm Tiếp ngay.
- **Không dùng waveform/pitch/AI chấm điểm** ở bản này: cần thêm thư viện hoặc model, không phù hợp WebView nhẹ. Có thể bổ sung sau.
- **Giữ màn hình sáng** bằng Screen Wake Lock API khi phiên đang chạy để Android không khóa màn hình giữa lúc Shadowing tự đếm ngược.

## Tham chiếu triển khai

- `src/features/reader/usePracticeRecorder.ts`: permission, stream, MediaRecorder, take, phát lại, cleanup.
- `src/features/reader/practiceRecorder.ts`: chọn MIME, map lỗi micro, định dạng thời lượng.
- `src/features/reader/useListeningPractice.ts`: nối ghi âm vào gap/pause/resume/Tiếp ngay/nghe lại.
- `src/features/reader/PracticeHud.tsx` + `ListeningPracticeSheet.tsx`: HUD và tùy chọn.
