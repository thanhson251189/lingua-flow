import { Loader2 } from "lucide-react";
import { lazy, Suspense } from "react";
import { ChunkErrorBoundary } from "../components/ChunkErrorBoundary";
import type { TutorFocusWord } from "../lib/tutorEvidence";
import type { WordCoverageStats } from "../lib/wordCoverage";
import type { WordStatesMap } from "../lib/wordStates";
import type {
	AppSettings,
	Book,
	CefrLevel,
	Chapter,
	ReadingProgress,
	SavedWord,
} from "../types/models";

const BookDetailView = lazy(() =>
	import("../features/library/BookDetailView").then((m) => ({ default: m.BookDetailView })),
);
const ReaderView = lazy(() =>
	import("../features/reader/ReaderView").then((m) => ({ default: m.ReaderView })),
);

export function ViewFallback() {
	return (
		<div className="flex min-h-[40vh] items-center justify-center p-6">
			<Loader2 className="h-6 w-6 animate-spin text-brand" aria-label="Đang tải màn hình" />
		</div>
	);
}

export function BookLoadErrorBanner({ error }: { error: string | null }) {
	if (!error) return null;
	return <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{error}</p>;
}

export function LoadingBookOverlay({ visible }: { visible: boolean }) {
	if (!visible) return null;
	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 backdrop-blur-[1px]">
			<div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-medium text-slate-800 shadow-xl">
				<Loader2 className="h-4 w-4 animate-spin text-brand" />
				Đang mở truyện...
			</div>
		</div>
	);
}

interface ReaderOverlayProps {
	book: Book;
	initialProgress?: ReadingProgress;
	savedWords: SavedWord[];
	wordStates: WordStatesMap;
	settings: AppSettings;
	autoPlay: boolean;
	onChangeWordStates: (next: WordStatesMap) => void;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	onSaveProgress: (progress: ReadingProgress) => void;
	onSaveWord: (word: SavedWord) => void;
	onRemoveWord: (normalizedWord: string) => void;
	onUpdateChapter: (bookId: string, chapterIndex: number, chapter: Chapter) => void;
	onOpenSettings: () => void;
	onDiscussBook: () => void;
	onBack: () => void;
}

export function ActiveReaderOverlay({
	book,
	initialProgress,
	savedWords,
	wordStates,
	settings,
	autoPlay,
	onChangeWordStates,
	onUpdateSettings,
	onSaveProgress,
	onSaveWord,
	onRemoveWord,
	onUpdateChapter,
	onOpenSettings,
	onDiscussBook,
	onBack,
}: ReaderOverlayProps) {
	return (
		<ChunkErrorBoundary fallbackLabel="Không tải được trình đọc sách">
			<Suspense fallback={<ViewFallback />}>
				<ReaderView
					book={book}
					initialProgress={initialProgress}
					savedWords={savedWords}
					wordStates={wordStates}
					onChangeWordStates={onChangeWordStates}
					settings={settings}
					autoPlay={autoPlay}
					onUpdateSettings={onUpdateSettings}
					onSaveProgress={onSaveProgress}
					onSaveWord={onSaveWord}
					onRemoveWord={onRemoveWord}
					onUpdateChapter={onUpdateChapter}
					onOpenSettings={onOpenSettings}
					onDiscussBook={onDiscussBook}
					onBack={onBack}
				/>
			</Suspense>
		</ChunkErrorBoundary>
	);
}

interface BookDetailOverlayProps {
	book: Book;
	variants: Book[];
	isFavorite: boolean;
	progress?: ReadingProgress;
	userLevel: CefrLevel;
	wordCoverage: WordCoverageStats | null;
	loadingChapters: boolean;
	loadingBook: boolean;
	bookLoadError: string | null;
	geminiApiKey: string;
	voiceLang: string;
	savedWords: SavedWord[];
	focusWords: TutorFocusWord[];
	initialOpenDiscussion: boolean;
	onConfirmWord: (word: string) => void;
	onFinishDiscussion: () => void;
	onOpenSettings: () => void;
	onToggleFavorite: () => void;
	onSelectVariant: (variant: Book) => void;
	onRead: () => void;
	onListen: () => void;
	onBack: () => void;
}

export function BookDetailOverlay({
	book,
	variants,
	isFavorite,
	progress,
	userLevel,
	wordCoverage,
	loadingChapters,
	loadingBook,
	bookLoadError,
	geminiApiKey,
	voiceLang,
	savedWords,
	focusWords,
	initialOpenDiscussion,
	onConfirmWord,
	onFinishDiscussion,
	onOpenSettings,
	onToggleFavorite,
	onSelectVariant,
	onRead,
	onListen,
	onBack,
}: BookDetailOverlayProps) {
	return (
		<>
			<ChunkErrorBoundary fallbackLabel="Không tải được chi tiết sách">
				<Suspense fallback={<ViewFallback />}>
					<BookDetailView
						book={book}
						variants={variants}
						isFavorite={isFavorite}
						progress={progress}
						userLevel={userLevel}
						wordCoverage={wordCoverage}
						loadingChapters={loadingChapters}
						startingBook={loadingBook}
						discussion={{
							geminiApiKey,
							voiceLang,
							savedWords,
							focusWords,
							initialOpen: initialOpenDiscussion,
							onConfirmWord,
							onFinish: onFinishDiscussion,
							onOpenSettings,
						}}
						onToggleFavorite={onToggleFavorite}
						onSelectVariant={onSelectVariant}
						onRead={onRead}
						onListen={onListen}
						onBack={onBack}
					/>
				</Suspense>
			</ChunkErrorBoundary>
			<LoadingBookOverlay visible={loadingBook} />
			{bookLoadError && (
				<div className="fixed inset-x-4 top-4 z-30">
					<BookLoadErrorBanner error={bookLoadError} />
				</div>
			)}
		</>
	);
}
