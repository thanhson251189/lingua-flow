# Feature Modules Reference

<cite>
**Referenced Files in This Document**
- [LibraryView.tsx](file://src/features/library/LibraryView.tsx)
- [BookDetailView.tsx](file://src/features/library/BookDetailView.tsx)
- [CreateStoryModal.tsx](file://src/features/library/CreateStoryModal.tsx)
- [ImportWorkbenchModal.tsx](file://src/features/library/ImportWorkbenchModal.tsx)
- [ReaderView.tsx](file://src/features/reader/ReaderView.tsx)
- [SentenceRow.tsx](file://src/features/reader/SentenceRow.tsx)
- [ReaderProgressSlider.tsx](file://src/features/reader/ReaderProgressSlider.tsx)
- [ReaderOutlineSheet.tsx](file://src/features/reader/ReaderOutlineSheet.tsx)
- [ReaderSettingsPanel.tsx](file://src/features/reader/ReaderSettingsPanel.tsx)
- [DictationSheet.tsx](file://src/features/reader/DictationSheet.tsx)
- [ListeningPracticeSheet.tsx](file://src/features/reader/ListeningPracticeSheet.tsx)
- [PracticeHud.tsx](file://src/features/reader/PracticeHud.tsx)
- [WordLookupSheet.tsx](file://src/features/reader/WordLookupSheet.tsx)
- [SentenceExplainSheet.tsx](file://src/features/reader/SentenceExplainSheet.tsx)
- [useBookAudio.ts](file://src/features/reader/useBookAudio.ts)
- [usePracticeRecorder.ts](file://src/features/reader/usePracticeRecorder.ts)
- [practiceRecorder.ts](file://src/features/reader/practiceRecorder.ts)
- [readingNavigation.ts](file://src/features/reader/readingNavigation.ts)
- [listeningMode.ts](file://src/features/reader/listeningMode.ts)
- [useListeningPractice.ts](file://src/features/reader/useListeningPractice.ts)
- [VocabularyView.tsx](file://src/features/vocabulary/VocabularyView.tsx)
- [AddWordsView.tsx](file://src/features/vocabulary/AddWordsView.tsx)
- [MiningDialog.tsx](file://src/features/vocabulary/MiningDialog.tsx)
- [VocabTrainingSession.tsx](file://src/features/vocabulary/VocabTrainingSession.tsx)
- [spacedRepetition.ts](file://src/lib/spacedRepetition.ts)
- [fsrsOptimizer.ts](file://src/lib/fsrsOptimizer.ts)
- [course.ts](file://src/lib/course.ts)
- [shop.ts](file://src/lib/shop.ts)
- [wordBank.ts](file://src/lib/wordBank.ts)
- [training/TrainingView.tsx](file://src/features/training/TrainingView.tsx)
- [training/CourseView.tsx](file://src/features/training/CourseView.tsx)
- [training/lesson/LessonSession.tsx](file://src/features/training/lesson/LessonSession.tsx)
- [training/lesson/ExerciseCards.tsx](file://src/features/training/lesson/ExerciseCards.tsx)
- [training/lesson/MediaBlock.tsx](file://src/features/training/lesson/MediaBlock.tsx)
- [training/lesson/RichText.tsx](file://src/features/training/lesson/RichText.tsx)
- [training/FlashcardSession.tsx](file://src/features/training/FlashcardSession.tsx)
- [training/QuizSession.tsx](file://src/features/training/QuizSession.tsx)
- [training/ChallengeSession.tsx](file://src/features/training/ChallengeSession.tsx)
- [training/DuellingSession.tsx](file://src/features/training/DuellingSession.tsx)
- [training/GamesHub.tsx](file://src/features/training/GamesHub.tsx)
- [training/MementoGame.tsx](file://src/features/training/MementoGame.tsx)
- [training/PairfectSession.tsx](file://src/features/training/PairfectSession.tsx)
- [training/SpinItSession.tsx](file://src/features/training/SpinItSession.tsx)
- [training/WordCornSession.tsx](file://src/features/training/WordCornSession.tsx)
- [training/WordRaceSession.tsx](file://src/features/training/WordRaceSession.tsx)
- [training/WordSnakeSession.tsx](file://src/features/training/WordSnakeSession.tsx)
- [training/WordcraftSession.tsx](file://src/features/training/WordcraftSession.tsx)
- [training/ShopView.tsx](file://src/features/training/ShopView.tsx)
- [tutor/TutorView.tsx](file://src/features/tutor/TutorView.tsx)
- [tutor/TutorFocusChips.tsx](file://src/features/tutor/TutorFocusChips.tsx)
- [tutor/TutorTopics.tsx](file://src/features/tutor/TutorTopics.tsx)
- [tutor/TutorUsedWords.tsx](file://src/features/tutor/TutorUsedWords.tsx)
- [tutor/WritingCheck.tsx](file://src/features/tutor/WritingCheck.tsx)
- [tutor.ts](file://src/lib/tutor.ts)
- [WritingCheck.tsx](file://src/lib/writingCheck.ts)
- [dictionary/DictionaryView.tsx](file://src/features/dictionary/DictionaryView.tsx)
- [dictionary/DictionaryLearningView.tsx](file://src/features/dictionary/DictionaryLearningView.tsx)
- [dictionary.ts](file://src/lib/dictionary.ts)
- [chats/ChatsView.tsx](file://src/features/chats/ChatsView.tsx)
- [profile/ProfileView.tsx](file://src/features/profile/ProfileView.tsx)
- [profile/AchievementsView.tsx](file://src/features/profile/AchievementsView.tsx)
- [profile/RanksView.tsx](file://src/features/profile/RanksView.tsx)
- [profile/StatisticsView.tsx](file://src/features/profile/StatisticsView.tsx)
- [settings/SettingsView.tsx](file://src/features/settings/SettingsView.tsx)
- [settings/BackupSection.tsx](file://src/features/settings/BackupSection.tsx)
- [settings/FsrsOptimizerSection.tsx](file://src/features/settings/FsrsOptimizerSection.tsx)
- [settings/HarperPackSection.tsx](file://src/features/settings/HarperPackSection.tsx)
- [settings/IdentitySection.tsx](file://src/features/settings/IdentitySection.tsx)
- [placement/PlacementTestModal.tsx](file://src/features/placement/PlacementTestModal.tsx)
- [placement.ts](file://src/lib/placement.ts)
- [placementRecord.ts](file://src/lib/placementRecord.ts)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction

This document is the feature modules reference for the `src/features/*/` directory tree. It describes each feature-sliced domain as a self-contained page: user workflows, screen interactions, props and state, keyboard/touch behaviors, responsive layout rules, accessibility annotations, and integration points with `src/lib/` modules. The application is organized as a feature-based front-end built on React, where each top-level folder under `src/features/` owns its screens, shared components, hooks, and local business logic, while reusable cross-cutting behavior lives under `src/lib/`.

Ten major features are documented here:

| Feature | Directory | Primary Screen(s) |
| --- | --- | --- |
| 7.1 Library | `features/library` | `LibraryView`, `BookDetailView`, `CreateStoryModal`, `ImportWorkbenchModal` |
| 7.2 Reader | `features/reader` | `ReaderView` plus sheets and hooks |
| 7.3 Vocabulary | `features/vocabulary` | `VocabularyView`, `AddWordsView`, `MiningDialog`, `VocabTrainingSession` |
| 7.4 Training | `features/training` | `TrainingView`, lesson, flashcards, quizzes, games, shop |
| 7.5 Tutor | `features/tutor` | `TutorView`, focus chips, topics, used words, writing check |
| 7.6 Dictionary | `features/dictionary` | `DictionaryView`, `DictionaryLearningView` |
| 7.7 Chats | `features/chats` | `ChatsView` |
| 7.8 Profile & Ranks | `features/profile` | `ProfileView`, `AchievementsView`, `RanksView`, `StatisticsView` |
| 7.9 Settings | `features/settings` | `SettingsView` plus four sections |
| 7.10 Placement Test | `features/placement` | `PlacementTestModal` |

## Project Structure

The features layer is deliberately flat at the first level, with subfolders only where a feature has enough internal complexity (for example `features/reader/*` for sheet UI, `features/training/lesson/*` for the lesson engine, `features/settings/*` for sectioned config). Each feature imports shared primitives from `src/components/*` (such as `BottomSheet`, `BookCover`, `TopStats`) and service/logic from `src/lib/*`.

```mermaid
graph TB
    subgraph "Features"
        LIB["Library<br/>Browse / Create / Import"]
        RD["Reader<br/>Reading / Listening / Practice"]
        VOC["Vocabulary<br/>Saves / Mining / SRS logs"]
        TRN["Training<br/>Course / Games / Quiz / Shop"]
        TUT["Tutor<br/>Conversation / Writing Check"]
        DICT["Dictionary<br/>Lookup & Learning"]
        CHAT["Chats<br/>Character dialogues"]
        PROF["Profile<br/>Ranks / Achievements / Stats"]
        SET["Settings<br/>Backup / FSRS / Identity"]
        PLAC["Placement Test<br/>Adaptive A1-B2"]
    end

    subgraph "Shared lib"
        LIBS["bookStats / catalog / dictionary<br/>fsrs / spacedRepetition / tutor<br/>ai / stt / tts / text / wordCoverage<br/>importContent / placement / shop / course"]
    end

    LIB --> LIBS
    RD --> LIBS
    VOC --> LIBS
    TRN --> LIBS
    TUT --> LIBS
    DICT --> LIBS
    CHAT --> LIBS
    PROF --> LIBS
    SET --> LIBS
    PLAC --> LIBS
```

**Diagram sources**
- [LibraryView.tsx:1-40](file://src/features/library/LibraryView.tsx#L1-L40)
- [ReaderView.tsx:1-70](file://src/features/reader/ReaderView.tsx#L1-L70)
- [VocabularyView.tsx:1-35](file://src/features/vocabulary/VocabularyView.tsx#L1-L35)
- [TrainingView.tsx:1-50](file://src/features/training/TrainingView.tsx#L1-L50)

**Section sources**
- [LibraryView.tsx:1-40](file://src/features/library/LibraryView.tsx#L1-L40)
- [ReaderView.tsx:1-70](file://src/features/reader/ReaderView.tsx#L1-L70)

## Core Components

The core components of this reference are the feature root screens that act as navigation entry points and state owners. Each screen owns one or more child components via composition rather than global stores.

Key surface properties:

- **Props contract style**: Every screen receives data through `props`, not context — e.g., `LibraryView` takes `books`, `variantsByDisplayId`, `totalBooks`, `progressMap`, `favorites`, `geminiApiKey`, and callback setters such as `onOpenBook`, `onDeleteBook`, `onToggleFavorite`.
- **Local state ownership**: Modal visibility (`showCreateModal`, `showImportModal`, `showLevels`, `topicsOpen`), query strings (`query`, `levelFilter`, `contentKind`), and session phases live inside the owning component using `useState`.
- **Back-handler integration**: All modals and nested screens register with `useBackHandler` so Android back presses close sheets before popping routes.
- **Callback-driven side effects**: Mutating writes never happen directly; screens call up (e.g., `onSaveWord`, `onChangeWordStates`, `onUpdateSettings`, `onReward`) and the parent persists them.

**Section sources**
- [LibraryView.tsx:25-110](file://src/features/library/LibraryView.tsx#L25-L110)
- [ReaderView.tsx:60-120](file://src/features/reader/ReaderView.tsx#L60-L120)
- [VocabularyView.tsx:25-60](file://src/features/vocabulary/VocabularyView.tsx#L25-L60)

## Architecture Overview

```mermaid
graph TB
    App["App Shell / Router"]
    Lib["src/lib services"]

    App --> Library["LibraryView"]
    Library --> Detail["BookDetailView"]
    Library --> Create["CreateStoryModal"]
    Library --> Import["ImportWorkbenchModal"]

    Library --> Reading["ReaderView"]
    Reading --> SentRow["SentenceRow"]
    Reading --> HUD["PracticeHud"]
    Reading --> Dict["DictationSheet"]
    Reading --> Listen["ListeningPracticeSheet"]
    Reading --> Outline["ReaderOutlineSheet"]
    Reading --> Lookup["WordLookupSheet"]
    Reading --> Explain["SentenceExplainSheet"]

    App --> Training["TrainingView"]
    Training --> Hub["GamesHub"]
    Training --> Cards["FlashcardSession"]
    Training --> Quiz["QuizSession"]
    Training --> Lesson["LessonSession"]

    App --> Vocab["VocabularyView"]
    Vocab --> Add["AddWordsView"]
    Vocab --> Mine["MiningDialog"]
    Vocab --> Train["VocabTrainingSession"]

    App --> Tutor["TutorView"]
    App --> DictScreen["DictionaryView"]
    App --> ChatScreen["ChatsView"]
    App --> ProfScreen["Profile View Family"]
    App --> SetScreen["SettingsView"]
    App --> Place["PlacementTestModal"]

    Library -.-> Lib
    Reading -.-> Lib
    Vocab -.-> Lib
    Training -.-> Lib
    Tutor -.-> Lib
    DictScreen -.-> Lib
    SetScreen -.-> Lib
    Place -.-> Lib
```

**Diagram sources**
- [TrainingView.tsx:1-50](file://src/features/training/TrainingView.tsx#L1-L50)
- [TutorView.tsx:1-40](file://src/features/tutor/TutorView.tsx#L1-L40)
- [DictionaryView.tsx:1-25](file://src/features/dictionary/DictionaryView.tsx#L1-L25)

## Detailed Component Analysis

### 7.1 Library — browse, search, create-story, import-workbench

#### LibraryView

The library screen is the entry point for content discovery. It renders a searchable, paginated grid of book cards grouped into tabs: *All*, *Books*, *Articles*, *Favorites*.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `books` | `Book[]` | Display rows; can contain multiple level variants per display id |
| `variantsByDisplayId` | `Map<string, Book[]>` | Level variants keyed by canonical book id |
| `totalBooks` | `number` | Catalog size used for pagination info |
| `catalogLoading` | `boolean` | Spinner shown while catalog is loading |
| `catalogError` | `string \| null` | Error banner + retry button when load fails |
| `onRetryCatalog` | `() => void` | Re-tries catalog fetch |
| `progressMap` | `Record<string, ReadingProgress>` | Per-book reading progress |
| `userLevel` | `CefrLevel` | Default A1 if onboarding not complete; used for i+1 fit filtering |
| `favorites` | `string[]` | Favorited book ids |
| `geminiApiKey` | `string` | Passed down to story creation |
| `onOpenBook`, `onAddBook`, `onDeleteBook`, `onToggleFavorite`, `onOpenSettings` | callbacks | Navigation and mutation handlers supplied by parent |

**Visible state**

- `levelFilter`: `"ALL" | CefrLevel`
- `contentKind`: `"all" | "books" | "articles" | "favorites"`
- `query`: live search string
- `page`: current pagination page
- `showCreateModal`, `showImportModal`: modal toggles
- `confirmDeleteId`: pending delete confirmation id
- `fitOnly`: show only books that fit the current CEFR band

**Computations**

- `levelCounts` counts titles per level across all variants so B2 filters include every title with a B2 variant, not only the representative.
- `filteredBooks` applies level filter, content kind, favorites set, and substring match on title/author/description; when `fitOnly` is on it additionally computes `i1Distance` against the target level and sorts ascending (closest to i+1 first).
- `continueBooks` uses `listContinueReading` to render the "read again" strip.
- Pagination uses `PAGE_SIZE = 24` and appends rather than replaces pages.

**Lib integrations**

- `useBookStats()` from `lib/bookStats` for coverage bands.
- `isComfortableBook`, `i1Distance`, `coverageForLevel`, `studyBand` for fit decisions.
- `listContinueReading` from `lib/readingStats`.
- `useBackHandler` from `lib/backStack` backs out both modals.

**Accessibility**

- Favorite button uses `aria-label` and `aria-pressed` bound to `isFavorite`.
- Level selection is exposed as `LevelBars` visual indicator plus `LEVEL_LABELS` text.
- `backHandler` registration keeps keyboard focus predictable when sheets close.

**Responsive layout behavior**

- Grid tiles shrink and wrap; the "Read/Listen" row in `BookDetailView` is capped at `max-w-[520px]`.
- On desktop the detail view centers the column; on mobile the cover image is fixed at `116 × 160 px` matching the EWA spec.

**Keyboard/touch**

- Input fields expose `id`/`htmlFor` pairs for label association.
- Tab navigation between tabs and filter chips works normally; the "close" X button is focused by the create-modal effect.

**Performance considerations**

- `filteredBooks` memoizes over all changing inputs; heavy `i1Distance` sort only runs when `fitOnly` is true.
- `Page` append avoids re-rendering earlier items on infinite scroll.

**Section sources**
- [LibraryView.tsx:25-195](file://src/features/library/LibraryView.tsx#L25-L195)

#### BookDetailView

Shows metadata, language-bar visualization, progress bar, level variants selector, description, and Read/Listen entry buttons.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `book` | `Book` | Current variant being displayed |
| `variants` | `Book[]` | Other levels of the same title, each with own chapters and audio |
| `isFavorite` | `boolean` | Bookmark state |
| `progress` | `ReadingProgress?` | Percentage and chapter index already read |
| `userLevel` | `CefrLevel` | Baseline level for coverage stats |
| `wordCoverage` | `WordCoverageStats \| null` | Covered-word breakdown for the currently loaded chapter |
| `loadingChapters` | `boolean` | Whether content is being fetched for reading/view |
| `startingBook` | `boolean` | When true, reader opens immediately after chapters resolve |
| `onToggleFavorite`, `onSelectVariant`, `onRead`, `onListen`, `onBack` | callbacks | Mutation and navigation |

**Visible state**

- `showLevels`: whether the level selector list is open.

**Computation**

- `stats` counts unique lowercase words across all chapters and estimates reading minutes from total words at ~150 wpm.
- `baselineCoverage`, `studyBand`, `baselineRank`, `newWordsEstimate` come from `lib/bookStats`.

**Lib integrations**

- `CEFR_LEVELS`, `LEVEL_COLORS`, `LEVEL_LABELS`, `levelRank` from `lib/bookSets`.
- `useBookStats` for coverage stats.
- `coverageDifficultyLabel` from `lib/wordCoverage`.

**Section sources**
- [BookDetailView.tsx:1-120](file://src/features/library/BookDetailView.tsx#L1-L120)
- [BookDetailView.tsx:120-220](file://src/features/library/BookDetailView.tsx#L120-L220)

#### CreateStoryModal

A three-mode flow inside a `BottomSheet`: *AI Generate story*, *Paste text*, *Review-driven story* (uses due FSRS words).

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `geminiApiKey` | `string` | Required to call AI story generation |
| `onClose` | `() => void` | Dismisses the modal |
| `onCreated` | `(book: Book) => void` | Emits the resulting book to the library |
| `onOpenSettings` | `() => void` | Optional deep-link to key setup |

**Visible state**

- `mode`: `"topic" | "import" | "review"`
- `dueWords`: preloaded via `selectDueWords(loadSavedWords(), 8)`
- `reviewWordKeys`: set of normalized words the user selected
- `topic`, `rawText`, `level`
- `loading`, `error`

**Validation flow**

- Topic mode requires a non-empty topic.
- Import mode requires pasted raw text.
- Review mode requires at least one due word selected.

**Lib integrations**

- `createStoryBook` from `lib/ai` sends `{mode, topic, rawText, focusWords, level, geminiApiKey}`.
- `selectDueWords`, `loadSavedWords` from `lib/spacedRepetition` and `lib/storage`.
- `CEFR_LEVELS` from `lib/bookSets`.

**Mount guard**

- A `mountedRef` prevents calling `onCreated` or setting error after the user closes the modal while the async request is still in flight.

**Section sources**
- [CreateStoryModal.tsx:1-110](file://src/features/library/CreateStoryModal.tsx#L1-L110)

#### ImportWorkbenchModal

A file-only workbench for importing TXT/MD, EPUB (text only), SRT, and VTT without uploading to any server and without calling AI.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `onClose` | `() => void` | Dismiss |
| `onCreated` | `(book: Book) => void` | Emits the constructed custom book |
| `defaultLevel` | `CefrLevel` | Pre-filled suggested level |

**Visible state**

- `doc`: parsed `ImportedDocument`
- `selectedIds`: Set of chosen chapter ids
- `title`, `level`
- `loading`, `error`

**Flow summary**

1. File drop → size check against `IMPORT_MAX_FILE_BYTES`.
2. `parseImportedFile(file.name, bytes)` populates doc, title, and auto-selects all chapter ids.
3. Warnings are surfaced below the file header.
4. User edits title and level, then selects chapters.
5. `buildImportedBook(doc, { title, level, chapterIds })` builds the `Book`.

**Constraints surfaced in UI**

- Max 10 MB, max 4,000 sentences.
- EPUB extracts text only — images and audio are ignored.
- SRT/VTT timestamps are preserved for future listening practice.

**Section sources**
- [ImportWorkbenchModal.tsx:1-130](file://src/features/library/ImportWorkbenchModal.tsx#L1-L130)

```mermaid
flowchart TD
    Start(["User opens Import Workbench"]) --> Drop["Drop or choose file"]
    Drop --> Size{"Under 10 MB?"}
    Size -->|No| ErrSize["Show size error"]
    Size -->|Yes| Parse["parseImportedFile(bytes)"]
    Parse --> ParseOk{"Parsed ok?"}
    ParseOk -->|No| ErrParse["Show parse error"]
    ParseOk -->|Yes| Draft["Set doc + select all chapters"]
    Draft --> Edit["Edit title + level + chapter selection"]
    Edit --> Build["buildImportedBook({ title, level, chapterIds })"]
    Build --> BuildOk{"Built successfully?"}
    BuildOk -->|No| ErrBuild["Show build error"]
    BuildOk -->|Yes| Emit["emit via onCreated(book)"]
    ErrSize --> End(["Closed or retry"])
    ErrParse --> End
    ErrBuild --> End
    Emit --> End
```

**Diagram sources**
- [ImportWorkbenchModal.tsx:40-110](file://src/features/library/ImportWorkbenchModal.tsx#L40-L110)

### 7.2 Reader — sentence display, progress, outline, dictation, listening, shadowing, word lookup, explain

`ReaderView` is the largest screen and acts as a conductor for many helper sheets. It maintains a single continuous scroll position because EWA books are rendered as one seamless reading line even when internally split into chapters.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `book` | `Book` | The opened bilingual book |
| `initialProgress` | `ReadingProgress?` | Resumed position |
| `savedWords` | `SavedWord[]` | Currently saved vocabulary |
| `wordStates` | `WordStatesMap` | Mastery snapshots used for inline coloring |
| `onChangeWordStates` | `(next) => void` | Persist snapshot changes |
| `settings` | `AppSettings` | Theme, font size, speed, translation options |
| `autoPlay` | `boolean` | Auto-start playback from the current sentence |
| `onUpdateSettings` | `(patch) => void` | Persist settings |
| `onSaveProgress` | `(progress) => void` | Persist reading progress |
| `onSaveWord`, `onRemoveWord` | callbacks | Save/remove a word from vocabulary |
| `onUpdateChapter` | `(bookId, chapterIndex, chapter) => void` | Persist updated chapter content |
| `onOpenSettings`, `onBack` | callbacks | Navigate |

**Visible state overview**

- Chapter/sentence cursor, `isPlaying`, `hideTextMode`, `revealedSentences`, `openTranslations`, `selectedWord`, `wordStateUndo`.
- Panels: `showSettings`, `showOutline`, `showPracticeSheet`, `showDictation`, `showFirstHint`.
- Translation state: `translatingChapterIdx`, `translateProgress`, `translateError`.
- TTS feedback: `ttsError`.

**Lib integrations**

- `explainSentenceInContext`, `lookupWordInContext`, `translateChapterSentences` from `lib/ai`.
- `lookupDictionaryWord` and `type DictionaryEntry` from `lib/dictionary`.
- `expandWordForms` from `lib/lemma`; `resolveReadingPosition` from `lib/readingStats`; `createSavedWord` from `lib/text`; `speakWithSettings`, `stopSpeaking` from `lib/tts`.
- `buildCoverageSets`, `computeWordCoverage` from `lib/wordCoverage`; `canonicalWordKey`, `wordKeysForToken` from `lib/wordKeys`.
- `applyWordStateBatch`, `restoreWordStateSnapshots`, `setWordState` from `lib/wordStates`.

**Key helper hooks**

- `useBookAudio(url, rate)` produces a `BookAudioState` with `playing`, `ended`, `loading`, `currentTime`, `duration`, `error`, plus methods `playFromRatio`, `playFromMs`, `seekToMs`, `getCurrentTime`, `resume`, `reload`, `pause`.
- `usePracticeRecorder()` returns a controller with `prepare`, `startTake`, `finishTake`, `cancelTake`, `pauseTake`, `resumeTake`, `playLastTake`, `stopPlayback`, `clearLastTake`, `releaseSession`.
- `useListeningPractice` drives repeat/shadowing phases defined in `listeningMode.ts`.

**Reading position math**

`readingPercentFor(book, chapterIndex, sentenceIndex)` normalizes a position to 0–100 including the current sentence; `resolvePositionAtPercent` converts a slider percentage back into a precise chapter/sentence pair. `countBookSentences` totals every sentence across chapters including headings, which is why the percent counter matches how `ReadingProgress` is persisted.

```mermaid
sequenceDiagram
    participant U as "User"
    participant RV as "ReaderView"
    participant AUDIO as "useBookAudio"
    participant REC as "usePracticeRecorder"
    participant AI as "lib/ai"
    participant DICT as "lib/dictionary"
    participant WORD as "lib/wordStates"

    U->>RV: Tap sentence
    RV->>WORD: compute canonicalWordKey(tokens)
    RV->>DICT: lookupDictionaryWord(normalized)
    DICT-->>RV: DictionaryEntry or undefined
    RV->>RV: setSelectedWord(...)
    U->>RV: Click word lookup button
    RV->>AI: lookupWordInContext(sentence, word)
    AI-->>RV: hint
    RV-->>U: WordLookupSheet
    U->>AUDIO: playFromMs(audioStart)
    AUDIO-->>RV: currentTime update
    RV->>REC: startTake(currentSentencePos)
    REC-->>RV: recordingTake
```

**Diagram sources**
- [ReaderView.tsx:1-120](file://src/features/reader/ReaderView.tsx#L1-L120)
- [useBookAudio.ts:1-60](file://src/features/reader/useBookAudio.ts#L1-L60)
- [usePracticeRecorder.ts:1-50](file://src/features/reader/usePracticeRecorder.ts#L1-L50)

#### useBookAudio

Manages a single `HTMLAudioElement` lazily created on first play, avoiding metadata downloads on idle pages.

Important implementation details:

- `teardownElement` removes all listeners **before** clearing `src` so asynchronous `error` events from the old element cannot corrupt state after the user taps retry.
- `ensureElement` sets `element.preload = "metadata"` and attaches `timeupdate`, `durationchange`, `play`, `pause`, `waiting`, `playing`, `ended`, `error`.
- `scheduleSeekAndPlay` waits for `loadedmetadata` when `readyState < 1`, using a pending listener ref cleared on every seek so seeks do not stack.
- `playSeqRef` increments on pause/reload, allowing late `play()` results from an old sequence to be ignored.

**Section sources**
- [useBookAudio.ts:1-120](file://src/features/reader/useBookAudio.ts#L1-L120)

#### usePracticeRecorder + practiceRecorder

Recording is a two-part module: low-level MIME selection and browser error mapping in `practiceRecorder.ts`, and lifecycle/state management in `usePracticeRecorder.ts`.

`practiceRecorder.ts` exposes:

- `RECORDER_MIME_CANDIDATES`: ordered preference `[audio/webm;codecs=opus, audio/webm, audio/mp4, audio/ogg;codecs=opus]`.
- `chooseRecorderMimeType(isSupported)`: returns the first supported MIME or empty string.
- `describeMicrophoneError(error)`: maps `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError` into friendly Vietnamese messages.
- `formatRecordingDuration(durationMs)`: formats ms into `m:ss`.

`usePracticeRecorder.ts` manages:

- One microphone stream per session reused across gaps to avoid repeating the permission prompt.
- `RecorderPhase` states: `idle | requesting | recording | paused | error`.
- Timing counters (`elapsedMs`) subtracting pause intervals, plus chunk blobs stored only as object URLs.
- Safe release of tracks, media recorder, playback `<audio>`, and object URLs on `releaseSession(clearLast?)`.
- Guard against unmount during async `getUserMedia` promise, stopping tracks immediately if unmounted.

**Section sources**
- [usePracticeRecorder.ts:1-100](file://src/features/reader/usePracticeRecorder.ts#L1-L100)
- [usePracticeRecorder.ts:100-200](file://src/features/reader/usePracticeRecorder.ts#L100-L200)
- [practiceRecorder.ts:1-56](file://src/features/reader/practiceRecorder.ts#L1-L56)

#### Reader supporting components

| Component | Responsibility |
| --- | --- |
| `SentenceRow` | Renders one sentence token-by-token with word highlighting based on `wordStates` and shows word hints |
| `ReaderProgressSlider` | Two-way binding of `readingPercentFor`/`resolvePositionAtPercent` |
| `ReaderOutlineSheet` | Built from `buildReaderOutline`, grouping headings and chapter titles into a jump list |
| `ReaderSettingsPanel` | Theme, fonts, speeds, translation toggle |
| `DictationSheet` | Hides sentence text and accepts typed transcription |
| `ListeningPracticeSheet` | Repeat/shadowing loop driven by `listenMode.ts` config |
| `PracticeHud` | Overlay showing recording status, gap countdown, and take playback |
| `WordLookupSheet` | Displays inline dictionary lookups and AI context hints |
| `SentenceExplainSheet` | Long-form contextual explanation of a sentence |

#### Listener practice configuration

`listeningMode.ts` defines the shape of the listening drill and several tuning constants:

- `ListeningPracticeMode`: `"repeat" | "shadowing"`.
- `ShadowingGapMode`: `"auto" | "manual"`.
- `ListeningPracticeConfig`: `mode`, `repeatCount`, `shadowRounds`, `shadowGapMode`, `recordingEnabled`.
- Constants: `LISTENING_REST_MS = 400`, `SHADOWING_GAP_RATIO = 1.3`, `MIN_SHADOWING_GAP_MS = 2000`, `MAX_SHADOWING_GAP_MS = 20_000`, `LISTENING_COUNT_OPTIONS = [1..5]`, and storage key `LISTENING_PRACTICE_STORAGE_KEY`.
- `DEFAULT_LISTENING_PRACTICE_CONFIG` presets shadowing with `repeatCount: 3`, `shadowRounds: 2`.

**Section sources**
- [listeningMode.ts:1-60](file://src/features/reader/listeningMode.ts#L1-L60)
- [readingNavigation.ts:1-105](file://src/features/reader/readingNavigation.ts#L1-L105)

### 7.3 Vocabulary — saves, filters, SRS logs, mining, Anki export

#### VocabularyView

The vocabulary hub lists saved words with search, filter, training, add-pack, mining, and deletion controls.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `words` | `SavedWord[]` | Full vocabulary list |
| `voiceLang`, `voiceUri`, `speechRate` | strings | Voice synthesis parameters |
| `onToggleMastered` | `(normalized) => void` | Mark/unmark mastery |
| `onDeleteWord` | `(normalized) => void` | Remove from vocabulary |
| `onAddWords` | `(words: SavedWord[]) => void` | Bulk insert from packs |
| `onReviewBatch` | `(results) => void` | Persist SRS batch after a training session |
| `onReward` | `(minutes: number) => void` | Award study time |
| `xpMultiplier` | `number` | Bonus XP for boosted sessions |

**Visible state**

- `query`, `filter` (`all | learning | mastered | difficult`), `detail` (currently inspected word), `mode` (`list | train | add`), `notice`, `confirmDeleteWord`, `showMining`.

**Modes**

- `list`: default filtered view with search across `item.word` and `item.translation`.
- `train`: delegates to `VocabTrainingSession` and converts its correct/total result into minutes via a 3× scaling factor.
- `add`: delegates to `AddWordsView`.

**Lib integrations**

- `countDueWords`, `isMasteredWord` from `lib/spacedRepetition`.
- `isDifficultWord` from `lib/fsrsPlan`.
- `speakWithSettings` from `lib/tts`.
- Back handler restores list mode on route back.

**Section sources**
- [VocabularyView.tsx:1-120](file://src/features/vocabulary/VocabularyView.tsx#L1-L120)

#### AddWordsView, MiningDialog, VocabTrainingSession

- `AddWordsView` presents themed word pack bundles and merges them against existing `normalizedWord` values.
- `MiningDialog` offers bulk add from a curated frequency/family pool.
- `VocabTrainingSession` runs a short review loop using FSRS grades and emits results via `onReviewBatch`, optionally adding packs afterward.

#### Spaced repetition surface

`spacedRepetition.ts` is a thin facade over `lib/fsrs.ts`:

- Re-exports `getWordRetrievability`, `isMasteredWord`, `MASTERED_STABILITY_DAYS`, `previewSrsGrades`, `reviewWordWithFsrs`, `SRS_GRADE_LABELS`, `SRS_GRADES`, `setWordMastered` together with `ReviewMeta`, `SrsGrade`, `SrsGradePreview`, `SrsReviewOutcome`.
- `dueTime(word)` prefers `word.srs?.due`, falling back to the legacy `nextReviewAt` field — this preserves compatibility with older records.
- `isDueForReview(word, now)` treats due words as due even after mastery, fixing the previous behavior that hid mastered cards entirely.
- `countDueWords` no longer truncates at 20; callers cap via `selectDueWords(words, maxItems = 20)`.
- `selectDueWords` sorts by ascending due time so oldest cards surface first.
- `reviewWord(word, remembered, now)` is kept for backward compatibility but routes through `reviewWordWithFsrs` with grade 3 (Good) or 1 (Again).

```mermaid
flowchart TD
    Entry(["selectDueWords(words, maxItems)"]) --> Filter["Filter words where isDueForReview(now)"]
    Filter --> Sort["Sort by dueTime ascending"]
    Sort --> Slice["Slice to maxItems"]
    Slice --> Out(["Return queued words"])
```

**Diagram sources**
- [spacedRepetition.ts:24-62](file://src/lib/spacedRepetition.ts#L24-L62)

**Section sources**
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)

### 7.4 Training — course roadmap, lessons, games hub, flashcards, quizzes, challenges, shop

#### TrainingView

The training shell decides which sub-mode to render and centralizes word-bank loading so every game does not download independently.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `words` | `SavedWord[]` | Source of flashcards and quiz banks |
| `voiceLang`, `voiceUri`, `speechRate` | strings | Speech parameters passed to every exercise type |
| `mode` | `TrainingMode` | Active tab in the hub |
| `onModeChange` | `(mode) => void` | Switch tab/session |
| `onReviewWord` | `(word, grade) => void` | Update SRS schedule from games |
| `onReward` | `(minutes: number) => void` | Study-time reward |
| `inventory` | `ShopInventory` | Boosts consumed per session |
| `onConsumeHint` | `() => void` | Open boost management |
| `onGrant` | `(xp, coins) => void` | Direct credit for fixed-reward modes |

**TrainingMode union**

`hub | flashcard | quiz | race | memento | duel | chats | snake | spin | corn | pairfect | challenge | wordcraft`.

`BANK_MODES` groups the exercises that require a full word bank: `race`, `duel`, `snake`, `spin`, `corn`, `pairfect`, `challenge`, `wordcraft`.

**Centralized loading**

- `loadWordBank()` from `lib/wordBank` is invoked once and cached into local `bank` state so every subsequent game starts instantly.
- The quiz factory builds exactly `QUIZ_LENGTH = 10` questions using `buildQuizQuestion(loaded)`.

**Reward conversions**

| Session type | Minutes formula |
| --- | --- |
| Flashcard finish | `max(1, round(rememberedCount / 5))` |
| Quiz correct/total | `max(1, round(correct / 3))` |
| Word Race score | `max(1, round(score / 5))` |
| Memento moves | `max(1, round(8 / max(1, moves)))` |
| Challenge | direct `onGrant(xp, coins)` |

When a session yields zero meaningful output, the view resets to `hub` and shows an explanatory notice instead of awarding XP.

**Section sources**
- [TrainingView.tsx:1-120](file://src/features/training/TrainingView.tsx#L1-L120)
- [TrainingView.tsx:120-220](file://src/features/training/TrainingView.tsx#L120-L220)

#### Lesson, flashcards, quiz, challenge, duelling, games, shop

| Component | Notes |
| --- | --- |
| `CourseView` | Course roadmap derived from `lib/course` |
| `LessonSession` | Step-by-step lesson with drag/multiple-choice/typing |
| `ExerciseCards` | Animated card flip between prompt and answer |
| `MediaBlock` | Displays embedded images/audio from lesson assets |
| `RichText` | Renders styled content blocks for lesson explanations |
| `FlashcardSession` | Spaced-repeat cards with 4-grade grading |
| `QuizSession` | Multiple choice over the word bank |
| `ChallengeSession` | Daily challenge with fixed XP/coin rewards |
| `DuellingSession` | Timed head-to-head question duel |
| `GamesHub` | Entry grid to every mini-game |
| `MementoGame` | Card-matching memory puzzle |
| `PairfectSession` | Match pairings under time pressure |
| `SpinItSession` | Spin-wheel vocabulary game |
| `WordCornSession` | Rapid typing of given words |
| `WordRaceSession` | Choose the correct answer fastest |
| `WordSnakeSession` | Guided path collecting vocabulary |
| `WordcraftSession` | Word-building craft activity |
| `ShopView` | Inventory, boosts, and spending |

All game sessions receive the same `words`, voice parameters, and `onReviewWord` so their outcomes feed the same SRS pipeline. `GamesHub` resolves a `HubGameId` into the concrete session component.

**Section sources**
- [TrainingView.tsx:1-50](file://src/features/training/TrainingView.tsx#L1-L50)

### 7.5 Tutor — topics, focus chips, used words, writing check

#### TutorView

A conversational tutor driven by topic scenarios. The user picks a scenario, answers step by step, and receives immediate feedback.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `geminiApiKey` | `string` | Used for AI correction and hints |
| `level` | `CefrLevel` | Chooses the scenario set |
| `voiceLang`, `voiceUri`, `speechRate` | strings | Text-to-speech parameters |
| `xpMultiplier` | `number` | Reward multiplier |
| `onFinish` | `() => void` | Return to hub |
| `onOpenSettings` | `() => void` | Optional key configuration |
| `focusWords` | `readonly TutorFocusWord[]` | FSRS due words lightly promoted in prompts and top chip |
| `onConfirmWord` | `(normalizedWord: string) => void` | Acknowledge a goal word was used |

**Visible state**

- `scenarios` memoized from `scenariosForLevel(level)`.
- `scenario`, `stepIndex`, `messages`, `input`, `busy`, `aiFallbackError`, `showHint`, `done`, `scores`, `notice`.
- `confirmedWords` set for tracking goal-word usage.
- `topicsOpen`, `listening`, `micError`, `speechHandleRef`, `mountedRef`.

**Lib integrations**

- `reviewTutorAnswer`, `TutorCorrection`, `TutorUsedWord` from `lib/ai`.
- `isSpeechRecognitionSupported`, `SpeechRecognitionHandle`, `startSpeechRecognition` from `lib/stt`.
- `speakWithSettings`, `stopSpeaking` from `lib/tts`.
- `reviewAnswerOffline`, `scenariosForLevel`, `TutorScenario`, `TutorStep` from `lib/tutor`.
- `TutorFocusWord` from `lib/tutorEvidence`.

**Voice lifecycle**

- Both the speech-recognition handle and synthesized speech are stopped when leaving the tutor screen, preventing stray playback across navigation.
- Back handling releases recognition, clears errors, stops TTS, and resets the whole scenario chain.

**Section sources**
- [TutorView.tsx:1-130](file://src/features/tutor/TutorView.tsx#L1-L130)

#### Supporting components

| Component | Responsibility |
| --- | --- |
| `TutorFocusChips` | Surface FSRS due words as light coaching hints |
| `TutorTopics` | Scenario picker by difficulty |
| `TutorUsedWords` | Show vocabulary the learner used during the conversation |
| `WritingCheck` | Submit written response for grammar/spelling feedback |

**Lib integration note**

`WritingCheck` ties into `lib/writingCheck.ts` for offline checks and `lib/ai.ts` for enhanced correction when the Gemini key is present.

**Section sources**
- [TutorView.tsx:1-40](file://src/features/tutor/TutorView.tsx#L1-L40)

### 7.6 Dictionary — standalone lookup and dictionary learning views

#### DictionaryView

A simple EWA dictionary: search, meaning per part-of-speech, IPA, examples, pronunciation, and save directly to the vocabulary book.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `savedWords` | `SavedWord[]` | Pre-populated set of normalized words |
| `onSaveWord` | `(word: SavedWord) => void` | Insert into the vocabulary book |
| `onRemoveWord` | `(normalized: string) => void` | Remove from vocabulary book |
| `onBack` | `() => void` | Go back |

**Behavior**

- `requestSeqRef` cancels stale results: a faster second search outruns a slow earlier one.
- Network failures surface `Không tải được gói từ điển...`; not-found surfaces the exact search term.
- Saving derives a first non-empty translation and best-part-of-speech, then calls `createSavedWord(...)` from `lib/text`.

**Lib integrations**

- `lookupDictionaryWordDetailed`, `playDictionaryAudio`, `DictionaryEntry` from `lib/dictionary`.
- `createSavedWord`, `normalizeWord` from `lib/text`.

**Section sources**
- [DictionaryView.tsx:1-120](file://src/features/dictionary/DictionaryView.tsx#L1-L120)

#### DictionaryLearningView

Offers structured drills over the dictionary entries rather than free lookup. It shares the same `lib/dictionary` backend and can push new words into the vocab book through the same `SavedWord` model.

**Section sources**
- [DictionaryView.tsx:1-25](file://src/features/dictionary/DictionaryView.tsx#L1-L25)

### 7.7 Chats — placeholder/chat surface

#### ChatsView

Loads character dialogues grouped by difficulty and turns each one into a listen-and-respond interaction.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `voiceLang`, `voiceUri`, `speechRate` | strings | Voice parameters for dialogue prompts |
| `onFinish` | `(correct, total) => void` | Report performance |
| `onExit` | `() => void` | Leave the chat hub |

**Behavior**

- `loadChats()` loads dialogue metadata lazily; a reload key triggers a refresh.
- `groupChatsByLevel` creates collapsible difficulty groups.
- The active dialogue renders `ChatSession` with an explicit `onBack` that pops back into the hub rather than closing the whole feature.
- `shuffleAnswers` wraps `shuffle` from `lib/wordBank` to randomize options.

**Section sources**
- [ChatsView.tsx:1-80](file://src/features/chats/ChatsView.tsx#L1-L80)

### 7.8 Profile & Ranks

The profile family provides the human-facing achievement surface of the product. Four sibling views share `ProfileView` as the tab container.

| View | Focus |
| --- | --- |
| `ProfileView` | Top-level tabs and avatar identity |
| `AchievementsView` | Earned badges and progress toward milestones |
| `RanksView` | CEFR rank ladder with current band and next tier |
| `StatisticsView` | Hours studied, cards reviewed, streak, books read |

All of them read user stats from `lib/userStats.ts` and display them read-only; mutations are performed by higher layers that also record reviews.

**Section sources**
- [ProfileView.tsx](file://src/features/profile/ProfileView.tsx)
- [AchievementsView.tsx](file://src/features/profile/AchievementsView.tsx)
- [RanksView.tsx](file://src/features/profile/RanksView.tsx)
- [StatisticsView.tsx](file://src/features/profile/StatisticsView.tsx)

### 7.9 Settings — backup, restore, FSRS optimizer, Harper pack, identity, Supabase/Gemini config

#### SettingsView

The central config screen composes four section components plus identity, level, reminder, voice, update, and authentication controls.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `settings` | `AppSettings` | Full persisted settings payload |
| `userEmail` | `string \| null` | Current Supabase identity email |
| `onUpdateSettings` | `(patch) => void` | Persist patched settings |
| `level` | `CefrLevel` | Current CEFR level applied to course/tutor/quiz |
| `onLevelChange` | `(level) => void` | Persist level change |
| `identity` | `ProfileIdentity` | Name and avatar selection |
| `onIdentityChange` | `(identity) => void` | Persist identity |
| `reminder` | `ReminderSettings` | Notification schedule |
| `onReminderChange` | `(settings) => void` | Persist reminders |
| `onSignedOut` | `(options?) => void` | Local-data cleanup after logout |

**Visible state**

- `showKey`, `verifyingKey`, `keyStatus` for Gemini API verification.
- `email`, `password`, `authMessage`, `authLoading`, `confirmSignOut`, `clearKeyOnSignOut`.
- `placementOpen`, `placementRecord` from `loadPlacementRecord()`.
- `appVersion`, `update`, `checkingUpdate`, `updateMessage`.
- `voices` populated by `listVoices` (native platforms bypass Web Speech voices).
- Native-platform detection comes from `isNativePlatform()`.

**Constants**

- `READER_AUDIO_SPEEDS` bounds the slider to the reader's accepted range (0.5–1.5, step 0.1), keeping the Settings slider consistent with the Reader speed control.
- `VOICE_PREVIEW_TEXT` plays back a sample phrase.
- `LEVEL_OPTIONS` limits choices to A1/A2/B1/B2.

**Section dependencies**

| Section | Imports |
| --- | --- |
| `BackupSection` | `backup.ts` — export/import of local study data |
| `FsrsOptimizerSection` | `fsrsOptimizer.ts` — weight optimization from review logs |
| `HarperPackSection` | Harper English-check pack management |
| `IdentitySection` | `identity.ts` — name/avatar persistence |

**Supabase and Gemini**

- `verifyGeminiApiKey` from `lib/ai` validates the configured key.
- `isSupabaseConfigured`, `supabase` from `lib/supabase` gate cloud-sync UI.
- `getAvailableUpdate`, `openUpdateDownload`, `getAppVersion` from `lib/appUpdate` power version checks.

**Section sources**
- [SettingsView.tsx:1-120](file://src/features/settings/SettingsView.tsx#L1-L120)

#### FsrsOptimizerSection

Delegates to `lib/fsrsOptimizer.ts`. The optimizer enforces minimum thresholds before running:

- `FSRS_OPTIMIZER_MIN_REVIEWS = 400`
- `FSRS_OPTIMIZER_MIN_WORDS = 40`
- `FSRS_OPTIMIZER_MIN_SPAN_DAYS = 30`
- `FSRS_WEIGHT_COUNT = 21`

`buildFsrsTrainingSet(logs, now)` filters undone reviews and invalid ratings, groups per word, and constructs prefix items so each history length becomes a distinct fsrs-rs item. The code explicitly avoids sending a full history of length 10 as a single item, because doing so leaves stability initialization underspecified. The result is either `{ ok: true, data }` or `{ ok: false, reason, ... }`.

**Section sources**
- [fsrsOptimizer.ts:1-60](file://src/lib/fsrsOptimizer.ts#L1-L60)

### 7.10 Placement Test — adaptive A1 to B2 modal and results

#### PlacementTestModal

A fully offline short placement test: 15 questions, moving up one level for 2 correct answers and down for 2 wrong ones.

**Props**

| Prop | Type | Purpose |
| --- | --- | --- |
| `onClose` | `() => void` | Dismiss the modal |
| `onApply` | `(level: PlacementLevel) => void` | Apply the recommended level |

**Phase model**

`phase`: `"intro" | "quiz" | "result"`.

- `start()` initializes `answerLockRef`, calls `createPlacementSession()`, clears previous result, and picks the first question with `pickNextPlacementQuestion(session)`.
- `answer(selected)` locks further input with `answerLockRef` so rapid double-clicks cannot record two answers, advances the session via `answerPlacementQuestion`, evaluates when done, persists through `savePlacementRecord(nextResult)`, and schedules unlock via `window.setTimeout(..., 0)`.
- `PLACEMENT_SKILLS` and `PLACEMENT_MAX_QUESTIONS` define scope; `LEVEL_HINTS` supplies descriptions for each CEFR tier.

**Lib integrations**

- All state transitions come from `lib/placement.ts`: `answerPlacementQuestion`, `createPlacementSession`, `evaluatePlacement`, `PLACEMENT_MAX_QUESTIONS`, `PLACEMENT_SKILLS`, `pickNextPlacementQuestion`, plus types `PlacementLevel`, `PlacementQuestion`, `PlacementResult`, `PlacementSession`, `PlacementSkill`.
- Results persist via `savePlacementRecord` from `lib/placementRecord.ts`.

**Section sources**
- [PlacementTestModal.tsx:1-100](file://src/features/placement/PlacementTestModal.tsx#L1-L100)

```mermaid
stateDiagram-v2
    [*] --> Intro : "open"
    Intro --> Quiz : "start()"
    Quiz --> Quiz : "answer(selected)"
    Quiz --> Result : "session.done"
    Result --> Intro : "retake"
    Result --> [*] : "onClose"
```

**Diagram sources**
- [PlacementTestModal.tsx:35-90](file://src/features/placement/PlacementTestModal.tsx#L35-L90)

## Dependency Analysis

The features depend on a well-scoped `lib` graph. There are no circular imports between features; inter-feature communication happens exclusively through callbacks and composed children.

```mermaid
graph LR
    Library["Library"] --> BookStats["lib/bookStats"]
    Library --> ReadingStats["lib/readingStats"]
    Library --> AI["lib/ai"]
    Library --> Storage["lib/storage"]
    Library --> Import["lib/importContent"]

    Reader["Reader"] --> AI
    Reader --> Dictionary["lib/dictionary"]
    Reader --> TTS["lib/tts"]
    Reader --> STT["lib/stt"]
    Reader --> WordCoverage["lib/wordCoverage"]
    Reader --> WordStates["lib/wordStates"]

    Vocabulary["Vocabulary"] --> SpacedRep["lib/spacedRepetition"]
    Vocabulary --> TTS

    Training["Training"] --> WordBank["lib/wordBank"]
    Training --> Shop["lib/shop"]
    Training --> Challenge["lib/challenge"]
    Training --> Extras["lib/extras"]

    Tutor["Tutor"] --> AI
    Tutor --> STT
    Tutor --> TutorLib["lib/tutor"]

    Dictionary["Dictionary"] --> DictionaryLib["lib/dictionary"]

    Settings["Settings"] --> Backup["lib/backup"]
    Settings --> Optimizer["lib/fsrsOptimizer"]
    Settings --> Identity["lib/identity"]
    Settings --> AppUpdate["lib/appUpdate"]

    Placement["Placement"] --> PlacementLib["lib/placement"]
    Placement --> PlacementRecord["lib/placementRecord"]
```

**Diagram sources**
- [LibraryView.tsx:1-20](file://src/features/library/LibraryView.tsx#L1-L20)
- [ReaderView.tsx:1-70](file://src/features/reader/ReaderView.tsx#L1-L70)
- [VocabularyView.tsx:1-35](file://src/features/vocabulary/VocabularyView.tsx#L1-L35)
- [TrainingView.tsx:1-50](file://src/features/training/TrainingView.tsx#L1-L50)
- [TutorView.tsx:1-40](file://src/features/tutor/TutorView.tsx#L1-L40)
- [SettingsView.tsx:1-50](file://src/features/settings/SettingsView.tsx#L1-L50)
- [PlacementTestModal.tsx:1-20](file://src/features/placement/PlacementTestModal.tsx#L1-L20)

## Performance Considerations

Several deliberate patterns keep the heavy interactive flows responsive.

- **Lazy audio element creation** in `useBookAudio` prevents loading tens of megabytes of metadata when the page is idle; the `<audio>` tag exists only after first play and is torn down on URL change.
- **`PAGE_RENDER_WINDOW`** controls how many pages around the viewport are rendered, leaving distant pages empty to conserve DOM size.
- **Memoization** is used aggressively: `filteredBooks`, `levelCounts`, `continueBooks`, `variantsByLevel`, `baselines` from `BookDetailView`, and `scenariosForLevel` from the tutor all derive expensive values only when their inputs change.
- **Pagination with append** avoids re-layout of previously rendered book rows.
- **Cancellation guards**: `requestSeqRef` in `DictionaryView.search` and `mountedRef` in `CreateStoryModal.handleSubmit` ensure stale responses never overwrite newer state.
- **Avoid redundant requests**: `TrainingView` caches the word bank so every game reuse does not trigger another network call.
- **Optimized SRS selection**: `selectDueWords` sorts and slices once instead of filtering twice per caller; `countDueWords` removed the hard 20-item cap.
- **Offline-first**: `PlacementTestModal` runs entirely in-process; `ImportWorkbenchModal` parses files locally; `lib/fsrsOptimizer.ts` rejects insufficient history instead of blocking the UI indefinitely.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

Common failure modes and where to look.

| Symptom | Likely source | Action |
| --- | --- | --- |
| Audio never starts on first play | `useBookAudio.ensureElement` failed to attach listeners | Retry via `reload()`; verify the CDN URL exists for the book |
| Stale audio metadata seen after switch | `teardownElement` missing `removeAttribute("src")` path | Clear cache; the teardown already removes listeners before releasing `src` |
| Microphone denied but practice still usable | `describeMicrophoneError` mapping | No action required — the phase falls back to `"error"` without halting |
| Duplicate placement answers on fast tapping | `answerLockRef` guarding `answer()` | Already locked; if reproduced, inspect `answerLockRef.current` reset timing |
| Too few flashcards showing | `countDueWords` now includes mastered-when-due | Verify `word.srs?.due` exists; legacy records fall back to `nextReviewAt` |
| Import file rejected silently | `IMPORT_MAX_FILE_BYTES` or unsupported format | Use under 10 MB and a supported extension |
| Whispered-shadow gap too short/long | `SHADOWING_GAP_RATIO`, `MIN_SHADOWING_GAP_MS`, `MAX_SHADOWING_GAP_MS` | Adjust config in `listeningMode.ts` defaults |
| SRS optimizer refuses to run | `FSRS_OPTIMIZER_MIN_REVIEWS` / `MIN_WORDS` / `MIN_SPAN_DAYS` thresholds not met | Gather more review history before optimizing |
| Settings audio speed jumps vs Reader speed | Slider must track `READER_AUDIO_SPEEDS` steps | Ensure `SPEED_STEP` equals `READER_AUDIO_SPEEDS[1] - READERR_AUDIO_SPEEDS[0]` |
| Chat not loading after route back | `cancelled` flag pattern in `loadChats` | Confirm `reloadKey` increment forces a fresh fetch |

**Section sources**
- [useBookAudio.ts:60-120](file://src/features/reader/useBookAudio.ts#L60-L120)
- [practiceRecorder.ts:1-56](file://src/features/reader/practiceRecorder.ts#L1-L56)
- [PlacementTestModal.tsx:35-90](file://src/features/placement/PlacementTestModal.tsx#L35-L90)
- [fsrsOptimizer.ts:1-60](file://src/lib/fsrsOptimizer.ts#L1-L60)

## Conclusion

The feature layer of this repository follows a clear feature-slice convention: each directory under `src/features/*` owns its screens, small helper components, hooks, and the state glue that connects those screens to `src/lib/*` services. Screens themselves stay thin — they declare props, hold presentation-focused state, register back handlers, and delegate mutations through callbacks to parents or libraries.

Ten feature domains are covered here, ranging from the content-oriented Library and Reader to the gamified Training suite, the conversational Tutor, the lookup-driven Dictionary, the data-heavy Vocabulary hub, the configurable Settings panel, the chat placeholder, the Profile/Ranks display family, and the adaptive Placement Test. Across all of them, the recurring design qualities are lazy resource loading, cancel-on-stale-request guards, explicit prop contracts, and separation between UI state and library-side persistence.