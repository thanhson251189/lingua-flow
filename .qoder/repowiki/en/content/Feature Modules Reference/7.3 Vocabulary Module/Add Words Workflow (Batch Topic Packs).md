# Add Words Workflow (Batch Topic Packs)

<cite>
**Referenced Files in This Document**
- [AddWordsView.tsx](file://src/features/vocabulary/AddWordsView.tsx)
- [VocabularyView.tsx](file://src/features/vocabulary/VocabularyView.tsx)
- [extras.ts](file://src/lib/extras.ts)
- [text.ts](file://src/lib/text.ts)
- [models.ts](file://src/types/models.ts)
- [App.tsx](file://src/App.tsx)
</cite>

## Table of Contents

1. [Introduction](#introduction)
2. [Project Structure for the Workflow](#project-structure-for-the-workflow)
3. [Core Components and Responsibilities](#core-components-and-responsibilities)
4. [End-to-End Add Words Sequence](#end-to-end-add-words-sequence)
5. [Data Model and Deduplication Algorithm](#data-model-and-deduplication-algorithm)
6. [Level Card Rendering](#level-card-rendering)
7. [Difficulty Filter Chips](#difficulty-filter-chips)
8. [Error Handling, Retry Semantics, and Loading UX](#error-handling-retry-semantics-and-loading-ux)
9. [Validation Before Commit and Cancellation Semantics](#validation-before-commit-and-cancellation-semantics)
10. [Relationship with VocabularyView Mode Switching](#relationship-with-vocabularyview-mode-switching)
11. [Performance Characteristics](#performance-characteristics)
12. [Troubleshooting Guide](#troubleshooting-guide)
13. [Conclusion](#conclusion)

## Introduction

The **Add Words workflow** lets a learner import a batch of EWA Memento topic packs into their personal vocabulary list without opening individual word cards. Instead of mining words sentence by sentence, the user selects a difficulty level, previews a topic pack, and adds only the words that are not already present in their saved word collection.

The implementation centers on two React components:

- `AddWordsView` is the dedicated add-pack screen. It fetches EWA Memento levels, normalizes existing saved words, computes missing words per level, and returns only truly new records.
- `VocabularyView` controls whether the user sees the vocabulary list, the training session, or the Add Words screen.

The workflow intentionally treats an add action as an idempotent enrichment operation: pressing **Add** should not create duplicate entries, and when every card in a pack is already owned, the action behaves as a safe cancellation rather than an error.

## Project Structure for the Workflow

This documentation focuses on the vocabulary feature files involved in batch adding. The workflow spans one view component, one parent view, and two small library modules used for normalization and catalog fetching.

```mermaid
graph TB
    App["App Component"]
    VocabularyView["VocabularyView<br/>List / Train / Add Modes"]
    AddWordsView["AddWordsView<br/>Memento Topic Pack Picker"]
    ExtrasModule["lib/extras.ts<br/>loadMementoLevels"]
    TextModule["lib/text.ts<br/>normalizeWord + createSavedWord"]
    Types["types/models.ts<br/>SavedWord + Memento types"]

    App --> VocabularyView
    VocabularyView --> AddWordsView
    AddWordsView --> ExtrasModule
    AddWordsView --> TextModule
    AddWordsView --> Types
    VocabularyView --> Types
```

**Diagram sources**
- [VocabularyView.tsx:1-200](file://src/features/vocabulary/VocabularyView.tsx#L1-L200)
- [AddWordsView.tsx:1-173](file://src/features/vocabulary/AddWordsView.tsx#L1-L173)
- [extras.ts:1-144](file://src/lib/extras.ts#L1-L144)
- [text.ts:1-59](file://src/lib/text.ts#L1-L59)
- [models.ts:1-175](file://src/types/models.ts#L1-L175)

### Entry Point Wiring

`App.tsx` connects the vocabulary layer to higher-level state. It passes `handleAddWordsBatch` as `onAddWords`, allowing batch additions from both the dictionary learning view and the vocabulary add view. In this context, `onAddWords` is treated as a pure upsert callback: it receives newly built `SavedWord` objects and stores or merges them through application-wide persistence.

**Section sources**
- [App.tsx](file://src/App.tsx)

## Core Components and Responsibilities

### AddWordsView

`AddWordsView` is a functional component receiving three props:

| Prop | Purpose | Type Contract |
| --- | --- | --- |
| `savedWords` | Existing vocabulary used for deduplication | Array of persisted word records |
| `onAddWords` | Callback returning only newly added words | Function from `SavedWord[]` to void |
| `onBack` | Returns to the previous vocabulary mode | Function to void |

It manages four local state values:

| State | Initial Value | Responsibility |
| --- | --- | --- |
| `levels` | Empty array | Cached fetched Memento levels |
| `loading` | `true` | Shows the loading spinner until fetch settles |
| `reloadKey` | `0` | Forces re-fetch by changing effect dependency |
| `difficulty` | `null` | `null` means show all; otherwise filters by numeric difficulty |

It also derives a normalized lookup set from `savedWords`. That derived set is memoized so filtering and per-level computation can be repeated without rebuilding it during rendering.

**Section sources**
- [AddWordsView.tsx:1-28](file://src/features/vocabulary/AddWordsView.tsx#L1-L28)

### VocabularyView Mode Controller

`VocabularyView` defines three modes: `list`, `train`, and `add`. When the user taps **Thêm bộ từ**, the component sets `mode === 'add'`. During `mode === 'add'`, the component renders `AddWordsView` and forwards:

- All current saved words as `savedWords`
- A wrapped `onAddWords` callback that calls `onAddWords(added)` through props, shows a notice, and switches back to the list
- `onBack`, which resets mode to `list`

Because the add flow is controlled entirely by local mode state, there is no separate route stack requirement for this specific view inside `VocabularyView`. Back handling is also bound through the shared back-handler hook, so pressing system back or navigation back while in add mode returns to the list.

**Section sources**
- [VocabularyView.tsx:1-130](file://src/features/vocabulary/VocabularyView.tsx#L1-L130)

## End-to-End Add Words Sequence

The following sequence diagram maps the actual function calls made by the rendered Add Words screen, the data module, and the caller that persists changes.

```mermaid
sequenceDiagram
    participant User as "User"
    participant Vocab as "VocabularyView"
    participant Add as "AddWordsView"
    participant Extras as "loadMementoLevels"
    participant Catalog as "EWA Memento JSON"
    participant Caller as "Parent Add Handler"

    User->>Vocab: "Tap Thêm bộ từ"
    Vocab->>Vocab: "Set mode to add"
    Vocab->>Add: "Render with savedWords"
    Add->>Extras: "loadMementoLevels()"
    Extras->>Catalog: "Fetch extras/memento.json.gz"
    Catalog-->>Extras: "Packed levels array or null"
    Extras-->>Add: "MementoLevel[] or empty"
    Add->>Add: "Build normalized save-set"
    User->>Add: "Select difficulty filter chip"
    Add->>Add: "Filter by difficulty"
    User->>Add: "Tap thêm N card"
    Add->>Add: "missingOf(level)"
    Add->>Add: "createSavedWord for each missing card"
    Add->>Caller: "onAddWords(newRecords) or nothing"
    Caller->>Vocab: "Notice shown"
    Vocab->>Vocab: "Switch mode back to list"
```

**Diagram sources**
- [VocabularyView.tsx:100-116](file://src/features/vocabulary/VocabularyView.tsx#L100-L116)
- [AddWordsView.tsx:28-68](file://src/features/vocabulary/AddWordsView.tsx#L28-L68)
- [extras.ts:89-99](file://src/lib/extras.ts#L89-L99)
- [text.ts:21-43](file://src/lib/text.ts#L21-L43)

### Fetch Lifecycle

`useEffect` runs whenever `reloadKey` changes. On mount and on reload, it:

1. Marks `loading = true`
2. Calls `loadMementoLevels()`
3. Updates `levels` only if the render has not been cancelled
4. Logs a network or parse warning on rejection
5. Clears `loading` in `finally`

The cleanup flag prevents stale writes after an unmount or re-run. Note that a rejected fetch does not throw to the UI; it resolves to an empty effective dataset because the fetch code returns an empty array on failure.

**Section sources**
- [AddWordsView.tsx:28-49](file://src/features/vocabulary/AddWordsView.tsx#L28-L49)
- [extras.ts:89-99](file://src/lib/extras.ts#L89-L99)

## Data Model and Deduplication Algorithm

### Saved Word Record

`SavedWord` is the persisted record stored in the user’s vocabulary database. It includes display text, language keys, optional metadata, SRS timing fields, and creation timestamps. For newly created records, `createSavedWord` assigns:

| Field | Source or Default | Reason |
| --- | --- | --- |
| `id` | Generated UUID | Unique storage identity |
| `word` | Original card word | Display form |
| `normalizedWord` | Normalized result or computed default | Duplicate guard and lookup key |
| `translation` | Provided translation | Required meaning |
| `ipa` | Optional IPA or empty string | Pronunciation fallback |
| `partOfSpeech` | Optional field or empty string | Fallback for missing grammatical info |
| `contextSentence` | Optional field or empty string | Context remains absent for topic packs |
| `bookId` | Optional field or undefined | Not filled by Memento packs |
| `masteryLevel` | `0` | New vocabulary starts at initial state |
| `nextReviewAt` | ISO timestamp from input or now | First review trigger |
| `intervalDays` | `1` | Conservative initial interval |
| `easeFactor` | `2.5` | Standard FSRS ease base |
| `createdAt` | ISO timestamp from input or now | Audit timestamp |

The ISO timestamp option allows deterministic testing and consistent scheduling when multiple words are added in one synchronous pass.

**Section sources**
- [models.ts:109-129](file://src/types/models.ts#L109-L129)
- [text.ts:21-43](file://src/lib/text.ts#L21-L43)

### Normalize Word

`normalizeWord` implements case-insensitive, punctuation-safe word comparison across the app:

1. Trim surrounding whitespace
2. Remove non-letter characters from both ends
3. Replace typographic apostrophes with straight apostrophes
4. Convert to lowercase

This matches how search, lookups, saved-word indexes, and Mento word comparisons compare tokens.

```mermaid
flowchart TD
    Start(["Raw word string"]) --> Trim["Trim whitespace"]
    Trim --> StripEdges["Strip non-letter prefix and suffix"]
    StripEdges --> FixApostrophe["Replace curly apostrophe with straight apostrophe"]
    FixApostrophe --> Lowercase["Convert to lowercase"]
    Lowercase --> Output(["Normalized lookup string"])
```

**Diagram sources**
- [text.ts:6-15](file://src/lib/text.ts#L6-L15)

### Missing Word Computation

The critical helper is `missingOf(level)`:

1. Create a fresh set from the parent `savedSet`.
2. Iterate over `level.cards`.
3. Normalize each card word.
4. Reject empty normalization results and words already seen in the current level.
5. Track duplicates within the same level using a temporary `seen` set.
6. Return only unique words absent from the entire saved word list.

Two kinds of deduplication occur:

- **Global deduplication**: against every saved word's `normalizedWord`.
- **Within-level deduplication**: preventing the same normalized word from being counted twice within a single topic pack.

This second guard matters because Memento cards can contain repeated words, and without it, the “Thêm N” count would be misleading even though global saving would still reject duplicates.

| Scenario | Behavior |
| --- | --- |
| Word already saved | Skipped |
| Word appears twice in one pack | Counted once |
| Word fails normalization | Skipped |
| Card list valid but empty | No cards returned |
| Level itself removed by load filter | Not rendered |

**Section sources**
- [AddWordsView.tsx:51-61](file://src/features/vocabulary/AddWordsView.tsx#L51-L61)
- [text.ts:6-15](file://src/lib/text.ts#L6-L15)
- [extras.ts:89-99](file://src/lib/extras.ts#L89-L99)

### Load Filter

`loadMementoLevels` caches its result while it remains useful. When data arrives, it keeps only levels whose `cards` property is an array containing at least four entries. Levels without usable cards are excluded before caching. If the network response is null, invalid JSON, or missing `levels`, the module returns an empty array instead of throwing.

This defensive design explains why the Add Words screen never crashes on malformed remote data; it simply shows the empty-state message when no valid levels remain.

**Section sources**
- [extras.ts:89-99](file://src/lib/extras.ts#L89-L99)

## Level Card Rendering

Each filtered level becomes a white card showing:

- Title truncated with ellipsis
- Difficulty label and total card count
- Action button showing either **Đã có** or **Thêm N**
- Up to six preview words joined by bullet separators

The preview always uses the raw card order and takes only the first six entries. It does not apply the difficulty filter or the missing-word filter. Its purpose is purely descriptive, so the reader immediately knows what pack content will be considered for addition.

```mermaid
flowchart TD
    Render(["Render filtered levels"]) --> BuildMissing["missingOf(level)"]
    BuildMissing --> CheckEmpty{"missing.length === 0?"}
    CheckEmpty -->|Yes| ShowHas["Show Đã có and disabled state"]
    CheckEmpty -->|No| ShowAdd["Show Thêm N"]
    ShowHas --> Preview["Slice first 6 cards"]
    ShowAdd --> Preview
    Preview --> Join["Join with separator"]
    Join --> End(["Level card output"])
```

**Diagram sources**
- [AddWordsView.tsx:99-172](file://src/features/vocabulary/AddWordsView.tsx#L99-L172)

The `allSaved` boolean comes directly from `missingOf(level)`. It drives both the button text and the `disabled` attribute, giving assistive technology a signal that no change will occur even though the click handler is reachable.

**Section sources**
- [AddWordsView.tsx:99-172](file://src/features/vocabulary/AddWordsView.tsx#L99-L172)

## Difficulty Filter Chips

The difficulty selector is rendered by iterating over a fixed tuple of `[null, 0, 1, 2]`. Each value becomes a rounded chip with `aria-pressed` matching the active difficulty.

| Chip value | Display text | Internal meaning |
| --- | --- | --- |
| `null` | Tất cả | Show every Memento level |
| `0` | Dễ | Easy levels |
| `1` | Vừa | Medium levels |
| `2` | Khó | Hard levels |

Rendering then compares each level’s `difficulty` number to the selected value. When the value is `null`, every level passes the filter.

Keyboard navigation on these chips is available because they are native `<button>` elements. Screen readers announce `aria-pressed`, and operating-system keyboard focus naturally moves between buttons with Tab or directional focus. To improve explicit keyboard navigation semantics, a developer may consider providing `tabIndex`, `aria-label`, or role grouping in future work, but the current markup already behaves correctly as a horizontal group of actionable buttons.

**Section sources**
- [AddWordsView.tsx:79-98](file://src/features/vocabulary/AddWordsView.tsx#L79-L98)

## Error Handling, Retry Semantics, and Loading UX

### Network Failure Path

`AddWordsView` handles failures defensively:

- `loading` becomes `true`
- `loadMementoLevels()` rejects
- Console logs a Vietnamese warning including the error object
- `loading` becomes `false`
- `levels` stays empty

Because the loader returns an empty array on malformed data, the final render skips the spinner, hides cards, and displays the empty-state block instead.

| State | Visible UI |
| --- | --- |
| Fetch running | Animated spinner and “Đang tải bộ từ...” |
| Fetch rejected | Empty-state card with retry button |
| Valid levels present | Level card grid |
| Valid empty result | Empty-state card with retry button |
| Some levels fail validation | Only levels with four or more cards are cached |

The spinner is important because `loading` is toggled independently of success. If the request resolves slowly, the user sees a stable placeholder rather than jumping layout.

### Retry Button

Tapping **Thử lại** increments `reloadKey`. Because `useEffect` depends on `reloadKey`, the effect reruns and fetches again. The effect’s `cancelled` flag ensures the previous promise write is discarded after cancellation.

This pattern avoids needing to store the fetch Promise explicitly. However, it does not expose an additional retry counter or retry delay, so repeated tapping performs immediate sequential retries.

**Section sources**
- [AddWordsView.tsx:28-49](file://src/features/vocabulary/AddWordsView.tsx#L28-L49)
- [AddWordsView.tsx:113-131](file://src/features/vocabulary/AddWordsView.tsx#L113-L131)

## Validation Before Commit and Cancellation Semantics

### Validation Rules

Before `onAddWords` is called, `addLevel` performs three implicit validations:

1. `missingOf(level)` must return at least one word
2. Each candidate word must normalize successfully
3. Each candidate word must not exist in `savedSet`

If none pass, `words` remains an empty array and the callback is not invoked. This is the formal cancellation path for the action.

### Creation Pipeline

For every missing card, `createSavedWord` builds a standardized record. Then the parent `VocabularyView` callback receives exactly that array.

```mermaid
flowchart TD
    Tap["User taps thêm N"] --> Compute["Compute missingOf(level)"]
    Compute --> HasNew{"Any missing words?"}
    HasNew -->|No| Cancel["Do not call onAddWords"]
    Cancel --> UIStays["UI remains unchanged"]
    HasNew -->|Yes| Map["Map cards to createSavedWord"]
    Map --> Timestamp["Use ISO timestamp for SRS fields"]
    Timestamp --> Call["Call onAddWords(newWords)"]
    Call --> ParentHandle["Parent persists words"]
    ParentHandle --> Notice["Show notice"]
    Notice --> List["Return to list mode"]
```

**Diagram sources**
- [AddWordsView.tsx:63-67](file://src/features/vocabulary/AddWordsView.tsx#L63-L67)
- [VocabularyView.tsx:108-114](file://src/features/vocabulary/VocabularyView.tsx#L108-L114)

### Cancellation Semantics

The Add Words workflow deliberately distinguishes four outcomes:

| Outcome | User Feedback | System Behaviour |
| --- | --- | --- |
| At least one new word | Notice after return | Persistence updates |
| All words present | Button becomes **Đã có**; click disabled | Nothing changes |
| No levels loaded | Retry message | UI waits for retry or manual exit |
| Reload requested | Spinner then new result | Previous result is discarded by cancellation flag |

The most important behavioural guarantee is idempotency: calling the same add flow repeatedly for the same pack will not insert duplicate words because normalized membership is recomputed from the live `savedWords` array on every render.

**Section sources**
- [AddWordsView.tsx:51-68](file://src/features/vocabulary/AddWordsView.tsx#L51-L68)
- [VocabularyView.tsx:100-116](file://src/features/vocabulary/VocabularyView.tsx#L100-L116)

## Relationship with VocabularyView Mode Switching

`VocabularyView` owns mode state and renders different screens accordingly. The Add Words flow is one leaf of that state machine.

```mermaid
stateDiagram-v2
    [*] --> List
    List --> Train : "Tap Luyện từ"
    List --> Add : "Tap Thêm bộ từ"
    Train --> List : "Complete or Exit"
    Train --> Add : "From Training View Pack Action"
    Add --> List : "Tap back or after add"
    List --> [*] : "App navigates away"
```

**Diagram sources**
- [VocabularyView.tsx:44-130](file://src/features/vocabulary/VocabularyView.tsx#L44-L130)

When `mode === 'add'`, `AddWordsView` receives:

- The complete saved word list, ensuring freshly added words are immediately visible for deduplication
- An `onAddWords` wrapper that updates the parent handle and resets mode
- `onBack`, which resets mode to `list`

The training view also exposes a pack-add entry point via `onAddPack`. This means batch addition can begin from either the word list or during a vocabulary training session. Both paths ultimately converge on the same `AddWordsView` implementation.

**Section sources**
- [VocabularyView.tsx:100-130](file://src/features/vocabulary/VocabularyView.tsx#L100-L130)

## Performance Characteristics

### Complexity Summary

| Operation | Input Size | Approximate Time Complexity | Notes |
| --- | --- | --- | --- |
| `saveSet` derivation | `n` saved words | O(n) | Runs per effect or prop change |
| `missingOf` | `c` cards in one level | O(c) amortized | Uses `Set.has` |
| Level filtering | `l` levels | O(l) | Constant per level comparison |
| Preview generation | Always ≤ 6 cards | O(1) | Fixed slice size |
| Full add pipeline | Sum of missing cards | O(total missing) | Linear mapping |

The dominant cost in practice is usually I/O rather than CPU. JavaScript deduplication and normalization are negligible compared to fetching and parsing a packed Memento JSON document.

### Optimization Opportunities

The most noticeable optimization opportunity is within `missingOf`. The function currently rebuilds `seen` from `savedSet` on every card iteration. Since `savedSet` is already a `Set`, a direct `has(normalized)` lookup is sufficient. Keeping `seen` is only required if a single Memento level could contain duplicate cards; if level cards are already unique per level, the temporary set can safely be removed.

Another potential improvement is making the preview respect the selected difficulty filter when the expected content differs significantly. Currently, the preview snippet always shows the first six raw cards, regardless of active filter. Changing that would require carrying either the full or filtered preview into card rendering.

Memory overhead remains low. `mementoCache` holds the parsed Memento levels array in process memory for the lifecycle of the page, which is appropriate because the dataset is static catalog content rather than large user content.

[No sources needed since this section provides general guidance derived from analyzed source behaviour]

## Troubleshooting Guide

### Symptom: Loader spins forever

**Likely cause:** `isLoading` remains `true` because `loading` is set before the Promise chain completes. In the current code, `.finally` still runs after `.catch`, so an indefinite spin requires a failed promise chain or an earlier unmount cycle that did not clean the flag. Inspect the effect dependency array and ensure no exception escapes synchronously outside the Promise chain.

Also confirm that `reloadKey` is changing; otherwise the effect body will not rerun.

### Symptom: Retry button shows immediately after attempt

This is expected behavior: rejection reaches `.catch`, warning is logged, and `finally` clears `loading`. The user then sees the empty-state card. Confirm network access, public catalog availability, and gzip decoding.

### Symptom: “Thêm N” shows zero for every pack

Possible causes include:

- Every normalized word already exists in `savedWords`
- Level cards were filtered out by `loadMementoLevels` because they have fewer than four entries
- Remote response returned no `levels` array
- Normalization strips all letters from every word

### Symptom: Adding a pack creates unexpected duplicates

Verify that `normalizedWord` values match those used elsewhere in the app. If any word is inserted with a differently encoded letter, accent, or whitespace variant, normalized strings will differ. Use the same `createSavedWord` function for all insertion paths.

### Symptom: Clicking **Đã có** appears to do nothing

That is correct. The button is disabled and calls nothing. If the underlying saved word changes, the next render recomputes `missingOf` and recalculates the button state. Ensure the parent persists and re-renders the saved word list promptly.

### Symptom: Difficulty filter does not update visually

Check that `setDifficulty(value)` is executed inside a user event handler and not inside an asynchronous callback that is detached from React rendering. The current implementation attaches it directly to `onClick`, so it should trigger a re-render immediately.

**Section sources**
- [AddWordsView.tsx:28-49](file://src/features/vocabulary/AddWordsView.tsx#L28-L49)
- [AddWordsView.tsx:51-68](file://src/features/vocabulary/AddWordsView.tsx#L51-L68)
- [AddWordsView.tsx:79-131](file://src/features/vocabulary/AddWordsView.tsx#L79-L131)
- [extras.ts:89-99](file://src/lib/extras.ts#L89-L99)
- [text.ts:6-43](file://src/lib/text.ts#L6-L43)

## Conclusion

The Add Words workflow is a compact but carefully guarded batch import flow. Its correctness depends less on complex business logic than on three strong design choices:

1. **Centralized normalization** makes duplicate detection predictable across lookups, dictionaries, and saved-word storage.
2. **Level-local deduplication combined with global saved-set matching** prevents inflated counts and duplicate saves.
3. **Defensive networking** transforms failed catalog requests into a retryable user state instead of runtime exceptions.

The parent component completes the experience by wrapping `onAddWords`, notifying the user of how many words were added, and resetting mode back to the list. From the perspective of a reviewer or maintainer, the most valuable extensions would be:

- Explicit keyboard roles around the difficulty filter
- Within-level deduplication removal if Memento levels are already unique
- Preview snippet alignment with the selected difficulty filter
- Retry delay or retry-count feedback for poor connections

For learners, the practical payoff is fast vocabulary growth without interrupting reading or training sessions, plus a clear understanding of exactly which words will be imported before committing.

[No sources needed since this section summarizes findings without analyzing additional files]