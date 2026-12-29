import { useEffect, useMemo, useRef, useState } from "react";
import {
	downloadBookAudio,
	formatBytes,
	isBookAudioCached,
	isOfflineAudioSupported,
	listOfflineAudioBooks,
	removeBookAudio,
} from "../../lib/offlineAudio";

export type OfflineAudioState = "checking" | "missing" | "cached" | "downloading";

export function useOfflineBookAudio(book: { id: string; title: string; audioUrl?: string | null }) {
	const offlineSupported = useMemo(() => isOfflineAudioSupported(), []);
	const [audioState, setAudioState] = useState<OfflineAudioState>("checking");
	const [audioBytes, setAudioBytes] = useState<number>(0);
	const [audioProgress, setAudioProgress] = useState<string>("");
	const [audioError, setAudioError] = useState<string | null>(null);
	const downloadAbortRef = useRef<AbortController | null>(null);
	const activeBookIdRef = useRef(book.id);
	activeBookIdRef.current = book.id;

	useEffect(() => {
		if (!book.audioUrl || !offlineSupported) {
			setAudioState("missing");
			setAudioBytes(0);
			setAudioError(null);
			return () => {
				downloadAbortRef.current?.abort();
				downloadAbortRef.current = null;
			};
		}
		let cancelled = false;
		setAudioState("checking");
		setAudioError(null);
		setAudioBytes(0);
		void isBookAudioCached(book.id, book.audioUrl).then((cached) => {
			if (cancelled) return;
			if (cached) {
				const meta = listOfflineAudioBooks().find((entry) => entry.bookId === book.id);
				setAudioBytes(meta?.bytes ?? 0);
				setAudioState("cached");
			} else {
				setAudioBytes(0);
				setAudioState("missing");
			}
		});
		return () => {
			cancelled = true;
			downloadAbortRef.current?.abort();
			downloadAbortRef.current = null;
		};
	}, [book.id, book.audioUrl, offlineSupported]);

	async function downloadAudio() {
		if (!book.audioUrl || audioState === "downloading") return;
		downloadAbortRef.current?.abort();
		const controller = new AbortController();
		downloadAbortRef.current = controller;
		const targetBookId = book.id;
		setAudioState("downloading");
		setAudioError(null);
		setAudioProgress("0%");
		try {
			const entry = await downloadBookAudio(
				{ id: book.id, title: book.title, audioUrl: book.audioUrl },
				(loaded, total) => {
					if (controller.signal.aborted || activeBookIdRef.current !== targetBookId) return;
					if (total > 0) {
						setAudioProgress(`${Math.min(99, Math.round((loaded / total) * 100))}%`);
					} else {
						setAudioProgress(formatBytes(loaded));
					}
				},
				{ signal: controller.signal },
			);
			if (controller.signal.aborted || activeBookIdRef.current !== targetBookId) return;
			setAudioBytes(entry.bytes);
			setAudioState("cached");
		} catch (error) {
			if (activeBookIdRef.current !== targetBookId) return;
			const isAborted =
				controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError");
			setAudioState("missing");
			if (!isAborted) {
				setAudioError(
					error instanceof Error
						? error.message
						: "Không tải được audio offline. Kiểm tra kết nối mạng rồi thử lại.",
				);
			}
		} finally {
			if (downloadAbortRef.current === controller) {
				downloadAbortRef.current = null;
			}
		}
	}

	function cancelDownload() {
		downloadAbortRef.current?.abort();
		downloadAbortRef.current = null;
		setAudioState("missing");
		setAudioProgress("");
		setAudioError(null);
	}

	async function removeAudio() {
		await removeBookAudio(book.id, book.audioUrl);
		setAudioBytes(0);
		setAudioState("missing");
		setAudioError(null);
	}

	return {
		offlineSupported,
		audioState,
		audioBytes,
		audioProgress,
		audioError,
		downloadAudio,
		cancelDownload,
		removeAudio,
	};
}
