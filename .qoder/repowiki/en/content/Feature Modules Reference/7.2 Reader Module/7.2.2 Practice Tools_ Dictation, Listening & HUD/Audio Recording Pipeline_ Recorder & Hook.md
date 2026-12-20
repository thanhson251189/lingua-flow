# Audio Recording Pipeline: Recorder & Hook

<cite>
**Referenced Files in This Document**
- [practiceRecorder.ts](file://src/features/reader/practiceRecorder.ts)
- [usePracticeRecorder.ts](file://src/features/reader/usePracticeRecorder.ts)
- [listeningMode.ts](file://src/features/reader/listeningMode.ts)
- [useListeningPractice.ts](file://src/features/reader/useListeningPractice.ts)
- [PracticeHud.tsx](file://src/features/reader/PracticeHud.tsx)
- [platform.ts](file://src/lib/platform.ts)
- [stt.ts](file://src/lib/stt.ts)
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
10. [Appendices](#appendices)

## Introduction
This document explains the Reader audio recording pipeline used by the Shadowing / Listening practice flow. It covers the recorder implementation that captures microphone audio around configured `audioStart` / `audioEnd` anchor boundaries, the React hook that ties recording to component lifecycle, and the platform branching between Web Speech STT fallback and the Android native recognizer via Capacitor's `SpeechRecognizerPlugin`.

The goal is to help developers and non-developers alike understand how microphone access is requested, how audio bytes are buffered, how the recorded segment is trimmed to an anchor window and exported as a Blob, and how the public API surfaces state and cleanup guarantees for safe unmounting.

## Project Structure
The recording-related code lives under `src/features/reader` with cross-cutting platform and STT helpers under `src/lib`:

```mermaid
graph TB
    subgraph "Reader Feature"
        PracticeHud["PracticeHud.tsx"]
        UseList["useListeningPractice.ts"]
        ListMode["listeningMode.ts"]
        UseRec["usePracticeRecorder.ts"]
        RecMod["practiceRecorder.ts"]
    end

    subgraph "Library"
        Platform["platform.ts"]
        Stt["stt.ts"]
    end

    PracticeHud --> UseList
    UseList --> UseRec
    UseList --> ListMode
    UseRec --> RecMod
    UseRec --> Platform
    Stt --> Platform
    UseList --> Stt
```

**Diagram sources**
- [PracticeHud.tsx:1-60](file://src/features/reader/PracticeHud.tsx#L1-L60)
- [useListeningPractice.ts:1-40](file://src/features/reader/useListeningPractice.ts#L1-L40)
- [usePracticeRecorder.ts:1-40](file://src/features/reader/usePracticeRecorder.ts#L1-L40)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [stt.ts:1-80](file://src/lib/stt.ts#L1-L80)

**Section sources**
- [PracticeHud.tsx:1-60](file://src/features/reader/PracticeHud.tsx#L1-L60)
- [useListeningPractice.ts:1-40](file://src/features/reader/useListeningPractice.ts#L1-L40)
- [usePracticeRecorder.ts:1-40](file://src/features/reader/usePracticeRecorder.ts#L1-L40)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [stt.ts:1-80](file://src/lib/stt.ts#L1-L80)

## Core Components
Two modules form the recorder layer:

- **`practiceRecorder.ts`** — pure helpers for choosing a supported MIME type, describing microphone errors into Vietnamese UX strings, and formatting recorded duration. These are intentionally side-effect free.
- **`usePracticeRecorder.ts`** — the React hook that owns the `MediaStream`, `MediaRecorder`, chunk buffer, playback element, and all timers, exposing `state`, `prepare`, `startTake`, `finishTake`, `cancelTake`, `pauseTake`, `resumeTake`, `playLastTake`, `stopPlayback`, `clearLastTake`, and `releaseSession`.

A third module, **`listeningMode.ts`**, computes the shadowing gap timing based on the actually played sentence duration and exposes the `getShadowingGapMs` helper used to schedule when the user should speak after hearing the target utterance. This is where `audioStart` / `audioEnd` anchors ultimately inform the buffer window: the gap duration derived from the played duration tells the UI when to open and close the recording window so that only the relevant speech is captured.

**Section sources**
- [practiceRecorder.ts:1-56](file://src/features/reader/practiceRecorder.ts#L1-L56)
- [usePracticeRecorder.ts:1-80](file://src/features/reader/usePracticeRecorder.ts#L1-L80)
- [listeningMode.ts:1-140](file://src/features/reader/listeningMode.ts#L1-L140)

## Architecture Overview
The recording pipeline has three cooperating layers:

1. **Audio capture layer** — `usePracticeRecorder` requests a single mono audio stream (`getUserMedia`) and hands it to a `MediaRecorder` instance. Chunks arrive in `ondataavailable`. The hook records `spokenPosition`, elapsed start time, and pause accumulators.
2. **Timing / anchor layer** — `listeningMode.ts` computes `getShadowingGapMs(listenedDurationMs)` which scales the actual spoken length by a ratio, clamped to `MIN_SHADOWING_GAP_MS` / `MAX_SHADOWING_GAP_MS`. `resolveAfterListening` returns a `{ type: "gap", gapDurationMs }` step. `useListeningPractice` drives the interval timers that close the recording window once the gap elapses or the user taps "Tiếp ngay".
3. **Export layer** — on `recorder.onstop`, the hook builds a `Blob` from the collected chunks, validates that at least ~400ms was captured, creates an object URL, and publishes it via `state.lastTake`.

```mermaid
sequenceDiagram
    participant UI as "PracticeHud / useListeningPractice"
    participant Hook as "usePracticeRecorder"
    participant OS as "Browser / MediaDevices"
    participant Rec as "MediaRecorder"
    participant Mode as "listeningMode (gaps)"

    UI->>Hook: prepare()
    Hook->>OS: getUserMedia({audio})
    OS-->>Hook: MediaStream (mono)
    Hook->>Hook: save streamRef, phase=idle

    UI->>Hook: startTake(spokenPosition)
    Hook->>Rec: new MediaRecorder(stream, mimeType?)
    Hook->>Rec: start(250)  // chunk every 250ms
    Rec-->>Hook: ondataavailable(Blob chunk)
    Hook->>Hook: push chunk -> chunksRef

    Mode->>UI: getShadowingGapMs(listenedDurationMs)
    UI->>Hook: finishTake()
    Hook->>Rec: stop()
    Rec-->>Hook: onstop
    Hook->>Hook: blob = Blob(chunks, type)
    Hook->>Hook: validate size/duration >= 400ms
    Hook-->>UI: state.lastTake {url, durationMs, spokenPosition}
```

**Diagram sources**
- [usePracticeRecorder.ts:80-320](file://src/features/reader/usePracticeRecorder.ts#L80-L320)
- [listeningMode.ts:140-222](file://src/features/reader/listeningMode.ts#L140-L222)
- [useListeningPractice.ts:120-200](file://src/features/reader/useListeningPractice.ts#L120-L200)

## Detailed Component Analysis

### `practiceRecorder.ts` — Helpers Only
This module exports:

- `RECORDER_MIME_CANDIDATES` — ordered list `"audio/webm;codecs=opus"`, `"audio/webm"`, `"audio/mp4"`, `"audio/ogg;codecs=opus"`.
- `chooseRecorderMimeType(isSupported)` — returns the first MIME the browser reports as supported, or `""` so the browser chooses a default. Throws are swallowed inside the loop because some WebViews throw rather than return `false` for unsupported types.
- `describeMicrophoneError(error)` — maps `NotAllowedError` / `PermissionDeniedError` / `SecurityError` to a "mic permission not granted" message, `NotFoundError` / `DevicesNotFoundError` to "no mic found", `NotReadableError` / `TrackStartError` to "mic busy", and `OverconstrainedError` to "mic incompatible". All messages are Vietnamese UX strings and never abort the learning session.
- `formatRecordingDuration(durationMs)` — formats milliseconds to `"M:SS"` and safely handles `NaN`/negative values.

These functions have no external dependencies and are fully covered by tests in `practiceRecorder.test.ts`.

**Section sources**
- [practiceRecorder.ts:1-56](file://src/features/reader/practiceRecorder.ts#L1-L56)
- [practiceRecorder.test.ts:1-45](file://src/features/reader/practiceRecorder.test.ts#L1-L45)

### `usePracticeRecorder.ts` — The Recorder Hook
The hook returns a controller typed as `PracticeRecorderController`, whose `state` is `PracticeRecordingState`.

| Member | Type / Signature | Return Value | Notes |
| --- | --- | --- | --- |
| `state.phase` | `"idle" \| "requesting" \| "recording" \| "paused" \| "error"` | read-only | Tracks the current lifecycle point |
| `state.error` | `string \| null` | read-only | Human-friendly Vietnamese message or `null` |
| `state.lastTake` | `RecordingTake \| null` | read-only | `{ url, durationMs, spokenPosition }` |
| `state.playingTake` | `boolean` | read-only | Whether the last take is being played back |
| `prepare()` | `() => Promise<boolean>` | `true` if stream opened, `false` otherwise | Guarantees idempotency via `preparePromiseRef`; rejects with UX error when media APIs missing |
| `startTake(spokenPosition: number)` | `void` | none | Creates `MediaRecorder`, attaches handlers, calls `start(250)` |
| `finishTake()` | `void` | none | Calls `recorder.stop()` unless already inactive |
| `cancelTake()` | `void` | none | Increments sequence, sets discard flag, forces idle |
| `pauseTake()` | `void` | none | Tries `pause()`; falls back to `"recording"` if WebView does not support it |
| `resumeTake()` | `void` | none | Resumes and updates `pausedTotalRef` |
| `playLastTake()` | `void` | none | Creates `<audio>` from `lastTake.url` |
| `stopPlayback()` | `void` | none | Pauses and nulls out playback ref |
| `clearLastTake()` | `void` | none | Stops playback, revokes object URL, clears state |
| `releaseSession(clearLast?: boolean)` | `(clearLast?) => void` | none | Releases recorder, tracks, playback, optional clear of lastTake |

Key internal mechanics:

- **Single stream per session** — `streamRef` holds one `MediaStream`; `prepare()` reuses it across takes so the permission prompt appears only once. Tracks are stopped via `stopStreamTracks()`.
- **Sequence numbering** — `takeSeqRef` is incremented before every cancel/finalize/unmount action, so stale `onstop` callbacks from a replaced recorder cannot overwrite state belonging to a newer take.
- **Discard flag** — `discardRef` distinguishes intentional cancellation from a genuine completed take in `onstop`.
- **Elapsed accounting** — `elapsedMs()` reads `startedAtRef`, `pausedAtRef`, `pausedTotalRef` and returns max(0,...), so pausing is subtracted out.
- **Chunk buffer** — `chunksRef` accumulates `Blob` pieces in memory. A zero-size or <400 ms result produces an error instead of a take.
- **Object URL lifetime** — `lastUrlRef` stores the `URL.createObjectURL` value; `revokeLastUrl()` frees it and `releaseSession(clearLast=true)` explicitly revokes.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> requesting : prepare()
    requesting --> idle : media available
    requesting --> error : getUserMedia rejected
    idle --> recording : startTake(pos)
    recording --> paused : pauseTake()
    paused --> recording : resumeTake()
    recording --> idle : finishTake() / success
    recording --> error : recorder.onerror
    paused --> idle : cancelTake() / finishTake()
    error --> idle : retry / prepare()
    idle --> idle : releaseSession(true) clears lastTake
```

**Diagram sources**
- [usePracticeRecorder.ts:80-489](file://src/features/reader/usePracticeRecorder.ts#L80-L489)

#### Lifecycle Cleanup Guarantee
A single `useEffect(..., [])` mounts once and installs a cleanup function that, in order, increments the sequence, flips the discard flag, stops any running recorder, releases playback event handlers, pauses the audio element, stops every track of the retained stream, and finally revokes the pending object URL. Because it runs only once, it is the canonical "kill switch" that prevents leaks on component unmount.

```mermaid
flowchart TD
    Start(["useEffect mount"]) --> Guard["mountedRef = true"]
    Guard --> Cleanup["onUnmount"]
    Cleanup --> IncSeq["takeSeqRef++"]
    IncSeq --> SetDiscard["discardRef = true"]
    SetDiscard --> StopRec["recorder.stop() if active"]
    StopRec --> StopAudio["pause + null events"]
    StopAudio --> StopTracks["stream.getTracks().forEach(t=>t.stop())"]
    StopTracks --> Revoke["revokeLastUrl()"]
    Revoke --> End(["Fully released"])
```

**Diagram sources**
- [usePracticeRecorder.ts:420-470](file://src/features/reader/usePracticeRecorder.ts#L420-L470)

**Section sources**
- [usePracticeRecorder.ts:1-80](file://src/features/reader/usePracticeRecorder.ts#L1-L80)
- [usePracticeRecorder.ts:80-320](file://src/features/reader/usePracticeRecorder.ts#L80-L320)
- [usePracticeRecorder.ts:320-470](file://src/features/reader/usePracticeRecorder.ts#L320-L470)

### Anchor-Based Timing With `listeningMode.ts`
The anchor concept flows through `listeningMode.ts`:

- `getShadowingGapMs(listenedDurationMs)` clamps the scaled duration (`duration * SHADOWING_GAP_RATIO`) between `MIN_SHADOWING_GAP_MS` (2000 ms) and `MAX_SHADOWING_GAP_MS` (20000 ms). For non-finite or non-positive input it returns the minimum.
- `resolveAfterListening(config, position, pass, last, listenedDurationMs)` returns `{ type: "gap", gapDurationMs }` for Shadowing mode, letting `useListeningPractice` open the microphone during that window.
- `resolveAfterShadowingGap(...)` decides whether to advance the next round or move to the next sentence.

When real MP3 data is present, sentences carry `audioStart` / `audioEnd`. When absent, ratios are used. Either way, the measured `listenedDurationMs` becomes the anchor that determines how long the user gets to repeat.

```mermaid
flowchart TD
    In([listenedDurationMs]) --> Finite{"Number.isFinite && > 0?"}
    Finite -->|No| Min["return MIN_SHADOWING_GAP_MS (2000)"]
    Finite -->|Yes| Scale["min(MAX, max(MIN, round(duration * 1.3)))"]
    Scale --> Out([gapDurationMs])
```

**Diagram sources**
- [listeningMode.ts:140-190](file://src/features/reader/listeningMode.ts#L140-L190)

**Section sources**
- [listeningMode.ts:1-222](file://src/features/reader/listeningMode.ts#L1-L222)

### Platform Branching: Web Speech STT vs Android Native Recognizer
`src/lib/stt.ts` exposes `isSpeechRecognitionSupported()` and `startSpeechRecognition(options)`. Decision logic:

- `isNativeSpeechAvailable()` returns `Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("SpeechRecognizer")`.
- If native is available, `startSpeechRecognition` calls `NativeSpeechRecognizer.startListening({ lang })`, optionally wires a `partialResult` listener via `addListener`, and races the listen task against a configurable timeout (`DEFAULT_TIMEOUT_MS = 12000`).
- Otherwise it instantiates the Web Speech API constructor obtained through `getWebSpeechCtor()` (which falls back between `window.SpeechRecognition` and `window.webkitSpeechRecognition`). Errors are mapped via `mapWebSpeechError` for `not-allowed`, `service-not-allowed`, `audio-capture`, `network`, `no-speech`.
- Both paths return `SpeechRecognitionHandle` with `{ promise, stop }`.

`platform.ts` is the minimal gate: `isNativePlatform()` delegates to `Capacitor.isNativePlatform()`. Note that this same function can be reused elsewhere to branch UI behavior beyond STT alone.

```mermaid
flowchart TD
    Start([isSpeechRecognitionSupported]) --> Native{"Capacitor.isNativePlatform() AND plugin available?"}
    Native -->|Yes| NativePath["startListening(lang) + partialResult listener + timeout race"]
    Native -->|No| WebCheck{"getWebSpeechCtor() !== null?"}
    WebCheck -->|No| ThrowErr["throw Error 'browser unsupported'"]
    WebCheck -->|Yes| WebPath["new SpeechRecognition(...) then start/stop/abort"]
```

**Diagram sources**
- [stt.ts:1-160](file://src/lib/stt.ts#L1-L160)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

**Section sources**
- [stt.ts:1-160](file://src/lib/stt.ts#L1-L160)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

### Public Interface Summary of the Recorder Module
The recorder module surfaces these entry points:

- `startRecording` equivalent → `prepare()` (open/maintain the stream) plus `startTake(position)` (begin a take).
- `stopRecording` equivalent → `finishTake()` (stop normally) or `cancelTake()` (abandon the take).
- `onBuffer` equivalent → internal `ondataavailable`; consumers observe `state.lastTake` after `onstop` completes.
- `getSegment` equivalent → `state.lastTake.url` (a `blob:` object URL) or `state.lastTake.durationMs`.

The promise-based lifecycle is realized through `prepare(): Promise<boolean>` and the STT handle's `.promise` / `.stop()` contract. Error types surface as `Error` thrown from `startSpeechRecognition` (e.g., "device does not support speech recognition"), and as string-valued `state.error` populated by `describeMicrophoneError` when `getUserMedia` throws `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`, or generic failures.

**Section sources**
- [usePracticeRecorder.ts:80-140](file://src/features/reader/usePracticeRecorder.ts#L80-L140)
- [usePracticeRecorder.ts:260-340](file://src/features/reader/usePracticeRecorder.ts#L260-L340)
- [stt.ts:120-200](file://src/lib/stt.ts#L120-L200)

### Concrete Code Examples (Code Paths, Not Content)
Because this is documentation of existing code rather than a sample generator, each example below references the exact file path and line ranges where the behavior lives:

1. **Initializing a recording window anchored to the next sentence**
   - Compute the gap from the listened duration: `getShadowingGapMs` in [listeningMode.ts:170-190](file://src/features/reader/listeningMode.ts#L170-L190).
   - Decide the next step (gap vs play vs finished): `resolveAfterListening` in [listeningMode.ts:190-210](file://src/features/reader/listeningMode.ts#L190-L210).
   - Open the stream once per session: `prepare` in [usePracticeRecorder.ts:140-195](file://src/features/reader/usePracticeRecorder.ts#L140-L195).
   - Start the take with the spoken position: `startTake` in [usePracticeRecorder.ts:195-310](file://src/features/reader/usePracticeRecorder.ts#L195-L310).

2. **Reading recorded bytes into a Blob**
   - Chunk callback pushes into `chunksRef` in [usePracticeRecorder.ts:220-240](file://src/features/reader/usePracticeRecorder.ts#L220-L240).
   - Blob construction happens in `recorder.onstop` in [usePracticeRecorder.ts:260-310](file://src/features/reader/usePracticeRecorder.ts#L260-L310).

3. **Feeding the result to STT**
   - Obtain supported STT backend: `isSpeechRecognitionSupported` in [stt.ts:70-85](file://src/lib/stt.ts#L70-L85).
   - Start recognition with language and partial callback: `startSpeechRecognition` in [stt.ts:120-200](file://src/lib/stt.ts#L120-L200).
   - Read the returned promise and call `.stop()` on the handle.

4. **Handling the no-mic-permission error path**
   - `prepare()` catches `getUserMedia` rejection and dispatches via `describeMicrophoneError`: [usePracticeRecorder.ts:170-195](file://src/features/reader/usePracticeRecorder.ts#L170-L195), [practiceRecorder.ts:26-56](file://src/features/reader/practiceRecorder.ts#L26-L56).
   - The HUD surfaces the message without blocking practice in [PracticeHud.tsx:60-140](file://src/features/reader/PracticeHud.tsx#L60-L140).

## Dependency Analysis
The following diagram maps the runtime dependency graph among the files analyzed:

```mermaid
graph LR
    PracticeHud["PracticeHud.tsx"] --> UseList["useListeningPractice.ts"]
    PracticeHud --> RecUtil["practiceRecorder.ts"]
    UseList --> UseRec["usePracticeRecorder.ts"]
    UseList --> ListMode["listeningMode.ts"]
    UseList --> Stt["stt.ts"]
    UseRec --> RecUtil
    UseRec --> Platform["platform.ts"]
    Stt --> Platform
```

**Diagram sources**
- [PracticeHud.tsx:1-60](file://src/features/reader/PracticeHud.tsx#L1-L60)
- [useListeningPractice.ts:1-40](file://src/features/reader/useListeningPractice.ts#L1-L40)
- [usePracticeRecorder.ts:1-40](file://src/features/reader/usePracticeRecorder.ts#L1-L40)
- [listeningMode.ts:1-40](file://src/features/reader/listeningMode.ts#L1-L40)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [stt.ts:1-20](file://src/lib/stt.ts#L1-L20)

Coupling summary:

- `usePracticeRecorder` depends only on React primitives and `practiceRecorder.ts`. It does not know about STT or platform specifics — those are separated into `stt.ts` and `platform.ts`.
- `useListeningPractice` composes `usePracticeRecorder`, `listeningMode`, and `stt`, making it the orchestration hub.
- `platform.ts` is the sole bridge to Capacitor, used both by STT availability checks and reusable anywhere else that needs `isNativePlatform()`.

**Section sources**
- [usePracticeRecorder.ts:1-40](file://src/features/reader/usePracticeRecorder.ts#L1-L40)
- [useListeningPractice.ts:1-40](file://src/features/reader/useListeningPractice.ts#L1-L40)
- [stt.ts:1-80](file://src/lib/stt.ts#L1-L80)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

## Performance Considerations
- **Chunk interval trade-off**: `start(250)` emits a chunk roughly every 250 ms. Shorter intervals keep the buffer fresh for interruption recovery but increase array pressure; longer intervals risk losing data if the process is torn down mid-recording. The comment in `startTake` explicitly notes this rationale.
- **Memory pressure from long buffers**: Chunks stay in `chunksRef` until `onstop`. Long sessions or repeated uncaught takes can grow unbounded. Use `releaseSession(true)` when a session ends to revoke object URLs and reset `chunksRef.current = []`.
- **Short-take filtering**: The hook skips takes with `blob.size === 0` or `durationMs < 400` and surfaces an error asking the learner to speak louder/closer to the mic. This avoids producing near-empty blobs.
- **Object URL memory**: Each `URL.createObjectURL` must be paired with `URL.revokeObjectURL`. The hook centralizes this in `revokeLastUrl` and cleans up in `releaseSession` and the unmount effect.
- **Interval/timer discipline**: Timers are held in refs (`timerRef`, `tickRef`) and cleared by `clearWait` in `useListeningPractice`. STT paths clear their `setTimeout` and listener handles via `finishNative`.
- **Race protection**: The `takeSeqRef` counter invalidates old `onstop` callbacks, preventing a cancelled take from overwriting state for a later take.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Likely Cause | Where to Inspect | Fix Direction |
| --- | --- | --- | --- |
| Microphone dialog never shows on desktop browsers | `prepare()` early-returns when the stream already has live tracks; or `navigator.mediaDevices` / `MediaRecorder` undefined | [usePracticeRecorder.ts:140-195](file://src/features/reader/usePracticeRecorder.ts#L140-L195) | Call `prepare()` once per visible session, not on every render. Ensure HTTPS / localhost context. |
| `device lacks media support` error | `navigator.mediaDevices?.getUserMedia` or `MediaRecorder` missing | [usePracticeRecorder.ts:158-170](file://src/features/reader/usePracticeRecorder.ts#L158-L170) | Fall back to STT-only path and show the UX string from `prepare`. |
| `Unsupported browser APIs on older Android WebView` | `MediaRecorder.isTypeSupported` throws instead of returning `false` | [practiceRecorder.ts:12-24](file://src/features/reader/practiceRecorder.ts#L12-L24) | The try/catch loop already falls through to the next candidate; rely on empty-string MIME to pick a default. |
| Mic denied, no hint shown | Error name not matching known keys | [practiceRecorder.ts:26-56](file://src/features/reader/practiceRecorder.ts#L26-L56) | Default branch maps unknown errors to the generic "could not open mic" string, so a hint always appears. |
| Recorded Blob is too short (<400 ms) | User spoke too quietly or recording ended prematurely | [usePracticeRecorder.ts:260-310](file://src/features/reader/usePracticeRecorder.ts#L260-L310) | Prompt the learner to speak louder and closer to the mic; check the gap scheduling. |
| Memory keeps growing between takes | Old chunks or revoked URLs leaking | [usePracticeRecorder.ts:300-340](file://src/features/reader/usePracticeRecorder.ts#L300-L340), [usePracticeRecorder.ts:420-470](file://src/features/reader/usePracticeRecorder.ts#L420-L470) | Ensure `releaseSession(true)` on session end and that the unmount cleanup runs. |
| `onstop` overwrites later take's state | Stale recorder firing after `cancelTake` | [usePracticeRecorder.ts:240-260](file://src/features/reader/usePracticeRecorder.ts#L240-L260) | The `takeSeqRef` increment guards against this; verify the increment fires before `recorder.stop()`. |
| Playback does not stop on unmount | Audio element retained in closure | [usePracticeRecorder.ts:340-400](file://src/features/reader/usePracticeRecorder.ts#L340-L400) | `stopPlaybackInternal` resets events and `state.playingTake`; relied upon by the unmount cleanup. |

**Section sources**
- [practiceRecorder.ts:1-56](file://src/features/reader/practiceRecorder.ts#L1-L56)
- [usePracticeRecorder.ts:80-470](file://src/features/reader/usePracticeRecorder.ts#L80-L470)

## Conclusion
The Reader audio recording pipeline cleanly separates concerns: `practiceRecorder.ts` provides side-effect-free helpers for MIME selection, error descriptions, and duration formatting; `usePracticeRecorder.ts` owns a single shared `MediaStream` plus `MediaRecorder` buffering, timeline bookkeeping, and object URL lifecycles behind a stable `PracticeRecorderController` interface; `listeningMode.ts` derives the shadowing gap from the actually played duration so the recording window naturally aligns with the target utterance; and `stt.ts` branches between Capacitor's native `SpeechRecognizerPlugin` and the Web Speech API using the `isNativePlatform()` gate from `platform.ts`. The hook's unmount cleanup guarantees that every recorder, track, interval, timer, event handler, and object URL is released, which is the key defense against the listed edge cases of leaked resources and race conditions.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Appendix A: State Shape Reference

| Field | Type | Meaning |
| --- | --- | --- |
| `phase` | `"idle" \| "requesting" \| "recording" \| "paused" \| "error"` | Current recorder lifecycle phase |
| `error` | `string \| null` | Vietnamese UX description of the last error |
| `lastTake` | `RecordingTake \| null` | `{ url, durationMs, spokenPosition }` after a successful stop |
| `playingTake` | `boolean` | Whether `state.lastTake` is actively playing |

### Appendix B: Controller Method Reference

| Method | Parameters | Behavior |
| --- | --- | --- |
| `prepare` | none | Opens/maintains the shared stream; idempotent via promise memo |
| `startTake` | `spokenPosition: number` | Instantiates `MediaRecorder`, starts 250 ms chunking |
| `finishTake` | none | Stops recording gracefully |
| `cancelTake` | none | Abandons current take, forces idle |
| `pauseTake` | none | Attempts `MediaRecorder.pause()` with WebView fallback |
| `resumeTake` | none | Resumes and reconciles pause accumulator |
| `playLastTake` | none | Plays `lastTake.url` through an `<audio>` element |
| `stopPlayback` | none | Pauses and nulls playback reference |
| `clearLastTake` | none | Stops playback, revokes URL, clears last take |
| `releaseSession` | `clearLast?: boolean` | Full teardown; optional URL/lastTake wipe |

**Section sources**
- [usePracticeRecorder.ts:1-80](file://src/features/reader/usePracticeRecorder.ts#L1-L80)
- [usePracticeRecorder.ts:470-489](file://src/features/reader/usePracticeRecorder.ts#L470-L489)