# Core Libraries Reference

<cite>
**Referenced Files in This Document**
- [storage.ts](file://src/lib/storage.ts)
- [catalogSource.ts](file://src/lib/catalogSource.ts)
- [dictionary.ts](file://src/lib/dictionary.ts)
- [wordStates.ts](file://src/lib/wordStates.ts)
- [wordFamily.ts](file://src/lib/wordFamily.ts)
- [wordFrequency.ts](file://src/lib/wordFrequency.ts)
- [wordCoverage.ts](file://src/lib/wordCoverage.ts)
- [spacedRepetition.ts](file://src/lib/spacedRepetition.ts)
- [fsrsPlan.ts](file://src/lib/fsrsPlan.ts)
- [reviewLogs.ts](file://src/lib/reviewLogs.ts)
- [cloudSync.ts](file://src/lib/cloudSync.ts)
- [tts.ts](file://src/lib/tts.ts)
- [stt.ts](file://src/lib/stt.ts)
- [identity.ts](file://src/lib/identity.ts)
- [userStats.ts](file://src/lib/userStats.ts)
- [profile.ts](file://src/lib/profile.ts)
- [placement.ts](file://src/lib/placement.ts)
- [bookStats.ts](file://src/lib/bookStats.ts)
- [course.ts](file://src/lib/course.ts)
- [challenge.ts](file://src/lib/challenge.ts)
- [ai.ts](file://src/lib/ai.ts)
- [importContent.ts](file://src/lib/importContent.ts)
- [mining.ts](file://src/lib/mining.ts)
- [extras.ts](file://src/lib/extras.ts)
- [backStack.ts](file://src/lib/backStack.ts)
- [typing.ts](file://src/lib/typing.ts)
- [text.ts](file://src/lib/text.ts)
- [ankiExport.ts](file://src/lib/ankiExport.ts)
- [supabase.ts](file://src/lib/supabase.ts)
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
This reference documents the cross-cutting modules under `src/lib/` that support storage, catalogs, dictionary lookups, spaced repetition, cloud sync, audio hooks, identity and statistics, book analytics, training flows, AI integration, import tools, and shared utilities. It explains signatures, return values, caching behavior, error handling, and where each module connects to features such as reading, vocabulary mining, training, tutor writing checks, and cloud backup.

## Project Structure
The core libraries fall into functional clusters:

- Storage & persistence: keys, quota reclamation, JSON helpers, day-key normalization.
- Catalog source: remote-first fallback with per-source timeouts and gzip decompression.
- Dictionary: chunked A–Z loading, meanings, examples, images, lemma fallback.
- Word state modeling: known/ignored flags, snapshots for undo, merge rules.
- Frequency, family & coverage: top 50k asset, word family heuristic, i+1 readability bands.
- Spaced repetition plan: FSRS review selection, forecast, leech detection, review logs.
- Cloud sync: Supabase tables, map rows to app models, batch upserts.
- Audio: voice ranking heuristics, native vs Web Speech API, microphone recorder.
- Identity & stats: display name, emoji avatar, XP/coin/streak logic.
- Placement test: adaptive CEFR quiz session.
- Book & course analytics: baseline coverage bands, lesson index, exercise types.
- Training & gamification: daily challenge rewards, shop-related state shape, mastery helpers.
- AI layer: Edge Function or direct BYOK, retry model list, retry quotas.
- Import & extras: text/SRT/VTT/EPUB ingestion previews, Memento/chat/Tutor data.
- Utilities: back stack, spelling variants, normalized word helpers, Anki export.

```mermaid
graph TB
  Storage["storage.ts"]
  CatalogSource["catalogSource.ts"]
  Dictionary["dictionary.ts"]
  TextOps["text.ts"]
  SpacedRep["spacedRepetition.ts"]
  FsrsPlan["fsrsPlan.ts"]
  ReviewLogs["reviewLogs.ts"]
  Cloud["cloudSync.ts"]
  TTS["tts.ts"]
  STT["stt.ts"]
  Identity["identity.ts"]
  UserStats["userStats.ts"]
  Profile["profile.ts"]
  Placement["placement.ts"]
  BookStats["bookStats.ts"]
  Course["course.ts"]
  Challenge["challenge.ts"]
  AI["ai.ts"]
  Import["importContent.ts"]
  Mining["mining.ts"]
  Extras["extras.ts"]
  BackStack["backStack.ts"]
  Typing["typing.ts"]
  Anki["ankiExport.ts"]

  Storage --> Dictionary
  Storage --> UserStats
  Storage --> Challenge
  Storage --> Mining
  CatalogSource --> Dictionary
  CatalogSource --> Course
  CatalogSource --> Extras
  CatalogSource --> BookStats
  TextOps --> Dictionary
  TextOps --> Import
  SpacedRep --> FsrsPlan
  SpacedRep --> ReviewLogs
  Cloud --> SpacedRep
  TTS --> STT
  Identity --> UserStats
  Profile --> UserStats
  Placement --> TextOps
  BookStats --> CatalogSource
  Course --> CatalogSource
  Challenge --> Storage
  AI --> TextOps
  Import --> TextOps
  Extras --> CatalogSource
  BackStack --> Storage
  Typing --> TextOps
  Anki --> Storage
```

**Diagram sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrsPlan.ts:1-71](file://src/lib/fsrsPlan.ts#L1-L71)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [identity.ts:1-28](file://src/lib/identity.ts#L1-L28)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)
- [profile.ts:1-154](file://src/lib/profile.ts#L1-L154)
- [placement.ts:1-200](file://src/lib/placement.ts#L1-L200)
- [bookStats.ts:1-116](file://src/lib/bookStats.ts#L1-L116)
- [course.ts:1-200](file://src/lib/course.ts#L1-L200)
- [challenge.ts:1-64](file://src/lib/challenge.ts#L1-L64)
- [ai.ts:1-200](file://src/lib/ai.ts#L1-L200)
- [importContent.ts:1-200](file://src/lib/importContent.ts#L1-L200)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [extras.ts:1-144](file://src/lib/extras.ts#L1-L144)
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [typing.ts:1-200](file://src/lib/typing.ts#L1-L200)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)

**Section sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

## Core Components
- Storage layer defines all persistent keys, JSON read/write guards, and day-key normalization used by every feature that stores words, progress, stats, reviews, courses, mistakes, onboarding, identity, placement, and ratings. Quota recovery evicts caches before failing, protecting learning data.
- Catalog source provides a unified loader that tries remote GitHub Pages first on native APK builds, then falls back to packaged files offline. Timeouts apply per candidate URL.
- Dictionary module loads gzipped A–Z chunks, keeps a bounded in-memory cache, returns structured meanings, IPA, audio URL, CEFR, translations, examples, and images, with lemma fallback and network-error classification.
- Word states model `known` and `ignored`, support snapshots, undo, batch updates, and LWW merge across local/cloud.
- Frequency, family, and coverage expose a top-50k Zipf dataset, word-family suggestions, and per-book coverage bands used for i+1 difficulty labeling.
- Spaced repetition wraps FSRS scheduling, due selection, forecasting, leech detection, and log persistence with safe validation and limited FIFO retention.
- Cloud sync maps Supabase rows to application shapes, paginates words, fetches books/chapters/progress, merges logs, and batches writes.
- Audio layers provide ranked browser voices, native Capacitor TTS, speech timeout guards, and a microphone recorder branching between native plugin and Web Speech API.
- Identity, stats, profile, and placement together supply display name/emoji, XP/coin/streak accounting, achievement/ladder generation, and an adaptive CEFR test.
- Course, challenge, and extras consume catalog assets and persist pacing/rewards locally.
- AI layer supports both Edge Function and BYOK direct calls, retries available models, parses loose JSON responses, and converts errors to friendly Vietnamese messages.
- Import/mining/extras handle ingestion previews, Zipped EPUB protection, Anki export metadata, and EWA extras datasets.
- Utilities include Android back stack, UK/US spelling variants, sentence splitting, Safe SavedWord creation, and Anki TSV formatting.

**Section sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [wordStates.ts:1-163](file://src/lib/wordStates.ts#L1-L163)
- [wordFrequency.ts:1-115](file://src/lib/wordFrequency.ts#L1-L115)
- [wordFamily.ts:1-91](file://src/lib/wordFamily.ts#L1-L91)
- [wordCoverage.ts:1-138](file://src/lib/wordCoverage.ts#L1-L138)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrsPlan.ts:1-71](file://src/lib/fsrsPlan.ts#L1-L71)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [identity.ts:1-28](file://src/lib/identity.ts#L1-L28)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)
- [profile.ts:1-154](file://src/lib/profile.ts#L1-L154)
- [placement.ts:1-200](file://src/lib/placement.ts#L1-L200)
- [bookStats.ts:1-116](file://src/lib/bookStats.ts#L1-L116)
- [course.ts:1-200](file://src/lib/course.ts#L1-L200)
- [challenge.ts:1-64](file://src/lib/challenge.ts#L1-L64)
- [ai.ts:1-200](file://src/lib/ai.ts#L1-L200)
- [importContent.ts:1-200](file://src/lib/importContent.ts#L1-L200)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [extras.ts:1-144](file://src/lib/extras.ts#L1-L144)
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [typing.ts:1-200](file://src/lib/typing.ts#L1-L200)
- [text.ts:1-59](file://src/lib/text.ts#L1-L59)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)

## Architecture Overview
At runtime, features consume these libraries through small typed APIs:
- Data entry goes through `text.ts` normalization and `wordStates.ts` mapping.
- Reading and training call dictionary, frequency, family, and SRS functions to score cards and show meanings.
- Catalog loaders feed dictionary, book stats, courses, and extras.
- Sync and storage bridge local memory/state to `localStorage` and Supabase tables.
- Audio is dispatched through platform-aware handlers.
- AI requests follow a model fallback path, parsing JSON with generous extraction and converting provider errors into user-facing messages.

```mermaid
sequenceDiagram
  participant UI as "Feature UI"
  participant Dict as "Dictionary Module"
  participant Cat as "Catalog Source"
  participant Http as "HTTP + Gzip"
  participant Store as "Storage Layer"
  participant SRS as "Spaced Repetition / Plan"
  participant Sync as "Cloud Sync"

  UI->>Dict: lookup(rawWord)
  Dict->>Cat: fetch(dictionary/A.json.gz)
  Cat->>Http: GET + timeout
  Http-->>Cat: Response (gz)
  Cat-->>Dict: text stream
  Dict-->>UI: entry | not_found | network_error
  UI->>Store: read/write progress/stats/logs
  UI->>SRS: selectDueWords()
  SRS->>Store: load review logs
  Sync->>Store: persist merged state/logs
  Sync->>Store: upsert scheduled state
```

**Diagram sources**
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)

## Detailed Component Analysis

### 6.1 Storage Layer — Keys, Day Keys, and localStorage Contracts
Responsibilities:
- Centralized key constants such as customBooks, savedWords, wordStates, reviewLogs, mined, progress, wordCache, settings, stats, course, shop, favorites, mistakes, memento, chats, challenge, identity, reminder, onboarding, placement, rating, and updateDismissed.
- Day-key formatting, normalization from legacy formats, and millisecond parsing for comparisons.
- Read/write JSON with catch-and-fallback, plus quota-exceeded handling that evicts chapter translation, sentence explanation, and word caches before retrying.
- Validation guards prevent NaN or malformed strings from leaking into UI.

Key behaviors:
- `formatDayKey(date)` returns `YYYY-MM-DD`.
- `normalizeDayKey(raw)` rejects malformed input and outputs zero-padded canonical form; invalid input returns empty string.
- `parseDayKeyMs(raw)` returns null on bad format, else milliseconds since epoch.
- `readJson<T>(key, fallback)` parses safely and returns fallback on parse failure.
- `writeJson<T>(key, value)` serializes to `localStorage`; on quota error, it evicts eligible caches and retries once.

Error handling:
- `isQuotaError` recognizes browser-specific quota exceptions.
- `reclaimStorageSpace` drops half of the largest cache entries or removes whole entries when needed.

Integration points:
- Consumed by identity, stats, challenge, mining, review logs, cloud sync, spaced repetition, and any screen that reads/writes persistent state.

Common issues and solutions:
- Out-of-quota errors: the module auto-evictables caches; still surface last-quota-timestamp to UI if persistent.
- Corrupt stored JSON: read helpers swallow errors and return defaults so screens keep rendering.

**Section sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)

### 6.2 Catalog Source Strategy — Remote First, Per-Source Timeout, Gzip
Responsibilities:
- Build candidate URLs preferring remote GitHub Pages on native APK builds and falling back to packaged base URL assets.
- Maintain a process-level preference flag toggled by successful remote fetches or local-only failures, reset automatically when the browser reports online status again.
- Return either a parsed response or null, letting callers decide further fallback paths.

APIs:
- `catalogCandidateUrls(path, context)` returns ordered URLs based on native/platform/base and optional remote base.
- `fetchCatalogFile(path, options)` accepts `init` and optional per-call `timeoutMs`. Returns `{ response, url }` or `null`.

Behavior:
- When fetching remotely fails, the function records failure, falls back to local, and prefers local thereafter until success again.
- Dictionary and other modules set per-source timeouts to avoid a slow remote path blocking offline assets.

Gzip handling:
- Network streams are passed to a gzip reader in caller code (`readMaybeGzipText`).

Integration points:
- Used by dictionary chunk loader, word frequency asset loader, course index, extras, and book stats.

Common issues and solutions:
- Stuck remote connection: per-source timeout prevents blocking offline access; fallback occurs after warning logging.
- Network restored: the `online` event resets preference back to remote.

**Section sources**
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

### 6.3 Dictionary Module — Chunked Loading, Meanings, and Lemma Fallback
Responsibilities:
- Load one gzipped letter chunk at a time. Cache at most six chunks; evict oldest on new load.
- Parse strict object payload and normalize meaning arrays to defined fields: POS, definition, CEFR, translations, examples with translation, and images.
- Exact match first, then try lemma candidates from `lemma.ts` before giving up.

APIs:
- `lookupDictionaryWord(raw)` returns `DictionaryEntry | null` with word, ipa, audioUrl, and meanings array.
- `lookupDictionaryWordDetailed(raw)` returns `{ status: "found" | "not_found" | "network_error" }` and full entry when found.
- `playDictionaryAudio(url)` attempts native audio playback and returns false on failure for UI fallback to TTS.

Caching:
- In-process chunk map with bounded size. Pending-load promise deduplicates concurrent same-letter requests.
- Errors are NOT cached; retries will occur later.

Error handling:
- Non-a–z initial letters return not found without issuing a 404 cycle.
- Invalid payload throws and warns; missing keys default to safe values.

Integration points:
- Feeds word lookup sheets, AI fallback decisions, and reading tooltips.

Common issues and solutions:
- Missing lemma: explicit lemma candidates reduce failed lookups for irregular verbs and derivatives.
- Slow network: per-call timeout avoids delaying offline usage.

**Section sources**
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)

### 6.4 Word States, Family, Frequency & Coverage
Word states:
- Values: `known`, `ignored`. Entries hold state and ISO timestamp.
- `normalizeWordStates(raw)` filters invalid entries so partial corruption does not invalidate the whole map.
- `setWordState`/`setWordStatesForKeys` produce new immutable maps.
- `captureWordStateSnapshots`/`restoreWordStateSnapshots` enable true Undo semantics by capturing old entries and restoring them precisely, including deletion of previously tracked keys.
- `applyWordStateBatch` returns changed keys and previous snapshot so UI can announce counts and provide rollback.
- `mergeWordStates(local, remote)` uses last-write-wins on `updatedAt`, with `known` preferred on tie timestamps.

Frequency and family:
- Loads gzipped `en-top50k.json.gz`, normalizes words, populates `entries` and `byWord` Map.
- `loadWordFrequency()` memoizes a single promise; `getWordFrequency(data, rawWord)` exact-then-lemma lookup.
- `buildWordFamily(word, frequencyData)` generates likely inflections, irregular forms, and lemma-derived forms filtered against the actual frequency dataset.

Coverage:
- Builds three sets from wordStates and savedWords, treating mastered saved words as known so coverage does not drop artificially.
- Computes token totals, unique canonical keys, new-word keys, and `coverage` percentage rounded to one decimal.
- Labels: Easy ≥ 95, Medium 85–94, Hard < 85.

Integration points:
- Used by vocabulary training, mining dialogs, book detail coverage, placement hints, and statistics panels.

Common issues and solutions:
- Large saved lists: coverage classifies by canonical key and expands forms conservatively to keep O(tokens).
- Bad timestamps: all date-like fields validate before merge or snapshot use.

**Section sources**
- [wordStates.ts:1-163](file://src/lib/wordStates.ts#L1-L163)
- [wordFrequency.ts:1-115](file://src/lib/wordFrequency.ts#L1-L115)
- [wordFamily.ts:1-91](file://src/lib/wordFamily.ts#L1-L91)
- [wordCoverage.ts:1-138](file://src/lib/wordCoverage.ts#L1-L138)

### 6.5 Spaced Repetition and FSRS Plan — Scheduler, Grades, Logs, Undo
Scheduler:
- Exposes FSRS exports: retrievability, mastery thresholds, grade labels/preview, outcome type, and mapped review function.
- `isDueForReview(word, now)` treats FSRS `due` first, otherwise `nextReviewAt`.
- `countDueWords(words, now)` counts all due items without limiting result count.
- `selectDueWords(words, maxItems, now)` sorts ascending due time and truncates for a practice session.
- Legacy `reviewWord(word, remembered, now)` translates boolean recall to FSRS grade 1/3.

Forecasting and leech detection:
- `forecastReviewLoad(words, now, days)` buckets reviews into day columns, folding overdue and same-day-later items into today’s column.
- `findLeechWords(words, threshold)` returns high-lapse words sorted by lapses.
- `isDifficultWord(word, threshold)` is a fast predicate.

Logs:
- Strict validator rejects malformed records; IDs are deduplicated across imports.
- Append operation merges incoming logs with local, applies un-doing flag, and trims to fixed maximum.
- `markReviewLogUndone(id, undone)` supports reversing review state.
- `mergeReviewLogs(local, remote)` preserves one-way “undone” flags and sorts by review time.

Weight optimization:
- The optimizer module exposes weight tuning controls consumed by settings views; stable field serialization follows FSRS card state schema.

Common issues and solutions:
- Overdue words that had “mastered”: they return to queue on next due, preventing permanent skip.
- Large review history: capped by constant and trimmed FIFO during append/save.

**Section sources**
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrsPlan.ts:1-71](file://src/lib/fsrsPlan.ts#L1-L71)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)

### 6.6 Cloud Sync and Merge — Tables, Scoping, and Last-Write-Wins
Mapping:
- Converts Supabase rows into `SavedWord`, `Book`, and `Chapter` objects while enforcing valid enums, bounds, and null-safe defaults.
- Chapter sentences keep only non-empty originals, assigning id fallbacks and sorting by order.

Fetch operations:
- `fetchCloudWords(userId)`: paginated 1000-row scans sorted by created_at descending, then id. Filters out rows without normalized words.
- `fetchCloudBooks(userId)`: fetches nested chapters and aggregates sentence counts.
- `fetchCloudProgress(userId)`: builds a per-book progress record clamped to valid ranges.

Mutations:
- `upsertCloudWordsBatch(userId, words)` splits large arrays into 50-item inserts to avoid query limits.

Merge strategies:
- Word state merges use last-write-wins with `updatedAt`; ties prefer `known`.
- Review logs merge by ID, preserving a one-directional undone flag even if another machine overwrites the same row.

Error behavior:
- Network or permission errors throw descriptive localized messages around each fetch.
- Null Supabase client results return empty collections rather than crashing screens.

Common issues and solutions:
- Many words crash page renders: pagination reduces payload size; filter ensures minimal usable rows reach UI state.
- Conflicting edits: deterministic LWW + stable tie-breaking keeps merges idempotent regardless of insertion order.

**Section sources**
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)

### 6.7 Media Hooks — Voice Ranking, Platform Branching, Recording Loops
Voice ranking:
- Scores browser voices by neural/natural/premium/enhanced keywords, Google/Microsoft providers, compact/desktop demotion, and local-service bonus.

TTS:
- `listVoices(timeoutMs)` waits Chrome’s `voiceschanged` event and sorts natural-to-old.
- `pickVoice(lang, voiceUri)` picks best by URI or language prefix.
- `speakText(options)` stops active speech, branches to Capacitor native engine on mobile, or cancels/starts Web Speech on desktop.
- Built-in guard schedules a duration cap proportional to text length and rate, guarding against engines that never fire end events.

STT:
- `isSpeechRecognitionSupported()` detects native Capacitor plugin or Web Speech constructor.
- `startSpeechRecognition({ lang, onPartial, timeoutMs })` returns a handle with `promise` and `stop()`.
- Native branch subscribes `partialResult` and races native task against configurable timeout.
- Web branch configures interim results and selects final transcript, rejecting on timeout.

Recording loop considerations:
- Microphone acquisition stops any current speaking to avoid feedback loops.
- Partial transcript callbacks allow live captioning for listening practice modes.

Common issues and solutions:
- Chrome delayed voice list: waiting for `voiceschanged` avoids empty listings.
- Engine hangs: computed timeout depends on text length and speed; explicit stop propagates to cleanup.

**Section sources**
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

### 6.8 Identity, Stats, Profile and Placement Test
Identity:
- Persistent `ProfileIdentity` stores name and emoji chosen from a fixed list.
- Loaded/saved through storage key with length capping and default avatar fallback.

Stats:
- Stores XP, coins, streak, daily goal minutes, today minutes, total minutes, last active day, and shield counter.
- Normalization prevents bad persisted numbers from reaching UI.
- Day transition resets today’s minutes, breaks streak on missed days, and consumes one shield only if exactly one day was missed.
- Activity recording clamps session minutes and awards XP using configurable multiplier, while incrementing coins and streak according to calendar proximity.

Profile:
- Produces rank tiers per level and a limited ladder window to prevent large RAM usage.
- Achievements are computed deterministically from snapshot metrics; no separate unlock state.
- Stat cards format numbers consistently for Statistics screens.

Placement test:
- Defines A1/B2 scale, skill groups, question limits, pass ratio, and required minimum answers per level.
- Session tracks asked IDs, answers, correct/wrong streaks, and completion state.
- Question picker balances skills and selects nearest available level when pool shrinks.
- Result computes CEFR estimate only when data volume suffices; otherwise defaults low and marks insufficient data.

Common issues and solutions:
- Clock drift or timezone shifts: day comparison uses normalized dates and refuses to break streak falsely when already active or future-dated.
- Randomizer contract: optional random function must return `[0, 1)` or throws; test mode passes deterministic random.

**Section sources**
- [identity.ts:1-28](file://src/lib/identity.ts#L1-L28)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)
- [profile.ts:1-154](file://src/lib/profile.ts#L1-L154)
- [placement.ts:1-200](file://src/lib/placement.ts#L1-L200)

### 6.9 Book Metadata, Stats and Reading Analytics
Grouping:
- Per-book stats use canonical book identifiers and cover variants through catalog metadata.
- Coverage baseline for readability assumes A1 → top 3k, A2/B1 → top 5k, B2/C1 → top 10k.

Readability bands:
- `studyBand(coverage)` classifies as Easy above 98, Medium 95–98, Hard below.
- `isComfortableBook(entry, level)` requires coverage within 95–98 at baseline level.
- `i1Distance(entry, level)` measures distance from target band center; Infinity when coverage is unknown.
- `estimatedNewWordsPer1000(entry, level)` returns rough new-word density from coverage shortfall.

Asset loading:
- `loadBookStats()` memoizes async promise; `useBookStats()` returns null until loaded so components render placeholders.

Common issues and solutions:
- Missing coverage for a book: methods return safe null/Infinity instead of breaking charts.
- Cached promise reuse: test hook resets promise between runs to ensure fresh fetches.

**Section sources**
- [bookStats.ts:1-116](file://src/lib/bookStats.ts#L1-L116)

### 6.10 Training, Course, Challenges and Gamification
Course:
- Index structure contains sections, units, and lessons, including image hints for roadmap visuals.
- Exercise kinds: explain, word card, passage, pick, build, spell, speak, dialog.
- Index cached in-memory; individual lesson contents cached separately up to a limit; requests are deduplicated.
- Parsing validates index and content structures and warns on malformed responses rather than throwing mid-navigation.

Challenges:
- Daily 10-question sessions; reward requires at least 70%.
- Reward scales coins by correct count while capping XP flatly.
- History kept for 90 days to bound storage growth.

Gamification logic:
- XP derived from activity minutes multiplied by level/session multipliers; coins derive from minutes spent.
- Achievement definitions compare snapshot values against thresholds without storing extra unlock flags.

Common issues and solutions:
- Lesson load failures: cached broken downloads are not persisted; UI should retry index navigation.
- Double award prevention: daily claim check compares highest score against total rather than recording duplicate rewards.

**Section sources**
- [course.ts:1-200](file://src/lib/course.ts#L1-L200)
- [challenge.ts:1-64](file://src/lib/challenge.ts#L1-L64)
- [profile.ts:1-154](file://src/lib/profile.ts#L1-L154)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)

### 6.11 AI Integration Layer — Edge Function vs BYOK, Retry and Quota Handling
Contract:
- Accepts configuration such as source/target languages, topic/import/review mode, level, and optional focus words.
- Extracts loose JSON from fenced blocks or surrounding text, tolerating imperfect model output.
- Validates text fields with maximum lengths suited to prompt templates and card UI.

Fallback model list:
- Ordered models prioritize last successful model among supported families and rotate through available names.
- Model availability probe determines whether temperature control applies for compatible endpoints.

Retry and quota handling:
- Timeout is enforced at HTTP level; timeout errors produce specific guidance about reducing batch size.
- Status codes translate into clear Vietnamese messages distinguishing wrong API key, invalid request, quota/rate limits, server errors, and connectivity problems.

Writing check:
- Supports Edge Function invocation checks with early exit when no authenticated session is present to avoid unnecessary 401 traffic.
- Uses generic JSON parsing helpers for consistent response shaping across features.

Common issues and solutions:
- Expired key: message directs users to Settings rather than assuming network issue.
- Quota exceeded: short pause suggestion prevents immediate flood retries.

**Section sources**
- [ai.ts:1-200](file://src/lib/ai.ts#L1-L200)

### 6.12 Import, Mining and Extras
Ingestion:
- Accepts TXT, MD, SRT, VTT, and EPUB, with explicit accepted MIME list.
- Guards ZIP bomb attacks by bounding total uncompressed size and per-entry size.
- Sentence splitter separates paragraphs and lines; heading markdown becomes chapters for plain text inputs.
- Finalization rejects empty documents, enforces max sentences, and emits warnings for missing chapter headings.

Decoding:
- HTML entities are decoded safely for numeric hex/decimal codes and recognized named entities.
- Inline media tags and inline Markdown are stripped before conversion to clean text.

Mining:
- Records mined-at timestamps per normalized key.
- Normalization filters invalid entries; mark operation returns new map; check operation is constant-time.

Extras:
- Loads Memento levels, chat dialogues, and tutor courses from gzipped catalog JSON.
- Filtering excludes levels/cards with too few items; chats grouped by preselected difficulty tabs.

Common issues and solutions:
- Oversized file: early rejection avoids freezing the tab.
- Malformed extras JSON: parsers warn but return empty arrays so UX remains intact.

**Section sources**
- [importContent.ts:1-200](file://src/lib/importContent.ts#L1-L200)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [extras.ts:1-144](file://src/lib/extras.ts#L1-L144)

### 6.13 Utilities and Contracts
Back stack:
- LIFO handler registry allows modals, bottom sheets, and subviews to intercept Android hardware back button.
- React hook installs and removes registration when modal visibility changes.

Tokenization and typing:
- Sentence splitting splits on paragraph boundaries followed by sentence-ending punctuation; helper creates a consistent `SavedWord` seed.
- Spelling variant database maps British/American forms, generating inflected permutations for comparison.
- Evaluation produces character-level feedback showing first mismatch position, selected variant acceptance, and answer vs typed alignment.

Anki export:
- Builds UTF-8 header directives and six-tab columns.
- Sanitizes cells so tabs and line breaks do not corrupt table layout.
- Filename includes current date; filtering excludes empty front or meaning rows.

Common issues and solutions:
- Wrong variant accepted: evaluation chooses the variant closest to typed input for smoother typing feedback.
- Invalid Anki TSV: escaping guarantees safe downstream importing.

**Section sources**
- [backStack.ts:1-48](file://src/lib/backStack.ts#L1-L48)
- [text.ts:1-59](file://src/lib/text.ts#L1-L59)
- [typing.ts:1-200](file://src/lib/typing.ts#L1-L200)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)

## Dependency Analysis
The core libraries form a shallow dependency tree where catalog, storage, and text normalization act as common foundations. Higher layers depend on them but rarely introduce circular imports directly.

```mermaid
graph LR
  Text["text.ts"]
  Storage["storage.ts"]
  Catalog["catalogSource.ts"]
  Dictionary["dictionary.ts"]
  Frequency["wordFrequency.ts"]
  Family["wordFamily.ts"]
  Coverage["wordCoverage.ts"]
  SRS["spacedRepetition.ts"]
  Plan["fsrsPlan.ts"]
  Logs["reviewLogs.ts"]
  Cloud["cloudSync.ts"]
  TTS["tts.ts"]
  STT["stt.ts"]
  Identity["identity.ts"]
  Stats["userStats.ts"]
  Profile["profile.ts"]
  Placement["placement.ts"]
  Course["course.ts"]
  Challenge["challenge.ts"]
  AI["ai.ts"]
  Import["importContent.ts"]
  Mining["mining.ts"]
  Extras["extras.ts"]
  Anki["ankiExport.ts"]

  Text --> Dictionary
  Text --> Import
  Storage --> Identity
  Storage --> Stats
  Storage --> Challenge
  Storage --> Mining
  Storage --> Logs
  Catalog --> Dictionary
  Catalog --> Frequency
  Catalog --> Course
  Catalog --> Extras
  Catalog --> BookStats
  Dictionary --> Text
  Frequency --> Catalog
  Frequency --> Text
  Family --> Text
  Family --> Frequency
  Coverage --> Text
  SRS --> Plan
  SRS --> Logs
  Cloud --> SRS
  Cloud --> Logs
  TTS --> STT
  Profile --> Stats
  Course --> Catalog
  AI --> Text
  Extras --> Catalog
  Mining --> Storage
  Anki --> Storage
```

**Diagram sources**
- [text.ts:1-59](file://src/lib/text.ts#L1-L59)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [wordFrequency.ts:1-115](file://src/lib/wordFrequency.ts#L1-L115)
- [wordFamily.ts:1-91](file://src/lib/wordFamily.ts#L1-L91)
- [wordCoverage.ts:1-138](file://src/lib/wordCoverage.ts#L1-L138)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [fsrsPlan.ts:1-71](file://src/lib/fsrsPlan.ts#L1-L71)
- [reviewLogs.ts:1-133](file://src/lib/reviewLogs.ts#L1-L133)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [identity.ts:1-28](file://src/lib/identity.ts#L1-L28)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)
- [profile.ts:1-154](file://src/lib/profile.ts#L1-L154)
- [course.ts:1-200](file://src/lib/course.ts#L1-L200)
- [challenge.ts:1-64](file://src/lib/challenge.ts#L1-L64)
- [ai.ts:1-200](file://src/lib/ai.ts#L1-L200)
- [importContent.ts:1-200](file://src/lib/importContent.ts#L1-L200)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [extras.ts:1-144](file://src/lib/extras.ts#L1-L144)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)

**Section sources**
- [text.ts:1-59](file://src/lib/text.ts#L1-L59)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)

## Performance Considerations
- Keep dictionary chunks bounded to six to prevent large heap growth on weak devices.
- Memoize catalog and asset promises to avoid repeated network requests.
- Use per-source timeouts so remote slowdowns never block offline catalogs.
- Slice review logs by fixed limit and trim older entries during merges.
- Normalize inputs early to prevent accidental large intermediate arrays.
- Clamp activity minutes to reasonable bounds so XP/coin bursts cannot skew counters.
- Use LWW merges with timestamps to make sync predictable and cheap.

## Troubleshooting Guide
Symptoms and remedies:
- Storage quota warnings appear repeatedly: verify cached dictionaries and sentence caches can be safely evicted; consider clearing chapter translations in Settings if user choice permits.
- Dictionary lookup always returns network error: check remote GitHub Pages availability and confirm gzip decoder is called; the module will retry on subsequent lookups because errors are not cached.
- Vocabulary coverage shows unexpectedly low accuracy: ensure `saveWord` uses normalized keys and that `buildCoverageSets` treats mastered words as known.
- Daily streak resets incorrectly: verify last active day is normalized and that day transition accounts for timezone moves or today already being active.
- Practice returns more than expected due words: `countDueWords` intentionally does not truncate; use `selectDueWords` for capped session batching.
- TTS never stops: rely on built-in speech timeout guard and stop-all flow; avoid starting new speech until sequence number confirms previous cancellation completed.
- STT hangs indefinitely: raise timeout and ensure micro permissions were granted; partial results should keep UI responsive.
- AI returns gibberish JSON: use loose parser to extract fenced blocks; reduce prompt length or batch size to avoid truncation.
- Anki import has shifted columns: always run through TSV builder; never concatenate raw cell values into rows.

**Section sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [wordCoverage.ts:1-138](file://src/lib/wordCoverage.ts#L1-L138)
- [userStats.ts:1-200](file://src/lib/userStats.ts#L1-L200)
- [spacedRepetition.ts:1-62](file://src/lib/spacedRepetition.ts#L1-L62)
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [ai.ts:1-200](file://src/lib/ai.ts#L1-L200)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)

## Conclusion
The `src/lib/` layer provides consistent contracts around normalization, asset loading, durable state, scheduling, audio, and AI calls. By centralizing key naming, day normalization, gzip decoding, and quota-safe persistence, these modules let feature screens stay focused on interaction while reliability concerns are handled once at this foundational level.