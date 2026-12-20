# Mining Dialog & Anki Export

<cite>
**Referenced Files in This Document**
- [MiningDialog.tsx](file://src/features/vocabulary/MiningDialog.tsx)
- [ankiExport.ts](file://src/lib/ankiExport.ts)
- [mining.ts](file://src/lib/mining.ts)
- [storage.ts](file://src/lib/storage.ts)
- [models.ts](file://src/types/models.ts)
- [ankiExport.test.ts](file://src/lib/ankiExport.test.ts)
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
The Vocabulary module’s mining flow lets users preview, edit, and export learned words as a tab-separated file that Anki can import directly. `MiningDialog` is the user-facing component; it maintains selections, per-word draft fields, search filtering, export readiness notices, and clipboard feedback. The actual TSV generation and validation are isolated in `ankiExport.ts`, while previously exported vocabulary keys are tracked through `mining.ts` and stored via `storage.ts`.

This document explains the props and internal state, the preview-edit model, selection helpers, export guards, TSV construction, clipboard behavior, offline download behavior, idempotent marking, and browser-related error handling.

## Project Structure
The mining and export implementation spans one feature component, one format library, one persistence helper, and shared type declarations:

- Feature UI: `src/features/vocabulary/MiningDialog.tsx`
- Format logic: `src/lib/ankiExport.ts`
- Mined map persistence: `src/lib/mining.ts`
- Local storage utilities: `src/lib/storage.ts`
- Shared data models: `src/types/models.ts`
- Row-level TSV tests: `src/lib/ankiExport.test.ts`

```mermaid
graph TB
    User["User"]
    Dialog["MiningDialog<br/>Selections, drafts, previews"]
    Tsv["buildAnkiTsv() / escapeAnkiField()<br/>TSV schema and escaping"]
    Valid["isValidAnkiItem()<br/>Row validity check"]
    Mined["loadMinedMap / saveMinedMap / markWordsMined"]
    Storage["STORAGE_KEYS.mined<br/>formatDayKey()"]
    Browser["Browser file API<br/>Clipboard API"]
    Anki["Anki Import (external)"]

    User --> Dialog
    Dialog --> Tsv
    Dialog --> Valid
    Dialog --> Mined
    Mined --> Storage
    Tsv --> Browser
    Browser --> Anki
```

**Diagram sources**
- [MiningDialog.tsx:20-96](file://src/features/vocabulary/MiningDialog.tsx#L20-L96)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [storage.ts:1-80](file://src/lib/storage.ts#L1-L80)

**Section sources**
- [MiningDialog.tsx:20-96](file://src/features/vocabulary/MiningDialog.tsx#L20-L96)
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [storage.ts:1-80](file://src/lib/storage.ts#L1-L80)

## Core Components
`MiningDialog` consumes `SavedWord[]` through the `words` prop and exposes two callbacks:
- `onClose`: dismisses the dialog.
- `onExported(count)`: reports how many words were considered newly exported after a successful download.

Internal state includes:

| State | Purpose |
|---|---|
| `mined` | Previously exported words keyed by normalized word. Initialized from `loadMinedMap()` and updated by `saveMinedMap(markWordsMined(...))`. |
| `drafts` | Per-normalized-word editable meaning, sentence, and tags. Defaults to existing translation, context sentence, and `linguaflow`. |
| `selected` | Set of normalized word keys included in export. Pre-populated for rows without a mined record. |
| `search` | Case-insensitive filter over the raw word or translation. |
| `notice` | Readable status text shown above the action row. |
| `copied` | Visual success state for clipboard copy. |
| `busy` | Blocks duplicate downloads while the current operation runs. |

Two derived values drive export safety:
- `selectedWords`: currently selected rows.
- `invalidCount`: number of selected rows where `word` or `meaning` is empty after field escaping.

The component also computes a live `preview` TSV so users can inspect headers and row content before downloading.

**Section sources**
- [MiningDialog.tsx:20-96](file://src/features/vocabulary/MiningDialog.tsx#L20-L96)
- [MiningDialog.tsx:201-365](file://src/features/vocabulary/MiningDialog.tsx#L201-L365)

## Architecture Overview
The flow follows a simple preview-to-export pipeline:

```mermaid
sequenceDiagram
    participant U as "User"
    participant D as "MiningDialog"
    participant A as "ankiExport.ts"
    participant M as "mining.ts"
    participant S as "storage.ts"
    participant B as "Browser APIs"
    participant ANKI as "Anki Import"

    U->>D: "Open mining dialog"
    D->>S: "Load persisted mined map"
    S-->>D: "mined map"
    U->>D: "Edit meaning, sentence, tags"
    D->>A: "buildAnkiTsv(itemFor(word))"
    A-->>D: "escaped TSV preview"
    U->>D: "Click Download"
    D->>D: "Check selection and validity"
    D->>B: "Create Blob + hidden <a> anchor"
    B-->>U: "File downloaded"
    D->>M: "markWordsMined(selected)"
    M-->>D: "updated mined map"
    D->>S: "saveMinedMap(updated map)"
    D->>D: "Reset selection and show notice"
    D->>D: "Call onExported()"
    U->>ANKI: "Import .tsv file"
```

**Diagram sources**
- [MiningDialog.tsx:96-200](file://src/features/vocabulary/MiningDialog.tsx#L96-L200)
- [ankiExport.ts:28-55](file://src/lib/ankiExport.ts#L28-L55)
- [mining.ts:35-43](file://src/lib/mining.ts#L35-L43)
- [storage.ts:1-80](file://src/lib/storage.ts#L1-L80)

## Detailed Component Analysis

### MiningDialog props, state, and rendering contract
`MiningDialog` renders an editable list with three per-row fields:
- Meaning draft
- Tags draft
- Context sentence draft

It also shows the part of speech, IPA when available, and a “already exported” badge based on `mined[key]`. Selection starts with rows whose normalized key is not yet in `mined`. Search filters both the word and translation. Export buttons remain disabled while no words are selected or while the download is busy.

The preview section always recomputes `buildAnkiTsv(selectedWords.map(itemFor))`, so any draft change is reflected immediately.

**Section sources**
- [MiningDialog.tsx:20-96](file://src/features/vocabulary/MiningDialog.tsx#L20-L96)
- [MiningDialog.tsx:201-365](file://src/features/vocabulary/MiningDialog.tsx#L201-L365)

#### Props interface
| Prop | Type | Behavior |
|---|---|---|
| `words` | `SavedWord[]` | Complete vocabulary set; source of display rows and export candidates. |
| `onClose` | `() => void` | Dismisses the dialog. |
| `onExported` | `(count: number) => void` | Optional callback reporting successfully processed exports. |

**Section sources**
- [MiningDialog.tsx:20-26](file://src/features/vocabulary/MiningDialog.tsx#L20-L26)
- [models.ts:126-141](file://src/types/models.ts#L126-L141)

#### Internal state model

```mermaid
erDiagram
    MINED_MAP {
        string normalized_word PK
        timestamp minedAt
    }
    SAVED_WORD {
        string id PK
        string word
        string normalizedWord UK
        string translation
        string ipa
        string partOfSpeech
        string contextSentence
        timestamp createdAt
    }
    DRAFT_FIELD {
        string normalizedWord PK
        string meaning
        string sentence
        string tags
    }

    MINED_MAP ||--o{ DRAFT_FIELD : "per normalized word"
    SAVED_WORD ||--|| DRAFT_FIELD : "normalizes into draft key"
```

**Diagram sources**
- [mining.ts:1-20](file://src/lib/mining.ts#L1-L20)
- [models.ts:126-141](file://src/types/models.ts#L126-L141)

**Section sources**
- [MiningDialog.tsx:26-57](file://src/features/vocabulary/MiningDialog.tsx#L26-L57)
- [mining.ts:1-20](file://src/lib/mining.ts#L1-L20)

### Preview-edit model and `itemFor`
Each dictionary row becomes an `AnkiExportItem` through `itemFor(word)`. It combines stable vocabulary fields with the user’s drafted meaning, sentence, and tags. That item is fed both into `isValidAnkiItem` and `buildAnkiTsv`.

Because `draftOf(key)` falls back to the original translation and context sentence when a draft does not exist, editing is additive: typing never discards earlier edits as long as `updateDraft` preserves the previous draft object for the same key.

```mermaid
flowchart TD
    Start(["Edit Meaning / Sentence / Tags"]) --> DraftPatch["updateDraft(normalizedKey, partial draft)"]
    DraftPatch --> Merge["Merge patch into existing draft for key"]
    Merge --> Rebuild["Recompute selectedWords and preview"]
    Rebuild --> Validate["isValidAnkiItem checks escaped word and meaning"]
    Validate --> Notice{"Any invalid selection?"}
    Notice -->|Yes| ShowNotice["Show missing-meaning notice"]
    Notice -->|No| EnableActions["Keep export actions usable"]
    ShowNotice --> End(["Render updated notice and counts"])
    EnableActions --> End
```

**Diagram sources**
- [MiningDialog.tsx:57-96](file://src/features/vocabulary/MiningDialog.tsx#L57-L96)

**Section sources**
- [MiningDialog.tsx:57-96](file://src/features/vocabulary/MiningDialog.tsx#L57-L96)

### Selection helpers
| Helper | Effect |
|---|---|
| `toggle(key)` | Adds or removes one normalized key from the selection and resets clipboard feedback. |
| `selectVisible()` | Adds every key present in the current filtered view to the selection set. |
| `clearSelection()` | Empties the selection set. |

`filtered` depends on `search` and `words`, so selecting visible respects the active filter rather than the full vocabulary list.

**Section sources**
- [MiningDialog.tsx:57-116](file://src/features/vocabulary/MiningDialog.tsx#L57-L116)
- [MiningDialog.tsx:231-253](file://src/features/vocabulary/MiningDialog.tsx#L231-L253)

### Update draft without losing prior edits
`updateDraft` merges the new patch with whatever draft already exists for the key. If no draft exists yet, it starts from `{ meaning: "", sentence: "", tags: "linguaflow" }` and then applies only the requested field. This prevents unrelated fields from being replaced by defaults.

**Section sources**
- [MiningDialog.tsx:96-112](file://src/features/vocabulary/MiningDialog.tsx#L96-L112)

### Export guards
Download and copy share the same selection rules:
1. At least one word must be selected.
2. Every selected word must have a non-empty, trimmed word and meaning after escaping.

If either guard fails, the dialog displays an explanatory notice and returns early. When both pass, download enters busy mode, performs I/O, updates the mined map, clears the selection, shows completion feedback, and invokes `onExported`.

```mermaid
flowchart TD
    Start(["Export Request"]) --> HasSelection{"At least one selected?"}
    HasSelection -->|No| NoticeOne["Show notice asking for selection"]
    HasSelection -->|Yes| ValidCheck{"All selected items valid?"}
    ValidCheck -->|No| NoticeMissing["Show notice about empty meaning"]
    ValidCheck -->|Yes| Busy["Set busy flag"]
    Busy --> Build["Build Anki TSV"]
    Build --> OutputPath{"Copy or Download?"}
    OutputPath -->|Download| Blob["Create Blob, object URL, hidden anchor"]
    OutputPath -->|Copy| Clipboard["navigator.clipboard.writeText"]
    Blob --> Mark["markWordsMined + saveMinedMap + update local mined"]
    Clipboard --> Mark
    Mark --> Success["Reset selection, show success notice, call onExported"]
    NoticeOne --> End(["Ready again"])
    NoticeMissing --> End
    Success --> End
```

**Diagram sources**
- [MiningDialog.tsx:116-200](file://src/features/vocabulary/MiningDialog.tsx#L116-L200)
- [ankiExport.ts:52-64](file://src/lib/ankiExport.ts#L52-L64)

**Section sources**
- [MiningDialog.tsx:116-200](file://src/features/vocabulary/MiningDialog.tsx#L116-L200)

### `handleDownload`: Blob, filename, detached anchor, and idempotency
The download handler:
1. Builds the final TSV once for validation, then builds it again for the export payload.
2. Wraps the string in a `Blob` with MIME type `text/tab-separated-values;charset=utf-8`.
3. Creates an object URL.
4. Appends a temporary `<a>` element whose `href` is the blob URL and whose `download` attribute is produced by `ankiFilename()`.
5. Programmatically clicks the anchor and removes it afterwards.
6. Revokes the object URL.
7. Marks exported normalized keys using `markWordsMined`, persists them through `saveMinedMap`, refreshes local `mined`, resets selection, shows completion text, and calls `onExported`.
8. Catches filesystem failures, warns, and redirects the user to the clipboard path instead.

Running `markWordsMined` and `saveMinedMap` only after successful export means subsequent openings will pre-select only unexported rows. Directly calling these before the Blob creation could cause re-opened dialogs to skip rows even if the file never actually arrived in the browser.

**Section sources**
- [MiningDialog.tsx:116-176](file://src/features/vocabulary/MiningDialog.tsx#L116-L176)
- [ankiExport.ts:58-64](file://src/lib/ankiExport.ts#L58-L64)
- [mining.ts:35-43](file://src/lib/mining.ts#L35-L43)

### `handleCopy`: clipboard permission and fallback
The copy handler rejects empty selections or invalid items, attempts `navigator.clipboard.writeText(tsv)`, marks success with copied visual feedback, and sets a completion notice. On permission denial or unsupported environments, it logs the error, sets an alternate notice, and recommends trying the file download path.

**Section sources**
- [MiningDialog.tsx:176-200](file://src/features/vocabulary/MiningDialog.tsx#L176-L200)

### TSV column schema and directives
Anki expects the first few directive lines followed by rows with exactly six columns:

| Column index | Anki name | Source |
|---|---|---|
| 1 | Word | `item.word` |
| 2 | IPA | `item.ipa` |
| 3 | Part of speech | `item.partOfSpeech` |
| 4 | Meaning | draft `item.meaning` |
| 5 | Context sentence | draft `item.sentence` |
| 6 | Tags | draft `item.tags` |

The header block declares:
- `#separator:Tab`
- `#html:false`
- `#columns:` followed by all six column names joined by tabs
- `#tags column:6`

Every cell passes through `escapeAnkiField`, which coerces undefined or null values to an empty string, replaces tab, carriage return, and newline characters with a space, collapses surrounding whitespace, and trims. The result avoids shifting columns or creating unintended extra rows.

**Section sources**
- [ankiExport.ts:1-64](file://src/lib/ankiExport.ts#L1-L64)
- [ankiExport.test.ts:20-47](file://src/lib/ankiExport.test.ts#L20-L47)

### Escaping and safe field examples
The test suite documents the expected escape behavior:
- Input `"  hello\t\nworld  "` becomes `"hello world"`.
- Input `undefined` becomes `""`.

When a meaning contains tabs or line breaks, those become single spaces rather than breaking the six-column layout. Invalid items—empty word or whitespace-only meaning—are rejected by `isValidAnkiItem`, preventing malformed rows from reaching the TSV payload.

Concrete example flow:
1. User edits meaning to `"running → chạy"` and tags to `"sports ielts"`.
2. `itemFor` creates `AnkiExportItem` with that edited meaning and tags.
3. `escapeAnkiField` keeps letters, numbers, accents, and punctuation while collapsing tabs or newlines.
4. `buildAnkiTsv` emits a header block and one TSV row.
5. The dialog preview shows the exact bytes that would be saved.
6. On successful download, the normalized key is recorded under `mined[normalizedWord].minedAt`.

**Section sources**
- [ankiExport.ts:21-64](file://src/lib/ankiExport.ts#L21-L64)
- [ankiExport.test.ts:1-47](file://src/lib/ankiExport.test.ts#L1-L47)

### Persistence through `MinedMap` and day keys
`loadMinedMap` reads the persisted JSON value under `STORAGE_KEYS.mined` and normalizes entries to a typed map. Entries lacking a key, lacking an object value, or containing an invalid ISO timestamp are ignored so corruption cannot break the whole dialog.

`markWordsMined(map, keys, nowIso)` returns a new map including an ISO timestamp for each provided key. Because dialog initialization uses `loadMinedMap()`, re-opening the mining dialog after export treats those keys as previously exported. The UI surfaces this with a summary such as “X words saved · Y already exported.”

`formatDayKey(new Date())` is used in the dialog footer to label the export date. It is separate from the `MinedMap` key scheme, which uses normalized word keys rather than calendar dates.

**Section sources**
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)
- [storage.ts:36-80](file://src/lib/storage.ts#L36-L80)
- [MiningDialog.tsx:201-226](file://src/features/vocabulary/MiningDialog.tsx#L201-L226)
- [MiningDialog.tsx:356-365](file://src/features/vocabulary/MiningDialog.tsx#L356-L365)

## Dependency Analysis
The export layer deliberately separates concerns:

- `MiningDialog` owns interaction state, filtering, selection, preview, and output orchestration.
- `ankiExport` owns schema, escaping, validity, and file naming.
- `mining` owns typed mined-map mutation and persistence hooks.
- `storage` provides stable JSON keys and date formatting utilities.

```mermaid
graph LR
    Sub["src/features/vocabulary"]
    MinD["MiningDialog.tsx"]
    Lib["src/lib"]
    AE["ankiExport.ts"]
    MI["mining.ts"]
    ST["storage.ts"]
    TY["types/models.ts"]

    Sub --> MinD
    MinD --> AE
    MinD --> MI
    MI --> ST
    MinD --> TY
```

**Diagram sources**
- [MiningDialog.tsx:1-20](file://src/features/vocabulary/MiningDialog.tsx#L1-L20)
- [ankiExport.ts:1-5](file://src/lib/ankiExport.ts#L1-L5)
- [mining.ts:1-3](file://src/lib/mining.ts#L1-L3)

**Section sources**
- [MiningDialog.tsx:1-20](file://src/features/vocabulary/MiningDialog.tsx#L1-L20)
- [mining.ts:1-50](file://src/lib/mining.ts#L1-L50)

## Performance Considerations
- `filtered` uses `useMemo` over `words` and `search`, avoiding repeated `toLowerCase` work on every render.
- `preview` is computed synchronously during render from `selectedWords`. For very large word lists, consider memoizing `buildAnkiTsv(selectedItems)` separately because it reconstructs the entire TSV string on every render.
- Each draft edit triggers another full preview rebuild; batching or debouncing may improve responsiveness if hundreds of rows are edited.
- `escapeAnkiField` allocates strings but operates character-by-character over short fields. It is suitable per-cell but could be memoized for extremely long sentences or meanings.
- File download remains constant time relative to selected rows, apart from DOM manipulation and Blob creation.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Likely cause | Recommended resolution |
|---|---|---|
| Clicking Download shows no file | No selection or invalid selection detected by `isValidAnkiItem` | Add at least one row with a non-empty, trimmed meaning and click again. |
| Clipboard says copy failed | `navigator.clipboard` denied, unavailable, or not in a secure context | Use the Download button to create an offline `.tsv` file instead. |
| Offline device cannot write files | Browser or container blocked `URL.createObjectURL` plus anchored download | Copy the TSV text and paste it into a `.tsv` file manually. |
| Imported Anki note has shifted columns | Original meaning, sentence, or tags contained literal tabs or newlines | Edit the field so special characters collapse correctly; `escapeAnkiField` handles them by replacing them with spaces. |
| Already-exported rows are not showing up | Previous `MinedMap` records persist in local storage | The dialog initializes `mined` from `loadMinedMap()`, so cleared selections reflect previously mined keys. Clear application storage only if the record is genuinely stale. |
| TSV preview looks correct but file differs | Final export rebuilt TSV after edits | Ensure you saved or copied the latest state before closing the dialog. |
| Dialog crashes on old cached data | Corrupted `STORAGE_KEYS.mined` value | `normalizeMinedMap` skips malformed entries; ensure future writes continue passing validated objects. |

**Section sources**
- [MiningDialog.tsx:116-200](file://src/features/vocabulary/MiningDialog.tsx#L116-L200)
- [ankiExport.ts:21-55](file://src/lib/ankiExport.ts#L21-L55)
- [mining.ts:20-34](file://src/lib/mining.ts#L20-L34)

## Conclusion
The Mining Dialog implements a careful preview-edit workflow around Anki-compatible TSV export. Its guards enforce meaningful definitions, its escape function protects against malformed columns, and its mined-map persistence makes repeated exports idempotent. Download relies on standard browser APIs for file creation, while clipboard export gracefully degrades to a clear message when permissions are unavailable. For reliability, keep meanings and sentences free of literal tabs and newlines whenever possible, confirm at least one valid selection, and prefer the direct file download when copying is restricted by the hosting environment.

[No sources needed since this section summarizes without analyzing specific files]