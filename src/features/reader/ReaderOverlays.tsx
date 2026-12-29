import { Undo2 } from "lucide-react";
import { speakWithSettings } from "../../lib/tts";
import type { AppSettings, Book, SavedWord } from "../../types/models";
import { DictationSheet } from "./DictationSheet";
import { ListeningPracticeSheet } from "./ListeningPracticeSheet";
import type { ListeningPracticeConfig } from "./listeningMode";
import { ReaderOutlineSheet } from "./ReaderOutlineSheet";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";
import type { ReaderOutlineEntry } from "./readingNavigation";
import { SentenceExplainSheet } from "./SentenceExplainSheet";
import type { useReaderLookup } from "./useReaderLookup";
import type { useReaderPlayback } from "./useReaderPlayback";
import { WordLookupSheet } from "./WordLookupSheet";

interface ReaderOverlaysProps {
	book: Book;
	settings: AppSettings;
	onUpdateSettings: (patch: Partial<AppSettings>) => void;
	chapterIndex: number;
	activeSentenceIndex: number;
	outlineEntries: ReaderOutlineEntry[];
	onSelectOutlineEntry: (entry: ReaderOutlineEntry) => void;
	showSettings: boolean;
	onCloseSettings: () => void;
	showOutline: boolean;
	onCloseOutline: () => void;
	showPracticeSheet: boolean;
	onClosePracticeSheet: () => void;
	onApplyPractice: (config: ListeningPracticeConfig) => void;
	showDictation: boolean;
	onCloseDictation: () => void;
	onSaveWord: (word: SavedWord) => void;
	lookup: ReturnType<typeof useReaderLookup>;
	playback: ReturnType<typeof useReaderPlayback>;
	onOpenSettings?: () => void;
}

export function ReaderOverlays({
	book,
	settings,
	onUpdateSettings,
	chapterIndex,
	activeSentenceIndex,
	outlineEntries,
	onSelectOutlineEntry,
	showSettings,
	onCloseSettings,
	showOutline,
	onCloseOutline,
	showPracticeSheet,
	onClosePracticeSheet,
	onApplyPractice,
	showDictation,
	onCloseDictation,
	onSaveWord,
	lookup,
	playback,
	onOpenSettings,
}: ReaderOverlaysProps) {
	const { practice, spokenSentences } = playback;
	const speak = (value: string) => {
		void speakWithSettings(value, {
			voiceLang: settings.voiceLang,
			speechRate: settings.speechRate,
			voiceUri: settings.voiceUri,
		});
	};

	return (
		<>
			{showSettings && (
				<ReaderSettingsPanel
					settings={settings}
					onUpdateSettings={onUpdateSettings}
					onClose={onCloseSettings}
				/>
			)}

			{showOutline && (
				<ReaderOutlineSheet
					bookTitle={book.title}
					entries={outlineEntries}
					currentChapterIndex={chapterIndex}
					currentSentenceIndex={activeSentenceIndex}
					onSelect={onSelectOutlineEntry}
					coverage={lookup.wordCoverage}
					onMarkRemainingKnown={lookup.markRemainingKnown}
					onClose={onCloseOutline}
				/>
			)}

			{showPracticeSheet && (
				<ListeningPracticeSheet
					initialConfig={practice?.config ?? playback.practiceConfig}
					hasSession={practice !== null}
					startHint={`Bắt đầu từ câu ${
						(practice
							? practice.spokenPosition
							: playback.resolveSpokenStart(activeSentenceIndex)) + 1
					}/${spokenSentences.length}.`}
					onStart={onApplyPractice}
					onClose={onClosePracticeSheet}
				/>
			)}

			{showDictation && (
				<DictationSheet
					bookId={book.id}
					spokenSentences={spokenSentences}
					sentenceRatios={playback.sentenceRatios}
					startPosition={playback.resolveSpokenStart(activeSentenceIndex)}
					audioUrl={book.audioUrl ?? null}
					settings={{
						voiceLang: settings.voiceLang,
						speechRate: settings.speechRate,
						voiceUri: settings.voiceUri,
					}}
					onSaveWrongWords={(words) => {
						for (const word of words) onSaveWord(word);
					}}
					onClose={onCloseDictation}
				/>
			)}

			{lookup.selectedWord && (
				<WordLookupSheet
					word={lookup.selectedWord.word}
					contextSentence={lookup.selectedWord.contextSentence}
					lookup={lookup.lookupResult}
					dictionary={lookup.dictionaryEntry}
					loading={lookup.lookupLoading}
					error={lookup.lookupError}
					isSaved={lookup.isSelectedWordSaved}
					wordState={lookup.selectedWordState}
					onSetWordState={lookup.setSelectedWordState}
					onSpeakWord={speak}
					onToggleSave={lookup.toggleSaveSelectedWord}
					onExplainSentence={() => {
						const sentence = lookup.selectedWord?.sentence;
						if (sentence) void lookup.explainSentence(sentence);
					}}
					onOpenSettings={onOpenSettings}
					onClose={lookup.closeWordLookup}
				/>
			)}

			{lookup.wordStateUndo && (
				<div
					role="status"
					className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl"
				>
					<span>Đã đánh dấu {lookup.wordStateUndo.count} từ là đã biết.</span>
					<button
						type="button"
						onClick={lookup.undoWordState}
						className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
					>
						<Undo2 className="h-3.5 w-3.5" /> Hoàn tác
					</button>
				</div>
			)}

			{lookup.explainTarget && (
				<SentenceExplainSheet
					sentence={lookup.explainTarget.original}
					explanation={lookup.explainResult}
					loading={lookup.explainLoading}
					error={lookup.explainError}
					savedWords={lookup.savedWordSet}
					onSpeakSentence={speak}
					onToggleSavePhrase={lookup.toggleSavePhrase}
					onOpenSettings={onOpenSettings}
					onClose={lookup.closeExplain}
				/>
			)}
		</>
	);
}
