import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { RefObject } from "react";
import type { Sentence } from "../../types/models";
import type { ReaderPageItem } from "./readerPagination";
import { SentenceRow } from "./SentenceRow";

/** Số trang dựng nội dung quanh trang đang xem; trang ở xa để trống cho nhẹ máy. */
const PAGE_RENDER_WINDOW = 2;

interface ReaderPagesViewportProps {
	pagerRef: RefObject<HTMLDivElement | null>;
	onPagerScroll: () => void;
	pages: ReaderPageItem[][];
	pageIndex: number;
	onScrollToPage: (pageIndex: number) => void;
	showChapterHeading: boolean;
	chapterTitle: string;
	textClassName: string;
	isDark: boolean;
	fontSize: number;
	hasAudio: boolean;
	audioSentence: number;
	activeSentenceIndex: number;
	isPlayingNow: boolean;
	isTextHidden: boolean;
	hideTextMode: boolean;
	revealedSentences: ReadonlySet<string>;
	activePracticePeekIds: ReadonlySet<string>;
	autoRevealCurrentSentence: boolean;
	currentPracticeSentenceIdx: number;
	openTranslations: ReadonlySet<string>;
	savedWordSet: Set<string>;
	knownWordSet: Set<string>;
	ignoredWordSet: Set<string>;
	onPlaySentence: (sentenceIndex: number) => void;
	onRevealSentence: (sentenceId: string) => void;
	onExplainSentence: (sentence: Sentence) => void;
	onToggleTranslation: (sentenceId: string) => void;
	onTapWord: (sentenceIndex: number, word: string, wordStart: number, sentence: Sentence) => void;
	onDiscussBook?: () => void;
}

export function ReaderPagesViewport({
	pagerRef,
	onPagerScroll,
	pages,
	pageIndex,
	onScrollToPage,
	showChapterHeading,
	chapterTitle,
	textClassName,
	isDark,
	fontSize,
	hasAudio,
	audioSentence,
	activeSentenceIndex,
	isPlayingNow,
	isTextHidden,
	hideTextMode,
	revealedSentences,
	activePracticePeekIds,
	autoRevealCurrentSentence,
	currentPracticeSentenceIdx,
	openTranslations,
	savedWordSet,
	knownWordSet,
	ignoredWordSet,
	onPlaySentence,
	onRevealSentence,
	onExplainSentence,
	onToggleTranslation,
	onTapWord,
	onDiscussBook,
}: ReaderPagesViewportProps) {
	return (
		<div className="relative min-h-0 flex-1">
			<div
				ref={pagerRef}
				onScroll={onPagerScroll}
				className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			>
				{pages.map((page, pageIdx) => (
					<section
						key={page[0]?.sentence.id ?? `page-${pageIdx}`}
						aria-label={`Trang ${pageIdx + 1} trên ${pages.length}`}
						className="h-full w-full shrink-0 snap-start overflow-y-auto overscroll-y-contain"
					>
						{Math.abs(pageIdx - pageIndex) <= PAGE_RENDER_WINDOW && (
							<div className="mx-auto max-w-[640px] px-5 pt-6 pb-8">
								{showChapterHeading && pageIdx === 0 && (
									<h2
										className={`font-reader m-2 text-center text-[32px] leading-[35px] font-bold ${textClassName}`}
									>
										{chapterTitle}
									</h2>
								)}
								<div className="space-y-7">
									{page.map(({ sentence, index: idx }) => (
										<div key={sentence.id} data-sentence-index={idx}>
											<SentenceRow
												sentence={sentence}
												display={{
													fontSize,
													isActive:
														!sentence.isHeading &&
														(hasAudio ? idx === audioSentence : idx === activeSentenceIndex),
													showPlayButton: !sentence.isHeading,
													isAudioCurrent:
														!sentence.isHeading &&
														isPlayingNow &&
														(hasAudio ? idx === audioSentence : idx === activeSentenceIndex),
													hideOriginalText: isTextHidden,
													isRevealed: hideTextMode
														? revealedSentences.has(sentence.id)
														: activePracticePeekIds.has(sentence.id) ||
															(autoRevealCurrentSentence && idx === currentPracticeSentenceIdx),
													isTranslationOpen: openTranslations.has(sentence.id),
													textClass: textClassName,
													isDark,
												}}
												wordMarks={{
													saved: savedWordSet,
													known: knownWordSet,
													ignored: ignoredWordSet,
												}}
												actions={{
													onPlaySentence: () => onPlaySentence(idx),
													onRevealSentence: () => onRevealSentence(sentence.id),
													onExplainSentence: () => onExplainSentence(sentence),
													onToggleTranslation: () => onToggleTranslation(sentence.id),
													onTapWord: (word, wordStart) => onTapWord(idx, word, wordStart, sentence),
												}}
											/>
										</div>
									))}
									{onDiscussBook && pages.length > 0 && pageIdx === pages.length - 1 && (
										<div className="mt-4 rounded-2xl bg-violet-50 p-3.5 text-center ring-1 ring-violet-200">
											<p className="text-xs font-semibold text-violet-950">
												Bạn đã đi tới trang cuối của cuốn sách!
											</p>
											<button
												type="button"
												onClick={onDiscussBook}
												className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
											>
												<Sparkles className="h-3.5 w-3.5" /> Thảo luận với Gia sư AI
											</button>
										</div>
									)}
								</div>
							</div>
						)}
					</section>
				))}
			</div>

			{pages.length > 1 && (
				<>
					<button
						type="button"
						onClick={() => onScrollToPage(pageIndex - 1)}
						disabled={pageIndex === 0}
						aria-label="Trang trước"
						className={`absolute top-1/2 left-3 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[10px] shadow-md ring-1 transition hover:text-brand disabled:opacity-30 md:flex ${
							isDark
								? "bg-slate-800 text-slate-300 ring-white/10"
								: "bg-white text-slate-500 ring-black/5"
						}`}
					>
						<ChevronLeft className="h-5 w-5" />
					</button>
					<button
						type="button"
						onClick={() => onScrollToPage(pageIndex + 1)}
						disabled={pageIndex >= pages.length - 1}
						aria-label="Trang sau"
						className={`absolute top-1/2 right-3 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[10px] shadow-md ring-1 transition hover:text-brand disabled:opacity-30 md:flex ${
							isDark
								? "bg-slate-800 text-slate-300 ring-white/10"
								: "bg-white text-slate-500 ring-black/5"
						}`}
					>
						<ChevronRight className="h-5 w-5" />
					</button>
				</>
			)}
		</div>
	);
}
