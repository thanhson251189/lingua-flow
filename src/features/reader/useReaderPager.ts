import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resolveReadingPosition } from "../../lib/readingStats";
import type { Book, ReadingProgress, Sentence } from "../../types/models";
import {
	buildFallbackPageOutline,
	findExactPageForSentence,
	findPageForSentence,
	getVisibleSentences,
	paginateSentences,
} from "./readerPagination";
import {
	buildReaderOutline,
	type ReaderOutlineEntry,
	readingPercentFor,
} from "./readingNavigation";

/**
 * Quản lý phân trang cuộn ngang, ResizeObserver, mục lục dự phòng, gộp/lưu tiến độ đọc,
 * đồng bộ vị trí từ thiết bị khác và tự lật trang khi đang phát audio/TTS.
 */
export function useReaderPager({
	book,
	chapterIndex,
	sentences,
	initialProgress,
	activeSentenceIndex,
	fontSize,
	showChapterHeading,
	chapterTitle,
	isPlayingNow,
	readingHighlightIndex,
	followAudio,
	canApplyRemoteProgress,
	onSaveProgress,
	onManualPageSentence,
	onRemotePositionSync,
}: {
	book: Book;
	chapterIndex: number;
	sentences: Sentence[];
	initialProgress?: ReadingProgress;
	activeSentenceIndex: number;
	fontSize: number;
	showChapterHeading: boolean;
	chapterTitle: string;
	isPlayingNow: boolean;
	readingHighlightIndex: number;
	followAudio: boolean;
	canApplyRemoteProgress: boolean;
	onSaveProgress: (progress: ReadingProgress) => void;
	onManualPageSentence: (sentenceIndex: number) => void;
	onRemotePositionSync: (position: { chapterIndex: number; sentenceIndex: number }) => void;
}) {
	const [pageIndex, setPageIndex] = useState(0);
	const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
	const pagerRef = useRef<HTMLDivElement | null>(null);
	const pageIndexRef = useRef(0);
	const activeSentenceRef = useRef(activeSentenceIndex);
	const chapterRef = useRef(chapterIndex);
	const scrollFrameRef = useRef<number | null>(null);
	const autoPageRef = useRef<number | null>(null);
	const autoScrolledKeyRef = useRef<string | null>(null);
	const suppressScrollSyncUntilRef = useRef(0);
	const pendingRemoteChapterJumpRef = useRef(false);
	const initialPageAppliedRef = useRef(false);
	const lastSyncedAtRef = useRef<string | undefined>(initialProgress?.updatedAt);
	const appliedChapterRef = useRef(chapterIndex);

	// Gộp tiến độ đọc để không ghi đĩa/gọi cloud mỗi câu khi TTS đọc liên tục.
	const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pendingProgressRef = useRef<ReadingProgress | null>(null);
	const lastProgressSaveRef = useRef(0);
	const lastReportedKeyRef = useRef<string>("");
	const saveProgressRef = useRef(onSaveProgress);
	saveProgressRef.current = onSaveProgress;
	const onManualPageSentenceRef = useRef(onManualPageSentence);
	onManualPageSentenceRef.current = onManualPageSentence;
	const onRemotePositionSyncRef = useRef(onRemotePositionSync);
	onRemotePositionSyncRef.current = onRemotePositionSync;

	const suppressScrollSync = useCallback((durationMs: number) => {
		suppressScrollSyncUntilRef.current = Math.max(
			suppressScrollSyncUntilRef.current,
			Date.now() + durationMs,
		);
	}, []);

	const skipNextChapterPageReset = useCallback(() => {
		pendingRemoteChapterJumpRef.current = true;
	}, []);

	const visibleSentences = useMemo(() => getVisibleSentences(sentences), [sentences]);

	const pages = useMemo(
		() =>
			paginateSentences({
				items: visibleSentences,
				containerWidth: viewportSize.width,
				containerHeight: viewportSize.height,
				fontSize,
				showChapterHeading,
				chapterTitle,
			}),
		[
			visibleSentences,
			fontSize,
			viewportSize.width,
			viewportSize.height,
			showChapterHeading,
			chapterTitle,
		],
	);

	pageIndexRef.current = pageIndex;
	activeSentenceRef.current = activeSentenceIndex;
	chapterRef.current = chapterIndex;

	const outlineEntries = useMemo<ReaderOutlineEntry[]>(() => {
		const fromBook = buildReaderOutline(book);
		if (fromBook.length > 0) {
			return fromBook;
		}
		return buildFallbackPageOutline(pages, chapterIndex);
	}, [book, pages, chapterIndex]);

	const progressPercent = useMemo(
		() => readingPercentFor(book, chapterIndex, activeSentenceIndex),
		[book, chapterIndex, activeSentenceIndex],
	);

	const flushProgress = useCallback(() => {
		if (progressTimerRef.current !== null) {
			clearTimeout(progressTimerRef.current);
			progressTimerRef.current = null;
		}
		const pending = pendingProgressRef.current;
		if (!pending) {
			return;
		}
		pendingProgressRef.current = null;
		lastProgressSaveRef.current = Date.now();
		saveProgressRef.current(pending);
	}, []);

	const reportProgress = useCallback(
		(nextChapterIdx: number, nextSentenceIdx: number) => {
			const targetChapter = book.chapters[nextChapterIdx];
			if (!targetChapter) {
				return;
			}
			const totalSentences = book.chapters.reduce((acc, ch) => acc + ch.sentences.length, 0);
			const completedBefore = book.chapters
				.slice(0, nextChapterIdx)
				.reduce((acc, ch) => acc + ch.sentences.length, 0);
			const percent =
				totalSentences > 0
					? Math.min(
							100,
							Math.round(((completedBefore + nextSentenceIdx + 1) / totalSentences) * 100),
						)
					: 0;

			const progressKey = `${book.id}:${targetChapter.id}:${nextSentenceIdx}`;
			if (lastReportedKeyRef.current === progressKey) {
				return;
			}
			lastReportedKeyRef.current = progressKey;

			pendingProgressRef.current = {
				bookId: book.id,
				chapterId: targetChapter.id,
				sentenceIndex: nextSentenceIdx,
				percent,
				updatedAt: new Date().toISOString(),
			};
			const elapsed = Date.now() - lastProgressSaveRef.current;
			if (elapsed >= 5000) {
				flushProgress();
				return;
			}
			if (progressTimerRef.current === null) {
				progressTimerRef.current = setTimeout(() => {
					progressTimerRef.current = null;
					flushProgress();
				}, 5000 - elapsed);
			}
		},
		[book.chapters, book.id, flushProgress],
	);

	// Rời trình đọc: lưu nốt tiến độ còn chờ gộp.
	useEffect(() => {
		return () => flushProgress();
	}, [flushProgress]);

	const syncProgressForPage = useCallback(
		(targetPage: number) => {
			const page = pages[targetPage];
			if (!page || page.length === 0) {
				return;
			}
			const item = targetPage === pages.length - 1 ? page[page.length - 1] : page[0];
			if (!item) {
				return;
			}
			activeSentenceRef.current = item.index;
			onManualPageSentenceRef.current(item.index);
			reportProgress(chapterRef.current, item.index);
		},
		[pages, reportProgress],
	);

	const scrollToPage = useCallback(
		(target: number, behavior: ScrollBehavior = "smooth", recordPage = true) => {
			const pager = pagerRef.current;
			if (!pager || pager.clientWidth === 0) {
				return;
			}
			const clamped = Math.max(0, Math.min(pages.length - 1, target));
			suppressScrollSync(behavior === "smooth" ? 600 : 150);
			pager.scrollTo({ left: clamped * pager.clientWidth, behavior });
			const changed = clamped !== pageIndexRef.current;
			pageIndexRef.current = clamped;
			setPageIndex(clamped);
			if (recordPage && changed && !isPlayingNow) {
				syncProgressForPage(clamped);
			}
		},
		[isPlayingNow, pages.length, suppressScrollSync, syncProgressForPage],
	);

	const scrollToSentence = useCallback(
		(sentenceIndex: number, behavior: ScrollBehavior = "auto") => {
			scrollToPage(findPageForSentence(pages, sentenceIndex), behavior, false);
		},
		[pages, scrollToPage],
	);

	const handlePagerScroll = useCallback(() => {
		if (scrollFrameRef.current !== null) {
			return;
		}
		scrollFrameRef.current = requestAnimationFrame(() => {
			scrollFrameRef.current = null;
			const pager = pagerRef.current;
			if (!pager || pager.clientWidth === 0) {
				return;
			}
			const next = Math.max(
				0,
				Math.min(pages.length - 1, Math.round(pager.scrollLeft / pager.clientWidth)),
			);
			const changed = next !== pageIndexRef.current;
			pageIndexRef.current = next;
			setPageIndex(next);
			if (changed && !isPlayingNow && Date.now() >= suppressScrollSyncUntilRef.current) {
				syncProgressForPage(next);
			}
		});
	}, [isPlayingNow, pages.length, syncProgressForPage]);

	useEffect(() => {
		return () => {
			if (scrollFrameRef.current !== null) {
				cancelAnimationFrame(scrollFrameRef.current);
			}
		};
	}, []);

	// Đo kích thước thực tế của khung đọc để phân trang khớp chiều cao màn hình.
	useLayoutEffect(() => {
		const pager = pagerRef.current;
		if (!pager) {
			return;
		}
		const initialW = pager.clientWidth;
		const initialH = pager.clientHeight;
		if (initialW > 0 && initialH > 0) {
			setViewportSize((prev) =>
				prev.width === initialW && prev.height === initialH
					? prev
					: { width: initialW, height: initialH },
			);
		}
		if (typeof ResizeObserver === "undefined") {
			return;
		}
		let lastWidth = initialW;
		const observer = new ResizeObserver(() => {
			const width = pager.clientWidth;
			const height = pager.clientHeight;
			if (width === 0 || height === 0) {
				return;
			}
			setViewportSize((prev) =>
				Math.abs(prev.width - width) < 4 && Math.abs(prev.height - height) < 88
					? prev
					: { width, height },
			);
			if (width !== lastWidth) {
				lastWidth = width;
				suppressScrollSync(150);
				pager.scrollLeft = pageIndexRef.current * width;
			}
		});
		observer.observe(pager);
		return () => observer.disconnect();
	}, [suppressScrollSync]);

	// Mở sách: nhảy đúng trang chứa câu đang đọc dở (một lần sau khi đo xong viewport).
	useLayoutEffect(() => {
		const pager = pagerRef.current;
		if (
			initialPageAppliedRef.current ||
			!pager ||
			pager.clientWidth === 0 ||
			viewportSize.width === 0 ||
			pages.length === 0
		) {
			return;
		}
		initialPageAppliedRef.current = true;
		const resume = findExactPageForSentence(pages, activeSentenceIndex);
		const target = Math.max(resume, 0);
		suppressScrollSync(150);
		pager.scrollLeft = target * pager.clientWidth;
		pageIndexRef.current = target;
		setPageIndex(target);
	}, [activeSentenceIndex, pages, suppressScrollSync, viewportSize.width]);

	// Khi thiết bị kia đồng bộ tiến độ mới hơn về trong lúc đang mở sẵn sách này, tự lật theo.
	// biome-ignore lint/correctness/useExhaustiveDependencies: chỉ phản ứng khi mốc updatedAt mới hơn
	useEffect(() => {
		const remoteUpdatedAt = initialProgress?.updatedAt;
		if (!remoteUpdatedAt || remoteUpdatedAt === lastSyncedAtRef.current) {
			return;
		}
		const prevMs = lastSyncedAtRef.current ? new Date(lastSyncedAtRef.current).getTime() : 0;
		const nextMs = new Date(remoteUpdatedAt).getTime();
		lastSyncedAtRef.current = remoteUpdatedAt;
		if (Number.isNaN(nextMs) || nextMs <= prevMs || !canApplyRemoteProgress) {
			return;
		}
		const pending = pendingProgressRef.current;
		if (pending && new Date(pending.updatedAt).getTime() >= nextMs) {
			return;
		}
		const nextPos = resolveReadingPosition(book, initialProgress);
		const progressKey = `${book.id}:${book.chapters[nextPos.chapterIndex]?.id ?? ""}:${nextPos.sentenceIndex}`;
		if (progressKey === lastReportedKeyRef.current) {
			return;
		}
		lastReportedKeyRef.current = progressKey;
		activeSentenceRef.current = nextPos.sentenceIndex;
		onRemotePositionSyncRef.current(nextPos);

		if (nextPos.chapterIndex !== chapterRef.current) {
			pendingRemoteChapterJumpRef.current = true;
			return;
		}
		const targetPage = findExactPageForSentence(pages, nextPos.sentenceIndex);
		if (targetPage >= 0 && targetPage !== pageIndexRef.current) {
			const behavior = Math.abs(targetPage - pageIndexRef.current) <= 2 ? "smooth" : "auto";
			scrollToPage(targetPage, behavior, false);
		}
	}, [initialProgress?.updatedAt]);

	// Sách cũ còn nhiều chương: đổi chương thì quay về trang đầu (trừ khi nhảy tới câu từ Realtime).
	useLayoutEffect(() => {
		if (appliedChapterRef.current === chapterIndex) {
			return;
		}
		appliedChapterRef.current = chapterIndex;
		if (pendingRemoteChapterJumpRef.current) {
			pendingRemoteChapterJumpRef.current = false;
			return;
		}
		const pager = pagerRef.current;
		if (!pager) {
			return;
		}
		suppressScrollSync(150);
		pager.scrollLeft = 0;
		pageIndexRef.current = 0;
		setPageIndex(0);
	}, [chapterIndex, suppressScrollSync]);

	// Đổi cỡ chữ hoặc kích thước màn hình làm số trang đổi: căn lại scrollLeft theo câu đang đọc.
	useLayoutEffect(() => {
		const pager = pagerRef.current;
		if (!pager || pager.clientWidth === 0) {
			return;
		}
		const readingPage = findExactPageForSentence(pages, activeSentenceRef.current);
		const target =
			readingPage >= 0
				? readingPage
				: Math.max(0, Math.min(pages.length - 1, pageIndexRef.current));
		suppressScrollSync(150);
		pager.scrollLeft = target * pager.clientWidth;
		pageIndexRef.current = target;
		setPageIndex(target);
	}, [pages, suppressScrollSync]);

	// Tự lật trang khi đang phát âm thanh/TTS sang câu nằm ở trang tiếp theo.
	useEffect(() => {
		if (!isPlayingNow || !followAudio) {
			autoPageRef.current = null;
			return;
		}
		if (pages.length === 0) {
			return;
		}
		const target = findExactPageForSentence(pages, readingHighlightIndex);
		if (target < 0 || autoPageRef.current === target) {
			return;
		}
		autoPageRef.current = target;
		if (target !== pageIndexRef.current) {
			scrollToPage(target, "smooth", false);
		}
	}, [isPlayingNow, followAudio, pages, readingHighlightIndex, scrollToPage]);

	// Cuộn dọc trong trang để câu đang nghe nằm giữa khung nhìn (lật trang ngang thôi chưa đủ
	// khi cỡ chữ lớn hoặc câu nằm cuối trang). Chỉ cuộn `section` dọc, tránh làm lệch scrollLeft ngang.
	useEffect(() => {
		if (!isPlayingNow || !followAudio || pages.length === 0) {
			autoScrolledKeyRef.current = null;
			return;
		}
		if (findExactPageForSentence(pages, readingHighlightIndex) !== pageIndex) {
			return;
		}
		const key = `${pageIndex}:${readingHighlightIndex}`;
		if (autoScrolledKeyRef.current === key) {
			return;
		}
		const pager = pagerRef.current;
		const row = pager?.querySelector(`[data-sentence-index="${readingHighlightIndex}"]`);
		const section = row?.closest("section");
		if (!(row instanceof HTMLElement) || !(section instanceof HTMLElement)) {
			return;
		}
		autoScrolledKeyRef.current = key;
		const rowRect = row.getBoundingClientRect();
		const sectionRect = section.getBoundingClientRect();
		const targetTop = Math.max(
			0,
			section.scrollTop +
				(rowRect.top - sectionRect.top) -
				(section.clientHeight - rowRect.height) / 2,
		);
		if (Math.abs(section.scrollTop - targetTop) > 8) {
			section.scrollTo({ top: targetTop, behavior: "smooth" });
		}
	}, [isPlayingNow, followAudio, readingHighlightIndex, pageIndex, pages]);

	return {
		pagerRef,
		pages,
		pageIndex,
		outlineEntries,
		progressPercent,
		reportProgress,
		flushProgress,
		scrollToPage,
		scrollToSentence,
		handlePagerScroll,
		skipNextChapterPageReset,
	};
}
