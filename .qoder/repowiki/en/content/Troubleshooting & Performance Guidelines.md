# Troubleshooting & Performance Guidelines

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [vite.config.ts](file://vite.config.ts)
- [src/lib/catalogSource.ts](file://src/lib/catalogSource.ts)
- [src/lib/dictionary.ts](file://src/lib/dictionary.ts)
- [src/lib/tts.ts](file://src/lib/tts.ts)
- [src/lib/stt.ts](file://src/lib/stt.ts)
- [src/lib/fsrsOptimizer.ts](file://src/lib/fsrsOptimizer.ts)
- [src/features/settings/HarperPackSection.tsx](file://src/features/settings/HarperPackSection.tsx)
- [src/features/settings/BackupSection.tsx](file://src/features/settings/BackupSection.tsx)
- [src/lib/supabase.ts](file://src/lib/supabase.ts)
- [android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java](file://android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java)
- [src/lib/fileExport.ts](file://src/lib/fileExport.ts)
- [src/lib/fsrs.ts](file://src/lib/fsrs.ts)
- [src/lib/text.ts](file://src/lib/text.ts)
- [src/features/reader/DictationSheet.tsx](file://src/features/reader/DictationSheet.tsx)
</cite>

## Table of Contents
1. Introduction
2. Project Structure
3. Core Components
4. Architecture Overview
5. Detailed Component Analysis
6. Dependency Analysis
7. Performance Considerations
8. Troubleshooting Guide
9. Conclusion

## Introduction

LinguaFlow is a bilingual reading and vocabulary application with offline-friendly catalogs, dictionary lookups, text-to-speech, speech recognition, optional Supabase synchronization, and locally running Harper WASM for basic writing checks. This document consolidates operational knowledge into one troubleshooting and performance guide:

- It explains known limitations from the project documentation, including remote audio dependency, bundle growth, browser memory limits, voice availability, permission restrictions, optimization thresholds, and media timestamp mismatches.
- It maps each common failure to its corresponding source module and describes what should happen when fallback, cache invalidation, or graceful degradation runs.
- It provides actionable steps for users and maintainers, covering network behavior, caching, bundle size inspection, Android debugging, catalog pipeline logs, and Vitest regression isolation.

Where applicable, this guide refers only to behavior observable from the repository’s TypeScript, React, Capacitor plugin, script, and configuration files.

**Section sources**
- [README.md:1-157](file://README.md#L1-L157)

## Project Structure

The codebase separates catalog data, client-side features, reusable libraries, native Android plugins, build configuration, and scripts that generate or verify exported catalog artifacts.

```mermaid
graph TB
    App["Application Entry<br/>App.tsx / main.tsx"] --> LibCatalog["Catalog Source Fallback<br/>src/lib/catalogSource.ts"]
    App --> Features["Feature Modules<br/>src/features/*"]
    Features --> Dict["Dictionary Cache<br/>src/lib/dictionary.ts"]
    Features --> TTS["Text-to-Speech<br/>src/lib/tts.ts"]
    Features --> STT["Speech Recognition<br/>src/lib/stt.ts"]
    App --> SettingsHarper["Harper Pack UI<br/>src/features/settings/HarperPackSection.tsx"]
    App --> SettingsBackup["Backup & Restore UI<br/>src/features/settings/BackupSection.tsx"]
    App --> Supabase["Supabase Client<br/>src/lib/supabase.ts"]
    STT --> NativeSTT["Android Speech Plugin<br/>android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java"]
    LibCatalog --> RemoteGitHub["Remote Catalog Base URL"]
    Dict --> LibCatalog
```

**Diagram sources**
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [src/features/settings/HarperPackSection.tsx:1-102](file://src/features/settings/HarperPackSection.tsx#L1-L102)
- [src/features/settings/BackupSection.tsx:1-200](file://src/features/settings/BackupSection.tsx#L1-L200)
- [src/lib/supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)
- [android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java](file://android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java)

### Catalog layout

The README documents the exported EWA catalog structure under `public/catalog/appewa`, including book metadata, dictionary assets, learning lessons, extras, and frequency/statistics datasets. Scripts crawl, export, verify, and back up those datasets. The runtime loads catalog files through `fetchCatalogFile`, which prefers GitHub Pages on native platforms while falling back to packaged local assets when appropriate.

**Section sources**
- [README.md:1-157](file://README.md#L1-L157)

## Core Components

The following modules are central to reliability and performance:

| Module | Responsibility | Key Failure Mode | Primary Fallback or Guard |
|---|---|---|---|
| `catalogSource.ts` | Choose remote vs packaged catalog URLs and try sources in order | Network loss or timeout on remote catalog file | Try local package after remote network error; restore preference when network returns |
| `dictionary.ts` | Load per-letter dictionary chunks, normalize keys, support lemma fallbacks | Missing chunk, malformed JSON, slow remote response | Per-chunk timeout, promise deduplication, bounded in-memory cache, retryable lookup outcomes |
| `tts.ts` | Select best Web Speech voice, run Web or native speech, cancel overlapping sessions | Missing voices or silent playback, long hangs without end events | Voice scoring heuristic, asynchronous voice loading, speech duration timeout |
| `stt.ts` | Start native or web speech recognition, stop active TTS, handle partial results and errors | Microphone permission denial, unsupported browser, timeout | Continue drill flow unless explicitly blocked by higher layer |
| `fsrsOptimizer.ts` | Build FSRS training arrays and call `fsrs-browser` WASM | Insufficient review history or invalid WASM result | Return detailed missing-data reason instead of crashing |
| `harpPackSection.tsx` | Show download/remove state for ~8 MB Harper check package | Package never downloaded or removed partially | Keep separate “checking”, “cached”, “missing”, and “working” states |
| `BackupSection.tsx` | Export/import local study data | Invalid file, too large backup, signed-in session overwrite risk | 20 MB limit, summary preview, local sign-out before apply, reload |
| `supabase.ts` | Create client only when environment variables are configured | Placeholder credentials or missing environment variables | Export both `isSupabaseConfigured` and a nullable client |

**Section sources**
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [src/lib/fsrsOptimizer.ts:1-180](file://src/lib/fsrsOptimizer.ts#L1-L180)
- [src/features/settings/HarperPackSection.tsx:1-102](file://src/features/settings/HarperPackSection.tsx#L1-L102)
- [src/features/settings/BackupSection.tsx:1-200](file://src/features/settings/BackupSection.tsx#L1-L200)
- [src/lib/supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)

## Architecture Overview

At runtime, UI components request content through library functions rather than directly managing global resources. Networking failures are converted into structured outcomes so screens can display degraded states instead of failing loudly.

```mermaid
graph TB
    ReaderUI["Reader / Dictionary / Practice UI"] --> Lookup["Dictionary Lookup<br/>lookupDictionaryWordDetailed"]
    ReaderUI --> Speak["TTS Playback<br/>speakText"]
    ReaderUI --> Recognize["Speech Recognition<br/>startSpeechRecognition"]
    ReaderUI --> BackupUI["Settings Backup UI"]
    ReaderUI --> HarperUI["Settings Harper Pack UI"]
    ReaderUI --> ExportUI["Anki TSV / Backup Share Sheet"]

    Lookup --> Chunk["Load Dictionary Chunk<br/>loadChunk"]
    Chunk --> Fetch["fetchCatalogFile"]
    Fetch --> Remote["Remote GitHub Pages"]
    Fetch --> Local["Local APK/Catalog Asset"]

    Speak --> WebTTS["Web SpeechSynthesis"]
    Speak --> NativeTTS["@capacitor-community/text-to-speech"]

    Recognize --> WebSpeech["Web SpeechRecognition"]
    Recognize --> NativeSTT["Android SpeechRecognizerPlugin"]

    BackupUI --> Supabase["Supabase Client (optional)"]
    HarperUI --> HarperModule["writingCheck + CacheStorage"]
    ExportUI --> FileExport["exportTextFile<br/>Downloaded, Shared, or Canceled"]
```

**Diagram sources**
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [src/lib/supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)
- [src/features/settings/BackupSection.tsx:1-200](file://src/features/settings/BackupSection.tsx#L1-L200)
- [src/features/settings/HarperPackSection.tsx:1-102](file://src/features/settings/HarperPackSection.tsx#L1-L102)
- [src/lib/fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)

## Detailed Component Analysis

### Catalog loader and CDN-backed audio

The remote catalog base URL points to a public GitHub Pages site. On native platforms, candidate URLs begin with that remote base and fall back to the local packaged path. When any remote request fails, `preferRemote` becomes false, so subsequent requests start from the local URL until another successful remote fetch restores the preference. If all candidate URLs fail, `fetchCatalogFile` returns `null`, letting the caller decide whether to show an empty screen, cached content, or an offline banner.

Audio itself is still loaded separately from external CDN links such as `storage.appewa.com`. The README notes that LinguaFlow does not keep MP3 copies in the app unless you run the manual audio backup and add URL mapping. Consequently:

- In normal operation, audio playback depends on the device being able to reach the remote CDN.
- A full backup of 1.985 books produces roughly 27 GB and is intentionally excluded from version control.
- Without explicit code mapping `audioUrl` to a local file, streamed playback remains network-bound even when other catalog assets succeed.

For developers, the correct test surface for this subsystem is `src/lib/catalogSource.test.ts`, plus verification scripts and catalog export/crawl workflows. For operators, ensure that:

1. The deployed catalog artifact matches what `scripts/verify-public.mjs` expects.
2. Browser or WebView CORS and mixed-content policies allow the remote base URL.
3. Android devices have usable network access when relying on the GitHub Pages remote source during initial load.
4. Long-running dictionary or book downloads provide their own per-source timeout so remote stalls do not block offline packages.

#### Catalog download sequence

```mermaid
sequenceDiagram
    participant UI as "Reader or Library View"
    participant Loader as "fetchCatalogFile"
    participant Remote as "GitHub Pages"
    participant Local as "Local Catalog Asset"

    UI->>Loader: "Request catalog file"
    alt Remote available and online
        Loader->>Remote: "Fetch with timeout"
        Remote-->>Loader: "Response or network error"
        alt Success
            Loader->>UI: "Return Response with remote URL"
        else Failure
            Loader->>Local: "Try packaged catalog"
            Local-->>Loader: "Success or failure"
            Loader-->>UI: "Return local Response or null"
        end
    else Remote disabled by previous failure
        Loader->>Local: "Try packaged catalog first"
        Local-->>Loader: "Response or failure"
        Loader-->>UI: "Return local Response or null"
    end
```

**Diagram sources**
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

**Section sources**
- [README.md:1-157](file://README.md#L1-L157)
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

### Dictionary cache and stale entries

Dictionary lookups are split by single letters. Each chunk has an async load function that:

- Skips already-cached results.
- Deduplicates concurrent pending promises for the same letter.
- Uses `fetchCatalogFile` with an 8-second per-source timeout.
- Parses gzipped JSON safely.
- Keeps at most six chunks in memory.
- Returns `null` instead of caching parse or download errors.

Because failures are not cached, re-fetching after a network outage works automatically. A permanently broken dictionary asset will repeatedly fail but will not fill memory. Stale entries are avoided by keeping a small bounded map and deleting older keys when it exceeds `MAX_CACHED_CHUNKS`.

When a word does not match exactly, `lookupDictionaryWordDetailed` tries lemmatized candidates. If a candidate triggers a network error, the final outcome reports `network_error` rather than pretending no word exists. That distinction matters for UI: missing dictionary means unknown word, whereas network error means connectivity or asset availability is uncertain.

A useful maintenance scenario is a dictionary update where previously cached chunk objects become obsolete. Clearing application data or forcing a fresh dictionary download removes old chunk state from memory. From a testing perspective, `src/lib/dictionaryLemma.test.ts` and `src/lib/catalog.test.ts` cover lemma handling and catalog shape assumptions relevant to stable dictionary resolution.

```mermaid
flowchart TD
    Input["Normalized Word"] --> Letter["Determine First Letter"]
    Letter --> IsKnownLetter{"First Character Between a and z?"}
    IsKnownLetter -->|No| NotFound["Return not_found"]
    IsKnownLetter -->|Yes| CheckCache["Check Chunks Map"]
    CheckCache --> Hit{"Chunk Already Cached?"}
    Hit -->|Yes| LookupExact["Look Up Exact Key"]
    Hit -->|No| CheckPending{"Pending Promise Exists?"}
    CheckPending -->|Yes| AwaitPromise["Reuse Existing Promise"]
    CheckPending -->|No| DownloadChunk["Download GZipped Chunk With Timeout"]
    DownloadChunk --> ParseOK{"JSON Parsed?"}
    ParseOK -->|No| ForgetError["Return Null Without Caching Error"]
    ParseOK -->|Yes| StoreCache["Store In Bounded Map"]
    StoreCache --> LookupExact
    LookupExact --> Found{"Key Present And Valid?"}
    Found -->|No| Lemmatize["Try Lemmatized Candidates"]
    Lemmatize --> FoundOrNetwork{"Any Exact Match?"}
    FoundOrNetwork -->|No| FinalOutcome["Return not_found or network_error"]
    Found -->|Yes| ReturnEntry["Return DictionaryEntry"]
```

**Diagram sources**
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)

**Section sources**
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)

### Text-to-Speech voice selection and timing

On browsers, `listVoices` waits for `voiceschanged` and scores voices by name heuristics:

- Neural, natural, premium, or enhanced variants score highest.
- Google and Microsoft engines get positive offsets.
- Local service engines get a small offset.
- Compact, eSpeak, or desktop variants lose points.

If no exact user-selected `voiceUri` exists, the system first filters by exact language, then by two-letter prefix, and finally selects the highest-scoring voice. When a browser does not expose `speechSynthesis`, `listVoices` returns an empty list and `speakText` throws a clear error about unsupported text-to-speech.

Silent playback usually comes from one of three causes:

1. No usable browser or system voice is installed.
2. Voices loaded asynchronously later, before playback starts.
3. The selected voice cannot speak the chosen locale.

`speakText` guards against runaway timers by computing a timeout proportional to text length and speed, clamping between 5 seconds and 180 seconds. Native Android paths use `@capacitor-community/text-to-speech`, while Web paths cancel any previously scheduled speech and guard against overlapping sequences.

TTS slowdown typically indicates either an artificial engine or a very slow device. Heavier neural voices sound better but may take longer on resource-constrained hardware. Lowering rate reduces time but can also degrade recognition accuracy downstream because shorter utterances carry fewer phonetic cues.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> CheckingVoices : "Start Speak Or List"
    CheckingVoices --> Ready : "Voices Available"
    CheckingVoices --> Silent : "No System Voice"
    Ready --> Speaking : "Browser Or Native Engine Starts"
    Silent --> Error : "Unsupported Speech Synthesis"
    Speaking --> Finished : "Playback Ends"
    Speaking --> TimedOut : "Maximum Wait Exceeded"
    Finished --> Idle : "Cancel Or Stop"
    TimedOut --> Idle : "Next Sentence"
    Error --> Idle : "Retry Later"
```

**Diagram sources**
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)

**Section sources**
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)

### Speech recognition on Web and Android

`startSpeechRecognition` chooses Android’s `SpeechRecognizerPlugin` when available, otherwise uses Web Speech API if present. Before opening the microphone, it stops active TTS to avoid recording speakers back into the microphone. Native recognition supports partial-result streaming with its own cancellation and timeout. Web recognition tracks interim transcripts and rejects only when nothing was captured within the default 12-second window.

Permission denials differ by platform:

- Web returns messages such as “microphone not allowed”, “no microphone found”, or “network required”.
- Android routes through the registered native plugin, with timeouts stopping listening gracefully.

The important operational point is that a denied or failed STT call is a speech-layer error; drills themselves continue unless the calling feature chooses to treat every error as fatal. Always distinguish “user chose not to allow microphone” from “engine crashed” or “no speech detected.”

```mermaid
flowchart TD
    Start["User Starts Drills"] --> StopTTS["Stop Active Speech"]
    StopTTS --> NativeCheck{"Native Recognizer Available?"}
    NativeCheck -->|Yes| NativeListen["Start Native Listening"]
    NativeCheck -->|No| WebCheck{"Web SpeechAPI Present?"}
    WebCheck -->|No| FailRecognize["Report Unsupported Platform"]
    WebCheck -->|Yes| WebListen["Create WebRecognition Instance"]
    NativeListen --> Result{"Text Received?"}
    WebListen --> Result
    Result -->|Yes| Resolve["Resolve Promise"]
    Result -->|Timeout| RejectTimeout["Reject With Timeout Message"]
    Result -->|Permission Denied| RejectPermission["Reject With Permission Message"]
    Resolve --> End(["Drill Continues"])
    RejectTimeout --> End
    RejectPermission --> End
    FailRecognize --> End
```

**Diagram sources**
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

**Section sources**
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

### FSRS optimizer thresholds and WASM result validation

`buildFsrsTrainingSet` converts review logs into flat `ratings`, `deltaTs`, and `lengths` arrays that match `fsrs-browser`. Reviews with future timestamps, non-numeric dates, ratings outside 1–4, or `undone` logs are skipped. Words appearing only once are also skipped because a single event cannot produce meaningful inter-review deltas.

The minimum optimization requirements are declared as constants:

| Requirement | Value | Meaning |
|---|---|---|
| Minimum reviews | 400 | Enough total review events across words |
| Minimum words | 40 | Words must appear at least twice |
| Minimum span | 30 days | Observed earliest-to-latest spread |
| Weight count | 21 | Output length validated by `optimizeFsrsWeights` |

If any requirement is unmet, `buildFsrsTrainingSet` returns an `ok: false` result containing the actual counts and a human-readable reason. This prevents confusing crashes and lets the Statistics UI explain exactly what is missing.

Even when threshold passes, `optimizeFsrsWeights` validates the resulting weights: every value must be finite and non-negative, and the array must contain 21 elements. Any invalid result falls back to previously stored weights rather than overwriting user progress with corrupt parameters.

The active FSRS scheduler is created once with optional 21-element weights. `setActiveFsrsWeights` rebuilds the scheduler only when the passed values change, ignoring invalid input and resetting to default weights when necessary. Legacy `SavedWord` records without `srs` are migrated to FSRS by deriving `state`, `stability`, `difficulty`, `elapsedDays`, `scheduledDays`, `reps`, `lapses`, `lastReview`, and `due` from SM-2 fields while preserving compatibility columns.

```mermaid
flowchart TD
    Logs["Review Log Array"] --> Filter["Remove Undone, Out-of-Range, Future, Invalid Dates"]
    Filter --> Group["Group By Word"]
    Group --> SingleCheck{"Each Word Has ≥2 Reviews?"}
    SingleCheck -->|No| SkipWord["Skip Word From Training Set"]
    SingleCheck -->|Yes| PrefixItems["Build Prefix Items Length 2 To Max"]
    PrefixItems --> Threshold{"≥400 Reviews, ≥40 Words, ≥30 Days?"}
    Threshold -->|No| ReasonOnly["Return Missing Requirements"]
    Threshold -->|Yes| Optimize["Import fsrs-browser And Compute Parameters"]
    Optimize --> Validate{"Valid 21 Non-Negative Weights?"}
    Validate -->|Yes| Save["Return Optimized Weights"]
    Validate -->|No| KeepOld["Keep Existing Weights"]
```

**Diagram sources**
- [src/lib/fsrsOptimizer.ts:1-180](file://src/lib/fsrsOptimizer.ts#L1-L180)

**Section sources**
- [src/lib/fsrsOptimizer.ts:1-180](file://src/lib/fsrsOptimizer.ts#L1-L180)
- [src/lib/fsrs.ts:1-200](file://src/lib/fsrs.ts#L1-L200)

### Harper WASM pack status

The Harper pack section manages a ~8 MB offline spell-and-grammar checker. Initial state is “checking”; download moves it to “cached”; failure leaves it “missing”; network operations move it to “working”. Remove clears CacheStorage-backed content and resets to “missing”. Errors remain surfaced alongside the current state so users can retry downloading instead of losing the button forever.

From a performance standpoint, lazy loading keeps startup cheap. From a usability standpoint, explicit “working” state avoids the misleading impression that deletion succeeded when the underlying CacheStorage or network request was still pending.

**Section sources**
- [src/features/settings/HarperPackSection.tsx:1-102](file://src/features/settings/HarperPackSection.tsx#L1-L102)

### Backup and restore with signed-in session safety

`handleRestore` refuses oversized backups above 20 MB. It parses backup files eagerly and displays a summarized inventory before applying them. When a Supabase session exists, it signs out locally before applying the backup so that a subsequent sync does not overwrite the restored local copy with an older cloud snapshot. After success, it reloads the page.

This is the primary escape hatch for localStorage quota warnings, corrupted study state, or a catalog transition that leaves stale references behind. Users should export before destructive actions and keep the generated `.json` file safe because it contains personal learning records even though it deliberately excludes API keys, passwords, and caches.

**Section sources**
- [src/features/settings/BackupSection.tsx:1-200](file://src/features/settings/BackupSection.tsx#L1-L200)

### Export destinations and share-sheet semantics

`exportTextFile` is shared by Anki TSV export and backup export. Its meaning differs by platform, which is why the caller must interpret the returned value literally rather than assuming the file ended up wherever the user last browses:

- Web creates an `<a>` download link from an object URL, returns `"downloaded"`, and revokes the URL after a short delay.
- Android writes UTF-8 text into the app's `exports` directory inside the cache, resolves a `content` URI, opens the system `Share.share` dialog, and returns `"shared"` when the dialog opens.
- When the user presses Back or Cancel in the system share sheet, Capacitor rejects the call with a message such as “Share canceled”. `exportTextFile` treats any message matching `/cancel/i` as the `"canceled"` result, not a failure.
- Every other rejection is rethrown, which covers genuine filesystem, manifest, MIME, or OS-level problems.

Users who report that export appears to succeed without producing a visible file should open the share sheet again and explicitly choose **Save to Files**, **Drive**, or another destination. Returning `"shared"` confirms that the system received the URI; it does not prove that the user confirmed the save action. Re-open the target folder or refresh the Files app view before concluding that the export disappeared.

```mermaid
flowchart TD
    Request["Call exportTextFile"] --> Platform{"Native Platform?"}
    Platform -->|No| Blob["Create Object URL From Blob"]
    Blob --> ClickAnchor["Append Anchor And Click Download"]
    ClickAnchor --> WebResult["Return 'downloaded'"]

    Platform -->|Yes| Write["Write File To Cache exports Directory"]
    Write --> GetUri["Resolve content:// URI"]
    GetUri --> Share["Open System Share Sheet"]
    Share --> Outcome{"Cancelled?"}
    Outcome -->|Yes| Canceled["Return 'canceled'"]
    Outcome -->|No| Shared["Return 'shared'"]
    Share --> OtherError["Other Exception"]
    OtherError --> Rethrow["Throw Error To Caller"]
```

**Diagram sources**
- [src/lib/fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)

**Section sources**
- [src/lib/fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)

### SRS preservation when adding words during dictation

During dictation practice, mistakes are collected from typed attempts, deduplicated by normalized form, and enriched lazily with dictionary translation, IPA, part-of-speech, and context sentence data. When the user saves mistakes, `DictationSheet` calls `onSaveWrongWords` with an array produced by `createSavedWord`. That factory sets consistent new-word defaults such as `masteryLevel: 0`, `nextReviewAt`, `intervalDays: 1`, `easeFactor: 2.5`, and a random unique `id`.

When a duplicate word already exists, integrators should merge using `mergeSavedWord`. The merger preserves the existing record’s `id`, creation date, and SRS schedule and fills only empty incoming fields. A missing `srs` field on a legacy record is reconstructed by `srsStateFromLegacyWord`, which derives SM-2-derived properties while keeping `srsSchema` and `srsUpdatedAt` stable. Importantly, this migration reads the existing object and returns a new updated object; persisting the original reference after a later call could leave UI and cloud sync pointing at stale state.

If an older upgrade path saved newly added words without `mergeSavedWord`, the incoming object replaced prior scheduling metadata and SRS progressed from the new-word defaults rather than continuing from the existing card. Affected users should re-run the affected dictation session or refresh the Vocabulary view so the integration applies the current merging logic. Callers that batch-add words should normalize by `normalizedWord`, compare existing cards, and pass the returned merged instance to persistence rather than pushing `createSavedWord` blindly for every occurrence.

**Section sources**
- [src/features/reader/DictationSheet.tsx:1-270](file://src/features/reader/DictationSheet.tsx#L1-L270)
- [src/lib/text.ts:1-85](file://src/lib/text.ts#L1-L85)
- [src/lib/fsrs.ts:1-200](file://src/lib/fsrs.ts#L1-L200)

### Supabase configuration boundary

Supabase configuration reads Vite env variables, then exports both `isSupabaseConfigured` and a nullable `supabase` instance. Placeholder strings cause `isSupabaseConfigured` to be false. All higher layers must check these boundaries instead of assuming that `createClient` succeeds. Guest or local mode therefore continues working without throwing during early initialization; only calls guarded by configuration or explicit signing checks may reject.

**Section sources**
- [src/lib/supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)

## Dependency Analysis

The production dependencies relevant to this guide include Capacitor TTS, Supabase client, `fflate` for gzip handling, `fsrs-browser` for WASM-based weight optimization, and `harper.js` for offline writing checks.

```mermaid
graph LR
    App["React App"] --> TTS["Capacitor TTS Plugin"]
    App --> STT["Capacitor STT Plugin"]
    App --> Supa["Supabase JS Client"]
    App --> FFSRS["fsrs-browser WASM"]
    App --> Harper["harper.js"]
    App --> Zip["fflate"]
    App --> Share["@capacitor/share"]
    App --> Filesystem["@capacitor/filesystem"]
    App --> React["React 19"]
    App --> Tailwind["Tailwind v4"]
    App --> Biome["Biome Lint and Format"]
    App --> Vitest["Vitest Unit Tests"]
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)

### Build and script surface

The scripts cover development, type checking, linting, testing, build preview, catalog crawling, exporting, verifying, media backing up, and Android syncing. Catalog commands are ordered carefully because export assumes crawled output, while verification asserts consistency before publishing to `public/catalog/appewa`.

| Category | Script Family | Operational Purpose |
|---|---|---|
| Runtime | `dev`, `build`, `preview`, `typecheck`, `lint`, `format`, `test` | Daily front-end workflow |
| Catalog | `catalog:crawl`, `catalog:export`, `catalog:learning`, `catalog:extras`, `catalog:frequency`, `catalog:stats` | Produce complete dataset |
| Verification | `catalog:verify`, `catalog:verify:public` | Validate book, dictionary, and media alignment |
| Audio/Data | `catalog:backup-audio`, `catalog:media` | Maintain local off-repo backup |
| Synchronization | `catalog:sync`, `catalog:sync:push` | Incremental crawl and optional GitHub push |

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)

## Performance Considerations

### Lazy-load catalog chapters

Book and lesson chapters should follow the existing `fetchCatalogFile` pattern: fetch only the chapter requested by the user, reuse `prefetch`-free boundaries unless the next item is clearly imminent, and let remote-first timeout protect offline experience on native builds. Large lists should paginate UI updates so the main thread is not blocked by a simultaneous batch of network parsing tasks.

### Minimize duplicate dictionary lookups

The dictionary module already deduplicates concurrent chunk promises and bounds in-memory chunks to six. Callers should avoid repeatedly issuing identical normalized word lookups in tight loops. Pre-normalize input once and reuse the key, especially inside reader scrolling handlers. If a batch lookup is unavoidable, prefer collecting distinct keys first and awaiting a small set of `lookupExactWord` or `lookupDictionaryWord` calls rather than creating repeated promise chains.

### Avoid recreating STT recognizers

Every Web speech recognition object creates browser-level resources. For repeated drill sessions, reuse the existing recognition lifecycle managed by `startSpeechRecognition`, and always call `stop()` or rely on its internal cleanup. Do not construct new `SpeechRecognition` instances around every keystroke or sentence, because the default implementation retains internal buffers and event handlers.

### Prune unused cached words and dictionary chunks

Bounded chunk pruning already protects against unbounded expansion for the letter-indexed dictionary. For larger caches such as mined words, favorites, or recent chapters, periodically remove keys that have not been accessed recently or are outside current context. This matters most on low-RAM Android WebView instances where large JavaScript heap snapshots can trigger GC pauses.

### Compress large datasets during export and storage

Dictionary, books, lessons, and extras are stored as `.gz` assets where appropriate. When adding new bulk datasets, keep the raw data out of `node_modules`, keep Git-tracked payload small, and compress on export or during CI. Only upload compressed catalog artifacts to `public/catalog/appewa`; keep multi-gigabyte media outside the repository.

### Watch bundle size growth

Every added feature increases the initial JavaScript payload. Use `npm run build` and inspect the produced bundles in `dist/` or the Vite build analysis output. Add tree-shake-friendly dynamic imports for expensive code like `fsrs-browser`, Harper WASM, or large dictionary parsers. Prefer component-level lazy routes and feature-code splitting to prevent all training games from loading for a reader-only session. Manual chunking is acceptable when automatic bundler grouping produces uneven splits.

[No sources needed since this section provides general guidance grounded in observed module patterns.]

## Troubleshooting Guide

### Symptom: Book or dictionary appears blank, but offline catalog should exist

**Likely causes:**

- Remote catalog request is hanging and consuming the shared request timeout.
- Browser or WebView blocks the GitHub Pages origin.
- APK contains an outdated or incomplete packaged catalog.
- Catalog export did not publish the expected `dictionary` or `books` folder.

**Steps:**

1. Open DevTools Network panel and confirm that requests originate from `import.meta.env.BASE_URL` on Web, or from the packaged path on Android.
2. Confirm that `catalogCandidateUrls` produced `[remote, local]` on native platforms. If `context.remoteBase` is null or equals the local base, only local is tried.
3. Reload after enabling network; the `online` event should reset `preferRemote`.
4. Run `scripts/verify-catalog.mjs` for the full crawled dataset, then `scripts/verify-public.mjs` for committed catalog assets.
5. Re-run `catalog:export` and `catalog:verify` if the published folder differs from `data/appewa-full/`.

**Section sources**
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

### Symptom: Dictionary returns stale or partial meaning

**Likely causes:**

- An old letter chunk is still held because the app has not restarted.
- The remote file changed but the local packaged chunk is serving.
- Parsing threw inside `parseChunk`, causing `null` to be returned without caching the bad entry.

**Steps:**

1. Look for console warnings mentioning EWA dictionary package download.
2. Restart the app or clear site/application data so the `chunks` map is rebuilt.
3. Check `public/catalog/appewa/dictionary/meta.json` and confirm the alphabet files match the expected commit.
4. Reproduce with only one letter requested to isolate whether caching or networking is responsible.

**Section sources**
- [src/lib/dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)

### Symptom: TTS plays silently, slowly, or only once

**Likely causes:**

- No `speechSynthesis` object in headless environments.
- Voices loaded asynchronously after first listing.
- Selected voiceURI does not exist.
- Locale has no viable fallback.
- Web SpeechEngine does not emit `onend` for long texts.

**Steps:**

1. Call `listVoices` and inspect `quality` scores before asking for playback.
2. If Chrome reports zero voices immediately, wait for `voiceschanged`.
3. Compare `voice.lang` with the intended language prefix.
4. Fall back to lower rate or native TTS on Android.
5. Inspect browser devtools TTS logs; check tab focus and autoplay policies.

**Section sources**
- [src/lib/tts.ts:1-200](file://src/lib/tts.ts#L1-L200)

### Symptom: STT permission denied but drills continue

**Observation:**

This is intentional. `startSpeechRecognition` handles permission-denied codes cleanly and allows callers to decide whether the drill session terminates. If a drill session breaks only after a permission error, the blocker lives in the UI flow, not in STT.

**Steps:**

1. Allow microphone access and repeat.
2. For Android, confirm that `isNativeSpeechAvailable()` returns true and that the installed Capacitor build includes `SpeechRecognizerPlugin`.
3. Inspect logcat for native channel exceptions.
4. Verify that the web version recognizes `SpeechRecognition` or `webkitSpeechRecognition`.
5. Reduce timeout only if the device genuinely needs more time, because the default 12 seconds protects against hung recognizers.

**Section sources**
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

### Symptom: Anki TSV or backup share sheet says “shared” but the file is missing

**Likely cause:**

On Android, returning `"shared"` means the operating system opened the share sheet and received a file URI. It does not mean the user tapped a save target or that the target application completed the transfer. If the user pressed Back or Cancel, the result becomes `"canceled"` and is handled as a normal user action. Only unexpected exceptions propagate beyond `exportTextFile`.

**Steps:**

1. Confirm the return value in the calling function. Treat `"canceled"` as normal cancellation, not an export failure.
2. Ask the user to open the share sheet again and select **Save to Files**, **Drive**, or a dedicated download folder.
3. Refresh the target app or navigate away and back to force the Files app to rescan.
4. Check app cache storage, because the temporary file is written to `Directory.Cache`.
5. If the exception escapes `exportTextFile`, capture the original error message; a cancelled dialog will no longer throw after the `/cancel/i` check.

Web users should expect a real download initiated by the anchor click. Mobile sharing behavior should never assume that success implies permanent local placement.

**Section sources**
- [src/lib/fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)

### Symptom: Adding words during dictation loses prior SRS progress

**Likely cause:**

Before `mergeSavedWord` existed, code paths added new `SavedWord` objects without comparing against existing records. If the same normalized word already had an SRS card, replacing it erased `srs`, `srsSchema`, `lastReview`, stability, and related progress. The current dictation flow builds words through `createSavedWord`, but integrators must merge duplicates before persistence. A legacy record without `srs` is reconstructed by `srsStateFromLegacyWord` from `masteryLevel`, `intervalDays`, `easeFactor`, and `nextReviewAt`. Persisting a newer object is safe; persisting a stale older reference after migration is not.

**Steps:**

1. Update the saving routine to look up the existing word by `normalizedWord`.
2. Pass the old and new records to `mergeSavedWord` and persist only the returned merged instance.
3. If the current install already wrote incompatible state, rerun the affected dictation session.
4. Refresh the Vocabulary list so migrations and coverage calculations operate on fresh data.
5. Add tests for existing-vs-new merges, including empty translations, missing IPA, missing POS, and missing `bookId`.

**Section sources**
- [src/features/reader/DictationSheet.tsx:1-270](file://src/features/reader/DictationSheet.tsx#L1-L270)
- [src/lib/text.ts:1-85](file://src/lib/text.ts#L1-L85)
- [src/lib/fsrs.ts:1-200](file://src/lib/fsrs.ts#L1-L200)

### Symptom: Supabase shows connection or authentication errors

**Likely cause:**

Environment variables were not injected correctly, or placeholder values remained.

**Steps:**

1. Check `isSupabaseConfigured`.
2. Validate that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are defined at build time.
3. Ensure placeholder strings are replaced; the client is created as `null` otherwise.
4. Wrap every call with `if (!supabase)` or configuration guards.
5. Test guest/local mode first, then signed-in mode separately.

**Section sources**
- [src/lib/supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)

### Symptom: localStorage quota warning or unreadable study state

**Immediate action:**

Open Settings → Backup & Restore.

1. Export the current backup.
2. Import a known-good backup reviewed through the summary screen.
3. Accept that restore replaces current local data and forces a reload.
4. If a session is signed in, sign out locally before restore as implemented by `BackupSection`.
5. After recovery, re-sync or re-import only the minimal needed catalog subset.

**Prevention:**

Avoid importing uncompressed backups larger than 20 MB. If daily study files grow beyond typical quotas, store frequently changing state in IndexedDB or background-synced Supabase tables where supported, and keep only essential summaries in `localStorage`.

**Section sources**
- [src/features/settings/BackupSection.tsx:1-200](file://src/features/settings/BackupSection.tsx#L1-L200)

### Symptom: FSRS optimizer never triggers

**Cause:**

One or more of these is insufficient:

- Fewer than 400 total reviewed entries.
- Fewer than 40 words with at least two reviews.
- Less than 30 days between earliest and latest review.

**Steps:**

1. Review words normally until thresholds are met.
2. Inspect the Statistics panel message produced by `buildFsrsTrainingSet`.
3. Confirm that past logs have valid `reviewedAt` dates and ratings between 1 and 4.
4. Check that undowngraded or undone logs are excluded by design.
5. Retry the optimization; `optimizeFsrsWeights` returns a structured result instead of crashing.

**Section sources**
- [src/lib/fsrsOptimizer.ts:1-180](file://src/lib/fsrsOptimizer.ts#L1-L180)

### Symptom: Harper check does not work after install

**Cause:**

The pack was never successfully downloaded, or CacheStorage could not persist it.

**Steps:**

1. Switch to Settings → Writing pack and wait for “working” to disappear.
2. Tap “Download pack (~8 MB)” again.
3. If it remains missing, check network access and CacheStorage usage.
4. Tap “Delete pack” to reset state, then redownload.
5. Confirm that spelling/grammar checking resumes in Tutor short-answer feedback after status becomes “cached”.

**Section sources**
- [src/features/settings/HarperPackSection.tsx:1-102](file://src/features/settings/HarperPackSection.tsx#L1-L102)

### Symptom: Audio timestamp mismatch between chapter and playmap

**Cause:**

The `playmap` marks are derived from EWA chapter timing. Mismatches occur when:

- Chapter JSON and `playmap` come from different releases.
- The audio index was recreated without resuming checksums.
- Media was re-downloaded with different segment boundaries.
- A partial verification passed before audio was fully present.

**Steps:**

1. Run `scripts/verify-catalog.mjs` for full crawled data.
2. Run `scripts/verify-public.mjs` for committed catalog.
3. Confirm SHA-256 columns in `audio-index.tsv` match `data/appewa-audio/manifest.json`.
4. Re-run `catalog:backup-audio` with resume semantics so unchanged files skip hashing.
5. Compare the book ID, level, and title used by `playmap` with the released `index.json`.

**Section sources**
- [README.md:1-157](file://README.md#L1-L157)

### Debugging workflows

#### Console and network logging

Use the browser or WebView developer tools:

- Network tab: filter by `BASE_URL`, `REMOTE_CATALOG_BASE`, dictionary `/dictionary/*.json.gz`, and `storage.appewa.com`.
- Console warnings: `catalogSource` warns per failed catalog URL; `dictionary.ts` warns per failed dictionary chunk.
- Application panel: inspect `localStorage`, `IndexedDB`, and CacheStorage contents used by Harper and other caches.
- Memory timeline: capture a heap profile while scrolling large catalogs to find detached DOM, unreleased chunks, or retained STT/Web Speech resources.

#### Android Studio logcat for native plugin channels

Filter logcat for:

- `SpeechRecognizer` plugin registration and method channels.
- Capacitor plugin bridge errors.
- Android `SpeechRecognizer` service start and stop events.
- Manifest or activity lifecycle errors when the app gains microphone focus.

Also confirm that `capacitor.plugins.json` registers `SpeechRecognizerPlugin` and that the compiled JAR ships the native class referenced by `registerPlugin("SpeechRecognizer")`.

#### Pipeline failure logs

After automated synchronization, inspect:

- `data/appewa-full/sync-report.json` for step-level outcome.
- `data/appewa-full/logs/` for recent synchronized job logs.
- Exit code 2 for expired EWA tokens or aborted token reads.

Then validate staged artifacts with `catalog:verify` before pushing to `public/catalog/appewa`.

#### Isolating regressions with Vitest

Run only the affected domain:

| Concern | Relevant Test File | Purpose |
|---|---|---|
| FSRS training construction | `src/lib/fsrsOptimizer.test.ts` | Validate thresholds, review counts, prefix lengths, and missing-data reporting |
| Dictionary lemma matching | `src/lib/dictionaryLemma.test.ts` | Confirm normalization and lemma fallback expectations |
| Catalog handling | `src/lib/catalog.test.ts` | Validate catalog schema and shape assumptions |
| Catalog source fallback | `src/lib/catalogSource.test.ts` | Validate remote-first ordering, offline behavior, and fallback preference |
| Writing suggestion transforms | `src/lib/writingCheck.test.ts` | Validate filtering, sorting, spans, emoji-safe indexing, and invalid-span fallback |
| STT utilities | `src/lib/stt.test.ts` | Validate recognition support detection and helper flows |

Run targeted tests using Vitest file selection or test-name filtering, and compare behavior before and after a change to the public catalog layout or model shape.

**Section sources**
- [src/lib/fsrsOptimizer.test.ts:1-95](file://src/lib/fsrsOptimizer.test.ts#L1-L95)
- [src/lib/writingCheck.test.ts:1-93](file://src/lib/writingCheck.test.ts#L1-L93)
- [package.json:1-58](file://package.json#L1-L58)

## Conclusion

LinguaFlow is designed so that individual components fail quietly and degrade toward offline functionality:

- Remote catalog requests fall back to packaged assets.
- Dictionary chunks are timeout-guarded, deduplicated, and bounded.
- TTS selects best available voices and times out when engines hang.
- STT reports permission and engine problems without necessarily aborting drill sessions.
- Supabase is strictly optional and constructed only when credentials are configured.
- FSRS optimization refuses to optimize unless four hundred reviews, forty reviewed words, and thirty days are present.
- Harper WASM is optional, lazily downloaded, and kept separate from the core bundle.
- Backup and restore give operators a recoverable escape route when `localStorage` fills or local state becomes inconsistent.
- File export returns `"downloaded"`, `"shared"`, or `"canceled"` so callers can distinguish system actions from genuine failures.
- Vocabulary merges preserve existing SRS state and migrate legacy SM-2 records safely.

The most valuable operational habits are:

1. Treat audio CDN links as external resources and plan offline playback explicitly if needed.
2. Monitor network behavior and bundle growth whenever a new heavy feature is added.
3. Preserve the separation between “not found” and “network error” across dictionary and catalog layers.
4. Validate data-heavy pipelines with the provided verification scripts before releasing catalog changes.
5. Treat Android share-sheet `"shared"` as dialog success and direct users to a concrete save target.
6. Merge existing words before updating SRS cards, and avoid persisting stale references after FSRS migration.
7. Use unit tests to isolate regressions instead of chasing UI symptoms directly.