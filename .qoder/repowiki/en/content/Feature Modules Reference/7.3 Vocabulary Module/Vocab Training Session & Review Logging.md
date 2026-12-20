# Vocab Training Session & Review Logging

<cite>
**Referenced Files in This Document**
- [VocabTrainingSession.tsx](file://src/features/vocabulary/VocabTrainingSession.tsx)
- [vocabTraining.ts](file://src/lib/vocabTraining.ts)
- [typing.ts](file://src/lib/typing.ts)
- [fsrsPlan.ts](file://src/lib/fsrsPlan.ts)
- [cloudSync.ts](file://src/lib/cloudSync.ts)
- [reviewLogs.ts](file://src/lib/reviewLogs.ts)
- [tts.ts](file://src/lib/tts.ts)
- [202612170001_word_srs.sql](file://supabase/migrations/202612170001_word_srs.sql)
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

The vocabulary training session is a self-contained learning view driven by a small, deterministic question engine and an idempotent review-log pipeline. It renders one word at a time through five alternating formats: meaning choice, cloze fill-in, choose-the-word, listen-and-choose, and spelling. Its main responsibilities are:

- Building a fixed list of questions once per mount.
- Showing the appropriate input surface and immediate feedback.
- Recording `Again` or `Good` results in an in-process buffer.
- Flushing buffered reviews exactly once per session.
- TTS-playing the target pronunciation only for listening questions.
- Cleaning up timers, speech, and pending reviews when the user exits.

This document explains `VocabTrainingSessionProps`, the question generator, the grading and scheduling path, the buffering strategy, and the persistence integration.

## Project Structure

```mermaid
graph TB
    User["User"]
    Session["VocabTrainingSession"]
    Generator["buildVocabTrainingQuestions"]
    Grading["advance and flushReviews"]
    Types["VocabQuestion and SavedWord types"]
    Spelling["isAcceptedSpelling / evaluateSpelling"]
    TTS["speakText / stopSpeaking"]
    Logger["reviewResultsRef"]
    Persist["onReviewBatch and cloudSync"]
    Schema["word_review_logs schema"]

    User --> Session
    Session --> Generator
    Generator --> Types
    Session --> Spelling
    Session --> TTS
    Session --> Grading
    Grading --> Logger
    Grading --> Persist
    Persist --> Schema
```

**Diagram sources**
- [VocabTrainingSession.tsx:1-373](file://src/features/vocabulary/VocabTrainingSession.tsx#L1-L373)
- [vocabTraining.ts:1-150](file://src/lib/vocabTraining.ts#L1-L150)
- [typing.ts:1-224](file://src/lib/typing.ts#L1-L224)
- [tts.ts:1-267](file://src/lib/tts.ts#L1-L267)
- [202612170001_word_srs.sql:1-41](file://supabase/migrations/202612170001_word_srs.sql#L1-L41)

The component lives under the vocabulary feature folder, while shared logic for generation, typing comparison, TTS, FSRS planning, review logging, and cloud synchronization remains in dedicated library files.

**Section sources**
- [VocabTrainingSession.tsx:1-373](file://src/features/vocabulary/VocabTrainingSession.tsx#L1-L373)
- [vocabTraining.ts:1-150](file://src/lib/vocabTraining.ts#L1-L150)

## Core Components

### VocabTrainingSessionProps

| Prop | Required | Purpose |
|---|---:|---|
| `words` | Yes | Source vocabulary pool used by the question generator. Empty or fewer than four meaningful words produces a short empty state rather than crashing. |
| `voiceLang` | Yes | Language code passed to the TTS system for listen-and-choose prompts. |
| `voiceUri` | Yes | Web Speech API voice identifier; null can mean “use the best browser-selected voice”. |
| `speechRate` | Yes | Playback speed factor applied to `speakText`. |
| `onReviewBatch` | No | Optional callback receiving the complete session result array. If absent, no remote submission occurs after the final question. |
| `onFinish` | Yes | Called with `correct` and `total` when the user finishes the summary card. |
| `onExit` | Yes | Called when the user taps Exit or the component unmounts, after any pending reviews are flushed and speech is cancelled. |
| `onAddPack` | No | Optional shortcut to open a pack-add screen when there are too few stored words. |

The `SrsGrade` value comes from the FSRS module, while `SavedWord` and optional `ReviewMode` describe each logged result.

**Section sources**
- [VocabTrainingSession.tsx:1-26](file://src/features/vocabulary/VocabTrainingSession.tsx#L1-L26)
- [vocabTraining.ts:1-16](file://src/lib/vocabTraining.ts#L1-L16)

### Question Engine

`buildVocabTrainingQuestions` accepts stored words and a count, filters out entries without usable form data, selects words through `selectTrainingWords`, then distributes five kinds around the picked set:

1. Meaning choice.
2. Cloze fill-in, falling back to meaning when no context sentence matches.
3. Word choice.
4. Listen-and-choose.
5. Spelling.

For options, it gathers three unique distractors whose normalized forms differ from the correct answer’s normalized form. `cloze` has a fallback because it needs a matching context sentence; non-spelling questions with fewer than two distractors are discarded so their place becomes part of the shuffled result.

| Field | Type | Notes |
|---|---|---|
| `kind` | `meaning`, `word`, `listen`, `spell`, or `cloze` | Determines rendering, accepted answer, and audio behavior. |
| `word` | `string` | English target form. |
| `translation` | `string` | Target-language translation shown during multiple-choice and cloze guidance. |
| `savedWord` | `SavedWord` | Stable SRS record used for persistence. |
| `options` | `string[]` | Exactly four choices when present, including the correct option plus three distinct distractors. |
| `clozeSentence` | optional `string` | Present only for successful cloze generation; contains `_____` placeholders. |

```mermaid
flowchart TD
    Start["Start buildVocabTrainingQuestions"]
    Filter["Filter words with both word and translation"]
    Few{"Fewer than 4 words?"}
    SelectPool["Select due, active, then reviewed words"]
    AssignKind["Assign kind by position modulo 5"]
    TryCloze{"Kind is cloze?"}
    BuildCloze["Try to replace word or inflected form with _____"]
    Fallback["Fall back to meaning"]
    Options["Collect 3 unique distractor options"]
    ValidateOptions{"Enough distractors?"}
    Emit["Emit VocabQuestion"]
    Done(["Done"])

    Start --> Filter --> Few
    Few -->|Yes| Done
    Few -->|No| SelectPool --> AssignKind
    AssignKind --> TryCloze
    TryCloze -->|No| Options --> ValidateOptions
    TryCloze -->|Yes| BuildCloze -->|Success| Options
    BuildCloze -->|Failure| Fallback --> Options
    ValidateOptions -->|Yes| Emit --> Options
    ValidateOptions -->|No| Done
    Emit --> Options --> Done
```

**Diagram sources**
- [vocabTraining.ts:89-150](file://src/lib/vocabTraining.ts#L89-L150)
- [vocabTraining.ts:24-42](file://src/lib/vocabTraining.ts#L24-L42)

**Section sources**
- [vocabTraining.ts:1-150](file://src/lib/vocabTraining.ts#L1-L150)

### Short-Answer Entry Path

The spelling branch renders a text field with manual spell-check controls disabled, Enter submission, and typed-feedback visualization. Submission validates against `isAcceptedSpelling`, which normalizes both inputs and accepts known UK/US variants before falling back to an exact match. After submission, the same `selected` guard prevents double answers, and the field stays locked until the next question.

| Behavior | Value |
|---|---|
| Accepted answer | Exact normalized match or accepted spelling variant. |
| Incorrect normalized entry | Wrong grade, delayed navigation, and character-level difference visualization. |
| First mismatch index | Used to point out the first differing position after the typed string length. |
| Variant reward message | Shown when the accepted spelling differs from canonical expected text. |

**Section sources**
- [VocabTrainingSession.tsx:205-302](file://src/features/vocabulary/VocabTrainingSession.tsx#L205-L302)
- [typing.ts:1-224](file://src/lib/typing.ts#L1-L224)

## Architecture Overview

```mermaid
graph LR
    Mount["Mount"]
    Build["useState(buildVocabTrainingQuestions)"]
    Render["Render current question"]
    Input{"Input kind"}
    Choice["Multiple choice"]
    Fill["Cloze fill-in"]
    Spell["Spelling entry"]
    Listen["Listen and choose"]
    Grade["advance(targetWord, isCorrect)"]
    Buffer["Push into reviewResultsRef"]
    Delay["SetTimeout"]
    Next{"Last question?"}
    Flush["flushReviews guarded by flushedRef"]
    Finish["onFinish correct and total"]
    Exit["Handle exit or unmount"]

    Mount --> Build
    Build --> Render
    Render --> Input
    Input --> Choice --> Grade
    Input --> Fill --> Grade
    Input --> Spell --> Grade
    Input --> Listen --> Grade
    Grade --> Buffer --> Delay --> Next
    Next -->|No| Render
    Next -->|Yes| Flush --> Finish
    Render --> Exit
    Exit --> Flush
```

The sequence captures questions once, routes user input through `advance`, buffers graded results, delays according to correctness, and only advances on completion or error paths. The UI switches to a summary card when `done` becomes true or the current question reference disappears.

**Diagram sources**
- [VocabTrainingSession.tsx:27-186](file://src/features/vocabulary/VocabTrainingSession.tsx#L27-L186)
- [vocabTraining.ts:89-150](file://src/lib/vocabTraining.ts#L89-L150)

## Detailed Component Analysis

### Question Lifecycle

| Phase | Mechanism | Effect |
|---|---|---|
| Capture | `useState(() => buildVocabTrainingQuestions(words, TOTAL))` | Builds the question array once during render initialization. Re-mount does not rebuild until React remounts the tree. |
| Access | `question = questions[index]` | Direct index lookup avoids unstable object references. |
| Selection | `selected` holds one chosen option or typed string. | Multiple buttons submit once; additional clicks do nothing because `choose` checks `selected !== null`. |
| Completion | `setDone(true)` or missing question | Summary card replaces the active question view. |
| Audio | `useEffect` on `done`, `question`, voices, and rate | Plays one prompt when the new question has `kind === "listen"`. Cleanup calls `stopSpeaking`. |

The dependency array for the TTS effect deliberately does not include `index`; the effective trigger is the changing `question` reference produced by moving `index`. This avoids scheduling redundant playback if unrelated re-renders occur while the same question remains selected.

```mermaid
sequenceDiagram
    participant Render as "React renderer"
    participant State as "useState and useRef"
    participant Effect as "TTS useEffect"
    participant TTS as "speakText / stopSpeaking"
    participant User as "User"

    Render->>State: Initialize questions
    Render->>State: Set index zero
    State-->>Render: Current question
    Render->>Effect: Run because question changed
    alt Question kind is listen
        Effect->>TTS: speakText(word, lang, rate, voiceUri)
        TTS-->>Effect: Start native or browser speech
        Effect-->>User: Audible prompt
    else Other question kinds
        Effect->>TTS: stopSpeaking as cleanup
    end
    User->>State: Choose option or submit text
    State->>State: advance and schedule delay
    State-->>Render: Updated selection, score, or done
```

**Diagram sources**
- [VocabTrainingSession.tsx:34-116](file://src/features/vocabulary/VocabTrainingSession.tsx#L34-L116)
- [tts.ts:145-267](file://src/lib/tts.ts#L145-L267)

### Grading Path

`advance(targetWord, isCorrect)` performs these steps:

1. Pushes `{ word, grade: isCorrect ? 3 : 1, mode }` into `reviewResultsRef.current`.
2. Increments `correct` only for correct answers.
3. Starts a timeout of 650 ms for correct answers and 1200 ms for wrong answers.
4. Clears the previous timer reference inside the timeout body.
5. Resets `selected` and `typed` before advancing.
6. On the last index, flushes the review buffer and sets `done`.
7. Otherwise increments `index` to show the next question.

The grade values correspond to the FSRS grading range, where `3` represents `Good` and `1` represents `Again`. The actual interval calculation and SRS state update happen outside this component; this session only records the outcome.

| Condition | Delay | Correct counter | Next step |
|---|---:|---:|---|
| Correct | 650 ms | Incremented | Advance immediately. |
| Wrong | 1200 ms | Not incremented | Allow longer reading of the correct answer. |
| Last question | Same delay | As above | Flush and transition to summary. |

```mermaid
flowchart TD
    Call["advance(targetWord, isCorrect)"]
    Record["Push { word, grade, mode }"]
    Score{"isCorrect?"}
    AddScore["Increment correct"]
    Schedule["Schedule setTimeout"]
    Clear["Clear previous timer"]
    Reset["Reset selected and typed"]
    Last{"More questions?"}
    Flush["flushReviews"]
    Done["setDone(true)"]
    Advance["setIndex(index + 1)"]

    Call --> Record --> Score
    Score -->|Yes| AddScore --> Schedule
    Score -->|No| Schedule
    Schedule --> Clear --> Reset --> Last
    Last -->|No| Advance
    Last -->|Yes| Flush --> Done
```

**Diagram sources**
- [VocabTrainingSession.tsx:120-146](file://src/features/vocabulary/VocabTrainingSession.tsx#L120-L146)

**Section sources**
- [VocabTrainingSession.tsx:120-146](file://src/features/vocabulary/VocabTrainingSession.tsx#L120-L146)
- [fsrsPlan.ts:1-71](file://src/lib/fsrsPlan.ts#L1-L71)

### Review Buffering and Idempotent Flush

The component keeps a plain ref array instead of synchronizing every mutation. That approach has three goals:

- Avoid extra React re-renders per keystroke or button press.
- Keep each batch cohesive so the parent can submit once.
- Preserve a stable `mode` value representing the originating question type.

`flushReviews` guards itself with `flushedRef.current` and an empty-array check. After marking the flag, it invokes `onReviewBatchRef.current` through its latest mutable ref. Using a ref avoids accidentally capturing an outdated function created by another mount while allowing the latest prop to be delivered.

The idempotency contract matters because sync merges may call flush again. A second invocation skips the real call when either:

- The session has already been flushed.
- No results remain to submit.

This makes `flushReviews` safe under unmount, manual exit, automatic completion, and external reconciliation.

| Situation | `flushedRef` before | Action |
|---|---:|---|
| First correct run | `false` | Marks `true`, submits, resets internal ref state by returning. |
| Second flush in the same instance | `true` | Returns early. |
| Empty buffer | `false` | Returns early without calling the parent. |
| Parent receives payload | N/A | Responsible for persistence and merge semantics. |

**Section sources**
- [VocabTrainingSession.tsx:44-57](file://src/features/vocabulary/VocabTrainingSession.tsx#L44-L57)
- [VocabTrainingSession.tsx:160-168](file://src/features/vocabulary/VocabTrainingSession.tsx#L160-L168)

### Persistence Integration

The parent wrapper is responsible for converting each buffered review item into the storage shape used by `cloudSync` and `reviewLogs`:

- Use the provided `word` and mapped grade as the FSRS rating.
- Include `mode` from `question.kind` when present.
- Submit the collected array through `onReviewBatch`.

`cloudSync` exposes batched word persistence, row mapping helpers, and Supabase access. The review-log model is defined by `reviewLogs.normalizeReviewLog`, deduplication across `mergeReviewLogs`, FIFO trimming, undo marking, and loading/saving.

```mermaid
sequenceDiagram
    participant Session as "VocabTrainingSession"
    participant Batch as "onReviewBatch"
    participant Sync as "cloudSync"
    participant Model as "reviewLogs"
    participant DB as "Supabase word_review_logs"

    Session->>Batch: Array of { word, grade, mode }
    Batch->>Model: Convert to WordReviewLog entries
    Model->>Model: normalize and deduplicate
    Batch->>Sync: Upsert persisted word cards and logs
    Sync->>DB: Insert append-only log rows
    DB-->>Sync: Acknowledge rows
    Sync-->>Batch: Completed
    Batch-->>Session: Session acknowledged
```

The database schema declares `word_review_logs` as an append-only table linked to `auth.users`, with rating constrained between 1 and 4. Indexes optimize queries by user and time, and by user and `word_key`. Row-level security forces each insert to belong to the authenticated user.

**Diagram sources**
- [VocabTrainingSession.tsx:44-57](file://src/features/vocabulary/VocabTrainingSession.tsx#L44-L57)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [202612170001_word_srs.sql:8-41](file://supabase/migrations/202612170001_word_srs.sql#L8-L41)

**Section sources**
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [202612170001_word_srs.sql:1-41](file://supabase/migrations/202612170001_word_srs.sql#L1-L41)

### TTS Cleanup

Two cleanup channels protect against lingering speech:

1. The TTS `useEffect` returns a cleanup function that cancels any active playback when the listener changes or the component unmounts.
2. The component-wide effect clears `advanceTimerRef.current`, calls `flushReviews`, and then stops speech.

On the browser side, `speakText` uses a sequence counter and stores a cancel hook for the Web Speech API. On native platforms, `stopSpeaking` calls the native Text-to-Speech stop routine. Each speak path also handles cancellation safely if another speak request was issued while the earlier one was still in flight.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Listening : "Mount and question kind is listen"
    Listening --> Answering : "User provides answer"
    Answering --> PlayingFeedback : "Correct or incorrect delay"
    PlayingFeedback --> Listening : "Next question"
    PlayingFeedback --> Summary : "Last question finished"
    Listening --> Summary : "Component unmounts or user exits"
    Summary --> [*]
```

**Diagram sources**
- [VocabTrainingSession.tsx:59-116](file://src/features/vocabulary/VocabTrainingSession.tsx#L59-L116)
- [tts.ts:145-267](file://src/lib/tts.ts#L145-L267)

**Section sources**
- [VocabTrainingSession.tsx:59-116](file://src/features/vocabulary/VocabTrainingSession.tsx#L59-L116)
- [tts.ts:1-267](file://src/lib/tts.ts#L1-L267)

### Rendering and Final Score

The component renders different panels depending on `isSpell`, `isCloze`, `isListen`, `word`, or `meaning`. Correct options receive emerald styles, the selected wrong option receives rose styling, and other options stay neutral. After a choice, all options become disabled because `selected` is no longer null.

The final score shows the number of correct answers divided by `questions.length`. Pressing the finish action performs a final flush before invoking `onFinish(correct, questions.length)`. This guarantees that even if no further question advancement occurs, the recorded answers are submitted.

| Case | Visual cue | Navigation rule |
|---|---|---|
| Correct choice | Green ring and label | Advances after 650 ms. |
| Wrong choice | Rose ring and label | Shows correct answer for 1200 ms, then advances. |
| Cloze miss | Typed placeholder cleared after delay | Moves to next index. |
| Spelling miss | Character grid highlights mismatches | Delays navigation for 1200 ms. |
| Listen | Optional manual play button plus auto-play | Option set persists while audio plays. |

**Section sources**
- [VocabTrainingSession.tsx:201-373](file://src/features/vocabulary/VocabTrainingSession.tsx#L201-L373)

## Dependency Analysis

```mermaid
graph TD
    Session["VocabTrainingSession.tsx"]
    VocTrain["vocabTraining.ts"]
    Types["models types"]
    Typing["typing.ts"]
    Speech["tts.ts"]
    Plan["fsrsPlan.ts"]
    Logs["reviewLogs.ts"]
    Cloud["cloudSync.ts"]
    Schema["word_srs migration"]

    Session --> VocTrain
    Session --> Types
    Session --> Typing
    Session --> Speech
    VocTrain --> Plan
    VocTrain --> Types
    Typing --> Speech
    Cloud --> Logs
    Cloud --> Types
    Logs --> Schema
    Session --> Cloud
    Session --> Plan
```

`VocabTrainingSession` depends on the question generator, the typing utilities, the TTS module, and the props chain that leads to persistence. The generator depends on spaced-repetition selection and FSRS knowledge about mastered words. The persistence layer connects normalized review logs to the Supabase schema and applies row-level security by user.

| Import | Responsibility |
|---|---|
| `VocabQuestion` and `buildVocabTrainingQuestions` | Determine question kind, valid options, cloze sentences, and shuffle stability. |
| `isAcceptedSpelling` and `evaluateSpelling` | Normalize inputs, accept British/American variants, and provide per-character feedback. |
| `speakText` and `stopSpeaking` | Bridge Web Speech and Capacitor TTS with cancellation-safe sequencing. |
| `SrsGrade` | Type-level constraint ensuring submitted grades remain inside the supported range. |
| `onReviewBatch` | Contract between the session view and the caller that implements persistence. |

**Diagram sources**
- [VocabTrainingSession.tsx:1-12](file://src/features/vocabulary/VocabTrainingSession.tsx#L1-L12)
- [vocabTraining.ts:1-16](file://src/lib/vocabTraining.ts#L1-L16)
- [typing.ts:1-224](file://src/lib/typing.ts#L1-L224)
- [tts.ts:1-10](file://src/lib/tts.ts#L1-L10)
- [cloudSync.ts:1-20](file://src/lib/cloudSync.ts#L1-L20)
- [reviewLogs.ts:1-5](file://src/lib/reviewLogs.ts#L1-L5)

**Section sources**
- [VocabTrainingSession.tsx:1-12](file://src/features/vocabulary/VocabTrainingSession.tsx#L1-L12)
- [vocabTraining.ts:1-16](file://src/lib/vocabTraining.ts#L1-L16)

## Performance Considerations

- **Fixed question construction:** Using `useState` with an initializer prevents the generator from running on normal re-renders. It runs only during creation, which reduces repeated shuffling and string matching.
- **O(1) question access:** The active question is selected by numeric index instead of searching or rebuilding an array slice.
- **Option generation cost:** Distractor collection scans candidates and inserts into a normalized-set lookup; this happens once per generated question, not per render.
- **Buffer over frequent state:** Keeping `reviewResultsRef` as a mutable array avoids re-render on every answered question. Only displayed states like `selected`, `typed`, `correct`, and `done` cause updates.
- **Single batch submission:** One `onReviewBatch` call per session limits network and storage writes even for long sessions.
- **Idempotent flush:** The `flushedRef` prevents duplicate persistence calls under unmount, manual exit, or concurrent sync merges.
- **Controlled navigation delay:** Fixed 650 ms and 1200 ms timeouts create predictable pacing while avoiding heavy animation cost.
- **TTS lifecycle:** Cancel hooks avoid overlapping native or browser synthesizer sessions.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Likely cause | Resolution |
|---|---|---|
| Session shows an instruction instead of questions | Fewer than four usable words were supplied. | Add more words from books or use `onAddPack` to add a themed pack. |
| Listen questions never play | Missing TTS support, invalid language, or suppressed web speech permission. | Check platform TTS availability and verify `voiceLang` matches available voices. |
| Listening plays twice | Multiple mounts of the session or repeated effect triggers. | Ensure the parent unmounts the session cleanly and does not pass identical keys with new instances. |
| Wrong answers do not advance | The timer was not cleared because a later render overwrote `advanceTimerRef` incorrectly. | Verify only `advance` schedules the timeout and unmount clears it. |
| Reviews disappear after reload but never sync | `onReviewBatch` is missing or the parent ignores it. | Pass a persistent handler that normalizes and submits via `cloudSync` and `reviewLogs`. |
| Duplicate review rows appear after sync | Both local and remote sides flushed independently. | Rely on `mergedReviewLogs` identity-based merging and keep `flushedRef` per session. |
| British spelling fails validation | Expected word and typed word were not normalized or not recognized as accepted variants. | Confirm `normalizeWord` handles punctuation and capitalization consistently and that the spelling group includes the form. |
| Spelling feedback highlights unexpectedly | Feedback compares the closest accepted variant when the direct normalization is rejected. | Review `evaluateSpelling` logic for mismatch scoring and variant selection. |

**Section sources**
- [VocabTrainingSession.tsx:27-116](file://src/features/vocabulary/VocabTrainingSession.tsx#L27-L116)
- [typing.ts:1-224](file://src/lib/typing.ts#L1-L224)
- [reviewLogs.ts:88-133](file://src/lib/reviewLogs.ts#L88-L133)
- [tts.ts:145-267](file://src/lib/tts.ts#L145-L267)

## Conclusion

`VocabTrainingSession` isolates a single vocabulary learning loop behind a simple, predictable interface. The question engine generates consistent multiple-choice or spelling tasks, the grading function maps outcomes into `Again` and `Good`, and the flush mechanism protects persistence with a ref-guarded, idempotent boundary. Long-form features such as spacing, FSRS interval calculations, storage history, and Supabase policy enforcement live in separate modules, keeping the UI focused on interaction flow, immediate feedback, and correct resource cleanup.