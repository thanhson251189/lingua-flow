import { useCallback, useEffect, useRef } from "react";
import {
	type BackgroundAudioAction,
	ensureBackgroundAudioPermission,
	stopBackgroundAudio,
	subscribeBackgroundAudioActions,
	syncBackgroundAudio,
} from "../../lib/backgroundAudio";
import type { ListeningPracticeSession } from "./listeningMode";

interface UseBackgroundAudioSyncArgs {
	bookTitle: string;
	practice: {
		session: ListeningPracticeSession | null;
		onReplay: () => void;
		onAdvance: () => void;
		onJumpTo: (position: number) => void;
	};
	isPlayingNow: boolean;
	audioSpokenPosition: number;
	totalSpoken: number;
	hasAudio: boolean;
	onTogglePlayback: () => void;
	onSeekAudio: (deltaSeconds: number) => void;
	onStepTts: (delta: number) => void;
	onStopAll: () => void;
}

/**
 * Đồng bộ trạng thái phát lên thanh thông báo Android / Web MediaSession.
 * Giữ notification ở trạng thái tạm dừng sau khi đã bắt đầu phát để nút "Phát tiếp"
 * hoạt động cho cả nghe sách nói thường lẫn Luyện câu, và tránh spam stop() khi chỉ đọc mắt.
 */
export function useBackgroundAudioSync({
	bookTitle,
	practice,
	isPlayingNow,
	audioSpokenPosition,
	totalSpoken,
	hasAudio,
	onTogglePlayback,
	onSeekAudio,
	onStepTts,
	onStopAll,
}: UseBackgroundAudioSyncArgs): { dismissBackgroundAudio: () => void } {
	const backgroundActiveRef = useRef(false);
	const lastPayloadKeyRef = useRef<string | null>(null);

	const dismissBackgroundAudio = useCallback(() => {
		if (!backgroundActiveRef.current) {
			return;
		}
		backgroundActiveRef.current = false;
		lastPayloadKeyRef.current = null;
		stopBackgroundAudio();
	}, []);

	const practiceSession = practice.session;
	const practiceOpen = practiceSession !== null && practiceSession.phase !== "finished";
	const practiceMode = practiceSession?.config.mode ?? null;
	const practicePosition = practiceSession?.spokenPosition ?? -1;

	useEffect(() => {
		if (practiceOpen || isPlayingNow) {
			if (!backgroundActiveRef.current) {
				ensureBackgroundAudioPermission();
			}
			backgroundActiveRef.current = true;
		}
		if (!backgroundActiveRef.current) {
			return;
		}
		const title = bookTitle || "LinguaFlow";
		const subtitle = practiceOpen
			? `${practiceMode === "repeat" ? "Lặp câu" : "Shadowing"} · Câu ${practicePosition + 1}/${totalSpoken}`
			: totalSpoken > 0
				? `${isPlayingNow ? "Đang nghe" : "Tạm dừng"} · Câu ${audioSpokenPosition + 1}/${totalSpoken}`
				: isPlayingNow
					? "Đang phát sách nói"
					: "Đã tạm dừng";
		const rewindLabel = practiceOpen ? "Nghe lại" : "-15s";
		const forwardLabel = practiceOpen ? "Câu tiếp" : "+15s";
		const payloadKey = `${title}\n${subtitle}\n${isPlayingNow ? 1 : 0}\n${rewindLabel}\n${forwardLabel}`;
		// Bỏ qua nếu payload không đổi (tránh spam IPC/NotificationManager khi đếm ngược nghỉ lặp).
		if (lastPayloadKeyRef.current === payloadKey) {
			return;
		}
		lastPayloadKeyRef.current = payloadKey;
		syncBackgroundAudio({
			title,
			subtitle,
			playing: isPlayingNow,
			rewindLabel,
			forwardLabel,
		});
	}, [
		bookTitle,
		practiceOpen,
		practiceMode,
		practicePosition,
		isPlayingNow,
		audioSpokenPosition,
		totalSpoken,
	]);

	const mediaActionRef = useRef<(action: BackgroundAudioAction) => void>(() => {});
	mediaActionRef.current = (action) => {
		if (action === "play") {
			if (!isPlayingNow) onTogglePlayback();
			return;
		}
		if (action === "pause") {
			if (isPlayingNow) onTogglePlayback();
			return;
		}
		if (action === "seekBackward") {
			if (practiceSession && practiceSession.phase !== "finished") {
				practice.onReplay();
			} else if (hasAudio) {
				onSeekAudio(-15);
			} else {
				onStepTts(-1);
			}
			return;
		}
		if (action === "seekForward") {
			if (practiceSession && practiceSession.phase !== "finished") {
				if (practiceSession.phase === "gap" || practiceSession.phase === "rest") {
					practice.onAdvance();
				} else {
					const nextPos = Math.min(
						Math.max(0, totalSpoken - 1),
						practiceSession.spokenPosition + 1,
					);
					practice.onJumpTo(nextPos);
				}
			} else if (hasAudio) {
				onSeekAudio(15);
			} else {
				onStepTts(1);
			}
			return;
		}
		if (action === "stop") {
			onStopAll();
			dismissBackgroundAudio();
		}
	};

	useEffect(() => subscribeBackgroundAudioActions((action) => mediaActionRef.current(action)), []);

	useEffect(
		() => () => {
			if (backgroundActiveRef.current) {
				backgroundActiveRef.current = false;
				lastPayloadKeyRef.current = null;
				stopBackgroundAudio();
			}
		},
		[],
	);

	return { dismissBackgroundAudio };
}
