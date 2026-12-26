import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	isSpeechRecognitionSupported,
	type SpeechRecognitionHandle,
	startSpeechRecognition,
} from "../../lib/stt";

/**
 * Gom logic thu âm giọng nói nối vào ô soạn thảo cho các màn Gia sư AI.
 * Tự dừng micro khi component unmount và bỏ qua lỗi dừng chủ động.
 */
export function useSpeechDraft(voiceLang = "en-US") {
	const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
	const [listening, setListening] = useState(false);
	const [micError, setMicError] = useState<string | null>(null);
	const speechHandleRef = useRef<SpeechRecognitionHandle | null>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			speechHandleRef.current?.stop();
			speechHandleRef.current = null;
		};
	}, []);

	const stopMic = useCallback(() => {
		speechHandleRef.current?.stop();
		speechHandleRef.current = null;
		if (mountedRef.current) {
			setListening(false);
			setMicError(null);
		}
	}, []);

	const toggleMic = useCallback(
		async (currentText: string, onChange: (nextText: string) => void) => {
			if (listening) {
				speechHandleRef.current?.stop();
				speechHandleRef.current = null;
				setListening(false);
				return;
			}
			setMicError(null);
			setListening(true);
			const baseDraft = currentText.trim();
			const handle = startSpeechRecognition({
				lang: voiceLang || "en-US",
				onPartial: (text) => {
					if (mountedRef.current) {
						onChange(baseDraft ? `${baseDraft} ${text}` : text);
					}
				},
			});
			speechHandleRef.current = handle;
			try {
				const spoken = await handle.promise;
				if (mountedRef.current) {
					onChange(baseDraft ? `${baseDraft} ${spoken}` : spoken);
				}
			} catch (error) {
				if (!mountedRef.current) return;
				const msg = error instanceof Error ? error.message : "Không nhận diện được giọng nói.";
				if (!/Đã dừng thu âm|Đã hủy thu âm/i.test(msg)) {
					setMicError(msg);
				}
			} finally {
				if (mountedRef.current) {
					setListening(false);
				}
				if (speechHandleRef.current === handle) {
					speechHandleRef.current = null;
				}
			}
		},
		[listening, voiceLang],
	);

	return {
		speechSupported,
		listening,
		micError,
		toggleMic,
		stopMic,
	};
}
