# Vocabulary List & Filters

<cite>
**Referenced Files in This Document **
- [VocabularyView.tsx](file://src/features/vocabulary/VocabularyView.tsx)
- [AddWordsView.tsx](file://src/features/vocabulary/AddWordsView.tsx)
- [MiningDialog.tsx](file://src/features/vocabulary/MiningDialog.tsx)
- [WordDetailSheet.tsx](file://src/components/WordDetailSheet.tsx)
- [wordStates.ts](file://src/lib/wordStates.ts)
- [spacedRepetition.ts](file://src/lib/spacedRepetition.ts)
- [fsrs.ts](file://src/lib/fsrs.ts)
- [backStack.ts](file://src/lib/backStack.ts)
- [tts.ts](file://src/lib/tts.ts)
- [models.ts](file://src/types/models.ts)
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

The Vocabulary module is a word-atlas feature for learners who collect vocabulary while reading bilingual books. The `VocabularyView` component is the central "sổ từ vựng" (vocabulary book) screen: it shows a filtered/searchable list of saved words, lets learners review due items through spaced repetition training, and supports batch importing topic-based packs and exporting to Anki.

This document explains the state machine over the three presentation modes (`list` | `train` | `add`), the query search box, the filter toggle between `all`, `learning`, `mastered`, and `difficult`, and how each item's classification is derived from the SRS layer (`isMasteredWord` from `fsrs.ts`, re-exported by `spacedRepetition.ts`). It also covers the due-review banner (`countDueWords`), the "Ôn ngay" shortcut, toast notice feedback after adding or finishing sessions, TTS playback via `speakWithSettings`, the pop-over `WordDetailSheet`, back-stack integration with `useBackHandler`, responsive layout, accessibility attributes, and common issues plus optimization guidance.

## Project Structure

The vocabulary feature lives under `src/features/vocabulary/` and depends on shared library modules under `src/lib/` and UI primitives under `src/components/`.

```mermaid
graph TB
    subgraph "Feature Layer"
        VV["VocabularyView.tsx"]
        AVV["AddWordsView.tsx"]
        MINING["MiningDialog.tsx"]
        TRAIN["VocabTrainingSession.tsx"]
    end
    subgraph "Shared Components"
        WDS["WordDetailSheet.tsx"]
        BOTTOM["BottomSheet.tsx"]
    end
    subgraph "SRS / Data"
        SR["spacedRepetition.ts"]
        FS["fsrs.ts"]
        WS["wordStates.ts"]
        TEXT["text.ts"]
        EXTRA["extras.ts"]
    end
    subgraph "Support"
        BS["backStack.ts"]
        TTS["tts.ts"]
        MODELS["types/models.ts"]
    end
    VV --> SR
    VV --> WDS
    VV --> BS
    VV --> TTS
    VV --> FS
    VV --> MODELS
    VV --> TRAIN
    VV --> AVV
    VV --> MINING
    SR --> FS
    MINING --> BOTTOM
    WDS --> BOTTOM
    AVV --> TEXT
    AVV --> EXTRA
```

**Diagram sources **
- [VocabularyView.tsx:1-20](file://src/features/vocabulary/VocabularyView.tsx#L1-L20)
- [spacedRepetition.ts:1-15](file://src/lib/spacedRepetition.ts#L1-L15)
- [fsrs.ts:1-20](file://src/lib/fsrs.ts#L1-L20)
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [tts.ts:257-267](file://src/lib/tts.ts#L257-L267)

**Section sources**
- [VocabularyView.tsx:1-20](file://src/features/vocabulary/VocabularyView.tsx#L1-L20)
- [AddWordsView.tsx:1-15](file://src/features/vocabulary/AddWordsView.tsx#L1-L15)
- [MiningDialog.tsx:1-20](file://src/features/vocabulary/MiningDialog.tsx#L1-L20)
- [WordDetailSheet.tsx:1-15](file://src/components/WordDetailSheet.tsx#L1-L15)

## Core Components

`VocabularyView` is a stateful component that renders one of three views based on a local `mode` state, plus several pieces of transient UI state (query, filter, detail sheet, notice, confirm-delete, mining dialog).

### Props Contract

The component exposes a narrow prop surface so parent screens can manage persistence, voice settings, and rewards.

| Prop | Type | Purpose |
| --- | --- | --- |
| `words` | `SavedWord[]` | Input dataset — the full vocabulary book to render and filter. |
| `voiceLang` | `string` | Language code passed to TTS so pronunciation plays correctly. |
| `voiceUri` | `string` | Voice URI selected by the user, forwarded to `speakWithSettings`. |
| `speechRate` | `number` | TTS speech rate, forwarded to `speakWithSettings`. |
| `onToggleMastered` | `(normalizedWord: string) => void` | Callback when the learner toggles "belongs" on a word. |
| `onDeleteWord` | `(normalizedWord: string) => void` | Callback to delete a specific saved word. |
| `onAddWords` | `(words: SavedWord[]) => void` | Batch-add words returned from `AddWordsView`. |
| `onReviewBatch`? | `(results: Array<{ word, grade, mode }>) => void` | Optional batch SRS write after training; type uses `SrsGrade` / `ReviewMode`. |
| `onReward` | `(minutes: number) => void` | Adds study minutes / XP for a finished session. |
| `xpMultiplier`? | `number` | XP multiplier; defaults to `1`. |

All props are documented inside the `VocabularyViewProps` interface, and `xpMultiplier` receives a default value at the destructuring site.

### Internal State Machine

The view switches rendering branches using a single `mode` variable of type `"list" | "train" | "add"`:

- `"list"` — the main vocabulary screen described below.
- `"train"` — renders `VocabTrainingSession` with the same words and callbacks.
- `"add"` — delegates to `AddWordsView`; after import, sets the notice and returns to `list`.

Transient state includes:

- `query: string` — text typed into the search box.
- `filter: WordFilter` — one of `all`, `learning`, `mastered`, `difficult`.
- `detail: SavedWord \| null` — currently inspected word; non-null opens `WordDetailSheet`.
- `notice: string \| null` — toast-style success message.
- `confirmDeleteWord: string \| null` — word pending deletion confirmation.
- `showMining: boolean` — controls the `MiningDialog` bottom sheet.

### Class Diagram

```mermaid
classDiagram
    class VocabularyView {
        +words SavedWord[]
        +voiceLang string
        +voiceUri string
        +speechRate number
        +onToggleMastered(normalizedWord)
        +onDeleteWord(normalizedWord)
        +onAddWords(words)
        +onReviewBatch(results)
        +onReward(minutes)
        +xpMultiplier number
        -query string
        -filter WordFilter
        -detail SavedWord|null
        -mode "list"|"train"|"add"
        -notice string|null
        -confirmDeleteWord string|null
        -showMining boolean
        -filtered SavedWord[]
        -dueCount number
    }
    class AddWordsView {
        +savedWords SavedWord[]
        +onAddWords(words)
        +onBack()
        -levels MementoLevel[]
        -difficulty number|null
    }
    class WordDetailSheet {
        +word SavedWord
        +onSpeak(text)
        +onToggleMastered()
        +onDelete()
        +onClose()
        -mastered boolean
    }
    class MiningDialog {
        +words SavedWord[]
        +onClose()
        +onExported(count)
        -mined MinedMap
        -drafts Record<string,DraftFields>
        -selected Set<string>
    }
    VocabularyView --> WordDetailSheet : "renders"
    VocabularyView --> AddWordsView : "delegates"
    VocabularyView --> MiningDialog : "renders"
```

**Diagram sources **
- [VocabularyView.tsx:24-42](file://src/features/vocabulary/VocabularyView.tsx#L24-L42)
- [WordDetailSheet.tsx:11-19](file://src/components/WordDetailSheet.tsx#L11-L19)
- [AddWordsView.tsx:10-15](file://src/features/vocabulary/AddWordsView.tsx#L10-L15)
- [MiningDialog.tsx:22-28](file://src/features/vocabulary/MiningDialog.tsx#L22-L28)

**Section sources**
- [VocabularyView.tsx:24-42](file://src/features/vocabulary/VocabularyView.tsx#L24-L42)
- [VocabularyView.tsx:44-70](file://src/features/vocabulary/VocabularyView.tsx#L44-L70)

## Architecture Overview

The vocabulary list follows a pure-render-per-update pattern: every keystroke or filter change recomputes `filtered` and `dueCount` from the incoming `words` prop. Classification is delegated to the SRS helpers rather than being reimplemented locally.

```mermaid
flowchart TD
    Start(["VocabularyView mounted"]) --> InitState["Init query, filter, detail, mode=list"]
    InitState --> RenderBranch{"Which mode?"}
    RenderBranch -->|"train"| TrainBranch["Render VocabTrainingSession<br/>onFinish -> onReward + notice"]
    RenderBranch -->|"add"| AddBranch["Render AddWordsView<br/>onAdd -> onAddWords + notice"]
    RenderBranch -->|"list"| Compute["Compute filtered and dueCount"]
    Compute --> FilterQuery{"query trimmed?"}
    FilterQuery -->|"no"| IncludeAll["Include all words that pass filter"]
    FilterQuery -->|"yes"| StringMatch["Match word or translation against needle"]
    StringMatch --> IncludeAll
    IncludeAll --> Banner{"dueCount > 0?"}
    Banner -->|"yes"| DueBanner["Show 'Cần ôn hôm nay: N từ đến hạn' + Ôn ngay"]
    Banner -->|"no"| NoBanner["Skip banner"]
    DueBanner --> Row["Horizontal button row<br/>Luyện từ / Thêm bộ từ / Xuất Anki"]
    NoBanner --> Row
    Row --> Items["Filtered SavedWord rows"]
    ItemTap["Row tap"] --> DetailOpen["Set detail = word -> WordDetailSheet"]
    Note(["Notice toast dismisses automatically<br/>on next state update"])
```

[No sources needed since this diagram shows conceptual workflow, not actual code structure]

## Detailed Component Analysis

### List Mode: Query, Filter, Classification, and Banner

In list mode the component computes the visible rows and the due count synchronously before rendering.

#### Filter Logic

Each item passes through four conditions in sequence:

1. If `filter === "learning"` and the word **is** mastered → excluded.
2. If `filter === "mastered"` and the word is **not** mastered → excluded.
3. If `filter === "difficult"` and the word is **not** difficult → excluded.
4. If `query.trim()` is empty → include unconditionally; otherwise match `item.word` or `item.translation` case-insensitively against `needle = query.trim().toLowerCase()`.

The classification functions used above come from the SRS layer:

- `isMasteredWord(item)` — imported from `spacedRepetition.ts`, which re-exports it from `fsrs.ts`. Mastery is defined as stability ≥ 21 days (`MASTERED_STABILITY_DAYS`).
- `isDifficultWord(item)` — imported from `fsrsPlan.ts` and used here for the "difficult" filter. Difficulty comes from the SRS card's `difficulty` field.

Note that the "learning" and "mastered" filters use mastery status, while "difficult" uses FSRS difficulty. A word can be both "learning" and "difficult", so those two categories are not mutually exclusive.

#### Due Count and Banner

`countDueWords(words)` counts words whose SRS due time is `<= now`. The function prefers the modern `word.srs?.due` field, falling back to legacy `nextReviewAt` when no FSRS data exists yet. Crucially, a word marked "already belongs" (stability ≥ 21 days) still re-enters the due queue once its interval elapses — this fixes an older bug where mastered words stopped appearing.

When `countDueBytes > 0`, a banner renders showing:

- A clock icon and bold headline "Cần ôn hôm nay: {dueCount} từ đến hạn".
- A small explanatory paragraph about scheduled SRS reviews.
- A compact "Ôn ngay" button that calls `setMode("train")`.

#### JSX Composition Example

A filtered list is composed by first declaring a `type WordFilter = "all" | "learning" | "mastered" | "difficult"`, storing it in state alongside `query`, then computing `const filtered = words.filter(...)` exactly as shown above, and finally mapping `filtered` to rows.

#### Rendering the Due Banner

After computing `const dueCount = countDueWords(words)`, wrap a `<div>` around the banner content gated on `{dueCount > 0 && ...}`. Inside the container, place an info column and a right-aligned action button.

#### Notice Toast

Any non-null `notice` value renders a green-tinted paragraph block above the header content, displaying the message directly as text. It clears itself when React re-renders with a fresh `null` (e.g., on any subsequent state update).

```mermaid
sequenceDiagram
    participant User as "User"
    participant VV as "VocabularyView"
    participant FP as "FSRS Plan"
    participant SR as "Spaced Repetition"
    User->>VV: Type into query box
    VV->>VV: setState({ query })
    VV->>SR: isMasteredWord(word)
    SR-->>VV: true/false
    VV->>FP: isDifficultWord(word)
    FP-->>VV: true/false
    VV->>SR: countDueWords(words)
    SR-->>VV: dueCount
    VV-->>User: Rendered filtered list + banner
```

**Diagram sources **
- [VocabularyView.tsx:135-160](file://src/features/vocabulary/VocabularyView.tsx#L135-L160)
- [spacedRepetition.ts:25-40](file://src/lib/spacedRepetition.ts#L25-L40)
- [fsrs.ts:10-12](file://src/lib/fsrs.ts#L10-L12)

**Section sources**
- [VocabularyView.tsx:135-160](file://src/features/vocabulary/VocabularyView.tsx#L135-L160)
- [VocabularyView.tsx:161-225](file://src/features/vocabulary/VocabularyView.tsx#L161-L225)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrs.ts:1-20](file://src/lib/fsrs.ts#L1-L20)

### Training Mode Shortcut and Session Feedback

When `mode === "train"`, the component renders a top-level container capped at `max-w-2xl` with a "← Sổ từ" link that sets `mode` back to `list`. Inside, it mounts `VocabTrainingSession`, forwarding `words`, voice settings, `onReviewBatch`, `onFinish`, `onExit`, and an `onAddPack` that switches to add mode.

The `onFinish(correct, total)` handler contains the post-session logic:

- If `correct <= 0`, set a notice encouraging another attempt and switch back to `list`.
- Otherwise compute minutes as `Math.max(1, Math.round((correct / Math.max(1, total)) * 3))`, call `onReward(minutes)`, derive `xp = minutes * 10 * xpMultiplier`, and set a notice showing the corrected answer count plus XP earned (with an XP ×2 suffix when the multiplier exceeds 1).

```mermaid
stateDiagram-v2
    [*] --> list
    list --> train : "Luyện từ / Ôn ngay"
    train --> list : "onFinish (always)"
    train --> add : "onAddPack"
    add --> list : "onAddWords + notice"
    note right of train : "onFinish calls onReward and sets notice"
    note right of add : "notice says N words added"
```

**Diagram sources **
- [VocabularyView.tsx:70-135](file://src/features/vocabulary/VocabularyView.tsx#L70-L135)

**Section sources**
- [VocabularyView.tsx:70-135](file://src/features/vocabulary/VocabularyView.tsx#L70-L135)

### Back-Stack Integration

Three `useBackHandler` registrations form an LIFO chain so hardware back buttons close the most recently opened overlay first:

1. `useBackHandler(detail !== null, () => setDetail(null))` — closes the `WordDetailSheet` pop-over.
2. `useBackHandler(mode !== "list", () => setMode("list"))` — exits training or add mode.
3. `useBackHandler(showMining, () => setShowMining(false))` — closes the Anki export dialog.

The hook registers a native Android back handler only while its predicate is true, stores the callback in a ref to avoid stale closures, and unregisters on cleanup. Handlers run from newest-to-oldest, and returning `true` short-circuits further handlers.

```mermaid
flowchart TD
    BackPress(["Android Hardware Back"]) --> H3{"Mining open?"}
    H3 -->|"yes"| CloseMining["setShowMining(false) -> return true"]
    H3 -->|"no"| H2{"Detail open?"}
    H2 -->|"yes"| CloseDetail["setDetail(null) -> return true"]
    H2 -->|"no"| H1{"Mode != list?"}
    H1 -->|"yes"| ResetMode["setMode(list) -> return true"]
    H1 -->|"no"| AppExit["Default app exit behaviour"]
```

**Diagram sources **
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [VocabularyView.tsx:61-65](file://src/features/vocabulary/VocabularyView.tsx#L61-L65)

**Section sources**
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [VocabularyView.tsx:61-65](file://src/features/vocabulary/VocabularyView.tsx#L61-L65)

### TTS Playback via speakWithSettings

Pronunciation is triggered in two places:

- Each row's volume button calls `void speakWithSettings(item.word, { voiceLang, speechRate })`.
- The `WordDetailSheet`'s "Phát âm" button calls `onSpeak(word.word)`, which the parent resolves to `speakWithSettings(text, { voiceLang, speechRate, voiceUri })`.

`speakWithSettings` is a thin wrapper that normalizes caller arguments into a single `speakText` call carrying `lang`, `rate`, and `voiceUri`, so features never need to duplicate voice configuration.

```mermaid
sequenceDiagram
    participant Row as "Word row"
    participant Sheet as "WordDetailSheet"
    participant VV as "VocabularyView"
    participant TTS as "speakWithSettings"
    Row->>TTS: speakWithSettings(word, { voiceLang, speechRate })
    Note over TTS: Uses stored voice lang/rate
    Sheet->>VV: onSpeak(word.word)
    VV->>TTS: speakWithSettings(text, { voiceLang, speechRate, voiceUri })
    TTS-->>Row: Promise<void>
```

**Diagram sources **
- [tts.ts:257-267](file://src/lib/tts.ts#L257-L267)
- [VocabularyView.tsx:355-365](file://src/features/vocabulary/VocabularyView.tsx#L355-L365)

**Section sources**
- [tts.ts:257-267](file://src/lib/tts.ts#L257-L267)
- [VocabularyView.tsx:290-300](file://src/features/vocabulary/VocabularyView.tsx#L290-L300)

### WordDetailSheet Pop-Over

`WordDetailSheet` is a bottom-sheet that presents a single word's details: IPA, part of speech, "Đã thuộc" badge, translation, frequency band and rank, optional context sentence, word-family chips, SRS interval/difficulty/due-date, and mastery toggle plus delete.

It derives `mastered` via `isMasteredWord(word)` from `fsrs.ts`, and reads the scheduling interval either from `word.srs?.scheduledDays` or the legacy `intervalDays`. The due date formats with `toLocaleDateString("vi-VN")` and falls back to "—" for invalid dates. Frequency and word-family data are pulled through `useWordFrequency`, `getWordFrequency`, and `buildWordFamily`.

**Section sources**
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [fsrs.ts:10-12](file://src/lib/fsrs.ts#L10-L12)

### AddWordsView and Duplicate Prevention

`AddWordsView` loads EWA/Memento levels, lets users pick a difficulty bucket ("Tất cả", "Dễ", "Vừa", "Khó"), and adds only words missing from the current book.

Duplicate prevention uses a memoized `new Set(savedWords.map(w => w.normalizedWord))`. The `missingOf(level)` helper iterates `level.cards`, normalizes each word via `normalizeWord`, skips if normalized/falsy or already seen, and deduplicates per-batch using a second `seen` set. Results are mapped into `SavedWord` entries via `createSavedWord` with a computed `nowIso`, then passed to `onAddWords` only when the array is non-empty. After adding, the parent sets a notice ("Đã thêm N từ vào sổ từ.") and switches back to list mode.

```mermaid
flowchart TD
    Load(["Load Memento levels"]) --> Dedup["Build savedSet from normalizedWord"]
    Dedup --> PickDifficulty["User picks difficulty"]
    PickDifficulty --> Missing["missingOf(level): normalize + seen-set skip"]
    Missing --> HasMissing{"Any missing cards?"}
    HasMissing -->|"no"| ShowDone["Button shows 'Đã có'"]
    HasMissing -->|"yes"| BuildWords["createSavedWord(nowIso)"]
    BuildWords --> OnAdd["onAddWords(words)"]
    OnAdd --> Notice["setNotice('Đã thêm N từ') + setMode(list)"]
```

**Diagram sources **
- [AddWordsView.tsx:1-173](file://src/features/vocabulary/AddWordsView.tsx#L1-L173)

**Section sources**
- [AddWordsView.tsx:1-173](file://src/features/vocabulary/AddWordsView.tsx#L1-L173)

### MiningDialog: Export and Already-Mined Tracking

`MiningDialog` allows reviewing/editing draft fields (`meaning`, `sentence`, `tags`) before building an Anki `.tsv`, downloading or copying it. Importantly, it persists a `MinedMap` in `localStorage` (via `loadMinedMap` / `markWordsMined` / `saveMinedMap`) so words exported previously stay deselected — a key guard against duplicate exports across sessions. Selection starts populated with all words that are not yet mined, and selection can be applied to the currently filtered subset via "select visible" / "clear selection".

**Section sources**
- [MiningDialog.tsx:1-200](file://src/features/vocabulary/MiningDialog.tsx#L1-L200)

## Dependency Analysis

The vocabulary layer sits above the SRS layer and pulls in only the helpers it needs, keeping coupling tight.

```mermaid
graph LR
    VV["VocabularyView.tsx"] --> SR["spacedRepetition.ts"]
    VV --> FSPLAN["fsrsPlan.ts (isDifficultWord)"]
    VV --> BS["backStack.ts"]
    VV --> TTS["tts.ts"]
    VV --> MODELS["types/models.ts"]
    VV --> WDS["WordDetailSheet.tsx"]
    VV --> ADD["AddWordsView.tsx"]
    VV --> MINING["MiningDialog.tsx"]
    SR --> FS["fsrs.ts"]
    SR --> MODELS
    FS --> MODELS
    WDS --> FS
    MINING --> EXPORT["ankiExport.ts"]
    MINING --> MININGLIB["mining.ts"]
    ADD --> TEXT["text.ts"]
    ADD --> EXTRA["extras.ts"]
```

**Diagram sources **
- [VocabularyView.tsx:1-20](file://src/features/vocabulary/VocabularyView.tsx#L1-L20)
- [spacedRepetition.ts:1-15](file://src/lib/spacedRepetition.ts#L1-L15)
- [fsrs.ts:1-20](file://src/lib/fsrs.ts#L1-L20)
- [wordStates.ts:1-20](file://src/lib/wordStates.ts#L1-L20)
- [tts.ts:257-267](file://src/lib/tts.ts#L257-L267)

Key dependency observations:

- `spacedRepetition.ts` re-exports `isMasteredWord` (and the mastery threshold constant) from `fsrs.ts`, keeping the mastery rule in one place.
- `VocabularyView` imports `isDifficultWord` from `fsrsPlan.ts`, not `fsrs.ts` — filtering relies on planned difficulty while mastery relies on realized stability.
- `wordStates.ts` is deliberately separate from `fsrs.ts`: it tracks self-assessed states (`known`, `ignored`) merged via last-write-wins with timestamps, whereas `fsrs.ts` handles algorithmic scheduling. The two datasets coexist on the same `SavedWord` entity.
- `backStack.ts` is a plain registration/LIFO dispatch utility consumed by any modal or sheet, including the vocabulary flow.

**Section sources**
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrs.ts:1-200](file://src/lib/fsrs.ts#L1-L200)
- [wordStates.ts:1-163](file://src/lib/wordStates.ts#L1-L163)
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)

## Performance Considerations

The current implementation recomputes `filtered` and `dueCount` on every render of list mode. This is fast for modest lists but degrades with hundreds of words because each computation scans every `word` and calls two SRS helpers plus string comparisons per item. The following strategies apply.

| Concern | Current Behavior | Recommended Improvement |
| --- | --- | --- |
| Search input churn | Filters on every keystroke immediately | Debounce `setQuery` by ~150 ms so rapid typing triggers one filter pass. |
| Mastered/difficult checks | Called twice per word in filter loop | Cache or memoize the `isMasteredWord` / `isDifficultWord` result per word ID outside the filter loop. |
| Large lists | Full `map` of rows rendered always | Switch to a virtualized list (windowing) so only visible rows mount. |
| SRS batch writes | Individual review calls per word during training | Batch into a single `onReviewBatch([...])` write path to reduce storage/Sync round-trips. |
| Import dedup | Per-batch `seen` set; global set only for display | Keep `seen` inside `missingOf` to guarantee uniqueness even when the same level is added multiple times. |

Debounce filters: wrap `setQuery` such that a timer resets on each event and commits after a short delay; compute `filtered` only on the committed value. Virtualized lists: replace direct `.map` with a windowed renderer that knows the visible index range. Batched SRS writes: accumulate review results in `VocabTrainingSession` and invoke `onReviewBatch` once at the end of a session rather than per-item.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

### Duplicate Entries After Import

- Symptom: the same word appears twice or more after importing a topic pack.
- Cause: `AddWordsView` deduplicates by `normalizedWord`, so duplicates typically indicate different normalization forms leaking through, or a previous version that lacked the `seen` set.
- Fix: ensure `missingOf` normalizes via `normalizeWord(card.word)` and rejects falsy values, and that `createSavedWord` produces stable `normalizedWord` for the given surface word. Re-import should be idempotent because `onAddWords` only runs when `words.length > 0` from `missingOf`.

### Missing Audio URLs

- Symptom: tapping the speaker does nothing.
- Cause: TTS requires `voiceLang`, `voiceUri`, and `speechRate` to be valid strings/numbers. If `voiceUri` is empty, the underlying speech engine cannot pick a voice.
- Fix: verify the voice selector populates `voiceUri` before passing it to `speakWithSettings`. Note that the row-level playback omits `voiceUri`, relying on the default voice; the detail sheet's `onSpeak` explicitly forwards it. Check that `voiceLang` matches the target language.

### Stale Cache After Logout

- Symptom: after logging out/in, old SRS or word-state data remains visible.
- Cause: FSRS card state and `wordStates` persist in `localStorage` via `normalizeSrsCardState` and `normalizeWordStates`, and `wordStates` has explicit guards against malformed records. If these functions do not reset on logout, cached data survives the session boundary.
- Fix: clear or replace the persisted keys during logout. Validate stored records with `normalizeSrsCardState` and `normalizeWordStates`, which silently drop corrupt entries instead of crashing.

### Large List Performance

- Symptom: typing slows down the list with many hundred words.
- Cause: synchronous filter scan per keystroke and SHS helper calls per word.
- Fix: debounce the query input, memoize classification flags per word, and eventually switch to a virtualized list. See the [Performance Considerations](#performance-considerations) table.

### "Cần ôn hôm nay" Banner Always Shows (or Never Shows)

- Symptom: banner stuck on or absent regardless of progress.
- Cause: `countDueWords` falls back to `nextReviewAt` when `srs.due` is unset; if legacy `nextReviewAt` predates now, every word is counted. Conversely, `srs.due` without a real timestamp yields `NaN` milliseconds and treats the time as epoch, inflating the count.
- Fix: ensure `srs.due` is set during migration or review updates. `dueTime` returns `0` on invalid dates, so bad records appear due immediately.

**Section sources**
- [AddWordsView.tsx:44-80](file://src/features/vocabulary/AddWordsView.tsx#L44-L80)
- [tts.ts:257-267](file://src/lib/tts.ts#L257-L267)
- [spacedRepetition.ts:15-40](file://src/lib/spacedRepetition.ts#L15-L40)
- [fsrs.ts:60-120](file://src/lib/fsrs.ts#L60-L120)
- [wordStates.ts:30-60](file://src/lib/wordStates.ts#L30-L60)

## Conclusion

`VocabularyView` combines three presentation modes behind a small but well-scoped API surface, delegates classification to the SRS layer (`isMasteredWord`, `isDifficultWord`), and surfaces actionable due-count feedback with a one-tap "Ôn ngay" shortcut. Its design keeps state local, routes destructive or persistent actions through explicit callbacks, and integrates cleanly with the platform back stack. For large libraries, debouncing filters, memoizing classifications, switching to a virtualized list, and batching SRS writes will keep the interaction smooth. Accessibility is covered through semantic headings, descriptive `aria-label` values, and an `aria-pressed` attribute on the difficulty filter chips in `AddWordsView`, complemented by screen-reader-friendly count announcements on the due banner.

[No sources needed since this section summarizes without analyzing specific files]