import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { READER_AUDIO_SPEEDS } from "../../lib/designTokens";
import { speakWithSettings, stopSpeaking } from "../../lib/tts";
import type { AppSettings, Sentence } from "../../types/models";
import {
	type ListeningPracticeConfig,
	loadListeningPracticeConfig,
	saveListeningPracticeConfig,
} from "./listeningMode";
import { findFirstSpokenSentenceIndex } from "./readerPagination";
import { useBackgroundAudioSync } from "./useBackgroundAudioSync";
import { useBookAudio } from "./useBookAudio";
import { useListeningPractice } from "./useListeningPractice";

/**
 * Hợp nhất phát âm MP3 có sẵn, dự phòng TTS và phiên luyện nghe/shadowing
 * đằng sau một interface gọn cho trình đọc.
 */
export function useReaderPlayback({
	bookTitle,
	audioUrl,
	sentences,
	initialSentenceIndex,
	activeSentenceIndex,
	settings,
	autoPlay,
	onUpdateSettings,
	onFocusSentence,
}: {
	bookTitle: string;
	audioUrl: string | null;
	sentences: Sentence[];
	initialSentenceIndex: number;
	activeSentenceIndex: number;
	settings: AppSettings;
	autoPlay: boolean;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onFocusSentence: (sentenceIndex: number) => void;
}) {
	const [isPlaying, setIsPlaying] = useState(false);
	const [ttsError, setTtsError] = useState<string | null>(null);
	const [practiceConfig, setPracticeConfig] = useState<ListeningPracticeConfig>(() =>
		loadListeningPracticeConfig(),
	);

	const playbackTokenRef = useRef(0);
	const autoPlayStartedRef = useRef(false);
	const dismissBackgroundRef = useRef<() => void>(() => {});
	const settingsRef = useRef(settings);
	settingsRef.current = settings;
	const focusSentenceRef = useRef(onFocusSentence);
	focusSentenceRef.current = onFocusSentence;

	// Sách EWA có bản thu sẵn: phát MP3 thật; không có hoặc lỗi thì quay về TTS.
	const audio = useBookAudio(audioUrl, settings.speechRate);
	const hasAudio = Boolean(audioUrl) && audio.error === null;

	const [audioSentence, setAudioSentence] = useState(() =>
		findFirstSpokenSentenceIndex(sentences, initialSentenceIndex),
	);
	const audioSentenceRef = useRef(audioSentence);
	audioSentenceRef.current = audioSentence;
	// Mốc ms vừa chủ động seek tới: chặn effect timeupdate dùng currentTime cũ (chưa kịp seek)
	// ghi đè ngược câu đang nghe về câu trước. Tự hết hiệu lực sau 4s để không chặn kẹt.
	const pendingAudioSeekRef = useRef<{ ms: number; expiresAt: number } | null>(null);

	/** Câu được đọc thành tiếng: bỏ tiêu đề sách/chương (EWA cũng không đọc tiêu đề). */
	const spokenSentences = useMemo(
		() =>
			sentences
				.map((sentence, index) => ({ sentence, index }))
				.filter((item) => !item.sentence.isHeading),
		[sentences],
	);

	const hasSentenceTimings = useMemo(
		() => spokenSentences.some((item) => typeof item.sentence.audioStart === "number"),
		[spokenSentences],
	);

	// File MP3 không kèm mốc thời gian từng câu: ước lượng theo độ dài ký tự tích luỹ của câu được đọc.
	const sentenceRatios = useMemo(() => {
		const total = spokenSentences.reduce((sum, item) => sum + item.sentence.original.length, 0);
		let accumulated = 0;
		return spokenSentences.map((item) => {
			const ratio = total > 0 ? accumulated / total : 0;
			accumulated += item.sentence.original.length;
			return ratio;
		});
	}, [spokenSentences]);

	const spokenPositionOf = useCallback(
		(sentenceIndex: number): number =>
			spokenSentences.findIndex((item) => item.index === sentenceIndex),
		[spokenSentences],
	);

	const resolveSpokenStart = useCallback(
		(sentenceIndex: number): number => {
			const exact = spokenPositionOf(sentenceIndex);
			if (exact >= 0) {
				return exact;
			}
			const next = spokenSentences.findIndex((item) => item.index >= sentenceIndex);
			return next >= 0 ? next : Math.max(spokenSentences.length - 1, 0);
		},
		[spokenPositionOf, spokenSentences],
	);
	const resolveSpokenStartRef = useRef(resolveSpokenStart);
	resolveSpokenStartRef.current = resolveSpokenStart;
	const spokenSentencesRef = useRef(spokenSentences);
	spokenSentencesRef.current = spokenSentences;

	const focusAudioSentence = useCallback((sentenceIndex: number) => {
		audioSentenceRef.current = sentenceIndex;
		setAudioSentence(sentenceIndex);
		focusSentenceRef.current(sentenceIndex);
	}, []);

	const guardAudioSeekTo = useCallback(
		(spokenPos: number) => {
			const item = spokenSentences[spokenPos];
			if (!item) {
				pendingAudioSeekRef.current = null;
				return;
			}
			const expectedMs =
				typeof item.sentence.audioStart === "number"
					? item.sentence.audioStart
					: audio.duration > 0
						? (sentenceRatios[spokenPos] ?? 0) * audio.duration * 1000
						: null;
			pendingAudioSeekRef.current =
				expectedMs !== null ? { ms: expectedMs, expiresAt: Date.now() + 4000 } : null;
		},
		[audio.duration, sentenceRatios, spokenSentences],
	);

	const handlePracticeFocus = useCallback(
		(sentenceIndex: number) => {
			const spokenPos = resolveSpokenStart(sentenceIndex);
			const audioIdx = spokenSentences[spokenPos]?.index ?? sentenceIndex;
			guardAudioSeekTo(spokenPos);
			audioSentenceRef.current = audioIdx;
			setAudioSentence(audioIdx);
			focusSentenceRef.current(sentenceIndex);
		},
		[guardAudioSeekTo, resolveSpokenStart, spokenSentences],
	);

	const practiceApi = useListeningPractice({
		spokenSentences,
		sentenceRatios,
		audio,
		hasAudio,
		voiceLang: settings.voiceLang,
		speechRate: settings.speechRate,
		voiceUri: settings.voiceUri,
		onFocus: handlePracticeFocus,
		onError: setTtsError,
	});
	const practice = practiceApi.session;

	const isPlayingNow = practice
		? practice.phase !== "paused" && practice.phase !== "finished"
		: hasAudio
			? audio.playing
			: isPlaying;

	const audioSpokenPosition = resolveSpokenStart(audioSentence);

	useEffect(() => {
		return () => {
			playbackTokenRef.current += 1;
			void stopSpeaking();
		};
	}, []);

	async function playFromSentence(startIndex: number) {
		const token = playbackTokenRef.current + 1;
		playbackTokenRef.current = token;
		setTtsError(null);
		setIsPlaying(true);

		try {
			const endIndex = sentences.length - 1;
			for (let idx = startIndex; idx <= endIndex; idx += 1) {
				if (playbackTokenRef.current !== token) {
					return;
				}
				const sentence = sentences[idx];
				if (!sentence || sentence.isHeading) {
					continue;
				}
				focusSentenceRef.current(idx);
				const currentSettings = settingsRef.current;
				await speakWithSettings(sentence.original, {
					voiceLang: currentSettings.voiceLang,
					speechRate: currentSettings.speechRate,
					voiceUri: currentSettings.voiceUri,
				});
				if (playbackTokenRef.current !== token) {
					return;
				}
			}
		} catch (error) {
			setTtsError(error instanceof Error ? error.message : "Không phát được giọng đọc.");
		} finally {
			if (playbackTokenRef.current === token) {
				setIsPlaying(false);
			}
		}
	}

	async function playSentence(sentenceIndex: number, forceAudio = false) {
		if ((!hasAudio && !(forceAudio && audioUrl)) || spokenSentences.length === 0) {
			return;
		}
		const position = resolveSpokenStart(sentenceIndex);
		const target = spokenSentences[position];
		if (!target) {
			return;
		}
		guardAudioSeekTo(position);
		focusAudioSentence(target.index);
		if (typeof target.sentence.audioStart === "number") {
			await audio.playFromMs(target.sentence.audioStart);
		} else {
			await audio.playFromRatio(sentenceRatios[position] ?? 0);
		}
	}

	// Mở bằng nút "Nghe": phát đúng một lần từ vị trí đang đọc dở.
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy lần đầu khi mở màn đọc
	useEffect(() => {
		if (!autoPlay || autoPlayStartedRef.current || sentences.length === 0) {
			return;
		}
		autoPlayStartedRef.current = true;
		if (hasAudio) {
			void playSentence(activeSentenceIndex);
			return;
		}
		void playFromSentence(activeSentenceIndex);
	}, [autoPlay]);

	// Đang phát MP3: tô sáng đúng câu khớp với thời điểm audio.
	useEffect(() => {
		if (!hasAudio || !audio.playing || audio.duration <= 0) {
			return;
		}
		const currentMs = audio.currentTime * 1000;
		const pendingSeek = pendingAudioSeekRef.current;
		if (pendingSeek) {
			if (Date.now() > pendingSeek.expiresAt) {
				pendingAudioSeekRef.current = null;
			} else if (Math.abs(currentMs - pendingSeek.ms) > 1500) {
				return;
			} else {
				pendingAudioSeekRef.current = null;
			}
		}

		if (hasSentenceTimings) {
			let timed: { index: number } | null = null;
			for (const item of spokenSentences) {
				const start = item.sentence.audioStart;
				if (typeof start === "number" && start <= currentMs) {
					timed = item;
				}
			}
			if (timed) {
				focusAudioSentence(timed.index);
			}
			return;
		}
		const ratio = Math.min(1, audio.currentTime / audio.duration);
		let spoken = 0;
		for (let index = 0; index < sentenceRatios.length; index += 1) {
			const start = sentenceRatios[index];
			if (start !== undefined && start <= ratio) {
				spoken = index;
			}
		}
		const target = spokenSentences[spoken];
		if (!target) {
			return;
		}
		focusAudioSentence(target.index);
	}, [
		audio.currentTime,
		audio.duration,
		audio.playing,
		focusAudioSentence,
		hasAudio,
		hasSentenceTimings,
		sentenceRatios,
		spokenSentences,
	]);

	async function stepSpokenSentence(delta: number) {
		const next = Math.min(spokenSentences.length - 1, Math.max(0, audioSpokenPosition + delta));
		const target = spokenSentences[next];
		if (target) {
			await playSentence(target.index);
		}
	}

	function stepTtsSentence(delta: number): number {
		let index = activeSentenceIndex;
		for (let step = 0; step < sentences.length; step += 1) {
			index += delta;
			const sentence = sentences[index];
			if (!sentence) {
				return activeSentenceIndex;
			}
			if (!sentence.isHeading) {
				return index;
			}
		}
		return activeSentenceIndex;
	}

	function resolveTtsStart(): number {
		const current = sentences[activeSentenceIndex];
		if (current && !current.isHeading) {
			return activeSentenceIndex;
		}
		return stepTtsSentence(1);
	}

	const cancelActivePlayback = useCallback(() => {
		playbackTokenRef.current += 1;
		practiceApi.stop();
		setIsPlaying(false);
		dismissBackgroundRef.current();
	}, [practiceApi]);

	const stopPlayback = useCallback(async () => {
		cancelActivePlayback();
		await stopSpeaking();
	}, [cancelActivePlayback]);

	const syncAudioCursorToSentence = useCallback((sentenceIndex: number) => {
		audioSentenceRef.current = sentenceIndex;
		setAudioSentence(sentenceIndex);
	}, []);

	const syncAudioCursorForDisplaySentence = useCallback(
		(sentenceIndex: number) => {
			const spokenPos = resolveSpokenStartRef.current(sentenceIndex);
			const audioIdx = spokenSentencesRef.current[spokenPos]?.index ?? sentenceIndex;
			syncAudioCursorToSentence(audioIdx);
		},
		[syncAudioCursorToSentence],
	);

	function playSentenceFromRow(sentenceIndex: number) {
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		const activeSession = practiceApi.session;
		if (activeSession) {
			const targetPosition = resolveSpokenStart(sentenceIndex);
			if (activeSession.phase !== "finished" && activeSession.spokenPosition === targetPosition) {
				practiceApi.replayCurrent();
			} else {
				practiceApi.jumpTo(targetPosition);
			}
			return;
		}
		if (hasAudio) {
			void playSentence(sentenceIndex);
		} else {
			void playFromSentence(sentenceIndex);
		}
	}

	function toggleHeaderPlayback() {
		if (practice) {
			if (practice.phase === "finished") {
				practiceApi.stop();
			} else {
				practiceApi.togglePause();
			}
			return;
		}
		if (!hasAudio) {
			if (isPlaying) {
				void stopPlayback();
			} else {
				void playFromSentence(resolveTtsStart());
			}
			return;
		}
		if (audio.playing) {
			audio.pause();
			return;
		}
		void playSentence(audioSentence);
	}

	function applyPractice(config: ListeningPracticeConfig) {
		saveListeningPracticeConfig(config);
		setPracticeConfig(config);
		setTtsError(null);
		const currentSession = practiceApi.session;
		const startPos = currentSession
			? currentSession.spokenPosition
			: resolveSpokenStart(activeSentenceIndex);
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		practiceApi.start(config, startPos);
	}

	function restartPractice() {
		const config = practiceApi.session?.config ?? practiceConfig;
		setTtsError(null);
		playbackTokenRef.current += 1;
		setIsPlaying(false);
		practiceApi.start(config, 0);
	}

	function cycleSpeed() {
		const speeds = [...READER_AUDIO_SPEEDS];
		let currentIndex = speeds.findIndex((speed) => Math.abs(speed - settings.speechRate) < 0.01);
		if (currentIndex < 0) {
			currentIndex = 0;
			let bestDistance = Number.POSITIVE_INFINITY;
			for (let index = 0; index < speeds.length; index += 1) {
				const distance = Math.abs((speeds[index] ?? settings.speechRate) - settings.speechRate);
				if (distance < bestDistance) {
					bestDistance = distance;
					currentIndex = index;
				}
			}
		}
		const next = speeds[(currentIndex + 1) % speeds.length] ?? settings.speechRate;
		onUpdateSettings({ speechRate: next });
	}

	const seekAudioBySeconds = useCallback(
		(deltaSeconds: number) => {
			if (!hasAudio || audio.duration <= 0) {
				return;
			}
			pendingAudioSeekRef.current = null;
			const nextMs = Math.min(
				audio.duration * 1000,
				Math.max(0, (audio.getCurrentTime() + deltaSeconds) * 1000),
			);
			audio.seekToMs(nextMs);
		},
		[audio, hasAudio],
	);

	const { dismissBackgroundAudio } = useBackgroundAudioSync({
		bookTitle,
		practice: {
			session: practice,
			onReplay: () => practiceApi.replayCurrent(),
			onAdvance: () => practiceApi.advanceNow(),
			onJumpTo: (position) => practiceApi.jumpTo(position),
		},
		isPlayingNow,
		audioSpokenPosition,
		totalSpoken: spokenSentences.length,
		hasAudio,
		onTogglePlayback: toggleHeaderPlayback,
		onSeekAudio: seekAudioBySeconds,
		onStepTts: (delta) => {
			const target = stepTtsSentence(delta);
			void playFromSentence(target);
		},
		onStopAll: () => {
			if (practice) {
				practiceApi.stop();
			} else if (hasAudio) {
				audio.pause();
			} else {
				void stopPlayback();
			}
		},
	});
	dismissBackgroundRef.current = dismissBackgroundAudio;

	function togglePracticeAutoHideText() {
		const currentConfig = practiceApi.session?.config ?? practiceConfig;
		const nextConfig: ListeningPracticeConfig = {
			...currentConfig,
			autoHideText: !currentConfig.autoHideText,
		};
		saveListeningPracticeConfig(nextConfig);
		setPracticeConfig(nextConfig);
		practiceApi.setAutoHideText(nextConfig.autoHideText);
	}

	return {
		audio,
		hasAudio,
		audioSentence,
		spokenSentences,
		sentenceRatios,
		audioSpokenPosition,
		isPlaying,
		isPlayingNow,
		ttsError,
		setTtsError,
		practiceConfig,
		practiceApi,
		practice,
		resolveSpokenStart,
		playFromSentence,
		playSentence,
		stepSpokenSentence,
		stepTtsSentence,
		cancelActivePlayback,
		stopPlayback,
		syncAudioCursorToSentence,
		syncAudioCursorForDisplaySentence,
		playSentenceFromRow,
		toggleHeaderPlayback,
		applyPractice,
		restartPractice,
		togglePracticeAutoHideText,
		cycleSpeed,
	};
}
