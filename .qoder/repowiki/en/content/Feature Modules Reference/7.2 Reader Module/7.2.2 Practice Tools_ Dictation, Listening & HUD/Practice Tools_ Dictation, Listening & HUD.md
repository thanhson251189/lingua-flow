# Practice Tools: Dictation, Listening & HUD

<cite>
**Referenced Files in This Document**
- [DictationSheet.tsx](file://src/features/reader/DictationSheet.tsx)
- [ListeningPracticeSheet.tsx](file://src/features/reader/ListeningPracticeSheet.tsx)
- [ReaderView.tsx](file://src/features/reader/ReaderView.tsx)
- [PracticeHud.tsx](file://src/features/reader/PracticeHud.tsx)
- [PracticeHud.test.tsx](file://src/features/reader/PracticeHud.test.tsx)
- [useListeningPractice.ts](file://src/features/reader/useListeningPractice.ts)
- [listeningMode.ts](file://src/features/reader/listeningMode.ts)
- [dictation.ts](file://src/lib/dictation.ts)
- [mistakes.ts](file://src/lib/mistakes.ts)
- [text.ts](file://src/lib/text.ts)
- [models.ts](file://src/types/models.ts)
- [tokenizer.ts](file://src/features/reader/tokenizer.ts)
</cite>

## Table of Contents
1. Introduction
2. Project Structure
3. Core Components
4. Architecture Overview
5. Detailed Component Analysis
6. Shadowing Stop-Recording Interaction
7. Dependency Analysis
8. Performance Considerations
9. Troubleshooting Guide
10. Conclusion

## Introduction
This document explains the reader practice tools UI layer with a focus on two user-facing sessions and their shared controls:

- `DictationSheet` implements end-to-end sentence dictation. It seeds up to five target sentences near the current reading position, shows masked placeholders from tokenized words, compares typed text against reference tokens using longest-common-subsequence matching across normalized words, enters fix mode for missed words, and produces per-sentence scoring records that flow into wrong-sentence logging.
- `ListeningPracticeSheet` lets users configure repeat or shadowing sessions. The scheduling engine advances through sentences using explicit `play`, `gap`, `rest`, and `finished` steps, supports finite and infinite repetition modes, renders countdown timers, and drives which utterance plays using per-sentence audio anchors. It is wired into `ReaderView` through the `useListeningPractice` controller surface exposed as `start`, `stop`, `togglePause`, `replayCurrent`, `advanceNow`, `stopTakeForReview`, `toggleRecordingPlayback`, and `clearRecording`.
- Both sheets are overlaid inside the reader via `PracticeHud`, which displays mode labels, current sentence index, pass counter, recording status row, gap prompt, and session completion actions.

The explanation targets both developers who will change behavior and readers who want to understand how practice sessions stay synchronized with book audio, captions, and spaced-repetition state.

## Project Structure
The relevant implementation is split into a small practice-layer UI group under the reader feature and supporting libraries:

```mermaid
graph TB
  ReaderView["Reader View"]
  ListeningSheet["ListeningPracticeSheet"]
  DictationSheet["DictationSheet"]
  PracticeHud["PracticeHud"]
  ListenHook["useListeningPractice"]
  ListenMode["listeningMode"]
  AudioHook["useBookAudio"]
  Recorder["usePracticeRecorder"]
  DictationLib["dictation"]
  TextLib["text"]
  MistakesLib["mistakes"]
  SentenceRow["SentenceRow"]
  Models["models"]

  ReaderView --> ListeningSheet
  ReaderView --> DictationSheet
  ReaderView --> PracticeHud
  ListeningSheet --> ListenHook
  ListenHook --> ListenMode
  ListenHook --> AudioHook
  ListenHook --> Recorder
  DictationSheet --> DictationLib
  DictationSheet --> AudioHook
  DictationSheet --> TextLib
  PracticeHud --> ListenMode
  PracticeHud --> Recorder
  SentenceRow --> TextLib
  DictationSheet --> MistakesLib
  Models --> SentenceRow
```

**Diagram sources**
- [ListenerPracticeSheet.tsx:1-40](file://src/features/reader/ListeningPracticeSheet.tsx#L1-L40)
- [DictationSheet.tsx:1-40](file://src/features/reader/DictationSheet.tsx#L1-L40)
- [PracticeHud.tsx:1-30](file://src/features/reader/PracticeHud.tsx#L1-L30)
- [useListeningPractice.ts:1-45](file://src/features/reader/useListeningPractice.ts#L1-L45)
- [listeningMode.ts:1-40](file://src/features/reader/listeningMode.ts#L1-L40)
- [dictation.ts:1-30](file://src/lib/dictation.ts#L1-L30)

## Core Components
| Component | Responsibility | Key Inputs | Main Output / Side Effect |
|---|---|---|---|
| `DictationSheet` | Drives a fixed-size dictation practice loop and scores each attempt | Book ID, spoken sentence list, caption ratios, starting position, audio URL, TTS settings | Updated dictation results, missing-word list, saved word creation, phase transitions |
| `ListeningPracticeSheet` | Collects listening mode configuration before the controller starts a loop | Initial config, whether a session is already running, start hint | New `ListeningPracticeConfig` passed upward through `onStart` |
| `PracticeHud` | Renders live session progress, countdown timer, record button, and finish controls | Controller session state, total spoken count, dark-mode flag, recorder state | Calls into pause/replay/advance/stop hooks supplied by the reader view |
| `useListeningPractice` | Owns timing, audio/TTS lifecycle, gap/rest scheduling, wake lock, and cleanup | Spoken sentences, ratio estimates, audio hook, TTS options, focus/error callbacks | `ListeningPracticeController` plus `session` and `recording` state |
| `listeningMode` | Pure session-state algorithm and per-sentence audio range calculator | Configuration, spoken position, pass counter, duration or estimated range | `play`, `gap`, `rest`, or `finished` step plus exact `[startMs, endMs]` |
| `dictation` | Tokenizes expected and typed words, computes LCS accuracy, and builds Fix-mode inputs | Reference original sentence and typed text | `DictationDiff`, pass decision, missing words, and perfect-match flag |
| `mistakes` | Persists exercise mistake indexes so review modes can return to them | Lesson identifier and failing indices | LocalStorage-backed mistake map update |

## Architecture Overview
The practice tools share one design contract: UI components read reactive state and forward user events down, while low-level resources such as media playback, timers, media recorder streams, and storage live in hooks and pure modules.

```mermaid
sequenceDiagram
  participant User as "Reader User"
  participant Sheet as "ListeningPracticeSheet"
  participant Hook as "useListeningPractice"
  participant Mode as "listeningMode"
  participant Audio as "useBookAudio"
  participant Recorder as "usePracticeRecorder"
  participant Hud as "PracticeHud"

  User->>Sheet: Select Shadowing or Lặp câu, pick repeats
  Sheet->>Hook: start(config, spokenPosition)
  Hook->>Audio: playFromMs or resume MP3
  Hook->>Mode: resolveAfterListening(...)
  Mode-->>Hook: { type: rest/play/gap }
  alt Gap with auto timer
    Hook->>Recorder: startTake(spokenPosition)
    Hook->>Hud: show countdown + pass label
  else Repeat
    Hook->>Hud: advance pass number
  end
  User->>Hud: Toggle record / advance / stop / replay
  Hud->>Hook: call corresponding controller method
```

### Shared Session Shape
The listening session is modeled as an immutable-style state. Rebuilding it rather than mutating nested fields makes async timers safe to cancel:

| Field | Meaning |
|---|---|
| `config` | Selected mode, repeat count, shadow rounds, gap mode, and microphone flag |
| `spokenPosition` | Zero-based index of the sentence currently being presented |
| `pass` | Current repeat or shadow round, one-based |
| `phase` | `playing`, `gap`, `rest`, `paused`, or `finished` |
| `gapDurationMs` | Total gap window; zero means manual gap without a timer |
| `gapRemainingMs` | Time left during an auto gap countdown |
| `pausedPhase` | Snapshot of the previous phase when the session was paused |

This structure lets `PracticeHud` compute status text, mode badge, pass display, and whether the session has finished without duplicating algorithm logic.

## Detailed Component Analysis

### DictationSheet End-to-End Flow
Dictation converts reading comprehension into a short typing exercise. Its lifecycle begins at `intro`, moves to `practice` when started, and ends at `summary` when all attempts are recorded.

```mermaid
flowchart TD
  Start(["Open sheet"]) --> Intro["Show instructions"]
  Intro --> StartSession["handleStart resets results and sets phase"]
  StartSession --> SeedPositions["dictationPositions selects up to 5 positions"]
  SeedPositions --> PlayFirst["playSentenceAt(0)"]
  PlayFirst --> InputRow["Render input row for current sentence"]
  InputRow --> Submit{"User submits text"}
  Submit --> Diff["diffDictation(reference, typed)"]
  Diff --> Record["Append sentence result"]
  Record --> Passed{"Accuracy >= 0.75?"}
  Passed -->|Yes| Next["Move to next position"]
  Passed -->|No| FixOrFinish["Enter fix mode for missing words"]
  FixOrFinish --> FixSubmit{"Fix words correct?"}
  FixSubmit -->|Yes| Next
  FixSubmit -->|No| MoreFix["Retry only missing words"]
  MoreFix --> FixSubmit
  Next --> MoreSessions{"More sentences?"}
  MoreSessions -->|Yes| PlayNext["Play next seeded sentence"]
  MoreSessions -->|No| Summary["Summarize mistakes and save words"]
```

#### Seeding Exactly Five Random-like Sentences
The dictation session seeds positions from the supplied speaking-position value through `dictationPositions`. The function clamps the requested start to the available list and walks forward until it has collected at most the configured session size.

Key behaviors:

- Uses `DICTATION_SESSION_SIZE` (5) unless explicitly overridden.
- Never exceeds `totalSpoken`.
- Returns an empty list when there are no sentences to train on.
- Keeps stable references so React re-renders preserve typing state between retries.

It is more deterministic than random shuffling but still follows the same constraint: one training segment equals approximately the visible window centered at the reading cursor.

#### Scoring Using Word-Level Longest Common Subsequence
Scoring does not compare raw character strings. Instead:

1. Expected words are scanned using `WORD_PATTERN`, which matches letters, numbers, apostrophes, and hyphens.
2. Each word is normalized through `normalizeWord`, then apostrophes are stripped by `dictationNorm`.
3. A dynamic program table computes the maximum number of matched expected tokens.
4. The back-trace marks which expected and typed words belong to the subsequence.
5. Accuracy equals matched expected words divided by total expected words.
6. Passing requires accuracy at least `DICTATION_PASS_THRESHOLD` (`0.75`).
7. Perfect requires every expected word matched exactly, same token count, and every typed token matched.

The resulting diff includes per-token status arrays for both reference and typed tokens, allowing Fix mode to render only the missing words.

Complexity:

- Time is O(m × n), where m is the number of expected tokens and n is the number of typed tokens.
- Space is O(m × n) for the dynamic program matrix plus two boolean match arrays.
- For typical sentences, these dimensions remain small, so overhead stays well below rendering cost.

```mermaid
flowchart LR
  Expected["Expected tokens<br/>normalized"] --> Matrix["Dynamic-program LCS matrix"]
  Typed["Typed tokens<br/>normalized"] --> Matrix
  Matrix --> Trace["Back-trace matches"]
  Trace --> Diff["DictationDiff<br/>expected, typed, accuracy, passed"]
  Diff --> Fix["missingDictationWords()"]
```

#### Placeholder Derivation From Masked Tokens
Masked placeholders should appear next to or above each input row so learners know which tokens are required. Placeholders come directly from token scanning performed during comparison; the normalized form removes capitalization and quotation differences, while the original text retains spacing-sensitive positions needed for EWA word hints.

Recommended approach:

- Split the current sentence into tokens exactly once per submission.
- Use `DictationDiff.expected` to populate placeholders, preserving original casing and spelling for display.
- Hide the placeholder after a successful submit or when the user begins editing that row.
- Keep the `start` position attached so word lookup uses the same index as the reader highlights tokens.

#### Correct Guess Behavior Inside ReaderView
When a guess is correct, `DictationSheet` appends a result whose `passed` flag is true and its accuracy contributes positively to the summary. The reader can then treat every correct attempt as an opportunity to:

- Increment a visual score counter.
- Mark the underlying sentence as recently reviewed.
- Avoid logging it into the mistakes collection.

Because `DictationAttemptRecord` carries the full `sentence`, any future SRS weighting can reuse that object rather than reconstructing context from identifiers alone.

#### Fix Mode and Retry Loop
Fix mode narrows the problem. On a failed attempt, the sheet:

1. Pauses active playback and stops speech synthesis.
2. Computes the LCS difference and appends it to `results`.
3. Builds a filtered list containing only expected tokens marked `missing`.
4. Shows one input per missing token.
5. Accepts normalized equality for each individual token.
6. Advances only when all missing tokens pass.
7. Retains replay counters only for the primary attempt; Fix mode focuses purely on correcting gaps.

If the user exhausts replays or fails repeatedly, they must keep retyping the missing tokens until every one matches. This guarantees complete retention of missed words before moving forward.

#### Writing Wrong-Sentence Logging and Updating Word State
Wrong content can propagate into two complementary systems:

- **Mistake logging:** Call `recordMistakes` with the lesson identifier and failing sentence positions. The store deduplicates, normalizes, sorts, and writes everything to localStorage. Empty lists clear the entry rather than leaving a dangling array.
- **Word state update:** Missing words should be converted into `SavedWord` objects using `createSavedWord`, which initializes FSRS-compatible fields such as `nextReviewAt`, `intervalDays`, and `easeFactor`. Add those records to the saved-word collection and surface them in the reader so repeated failures influence future word coverage and spaced-repetition scheduling.

Note that the public API exposed here is sentence-index based. If your integration uses `dictation`'s `DictationDiff.tokensDiff` style shape, normalize it into `{ sentenceId, correct, tokensDiff, attempts }` for higher-level analytics before calling `recordMistakes`.

```mermaid
flowchart TD
  Failed["Failed dictation attempt"] --> Extract["Extract missing expected words"]
  Extract --> SavedWords["createSavedWord for each unique miss"]
  SavedWords --> SaveCaller["onSaveWrongWords -> book vocabulary"]
  Failed --> Positions["Failing positions for this lesson"]
  Positions --> Log["recordMistakes(lessonId, positions)"]
  SaveCaller --> UpdateSrs["FSRS metadata updated by vocabulary subsystem"]
  Log --> ReviewModes["Ôn câu sai later"]
```

#### Code Examples for Dictation
- Starting a dictation session with exactly five sentences begins at the provided index and immediately plays the first target through either `playFromMs(audioStart)` or TTS fallback. See `handleStart` and `playSentenceAt` inside `DictationSheet`.
- Comparing typed text against the target sentence returns a scoring object that includes correct word count, normalized token arrays, pass status, and perfect-flag details through `diffDictation` in `dictation.ts`.
- Incrementing the score on a correct guess should happen right after the result is appended and `diff.passed` is confirmed.
- Persisting mistakes should use the lesson identifier returned by the reader along with the current `currentIndex` through `recordMistakes` in `mistakes.ts`.

### Listening Practice Scheduling
Listening practice turns passive playback into repeatable drills. `ListeningPracticeSheet` collects mode, repetition count, shadow-rounds, gap preference, and recording preference, then delegates timing to `useListeningPractice`.

```mermaid
stateDiagram-v2
  [*] --> Playing
  Playing --> Gap : "Shadowing gap requested"
  Playing --> Rest : "Repeat pass remaining"
  Playing --> Finished : "All passes and sentences completed"
  Rest --> Playing : "Start next repeat"
  Gap --> Playing : "Automatic gap ends or user clicks Advance Now"
  Gap --> Playing : "Manual gap, user clicks Advance Now"
  Playing --> Paused : "Toggle pause"
  Paused --> Playing : "Resume"
  Playing --> Finished : "User stops session"
```

#### Repeat-N Versus Infinite Mode
For the repeat mode, pass limits come from `getListeningPassLimit`. A literal number gives a bounded cycle; `"infinite"` yields `Infinity`, which keeps returning `Rest` and re-playing the current sentence until the user presses Stop. The limit never silently wraps around because `resolveAfterListening` compares the current pass against the parsed limit before advancing.

Practical implications:

- Finite repetition is useful for short pronunciation warm-ups.
- Infinite repetition is appropriate for immersive listening where the learner controls when to stop.
- Display formatting distinguishes infinite mode from numeric `pass/limit` output.

#### Scheduled Index Advancement
Index movement is not driven by arbitrary timeouts. The schedule is derived from explicit steps:

| Step type | Transition rule |
|---|---|
| `play` | Resets `playing`, updates spoken position, increments pass when moving to the next sentence, and calls `beginPlaying`. |
| `rest` | Waits a short constant interval before playing the same sentence again. |
| `gap` | Enters shadowing gap, optionally starts recording, and waits either manually or automatically. |
| `finished` | Clears timers, pauses audio, releases the recording session, and commits `finished`. |

The last spoken position is computed from the current spoken list length. This prevents overshooting chapters that were trimmed or filtered into the listener's window.

#### Timer Display With Remaining and Total Duration
Gap display combines three values:

- `gapDurationMs`: total window for the active gap.
- `gapRemainingMs`: interval-driven remainder.
- `countdownSeconds`: rounded ceiling used for user-facing seconds.

A progress bar width is computed from `gapRemainingMs / gapDurationMs`, clamped between 0 and 1. Manual gaps have zero total time and therefore no automated progress animation; they instead show waiting instructions until the user presses Continue.

For the repeat mode's overall duration, listeners should derive approximate elapsed time from `(pass × listenedDurationMs) + currentGapTime` if they want total vs remaining. No absolute wall-clock deadline exists because repeat cycles do not have a single fixed endpoint.

```mermaid
flowchart TD
  Compute["gapRemainingMs and gapDurationMs"] --> Seconds["Math.ceil(seconds)"]
  Compute --> Ratio["Clamp ratio between 0 and 1"]
  Seconds --> Label["Countdown label"]
  Ratio --> Bar["Animated progress width"]
```

#### Repeat-Count Input Binding
Repeat count is bound locally in `ListeningPracticeSheet` through a setter that copies the current configuration and replaces only `repeatCount`. Validated numeric values are accepted; non-finite or unsupported values revert to defaults through `normalizeListeningPracticeConfig`. The selected option is displayed using predefined constants rather than ad-hoc buttons, keeping future mode additions aligned.

#### Playback Control Hooks
`useListeningPractice` exposes the following controller methods for controlling playback within `ReaderView`:

| Hook | Behavior |
|---|---|
| `start(config, spokenPosition)` | Validates indices, resets timers and recording, optionally prepares microphone, and begins playback. |
| `togglePause()` | Pauses playback, captures countdown state, and freezes recording timing when applicable. |
| `replayCurrent()` | Cancels the current recording take and restarts from the same sentence and pass. |
| `advanceNow()` | Finishes the active gap and resumes the schedule without restarting automatic counting. |
| `stop()` | Increments run guards, clears wait timers, pauses audio, releases recording, and nulls session state. |
| `stopTakeForReview()` | Completes the recording mid-gap without advancing — see section 6. |
| `toggleRecordingPlayback()` | Plays or stops the last recorded take while temporarily pausing the session if necessary. |
| `clearRecording()` | Stops playback, revokes the recorded blob URL, and removes the last take. |

All hooks increment `runRef.current` or another version counter so stale asynchronous handlers skip stale UI commits.

#### Audio Anchors That Decide Which Utterance Plays
`getSentenceAudioRange` computes the boundaries for each spoken sentence. When playmap data exists, the start comes from `audioStart`; otherwise the estimate uses `sentenceRatios[spokenPosition]`. The end uses `audioEnd` when available and bounded by the next sentence's start. If earlier books lack `audioEnd`, the range degrades gracefully to the next start or to the end of the audio file.

The practical rule is therefore:

- Prefer true caption anchors for accurate utterance windows.
- Fall back to proportional ratios when playmaps are missing.
- Avoid leaking sound into the next sentence by capping `endMs` at the next start.
- Let `useListeningPractice` capture actual elapsed TTS duration when MP3 anchors are unavailable.

```mermaid
flowchart LR
  Sentence["SpokenSentenceItem"] --> HasAudioStart{"Has audioStart?"}
  HasAudioStart -->|Yes| UseStart["Use audioStart"]
  HasAudioStart -->|No| EstimateStart["Estimate via sentenceRatios[]"]
  EstimateStart --> Range["SentenceAudioRange"]
  HasAudioStart --> Range
  Range --> HasAudioEnd{"Has audioEnd?"}
  HasAudioEnd -->|Yes| BoundEnd["Bound by next audioStart"]
  HasAudioEnd -->|No| UseNextOrFileEnd["Use next start or file end"]
```

#### Concrete Code Examples for Listening Practice
- Start a listening loop with three repeats: pass `mode: "repeat"` and `repeatCount: 3`. The controller calculates the pass limit as three and transitions through `rest` before finishing.
- Start shadowing with an automatic ten-second gap: pass `mode: "shadowing"`, `shadowRounds: 3`, and `shadowGapMode: "auto"`. The controller computes a gap proportional to the measured listened duration.
- Replay the current sentence: invoke `replayCurrent()` from `PracticeHud`'s replay handler; it cancels the in-progress recording take before beginning.
- Pause and resume mid-countdown: `togglePause()` captures the remaining milliseconds and `resume()` recalculates the delay from `deadlineRef`.

### PracticeHud Overlay
`PracticeHud` is the visible overlay for an active reader session. It derives almost all presentation from `session.config`, `session.phase`, `session.gapRemainingMs`, and recorder state.

Key responsibilities:

- Displays mode label, current sentence index, and pass counter.
- Renders gap countdown or manual-gap instruction.
- Shows recording status and allows toggling playback of the latest take.
- Provides Restart Finished and Close buttons after completion.
- Emits accessibility text including mode, sentence index, pass label, status, and recording note.

Because the HUD reads a flat session object, it cannot become inconsistent with the controller without additional source-of-truth checks. It does not own timers or intervals itself; it is strictly presentational.

```mermaid
classDiagram
  class PracticeHud {
    +boolean isInfinite
    +boolean isFinished
    +boolean isPaused
    +boolean isAutoGap
    +number countdownSeconds
    +render()
  }

  class ListeningPracticeSession {
    +ListeningPracticeConfig config
    +number spokenPosition
    +number pass
    +string phase
    +number gapDurationMs
    +number gapRemainingMs
    +string pausedPhase
  }

  class PracticeRecordingState {
    +string phase
    +string error
    +RecordingTake lastTake
    +boolean playingTake
  }

  PracticeHud --> ListeningPracticeSession : "reads"
  PracticeHud --> PracticeRecordingState : "reads"
```

## Shadowing Stop-Recording Interaction
When shadowing reaches the gap turn, the user is given a second chance to commit the recording they were just making without advancing to the next sentence. This preserves the gap state so the learner can listen to their take before deciding when to continue.

The behavior consists of three coordinated changes:

1. `useListeningPractice.stopTakeForReview()` commits the current recording through `finishTake()`, clears the active wait timer, and writes back a new session with `gapDurationMs` and `gapRemainingMs` set to `0`. It guards against being called outside the `gap` phase.
2. `PracticeHud.onStopRecording` receives the prop `onStopRecording`, rendered as a `Dừng thu âm` button alongside the existing `Tiếp ngay` button. The button is shown only when `isGap && !isPaused && captureBusy`, where `captureBusy` is true whenever `recording.phase` is `recording` or `paused`.
3. The manual-gap status line switches between three branches:

| Condition | Prompt |
|---|---|
| Recording busy (`captureBusy`) | "Nhại xong thì bấm Dừng thu âm để nghe lại" |
| Existing take available | "Nghe lại bản ghi rồi bấm Tiếp ngay" |
| Idle manual gap | "Bạn nhại xong thì bấm Tiếp ngay" |

Setting `gapDurationMs` and `gapRemainingMs` to `0` stops the automated countdown and moves the HUD into a manual-wait display: the progress bar disappears, no `countdownSeconds` value is shown, and the user must press `Tiếp ngay` to resume the schedule. This is what makes `Dừng thu âm` behave like a commit-only action rather than a "continue to next sentence" action.

`ReaderView` wires the prop directly:

```tsx
// practiceApi.stopTakeForReview flows straight into PracticeHud.onStopRecording
<PracticeHud
  ...
  onAdvanceNow={practiceApi.advanceNow}
  onStopRecording={practiceApi.stopTakeForReview}
  ...
/>
```

This is a deliberate pairing with `advanceNow`: both finish the recording, but `advanceNow` also advances to the next sentence according to `resolveAfterShadowingGap`, whereas `stopTakeForReview` deliberately leaves `spokenPosition` untouched.

The unit tests confirm the rendering intent:

- While recording, both `Dừng thu âm</button>` and `Tiếp ngay</button>` must be present, and the playback row must not exist.
- After a take is captured, `Nghe bản ghi</button>` must be present and `Dừng thu âm</button>` must be absent.
- During the `playing` phase neither gap button should appear.

```mermaid
flowchart TD
  GapStart["Gap entered, recorder.startTake()"] --> Busy["captureBusy = true"]
  Busy --> Prompt1["Prompt: Nhại xong thì bấm Dừng thu âm để nghe lại"]
  Busy --> Button1["Dừng thu âm + Tiếp ngay visible"]
  Busy --> TakeCommit{"User presses Dừng thu âm?"}
  TakeCommit -->|Yes| Commit["finishTake() + gapDurationMs=0 + gapRemainingMs=0"]
  Commit --> Prompt2["Prompt: Nghe lại bản ghi rồi bấm Tiếp ngay"]
  Commit --> Button2["Nghe bản ghi replaces Dừng thu âm"]
  TakeCommit -->|No| StillBusy["Remain in gap with countdown or manual wait"]
  Prompt2 --> Advance{"User presses Tiếp ngay?"}
  Advance -->|Yes| NextStep["advanceNow -> resolveAfterShadowingGap"]
```

**Section sources**
- [useListeningPractice.ts:240-260](file://src/features/reader/useListeningPractice.ts#L240-L260)
- [useListeningPractice.ts:500-520](file://src/features/reader/useListeningPractice.ts#L500-L520)
- [PracticeHud.tsx:60-90](file://src/features/reader/PracticeHud.tsx#L60-L90)
- [PracticeHud.tsx:270-310](file://src/features/reader/PracticeHud.tsx#L270-L310)
- [ReaderView.tsx:1828-1837](file://src/features/reader/ReaderView.tsx#L1828-L1837)
- [PracticeHud.test.tsx:36-76](file://src/features/reader/PracticeHud.test.tsx#L36-L76)

## Dependency Analysis

```mermaid
graph LR
  DictationSheet --> DictionLib["dictation.ts"]
  DictationSheet --> TextLib["text.ts"]
  DictationSheet --> MistakesLib["mistakes.ts"]
  DictationSheet --> ListenMode["listeningMode.ts"]
  DictationSheet --> SentenceRow
  ListeningSheet --> ListenMode
  ListeningSheet --> ListenHook["useListeningPractice.ts"]
  ListenHook --> ListenMode
  ListenHook --> RecorderHook["usePracticeRecorder.ts"]
  ListenHook --> AudioHook["useBookAudio"]
  PracticeHud --> ListenMode
  PracticeHud --> RecorderHook
  SentenceRow --> Tokenizer["tokenizer.ts"]
  AllModels["types/models.ts"] --> SentenceRow
  AllModels --> DictationLib
  ReaderView --> DictationSheet
  ReaderView --> ListeningSheet
  ReaderView --> PracticeHud
  ReaderView --> ListenHook
```

**Diagram sources**
- [DictationSheet.tsx:1-40](file://src/features/reader/DictationSheet.tsx#L1-L40)
- [ListeningPracticeSheet.tsx:1-30](file://src/features/reader/ListeningPracticeSheet.tsx#L1-L30)
- [useListeningPractice.ts:1-30](file://src/features/reader/useListeningPractice.ts#L1-L30)
- [ReaderView.tsx:57-65](file://src/features/reader/ReaderView.tsx#L57-L65)

### Coupling Notes
- `listeningMode.ts` has no dependencies on UI state, making it safely testable and reusable by other features.
- `useListeningPractice.ts` depends on `listeningMode` and the audio/recorder primitives but never imports reader views directly.
- `DictationSheet` imports `dictation`, `text`, and `mistakes`, but does not call `mistakes` directly in the excerpt shown; integrators should route through `onSaveWrongWords` or `recordMistakes` depending on whether they track words or exercises.
- `SentenceRow` depends on tokenizer output and `models.Sentence`; it remains focused on rendering and word highlighting.
- `ReaderView` is the single integration point: it obtains `practiceApi` through `useListeningPractice`, forwards `practiceApi.stopTakeForReview` to `PracticeHud.onStopRecording`, and launches `DictationSheet` through `openDictationSheet` passing `spokenSentences`, `sentenceRatios`, and `activeSentenceIndex`.

### Risk Areas
- `DictationSheet` owns local phase and fix-state. If multiple sentences are rendered simultaneously, ensure the keyed input rows are isolated by sentence id and index to avoid cross-input interference.
- Timer cleanup is centralized in `useListeningPractice.clearWait`. Any new background task owned by a sheet must also respect `mountedRef`, `runRef`, or a dedicated abort guard.
- Mixing MP3 and TTS paths increases boundary detection complexity; rely on `getSentenceAudioRange` and the requestAnimationFrame boundary check rather than assuming equal durations.
- `stopTakeForReview` intentionally mutates `gapDurationMs`/`gapRemainingMs` to `0` rather than ending the gap. Ensure callers expecting the phase to change after pressing `Dừng thu âm` account for the fact that `phase` remains `gap`.

## Performance Considerations
- Tokenizing and computing LCS happens only on submit, not on every keystroke. Debounce or disable submit while empty input is detected.
- The dynamic programming matrix grows quadratically with token counts. Long titles or headings should not normally enter dictation, but sanitizing inputs prevents pathological cases.
- `requestAnimationFrame` boundary detection runs only while `audio.playing` is true and the session is in `playing` phase. Cancel the frame on unmount or phase change.
- Timer tick resolution uses a 100 ms interval. Visual smoothness can improve if CSS transition duration matches, but accuracy for decision-making remains anchored to the absolute deadline stored in `deadlineRef`.
- Microphone preparation returns a promise cached in `preparePromiseRef`. This avoids multiple `getUserMedia` prompts across parallel calls and rapid retry.
- `stopTakeForReview` performs minimal work: it clears one wait timer, finishes the take, and commits a shallow copy of the session. It does not re-resolve the schedule, so shadowing latency stays negligible compared to audio playback.

## Troubleshooting Guide

### No Microphone Permission Blocks Recording
`usePracticeRecorder.prepare` rejects or returns false when `mediaDevices.getUserMedia` throws. The resulting state becomes an error phase with a localized message generated by `describeMicrophoneError`. The session itself continues because listening and dictation do not require recording.

Mitigation:

- Show the error only when recording is enabled.
- Explain that audio practice still works without the microphone.
- Retry prepare after permission changes without re-requesting the stream unnecessarily.

### Recorder Not Supported on Web
Preparation guards detect missing `MediaRecorder` or missing `mediaDevices`. The component treats this as graceful degradation and keeps the listener usable.

Behavior to expect:

- Recording is disabled rather than crashing.
- Error message states the device lacks recording support.
- Session progress proceeds normally.

### Audio Timing Drift Between Caption Timestamps and TTS Playback
MP3-based sessions use `audioStart`/`audioEnd`. TTS fallback relies on measuring `performance.now()` before and after `speakWithSettings`. Two drift risks exist:

1. TTS speaks slower or faster than the caption suggests.
2. `timeupdate` may arrive slightly late for final boundary detection.

The implementation addresses this by:

- Capturing actual TTS elapsed time instead of inferring it from words.
- Using `requestAnimationFrame` near the calculated end to snap to the real boundary.
- Returning early if the current session, spoken position, or pass changed before committing the boundary.
- Checking `audio.ended` as an escape hatch for files that finish before the frame check completes.

Additional hardening:

- Clamp `endMs` at the next sentence start so overlapping playmaps do not leak into the next utterance.
- Pause active playback before committing the listening end callback.

### Resetting State When the Chapter Changes Mid-Session
Changing chapters invalidates `spokenSentences`, `sentenceRatios`, and possibly `audioUrl`. Callers must:

- Stop the session explicitly if navigation is about to swap chapters.
- Clear any pending timeouts and intervals through `stop()` or `clearWait()`.
- Release the recording session so the microphone stream is stopped.
- Avoid relying solely on `componentDidUnmount`; React StrictMode can trigger repeated lifecycles in development.

The controller already handles most internal cleanup, but external side effects such as reader scroll state, highlight maps, and SRS summaries must react to `session` becoming `null`.

### Cleanup of Timers and Intervals on Unmount
Two cleanup paths matter:

1. `clearWait()` cancels `timerRef` and `tickRef`, clears the deadline, and increments the wait sequence so running intervals ignore subsequent ticks.
2. The main effect sets `mountedRef.current = false` and increments version counters. This guards async TTS errors, recorder callbacks, and stale `setSession` calls.

Best practice for new background tasks:

- Store timers and intervals in refs.
- Cancel them inside the corresponding cleanup function.
- Compare ref versions or sequence numbers before acting on async results.
- Do not place long-lived listeners on globals without attaching a removal callback.

### Stop-Recording Leaves a Stale Countdown
The only way `stopTakeForReview` affects display is by setting `gapDurationMs` and `gapRemainingMs` to `0`. If the progress bar still shows non-zero width after pressing `Dừng thu âm`, verify that `onStopRecording` is bound to `practiceApi.stopTakeForReview` rather than `advanceNow`, and that `PracticeHud` re-reads the updated session object. A common cause is binding the prop to a different controller instance than the one `useListeningPractice` returns.

### Manual Gap Does Not Advance After Recording Is Committed
`stopTakeForReview` does not advance `spokenPosition`. If the expectation is that the session moves on automatically, the correct action is `advanceNow` instead. The distinction is intentional and tested separately for the `recording` versus `idle` capture states.

## Conclusion
The practice tools follow a clean separation: pure scheduling lives in `listeningMode`, audio and timing orchestration lives in `useListeningPractice`, recording lifecycle lives in `usePracticeRecorder`, scoring lives in `dictation`, and persistence lives in `mistakes` plus the saved-word model. `DictationSheet` and `ListeningPracticeSheet` are present-focused wrappers that receive configuration and delegate control flow, while `PracticeHud` renders session state without owning platform-side resources.

The recent shadowing extension adds `stopTakeForReview` as a sibling of `advanceNow` on the controller surface: it commits the recording without changing the current sentence, zeroes out the gap counters so the automated countdown stops, and shifts `PracticeHud` from `captureBusy` → `take` default prompt flow accordingly. Tests assert both the presence of `Dừng thu âm` while recording and its replacement by `Nghe bản ghi` once a take is captured.

For future work, the most valuable additions would be:

- An explicit `tokensDiff` field added to `DictationAttemptRecord` if analysis must track mismatches beyond `accuracy`.
- A deliberate mapping between failed sentences and FSRS `WordReviewLog` entries so repeated failures shift stability and scheduled intervals.
- An exported `startListeningLoop({ repeats })` helper for tests and demo pages, built directly from the existing `start` contract.
- A normalized `ScoreEntry` type wrapping `{ sentenceId, correct, tokensDiff, attempts }` so both dictation and future practice types align at the integration boundary.