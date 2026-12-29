import {
	ArrowLeft,
	Bookmark,
	BookOpen,
	ChevronDown,
	Headphones,
	Loader2,
	MessageSquareText,
} from "lucide-react";
import { useMemo, useState } from "react";
import { BookCover } from "../../components/BookCover";
import { InfoTip } from "../../components/InfoTip";
import { useBackHandler } from "../../lib/backStack";
import { buildBookDiscussionDialogue, selectBookDiscussionWords } from "../../lib/bookDiscussion";
import { LEVEL_LABELS } from "../../lib/bookSets";
import {
	baselineRankForLevel,
	coverageForLevel,
	estimatedNewWordsPer1000,
	studyBand,
	useBookStats,
} from "../../lib/bookStats";
import type { TutorFocusWord } from "../../lib/tutorEvidence";
import type { WordCoverageStats } from "../../lib/wordCoverage";
import type { Book, CefrLevel, ReadingProgress, SavedWord } from "../../types/models";
import { TutorDialogueSession } from "../tutor/TutorDialogueSession";
import {
	BookCoverageAndDifficultyCards,
	BookLevelSheet,
	BookMetadataRows,
	LevelBars,
} from "./BookDetailInfoCards";
import { useOfflineBookAudio } from "./useOfflineBookAudio";

export interface BookDetailDiscussionProps {
	geminiApiKey?: string;
	voiceLang?: string;
	savedWords?: readonly SavedWord[];
	focusWords?: readonly TutorFocusWord[];
	initialOpen?: boolean;
	onConfirmWord?: (normalizedWord: string) => void;
	onFinish?: () => void;
	onOpenSettings?: () => void;
}

interface BookDetailViewProps {
	book: Book;
	/** Các bản khác cấp độ của cùng tựa sách; mỗi bản có nội dung và audio riêng. */
	variants: Book[];
	isFavorite: boolean;
	progress?: ReadingProgress;
	userLevel?: CefrLevel;
	/** Độ phủ từ đã biết của người học (null khi chưa có nội dung chương). */
	wordCoverage?: WordCoverageStats | null;
	/** Nội dung chương đang được tải nền để đếm từ mới và vào đọc ngay. */
	loadingChapters: boolean;
	/** Người dùng vừa bấm Đọc/Nghe và app đang tải nội dung sách để mở trình đọc. */
	startingBook?: boolean;
	discussion?: BookDetailDiscussionProps;
	onToggleFavorite: () => void;
	onSelectVariant: (book: Book) => void;
	onRead: () => void;
	onListen: () => void;
	onBack: () => void;
}

function kindLabel(book: Book): string {
	if (book.form === "article" || book.form === "topic") {
		return "Bài viết";
	}
	if (book.isAppewa) {
		return "Sách song ngữ";
	}
	return "Truyện";
}

/**
 * Trang chi tiết sách theo đúng số đo EWA: cột 520px, bìa 116×160, tiêu đề 20/700,
 * phụ đề 17/400 màu #98A3B1, mô tả 17/400, hai nút Đọc/Nghe cao 44 bo 22.
 */
export function BookDetailView({
	book,
	variants,
	isFavorite,
	progress,
	userLevel = "A1",
	wordCoverage,
	loadingChapters,
	startingBook = false,
	discussion,
	onToggleFavorite,
	onSelectVariant,
	onRead,
	onListen,
	onBack,
}: BookDetailViewProps) {
	const {
		geminiApiKey = "",
		voiceLang = "en-US",
		savedWords = [],
		focusWords = [],
		initialOpen: initialDiscuss = false,
		onConfirmWord,
		onFinish: onFinishDiscussion,
		onOpenSettings,
	} = discussion ?? {};
	const [showLevels, setShowLevels] = useState(false);
	const [showDiscussion, setShowDiscussion] = useState(initialDiscuss);
	const [discussionNotice, setDiscussionNotice] = useState<string | null>(null);
	const offlineAudio = useOfflineBookAudio(book);

	useBackHandler(showDiscussion, () => setShowDiscussion(false));
	useBackHandler(showLevels, () => setShowLevels(false));

	const variantsByLevel = useMemo(() => {
		const map = new Map<CefrLevel, Book>();
		for (const variant of variants) {
			map.set(variant.level, variant);
		}
		return map;
	}, [variants]);

	const hasMultipleLevels = variantsByLevel.size > 1;

	const stats = useMemo(() => {
		const sentences = book.chapters.flatMap((chapter) => chapter.sentences);
		if (sentences.length === 0) {
			const estimatedMinutes = book.sentenceCount
				? Math.max(1, Math.round((book.sentenceCount * 11) / 150))
				: null;
			return { newWords: null, minutes: estimatedMinutes };
		}

		const uniqueWords = new Set<string>();
		let totalWords = 0;
		for (const sentence of sentences) {
			for (const word of sentence.words ?? []) {
				uniqueWords.add(word.word.toLowerCase());
			}
			totalWords += sentence.original.split(/\s+/).filter(Boolean).length;
		}

		return {
			newWords: uniqueWords.size,
			minutes: Math.max(1, Math.round(totalWords / 150)),
		};
	}, [book]);

	const bookStatsData = useBookStats();
	const readingStats = bookStatsData?.entries[book.id] ?? null;
	const baselineCoverage = readingStats ? coverageForLevel(readingStats, userLevel) : null;
	const band = baselineCoverage !== null ? studyBand(baselineCoverage) : null;
	const baselineRank = baselineRankForLevel(userLevel);
	const newWordsEstimate = readingStats ? estimatedNewWordsPer1000(readingStats, userLevel) : null;

	const bookDiscussion = useMemo(
		() => selectBookDiscussionWords(book, savedWords, 4),
		[book, savedWords],
	);

	const mergedFocusWords = useMemo(() => {
		const seen = new Set<string>();
		const list: TutorFocusWord[] = [];
		for (const item of [...bookDiscussion.focusWords, ...focusWords]) {
			if (seen.has(item.normalizedWord)) continue;
			seen.add(item.normalizedWord);
			list.push(item);
			if (list.length >= 4) break;
		}
		return list;
	}, [bookDiscussion.focusWords, focusWords]);

	const percent = progress?.percent ?? 0;

	if (showDiscussion) {
		return (
			<div className="min-h-screen bg-slate-50 px-4 pt-5 pb-24">
				<div className="mx-auto max-w-[520px]">
					<TutorDialogueSession
						dialogue={buildBookDiscussionDialogue(book, { bookWords: bookDiscussion.words })}
						geminiApiKey={geminiApiKey}
						level={book.level}
						voiceLang={voiceLang}
						backLabel={`Quay lại “${book.title}”`}
						onOpenSettings={onOpenSettings}
						onBack={() => setShowDiscussion(false)}
						focusWords={mergedFocusWords}
						onConfirmWord={onConfirmWord}
						onFinish={() => {
							onFinishDiscussion?.();
							setDiscussionNotice("Đã hoàn thành buổi thảo luận sách · +30 XP!");
							setShowDiscussion(false);
						}}
					/>
				</div>
			</div>
		);
	}

	return (
		<div className="min-h-screen bg-white pb-28">
			<header className="mx-auto flex max-w-[680px] items-center px-4 pt-3">
				<button
					type="button"
					onClick={onBack}
					aria-label="Quay lại"
					className="rounded-full p-1.5 text-slate-700 transition hover:bg-slate-100"
				>
					<ArrowLeft className="h-5 w-5" />
				</button>
			</header>

			<main className="mx-auto max-w-[520px] px-4 pt-2">
				<div className="flex gap-5">
					<BookCover book={book} large className="h-[160px] w-[116px] shrink-0 rounded-lg" />

					<div className="min-w-0 flex-1 pt-1">
						<h1 className="text-[20px] leading-[24px] font-bold text-black">{book.title}</h1>
						<p className="mt-1 truncate text-[17px] leading-[20px] text-ink-3">
							{book.author || kindLabel(book)}
						</p>

						<button
							type="button"
							onClick={() => setShowLevels(true)}
							disabled={!hasMultipleLevels}
							className="mt-2 flex items-center gap-2 text-left disabled:cursor-default"
						>
							<LevelBars level={book.level} />
							<span className="text-[13px] leading-[16px] text-ink-3">
								{LEVEL_LABELS[book.level]}
							</span>
							{hasMultipleLevels && <ChevronDown className="h-3.5 w-3.5 text-ink-3" />}
						</button>

						<button
							type="button"
							onClick={onToggleFavorite}
							aria-label={isFavorite ? "Bỏ khỏi mục yêu thích" : "Thêm vào mục yêu thích"}
							aria-pressed={isFavorite}
							className={`mt-3 flex h-11 w-11 items-center justify-center rounded-xl border transition ${
								isFavorite
									? "border-brand/40 bg-brand-soft text-brand-strong"
									: "border-[#e5eaf0] bg-white text-brand hover:bg-brand-soft/40"
							}`}
						>
							<Bookmark className="h-[22px] w-[22px]" fill={isFavorite ? "currentColor" : "none"} />
						</button>
					</div>
				</div>

				{progress && percent > 0 && (
					<div className="mt-6">
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eff3f6]">
							<div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
						</div>
						<p className="mt-1.5 text-[13px] text-ink-3">Đã đọc {percent}%</p>
					</div>
				)}

				<p className="mt-8 text-[13px] leading-[16px] text-ink-2">Về cuốn sách</p>
				<p className="mt-2 text-[17px] leading-[22px] text-black">
					{book.description?.trim() || "Chưa có mô tả cho cuốn sách này."}
				</p>

				<BookCoverageAndDifficultyCards
					wordCoverage={wordCoverage}
					readingStats={readingStats}
					userLevel={userLevel}
					baselineCoverage={baselineCoverage}
					band={band}
					baselineRank={baselineRank}
					newWordsEstimate={newWordsEstimate}
				/>

				<BookMetadataRows
					book={book}
					newWords={stats.newWords}
					minutes={stats.minutes}
					loadingChapters={loadingChapters}
					offlineSupported={offlineAudio.offlineSupported}
					audioState={offlineAudio.audioState}
					audioBytes={offlineAudio.audioBytes}
					audioProgress={offlineAudio.audioProgress}
					audioError={offlineAudio.audioError}
					onDownloadAudio={() => void offlineAudio.downloadAudio()}
					onCancelDownload={offlineAudio.cancelDownload}
					onRemoveAudio={() => void offlineAudio.removeAudio()}
				/>

				<div className="mt-5 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 p-4 ring-1 ring-violet-200">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<div className="flex items-center gap-1.5">
								<p className="text-sm font-bold text-violet-950">Thảo luận sách với Gia sư AI</p>
								<InfoTip
									label="Thảo luận sách với Gia sư AI"
									text="Luyện viết hoặc nói 3 câu trả lời tiếng Anh tóm tắt và liên hệ nội dung cuốn sách này. Nếu có Gemini API Key, AI sẽ chấm lỗi ngữ pháp chi tiết."
								/>
							</div>
							<p className="mt-0.5 text-xs text-violet-700">
								{percent >= 90
									? "Bạn đã đọc xong — thử tóm tắt & nêu cảm nhận bằng tiếng Anh ngay!"
									: "3 câu hỏi thảo luận ngắn giúp nhớ lâu hơn sau khi đọc."}
							</p>
						</div>
					</div>
					{discussionNotice && (
						<p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
							{discussionNotice}
						</p>
					)}
					<button
						type="button"
						onClick={() => setShowDiscussion(true)}
						className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white hover:bg-violet-700"
					>
						<MessageSquareText className="h-4 w-4" />
						{percent >= 90 ? "Thảo luận sách đã đọc" : "Mở buổi thảo luận"}
					</button>
				</div>
			</main>

			<div className="safe-bottom fixed inset-x-0 bottom-0 bg-white/95 backdrop-blur-md">
				<div className="mx-auto flex max-w-[680px] gap-2 px-4 py-3">
					<button
						type="button"
						disabled={startingBook}
						onClick={onRead}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
					>
						{startingBook ? (
							<Loader2 className="h-5 w-5 animate-spin" />
						) : (
							<BookOpen className="h-5 w-5" />
						)}
						{percent > 0 ? "Đọc tiếp" : "Đọc"}
					</button>
					<button
						type="button"
						disabled={startingBook}
						onClick={onListen}
						className="flex flex-1 items-center justify-center gap-2 rounded-[22px] bg-brand py-2.5 text-[17px] leading-[20px] font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
					>
						{startingBook ? (
							<Loader2 className="h-5 w-5 animate-spin" />
						) : (
							<Headphones className="h-5 w-5" />
						)}
						Nghe
					</button>
				</div>
			</div>

			{showLevels && (
				<BookLevelSheet
					currentLevel={book.level}
					variantsByLevel={variantsByLevel}
					onSelect={onSelectVariant}
					onClose={() => setShowLevels(false)}
				/>
			)}
		</div>
	);
}
