# Data Pipeline & Catalog Scripts

<cite>
**Referenced Files in This Document**
- [scripts/_appewa-common.mjs](file://scripts/_appewa-common.mjs)
- [scripts/appewa-crawl-full.mjs](file://scripts/appewa-crawl-full.mjs)
- [scripts/appewa-export-full.mjs](file://scripts/appewa-export-full.mjs)
- [scripts/appewa-crawl-learning.mjs](file://scripts/appewa-crawl-learning.mjs)
- [scripts/appewa-export-learning.mjs](file://scripts/appewa-export-learning.mjs)
- [scripts/appewa-crawl-extras.mjs](file://scripts/appewa-crawl-extras.mjs)
- [scripts/appewa-export-extras.mjs](file://scripts/appewa-export-extras.mjs)
- [scripts/verify-catalog.mjs](file://scripts/verify-catalog.mjs)
- [scripts/verify-public.mjs](file://scripts/verify-public.mjs)
- [scripts/appewa-download-media.mjs](file://scripts/appewa-download-media.mjs)
- [scripts/build-book-stats.mjs](file://scripts/build-book-stats.mjs)
- [scripts/backup-appewa-audio.mjs](file://scripts/backup-appewa-audio.mjs)
- [scripts/appewa-sync.mjs](file://scripts/appewa-sync.mjs)
- [scripts/register-sync-task.ps1](file://scripts/register-sync-task.ps1)
- [scripts/appewa-sync-scheduled.ps1](file://scripts/appewa-sync-scheduled.ps1)
- [scripts/build-word-frequency.py](file://scripts/build-word-frequency.py)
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

The EWA catalog data pipeline is a collection of Node.js and Python scripts under `scripts/` that transforms licensed content hosted at the AppEWA (`api.appewa.com`) web service into static assets shipped inside `public/catalog/appewa/` for the LinguaFlow application. The pipeline has two distinct stages: **crawl/export** (Node.js, requires an authenticated session token) and **verify/push** (Node.js, CI-safe checks plus optional Git push). Media files (audio MP3/m4a, cover images, dictionary audio/images) are deliberately never committed to version control because of copyright restrictions and their combined size (roughly 27 GB), so they live in `data/appewa-full/media/` on the operator's machine and are downloaded separately by the operator or a scheduled task.

Every script follows the same conventions established in `_appewa-common.mjs`: it reads an EWA session token from the environment, issues HTTP requests with retry logic for throttling/server errors while aborting immediately on `401/403` (expired token), writes intermediate gzip JSON fragments under `data/appewa-full/`, and produces stable deterministic filenames based on content hashes so re-runs are fast incremental operations.

## Project Structure

```mermaid
graph TB
    subgraph "Crawl Stage (requires APPEMA_TOKEN)"
        A["appewa-crawl-full.mjs"]
        B["appewa-crawl-learning.mjs"]
        C["appewa-crawl-extras.mjs"]
        D["appewa-download-media.mjs"]
    end

    subgraph "Intermediate storage"
        X["data/appewa-full/<books|dictionary-parts|extras|learning>"]
    end

    subgraph "Export Stage (static catalog)"
        E["appewa-export-full.mjs"]
        F["appewa-export-learning.mjs"]
        G["appewa-export-extras.mjs"]
    end

    subgraph "Published output"
        Y["public/catalog/appewa/<index|books|dictionary|shelves|words|learning|extras>"]
    end

    subgraph "Verification & Automation"
        H["verify-catalog.mjs"]
        I["verify-public.mjs"]
        J["build-book-stats.mjs"]
        K["backup-appewa-audio.mjs"]
        L["build-word-frequency.py"]
        M["appewa-sync.mjs --push"]
        N["register-sync-task.ps1 / appewa-sync-scheduled.ps1"]
    end

    A --> X
    B --> X
    C --> X
    D --> X
    X --> E
    X --> F
    X --> G
    E --> Y
    F --> Y
    G --> Y
    H --> Y
    I --> Y
    J --> Y
    K --> Y
    L --> Y
    M --> A
    M --> E
    M --> H
    M --> D
    N --> M
```

**Diagram sources**
- [scripts/appewa-crawl-full.mjs:1-20](file://scripts/appewa-crawl-full.mjs#L1-L20)
- [scripts/appewa-export-full.mjs:1-25](file://scripts/appewa-export-full.mjs#L1-L25)
- [scripts/appewa-sync.mjs:1-45](file://scripts/appewa-sync.mjs#L1-L45)

All crawl scripts write into `data/appewa-full/`; all export scripts read from `data/appewa-full/` and write into `public/catalog/appewa/`. The `data/` directory is ignored by git; `public/catalog/appewa/` is the only artifact that is committed.

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-crawl-full.mjs:1-20](file://scripts/appewa-crawl-full.mjs#L1-L20)
- [scripts/appewa-export-full.mjs:1-25](file://scripts/appewa-export-full.mjs#L1-L25)

## Core Components

The pipeline is composed of eleven entry points, grouped by lifecycle phase.

| Script | Phase | Purpose | Inputs | Outputs | Exit Code Semantics |
| --- | --- | --- | --- | --- | --- |
| `appewa-crawl-full.mjs` | Crawl | Fetch library, books, reader bundles, full dictionary, and catalog extras | `APPEMA_TOKEN`, optional `--force`, `--concurrency=N`, `--limit=N` | `data/appewa-full/library.json`, `books/*.json.gz`, `dictionary-parts/*.json.gz`, `dictionary-detail-parts/*.json.gz`, `word-ids.json.gz`, `catalog-pages.json`, `sync-report.json` | `0` success; `1` invalid command/token/network; throws `AuthExpiredError` |
| `appewa-export-full.mjs` | Export | Build v3 index, per-book compacted chapters with audio timestamps, letter-sharded dictionary, shelves, training words | `data/appewa-full/books/*.json.gz`, `dictionary.json.gz` | `public/catalog/appewa/index.json`, `books/*.json.gz`, `dictionary/*.json.gz`, `shelves.json`, `words.json` | `1` if zero books found or unexportable books remain |
| `appewa-crawl-learning.mjs` | Crawl | Fetch roadmap + lessons (v1/v2 courses API) | `APPEMA_TOKEN`, `--force`, `--concurrency=N`, `--limit=N` | `data/appewa-full/learning/roadmap.json`, `lessons/*.json.gz` | `1` on failure |
| `appewa-export-learning.mjs` | Export | Build static learning index, word packs per CEFR level | `data/appewa-full/learning/` | `public/catalog/appewa/learning/index.json.gz`, `lessons/*.json.gz` | `1` on missing input |
| `appewa-crawl-extras.mjs` | Crawl | Fetch Memento levels/cards, character chats bundle, tutor course list + dialogues | `APPEMA_TOKEN`, `--force` | `data/appewa-full/extras/memento-levels.json`, `memento/*.json.gz`, `chats.json`, `tutor.json` | `1` on empty or failed endpoint |
| `appewa-export-extras.mjs` | Export | Enrich Memento cards with Vietnamese meanings from dictionary, normalize chats/tutor | `data/appewa-full/extras/*`, `dictionary.json.gz` | `public/catalog/appewa/extras/memento.json.gz`, `chats.json.gz`, `tutor.json.gz` | `1` on failure |
| `verify-catalog.mjs` | Verify | Deep validate crawled source against exported catalog (sentence order, headings, audio timing) | `data/appewa-full`, `public/catalog/appewa` | Console report + `errors[]`/`warnings[]` counts | `1` when any error found |
| `verify-public.mjs` | Verify | CI-safe quick check of committed `public/catalog/appewa` only | `public/catalog/appewa` | Console report + exit code | `1` on any inconsistency |
| `appewa-download-media.mjs` | Download | Resume-safe download of audio (~24 GB), covers (~0.9 GB), dictionary assets (~18 GB) | `public/catalog/appewa/index.json`, `data/appewa-full/dictionary.json.gz` | `data/appewa-full/media/audio/*.mp3`, `covers/*`, `words/*` | `0` partial success |
| `build-book-stats.mjs` | Report | Compute tokens/sentences/readability (Flesch-Kincaid/FRE/ASL) and vocabulary coverage | `public/catalog/appewa/books/*.json.gz`, `frequency/en-top50k.json.gz` | `public/catalog/appewa/book-stats.json.gz` | `1` if frequency asset missing |
| `backup-appewa-audio.mjs` | Backup | Personal backup of book audio MP3/m4a via manifest | `public/catalog/appewa/index.json` | `<out>/manifest.json` + `*.mp3`/`*.m4a` | `0` success |
| `build-word-frequency.py` | Preprocess | Produce top-50k English word frequency list using `wordfreq` | pip `wordfreq` | `public/catalog/appewa/frequency/en-top50k.json.gz` | `1` on missing package |
| `appewa-sync.mjs` | Orchestrate | Incremental sync: lock → check token → crawl → export → verify → download media → report → optionally push | `APPEMA_TOKEN`, `--push`, `--no-media` | `sync-report.json`, optional git commit+push | `2` expired token; `3` concurrent lock; `1` other failures |
| `register-sync-task.ps1` | Automation | Register Windows Task Scheduler job at 21:00 | PowerShell | ScheduledTask "LinguaFlow - EWA sync" | exits non-zero on failure |
| `appewa-sync-scheduled.ps1` | Runner | Wrapper executed by Task Scheduler, invokes sync silently | None | logs to `data/appewa-full/logs` | forwards sync exit code |

**Section sources**
- [scripts/appewa-crawl-full.mjs:1-30](file://scripts/appewa-crawl-full.mjs#L1-L30)
- [scripts/appewa-export-full.mjs:1-15](file://scripts/appewa-export-full.mjs#L1-L15)
- [scripts/appewa-crawl-learning.mjs:1-30](file://scripts/appewa-crawl-learning.mjs#L1-L30)
- [scripts/appewa-export-learning.mjs:1-20](file://scripts/appewa-export-learning.mjs#L1-L20)
- [scripts/appewa-crawl-extras.mjs:1-25](file://scripts/appewa-crawl-extras.mjs#L1-L25)
- [scripts/appewa-export-extras.mjs:1-22](file://scripts/appewa-export-extras.mjs#L1-L22)
- [scripts/appewa-download-media.mjs:1-20](file://scripts/appewa-download-media.mjs#L1-L20)
- [scripts/backup-appewa-audio.mjs:1-22](file://scripts/backup-appewa-audio.mjs#L1-L22)
- [scripts/appewa-sync.mjs:1-40](file://scripts/appewa-sync.mjs#L1-L40)

## Architecture Overview

The pipeline is a linear production line with parallel branches feeding into a shared intermediate store. Each stage is idempotent: re-running after an interruption continues from the last successfully written file or gzip fragment.

```mermaid
flowchart TD
    Start(["Operator runs sync"]) --> AcquireLock["acquireLock()<br/>.sync.lock"]
    AcquireLock --> CheckToken{"checkToken()<br/>api/appewa.com ok?"}
    CheckToken -->|401/403| ErrToken["SyncError code=2<br/>TOKEN đã hết hạn"]
    CheckToken -->|ok| Snapshot["snapshot()<br/>dataBookIds / publicBookIds / indexIds"]
    Snapshot --> CrawlNew["crawlBooks()<br/>only new material ids"]
    CrawlNew --> CatalogExtras["crawlCatalogExtras()<br/>discover variants"]
    CatalogExtras --> DictPart["crawlDictionary()<br/>incremental parts"]
    DictPart --> ExportFull["export.shelf + export.index + export.dictionary"]
    ExportFull --> Verify["verify-catalog.mjs"]
    Verify --> PassVerify{"all errors = 0?"}
    PassVerify -->|no| FailReport["failReport()<br/>write sync-report.json"]
    PassVerify -->|yes| MaybeMedia{"WITH_MEDIA ?"}
    MaybeMedia -->|yes| DownloadMedia["download media audio/covers/words<br/>resume skip existing"]
    MaybeMedia -->|no| WriteReport["write sync-report.json"]
    DownloadMedia --> WriteReport
    WriteReport --> MaybePush{"PUSH flag ?"}
    MaybePush -->|no| Done(["exit 0"])
    MaybePush -->|yes| Push["git add + commit + push<br/>GitHub Pages picks up public/"]
    Push --> Done
    ErrToken --> End(["exit 2"])
    FailReport --> End2(["exit 1"])
```

**Diagram sources**
- [scripts/appewa-sync.mjs:40-120](file://scripts/appewa-sync.mjs#L40-L120)
- [scripts/appewa-sync.mjs:120-200](file://scripts/appewa-sync.mjs#L120-L200)

The orchestration flow in `appewa-sync.mjs` performs these steps atomically within one process: acquire a PID-based `.sync.lock` (preventing overlapping long-running syncs), validate the EWA token against `/api/v29/library`, snapshot current file sets on disk versus `index.json`, invoke `appewa-crawl-full.mjs` then `appewa-export-full.mjs`, run `verify-catalog.mjs`, optionally run `appewa-download-media.mjs`, then write `data/appewa-full/sync-report.json`, and finally — only when `--push` is passed — commit and push `public/` so GitHub Pages deploys immediately.

**Section sources**
- [scripts/appewa-sync.mjs:1-40](file://scripts/appewa-sync.mjs#L1-L40)
- [scripts/appewa-sync.mjs:40-120](file://scripts/appewa-sync.mjs#L40-L120)

## Detailed Component Analysis

### Token Handling

The common module centralizes authentication so every script behaves identically:

1. `readAppewaToken()` returns the first non-empty token found in this priority order: `process.env.APPEMA_TOKEN` → `%TEMP%\appewa\token.txt` → `data/appewa-full\token.txt`.
2. `buildAppewaHeaders(token, opts)` attaches `X-Session-Id`, `X-Client-Stack=expo`, `X-Application-Version=26.1204.14344`, `X-Platform-Id=255c5893-...`, `X-Timezone=+0700`, plus `Accept-Language` and forwarded `extra` headers.
3. `requestAppewaJson(url, opts)` retries once-once for `429/5xx`/network errors with exponential backoff (`sleep(1200*attempt)` between server responses and `sleep(700*attempt)` for transient fetch errors) but throws `AuthExpiredError` immediately for `401/403` instead of retrying uselessly.

For background scheduler runs, `childEnv()` in `appewa-sync.mjs` also injects `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never` so Git does not hang waiting for credential UI.

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-sync.mjs:150-190](file://scripts/appewa-sync.mjs#L150-L190)

### Crawl Full (`appewa-crawl-full.mjs`)

Arguments: `all` | `library` | `books` | `catalog` | `dictionary`, with flags `--force` and `--concurrency=N` (clamped to `[1..6]`) and `--limit=N`.

- `library`: fetches `/api/v29/library` with fields for books, articles, compilations and bookshelves; cached as `library.json`.
- `books`: `flattenMaterials()` deduplicates materials across `books`, `articles`, `compilations`, and shelf children; `crawlBook(material)` downloads the reader bundle ZIP, unpacks it via an EOCD scanner + `zlib.inflateRawSync` per entry, parses `_vi_vN` files, builds a payload containing `bookId`, `book`, `readerMeta`, `bundleInfo`, and `sentences`, and persists `books/<id>.json.gz`. It emits per-batch progress every 25 books and records mismatch counts when expected chapter sentence totals do not match.
- `crawlCatalogExtras()`: pages `/api/v29/library/catalogs/materials?subform={dictor,topic,article}&limit=100&skip=${n}` until no items remain, caches pages, and reuses `crawlBooks()` with only the uncached set.
- `crawlDictionary()`: loads `word-ids.json.gz` (preserving prior ids), merges memento card `wordId`s, splits ids into batches of 150, requests rich entries via `/words/api/v2/dict/words/list` and detail entries via `/words/api/v2/list`, writes gzipped part files named by `incrementalPartName(ids)` (SHA1-based), and merges everything into `dictionary.json.gz` plus `dictionary-report.json`.
- `collectMementoWordIds()` reads `extras/memento-levels.json` and each `extras/memento/<levelId>.json.gz` to enrich the dictionary with cards that share word ids but do not appear in book sentences.

```mermaid
flowchart TD
    Start(["crawlBooks(library, options)"]) --> Init["flattenMaterials() + seen Set"]
    Init --> LoopPending{"pending.length > 0?"}
    LoopPending -->|no| PersistReport["write word-ids.json.gz + report"]
    LoopPending -->|yes| Batch["batch = pending.splice(0)"]
    Batch --> WorkerSpawn["spawn min(6, concurrency) workers"]
    WorkerSpawn --> TryFile{"file exists AND NOT force?"}
    TryFile -->|yes| LoadCache["readGzipJson(file)"]
    LoadCache --> CacheOk{"parsed OK?"}
    CacheOk -->|no| RemoveBad["fs.rm broken file"]
    CacheOk -->|yes| Reuse["accumulate sentence stats + enqueue variants"]
    TryFile -->|no| CrawlBook["crawlBook(material)<br/>download bundleZIP + unzip + parse"]
    CrawlBook --> Stats["update books/sentences/playmapWords/languages"]
    Stats --> VariantCheck{"expected != actual sent?"}
    VariantCheck -->|yes| RecordFail["record countMismatch + failures"]
    VariantCheck -->|no| EnqueueVariants["enqueueVariants(variantIds)"]
    RecordFail --> Sleep["sleep 120"]
    EnqueueVariants --> Sleep
    Sleep --> LoopPending
```

**Diagram sources**
- [scripts/appewa-crawl-full.mjs:201-400](file://scripts/appewa-crawl-full.mjs#L201-L400)

**Section sources**
- [scripts/appewa-crawl-full.mjs:201-600](file://scripts/appewa-crawl-full.mjs#L201-L600)
- [scripts/appewa-crawl-full.mjs:601-765](file://scripts/appewa-crawl-full.mjs#L601-L765)

### Export Full (`appewa-export-full.mjs`)

Reads `data/appewa-full/books/*.json.gz` and writes:

- `public/catalog/appewa/books/<slugify(id)>.json.gz` — a version-3 payload with a single chapter containing sentences flattened from `source.sentences`; each sentence carries `isHeading`/`headingLevel` derived from `markdown` attributes and `isChapterHeader`, plus `audioStart`/`audioEnd` taken from the first/last playmap intervals where `audioEnd > audioStart`.
- `index.json` — per-book metadata including `coverUrl` (small), `coverUrlLarge` (medium or large), `audioUrl` resolved from `readerMeta.audioMP3`, `book.meta.audioMP3`, or `book.audioURL`, `createdAt` copied from `catalog-pages.json` when available, and `sentenceCount`.
- `shelves.json` — bookshelves whose materials are present in the index, sorted descending by `bookIds.length`.
- `dictionary/<letter>.json.gz` — words normalized and grouped by first alphabetized letter (or `other`), with duplicate translations/examples removed, meanings capped at 8, examples capped at 3 per meaning, and images capped at 2; `meta.json` records per-letter chunk size and word count; `words.json` is the top-3000 most frequent playable entries for training.

The script deletes the old `books/` tree before rewriting, so a stale file from a previous run cannot linger alongside the new one. If zero books exist or any book has no sentences, it prints a FAIL summary and exits `1`.

**Section sources**
- [scripts/appewa-export-full.mjs:1-390](file://scripts/appewa-export-full.mjs#L1-L390)

### Learning Crawl and Export

`appewa-crawl-learning.mjs` requests `GET /courses/v1/roadmap?included=texts,chatTests` then `GET /courses/v2/lessons/{id}?nativeLanguage=vi`. Rich text nodes are flattened with emphasis wrapped in `*...*`, and exercises are mapped into a small normalised form with kinds: `explain`, `word`, `passage`, `pick`, `build`, `spell`, `speak`, `dialog`. Per-message video is supported for `testChat` through `media.messages[i]`.

`appewa-export-learning.mjs` builds `index.json.gz` with sections → units → lessons (skipping lessons without `lesson.id` or without a crawled lesson payload), plus `packs` keyed by CEFR level containing up to 400 unique vocabulary words per level. Lessons not available are excluded from the index so users never open an empty screen.

**Section sources**
- [scripts/appewa-crawl-learning.mjs:1-260](file://scripts/appewa-crawl-learning.mjs#L1-L260)
- [scripts/appewa-export-learning.mjs:1-120](file://scripts/appewa-export-learning.mjs#L1-L120)

### Extras Crawl and Export

`appewa-crawl-extras.mjs` handles three independent resources:

- **Memento**: lists `/memento/v2/levels`, then GETs `/memento/v2/levels/{id}/cards` per level; each card is reduced to `{wordId, word, audio, image}`; results stored gzipped under `extras/memento/<levelId>.json.gz`.
- **Chats**: downloads the static bundle JSON from `https://storage.appewa.com/api/v1/files/push:chats:en:vi` via plain `fetch`.
- **Tutor**: enumerates `/tutor/v1`, then for every `aiDialogue` resolves `/tutor/v1/dialogues/{id}`, collapsing into a flat structure of `{id, title, description, level, image, avatar, minutes, tasks}`.

`appewa-export-extras.mjs` joins each Memento card back to `dictionary.json.gz` by `wordId` first, falling back to exact word lookup, and selects either translated pairs (word↔translation) or illustration-backed pairs depending on how many cards had a translation — a threshold of fewer than 4 forces the image mode so every level has enough pairs. Chats are folded to `{question, hint, answer, options, questionAudio, answerAudio}` and Tutor stays as-is; all payloads are gzipped under `public/catalog/appewa/extras/`.

**Section sources**
- [scripts/appewa-crawl-extras.mjs:1-187](file://scripts/appewa-crawl-extras.mjs#L1-L187)
- [scripts/appewa-export-extras.mjs:1-120](file://scripts/appewa-export-extras.mjs#L1-L120)

### Verification Gateways

`verify-catalog.mjs` is the authoritative cross-check: it reads both `data/appewa-full/books/<id>.json.gz` (source) and `public/catalog/appewa/books/<id>.json.gz` (export) and asserts:

- identical sentence count, ordered exactly, original text equal byte-for-byte,
- `isHeading` matches the computed heading level (`h1` → 1, any other `h[2-6]` → 2, `isChapterHeader` → 1 on first sentence, else 2),
- `headingLevel` equals the expected level,
- `audioStart`/`audioEnd` match the first and last playmap intervals exactly,
- start times are non-decreasing,
- word arrays match (when non-empty) in cardinality,
- `index.json.sentenceCount` matches the actual array length,
- `description` mirrors the book annotation when present, and `audioUrl` starts with `https://`.

It accumulates statistics such as timed body/headings, untimed body, audio overlaps/backwards/long audio, and missing translations. Notably, missing translations are counted but do **not** block publishing, matching the design intent.

`verify-public.mjs` is the CI counterpart: it reads only committed files under `public/catalog/appewa`, asserts `index.json` is a non-empty array with unique, titled entries having a valid `audioUrl` and `createdAt`, verifies every `appewa-*.json.gz` has version 3, exactly one chapter, non-empty `chapters[0].title === ""`, non-empty `original` text, consistent `audioStart`/`audioEnd`, correct `sentenceCount`, correctly shaped `words` arrays, and dictionary chunks whose count matches `meta.json.words`. It additionally validates that npm scripts `catalog:crawl`, `catalog:export`, `catalog:verify` still exist in `package.json`, and that `learning/index.json.gz` is present. It treats heavy overlaps as warnings rather than errors, mirroring `verify-catalog.mjs`.

```mermaid
stateDiagram-v2
    [*] --> ReadIndex
    ReadIndex --> ValidateEntries : "index.json is non-empty array"
    ValidateEntries --> CheckFiles : "unique ids, titles, audioUrl, createdAt"
    CheckFiles --> ScanBooks : "exportedIds == index length"
    ScanBooks --> PerSentenceCheck : "for each book payload"
    PerSentenceCheck --> TimingChecks : "version=3, one chapter, monotonic timing"
    TimingChecks --> DictCheck : "dictionary chunks match meta"
    DictCheck --> ShelvesAndWords : "each shelf.bookId exists in index"
    ShelvesAndWords --> LearningCheck : "learning/index.json.gz present"
    LearningCheck --> Report{"any errors?"}
    Report -->|yes| ExitFail : "process.exit(1)"
    Report -->|no| ExitOk : "process.exit(0)"
```

**Diagram sources**
- [scripts/verify-public.mjs:1-200](file://scripts/verify-public.mjs#L1-L200)

**Section sources**
- [scripts/verify-catalog.mjs:1-200](file://scripts/verify-catalog.mjs#L1-L200)
- [scripts/verify-public.mjs:1-200](file://scripts/verify-public.mjs#L1-L200)

### Media Download (`appewa-download-media.mjs`)

Arguments: `audio` | `covers` | `words` | `all`, plus `--concurrency=N` clamped to `[1..8]`. It scans the destination directory once with `readdir({withFileTypes:true})` and stores already-complete basenames in an in-memory map, so a subsequent run skips files whose basename is present and which satisfy the minimum-byte gate (`MIN_BYTES = 1024`). Because URL content types can vary per request, the extension is derived from `Content-Type` rather than the source URL. Downloads land under `data/appewa-full/media/` and complete atomically via `.part` rename. The reported aggregate sizes are approximately 24 GB audio, ~0.9 GB covers, and ~18 GB dictionary assets.

**Section sources**
- [scripts/appewa-download-media.mjs:1-120](file://scripts/appewa-download-media.mjs#L1-L120)

### Book Statistics (`build-book-stats.mjs`)

Requires `build-word-frequency.py` to have produced `public/catalog/appewa/frequency/en-top50k.json.gz` first, otherwise it throws immediately. For every book in `index.json`, it walks `book.chapters[].sentences`, skipping headings, and computes token count, syllable count using a heuristic vowel-group counter, lexical type count, and known-word presence against the top-2k/3k/5k/10k frequency windows. Results are serialized to `public/catalog/appewa/book-stats.json.gz`.

**Section sources**
- [scripts/build-book-stats.mjs:1-80](file://scripts/build-book-stats.mjs#L1-L80)

### Audio Backup (`backup-appewa-audio.mjs`)

Unlike the pipeline scripts, this uses synchronous `fs` APIs and derives its arguments from `--out`, `--concurrency`, `--retries`, and `--limit` flags. It reads `public/catalog/appewa/index.json`, resumes from `manifest.json` (merging the existing `books` map), detects already-present files by scanning `<out>` for `(appewa-[0-9a-f-]+)\.(mp3|m4a)$` and verifying `stat().size` against the manifest, probes audio format by sniffing the first bytes (`ID3` / `ftyp` magic), and downloads through temporary `.part` files with a 180-second `AbortSignal.timeout`. It emits a `manifest.json` with `version`, `source`, `generatedAt`, `total`, and per-book `{file, bytes, sha256, contentType, audioUrl, downloadedAt}`. Audio files are explicitly excluded from git because they carry EWA copyright and total roughly 27 GB.

**Section sources**
- [scripts/backup-appewa-audio.mjs:1-120](file://scripts/backup-appewa-audio.mjs#L1-L120)

### Sync Orchestration and Scheduling

`appewa-sync.mjs` implements the full run:

1. **Lock** — reads/writes `data/appewa-full/.sync.lock` containing `pid` and `startedAt`; if another process is alive it throws `SyncError(message, 3)` and skips the run.
2. **Token check** — hits `/api/v29/library?_fields=books(_id)`; on `401/403` throws `SyncError` with code `2` and includes the `TOKEN_HINT` instructing the operator to refresh the token.
3. **Snapshot** — lists `data/appewa-full/books`, `public/catalog/appewa/books`, media `audio`/`covers`, and parses `index.json` for `publicIndexIds`; also counts `word-ids.json.gz`.
4. **Subprocess management** — `run(command, args)` inherits stdio and rejects on non-zero exit; `capture(command, args)` collects stdout/stderr. Both set `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never` for headless operation.
5. **Steps** — `step(label, task)` wraps each phase in timings and logs.
6. **Report** — writes `data/appewa-full/sync-report.json`; a `MAX_HISTORY` constant controls retained report rotation.
7. **Push** — when `--push` is supplied, runs Git status, commits if dirty, and pushes.

The PowerShell bootstrap registers a daily trigger at 21:00 with `-StartWhenAvailable`, `-AllowStartIfOnBatteries`, `-ExecutionTimeLimit 6 hours`, `-Force` override, and a 6-hour execution time limit appropriate for multi-gigabyte downloads.

```mermaid
sequenceDiagram
    participant TS as "Task Scheduler"
    participant PS as "appewa-sync-scheduled.ps1"
    participant SYNC as "appewa-sync.mjs"
    participant COMMON as "_appewa-common.mjs"
    participant EWA as "api.appewa.com"

    TS->>PS: Trigger at 21:00
    PS->>SYNC: node scripts/appewa-sync.mjs
    SYNC->>COMMON: readAppewaToken()
    COMMON-->>SYNC: token string
    SYNC->>SYNC: acquireLock()
    SYNC->>EWA: GET /api/v29/library?_fields=books(_id)
    EWA-->>SYNC: 200 or 401
    alt 401/403
        SYNC-->>PS: exit(2) - AuthExpiredError
    else ok
        SYNC->>SYNC: snapshot()
        SYNC->>SYNC: crawlBooks + crawlDictionary
        SYNC->>SYNC: export.shelves/index/dictionary
        SYNC->>SYNC: verify-catalog.mjs
        SYNC->>SYNC: download media (optional)
        SYNC->>SYNC: write sync-report.json
        opt --push
            SYNC->>SYNC: git add + commit + push
        end
        SYNC-->>PS: exit(0)
    end
```

**Diagram sources**
- [scripts/appewa-sync.mjs:40-200](file://scripts/appewa-sync.mjs#L40-L200)
- [scripts/register-sync-task.ps1:1-36](file://scripts/register-sync-task.ps1#L1-L36)

**Section sources**
- [scripts/appewa-sync.mjs:1-200](file://scripts/appewa-sync.mjs#L1-L200)
- [scripts/register-sync-task.ps1:1-36](file://scripts/register-sync-task.ps1#L1-L36)

## Dependency Analysis

```mermaid
graph LR
    COMMON["_appewa-common.mjs<br/>token, headers, request, gzip, safeFilename"] --> FULL["appewa-crawl-full.mjs"]
    COMMON --> LEARN["appewa-crawl-learning.mjs"]
    COMMON --> EXTRAS["appewa-crawl-extras.mjs"]
    FULL --> EXPORT_FULL["appewa-export-full.mjs"]
    FULL --> VERIFY_CAT["verify-catalog.mjs"]
    LEARN --> EXPORT_LEARN["appewa-export-learning.mjs"]
    EXTRAS --> EXPORT_EXTRAS["appewa-export-extras.mjs"]
    EXPORT_FULL --> VERIFY_PUB["verify-public.mjs"]
    EXPORT_FULL --> BUILD_STATS["build-book-stats.mjs"]
    EXPORT_FULL --> DOWNLOAD_MED["appewa-download-media.mjs"]
    EXPORT_FULL --> BACKUP_AUD["backup-appewa-audio.mjs"]
    BUILD_STATS --> FREQ["build-word-frequency.py"]
    SYNC["appewa-sync.mjs"] --> FULL
    SYNC --> EXPORT_FULL
    SYNC --> VERIFY_CAT
    SYNC --> DOWNLOAD_MED
    REG["register-sync-task.ps1"] --> SCH["appewa-sync-scheduled.ps1"]
    SCH --> SYNC
```

**Diagram sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-sync.mjs:1-40](file://scripts/appewa-sync.mjs#L1-L40)

Coupling characteristics:

- `_appewa-common.mjs` is the single shared dependency for every Node script in the pipeline; changing it affects all crawl, export, and verification paths simultaneously.
- `appewa-crawl-full.mjs` depends on `_appewa-common.mjs` and nothing else in `scripts/`; it produces the largest intermediate dataset.
- `appewa-export-full.mjs` depends only on local filesystem outputs from the crawl stage, making export independently reusable.
- `appewa-sync.mjs` is the top orchestrator and depends on external processes (the crawl/export/verify/download scripts plus git), but imports nothing from sibling scripts except `_appewa-common.mjs` for token resolution.
- There are no circular imports among the scripts themselves.

**Section sources**
- [scripts/appewa-crawl-full.mjs:20-30](file://scripts/appewa-crawl-full.mjs#L20-L30)
- [scripts/appewa-sync.mjs:15-30](file://scripts/appewa-sync.mjs#L15-L30)

## Performance Considerations

Key optimisation patterns baked into the scripts:

- **Incremental resume everywhere.** Crawl scripts skip files already present unless `--force` is passed; dictionary parts are named by a hash of their id batch, so appending new word ids produces additional part files rather than overwriting them.
- **Concurrent but bounded workers.** `crawlBooks()` clamps `Math.max(1, Math.min(6, concurrency))`; media download and audio backup clamp to `[1..8]`; the default concurrency of 3 for crawls balances API rate limits against throughput.
- **Backoff strategy.** `requestAppewaJson` sleeps `1200 * attempt` after server-throttle responses and `700 * attempt` after network failures, capping at five retries. Binary download loops use `1500 * attempt`/`800 * attempt` respectively.
- **Gzip level 9.** All persisted JSON artifacts are compressed with `zlib.gzipSync(data, {level: 9})`, trading CPU for significantly smaller transport/storage sizes.
- **Single-pass exports.** `exportShelves()` walks the already-parsed `library.result` once and sorts shelves descending by `bookIds.length`, avoiding repeated index lookups.
- **Batched dictionary queries** at `WORDS_BATCH_SIZE = 150` keep payload sizes bounded.
- **Progressive reporting.** Every 25 crawled books, 20 rich dictionary batches, 10 detail dictionary batches, and each loop iteration emit console output so long runs are observable without logging to disk.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `Thiếu session token EWA (APPEMA_TOKEN hoặc %TEMP%\\appewa\\token.txt)` | No token found in env or file candidates | Copy the session token into `data/appewa-full/token.txt` or `%TEMP%\appewa\token.txt`, or set `APPEMA_TOKEN` |
| Exit code `2` from sync | `/api/v29/library` returned `401`/`403` | Log in again at `app.appewa.com`, copy the new session token, retry |
| `Hết lượt thử tải` / network `HTTP <code>` | Server-side `429`/`5xx` exhausted retry budget | Wait briefly and rerun; backoff is exponential |
| Dictionary crawl fails with `Chưa có word-ids.json.gz` | Books were never crawled | Run `appewa-crawl-full.mjs books` first |
| `Không có dữ liệu trong data/appewa-full/books` | Export ran before a crawl | Run the crawl stage first |
| `FAIL: N sách không xuất được` | One or more books had zero sentences | Inspect `data/appewa-full/books/<id>.json.gz`; redownload with `--force` |
| `thiếu học/index.json.gz` | Learning not exported | Run `appewa-export-learning.mjs` |
| `frequency asset không hợp lệ` | Top-50k frequency missing | Run `scripts\build-word-frequency.py` first (`pip install wordfreq`) |
| Overlapping audio timestamps in verify output | Downstream EWA `playmap` issue, not exporter bug | These are recorded as statistics/warnings; `verify-public.mjs` treats them as non-fatal |
| Concurrent sync blocked | Another sync owns `.sync.lock` with a live pid | Kill the stale process or remove `.sync.lock`; next run proceeds automatically |
| Scheduled task hangs waiting for Git credentials | Interactive Git prompt during silent run | Ensure `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never` are set (already applied in `childEnv()`) |

Log retention policy is enforced by the `MAX_HISTORY` constant used by `appewa-sync.mjs` when rotating `sync-report.json`; the scheduler target documents that logs go to `data/appewa-full/logs`.

**Section sources**
- [scripts/appewa-sync.mjs:40-80](file://scripts/appewa-sync.mjs#L40-L80)
- [scripts/_appewa-common.mjs:40-100](file://scripts/_appewa-common.mjs#L40-L100)

## Conclusion

The EWA catalog pipeline is a well-structured, fully resumable ETL layer: `appewa-crawl-*` scripts pull structured content and binary assets from `api.appewa.com` into `data/appewa-full/`, `appewa-export-*` scripts compile those artifacts into a deterministic, client-consumable static catalog under `public/catalog/appewa/`, and `verify-*` scripts gate publication by asserting structural integrity against both the crawled source and the committed output. `appewa-sync.mjs` ties these together with locking, token validation, report writing, and an optional automated publish path, while `register-sync-task.ps1` / `appewa-sync-scheduled.ps1` provide the Windows Task Scheduler entry point running at 21:00 daily. Media files are intentionally excluded from version control because of copyright and sheer volume, requiring a separate download step (`appewa-download-media.mjs`) or personal backup (`backup-appewa-audio.mjs`). The architecture cleanly separates concerns around a common auth/retry/shim layer, leaving room for new content sources beyond EWA to be added by following the established crawl→export pattern.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Appendix A: End-to-End Execution Order

```mermaid
flowchart LR
    Step1["1. node scripts/appewa-crawl-full.mjs all"] --> Step2["2. node scripts/appewa-crawl-full.mjs dictionary"]
    Step2 --> Step3["3. node scripts/appewa-export-full.mjs"]
    Step3 --> Step4["4. node scripts/verify-catalog.mjs"]
    Step4 --> Step5["5. node scripts/appewa-download-media.mjs all"]
    Step5 --> Step6["6. node scripts/build-book-stats.mjs"]
    Step6 --> Step7["7. node scripts/backup-appewa-audio.mjs"]
    Step7 --> Step8["8. git add . && git commit && git push"]
```

**Diagram sources**
- [scripts/appewa-crawl-full.mjs:700-765](file://scripts/appewa-crawl-full.mjs#L700-L765)
- [scripts/appewa-export-full.mjs:330-390](file://scripts/appewa-export-full.mjs#L330-L390)
- [scripts/appewa-sync.mjs:200-260](file://scripts/appewa-sync.mjs#L200-L260)

### Appendix B: New Content Source Extension Point

To add a content source beyond EWA:

1. Create a new `scripts/appewa-crawl-<kind>.mjs` that reads `APPEMA_TOKEN` through `readAppewaToken()` and calls `requestAppewaJson()` from `_appewa-common.mjs`, persisting gzipped intermediates under `data/appewa-full/<kind>/`.
2. Create `scripts/appewa-export-<kind>.mjs` that reads those intermediates and writes versioned assets under `public/catalog/appewa/<kind>/`.
3. Register the crawl/export pair in `appewa-sync.mjs`'s step sequence and in `register-sync-task.ps1` if scheduling is required.
4. Add a corresponding `verify-*` check (either extend `verify-public.mjs` or add a dedicated verifier) so published catalogs cannot drift from their sources.
5. Document the new npm scripts in `package.json` using the `catalog:` prefix convention so the build contract remains discoverable.

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-export-learning.mjs:1-30](file://scripts/appewa-export-learning.mjs#L1-L30)
- [scripts/appewa-export-extras.mjs:1-22](file://scripts/appewa-export-extras.mjs#L1-L22)