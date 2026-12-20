# Project Overview

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [vite.config.ts](file://vite.config.ts)
- [capacitor.config.ts](file://capacitor.config.ts)
- [docs/features.md](file://docs/features.md)
- [src/lib/identity.ts](file://src/lib/identity.ts)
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
LinguaFlow is a bilingual reading and vocabulary learning app for English (target CEFR A1–B2) that lets learners open real books, tap any word for an instant context dictionary definition, listen to pronunciation via text-to-speech, and save words into a personal vocabulary list for spaced-repetition review. It is modeled on the UX of **EWA** (a Vietnamese English-learning product), so users who know EWA immediately recognise the navigation layout, colour palette, icon badges (flag, XP, streak, coin), sidebar tabs, and game-hub feel. The app runs on a **single web codebase** shared between a browser site and an Android APK built with Capacitor — one build pipeline producing both targets.

The core value proposition is **in-context, zero-friction learning**: instead of memorising isolated word lists, learners encounter new vocabulary inside authentic stories, tap to understand it right where they read, record it with its original sentence as a learning entry, and return to it later through the spaced repetition system (SRS). Audio playback drives listening practice and "shadowing" drills, while a training hub offers games, courses, and AI-assisted tutor sessions. The optional Supabase full-stack extension enables cloud sync of profile, vocabulary, reading progress, streaks, courses, and achievements across devices; without it the app works fully offline.

Target audience:
- Learners progressing from absolute beginner (A1) toward intermediate (B2) in English.
- Users of EWA who want the same book-library, game, course, and SRS experience on the web or as an Android app.
- Self-directed learners who prefer reading real texts over synthetic sentences.

Positioning relative to EWA: LinguaFlow **recreates and extends** the EWA library and curriculum (catalog, books, dictionary, learning lessons, extras) rather than copying proprietary source code. The README explicitly notes that the books/audio/dictionary content originates from EWA and is copyright-owned by EWA and its licensors, intended for **personal study only**, and must not be redistributed publicly without checking usage rights. In other words: the *experience* and *data packaging* are adapted for an open-codebase project; the underlying literary and media assets remain subject to their original copyrights.

This overview introduces the product purpose, main user workflows, technology pillars, release model, and repository shape at a high level without diving into implementation detail.

## Project Structure
At a high level the repository is divided into these top-level areas:

- `src/` — the single React 19 + TypeScript + Vite + Tailwind CSS v4 application, organised by feature folders (`features/library`, `features/reader`, `features/vocabulary`, `features/training`, `features/tutor`, `features/settings`, `features/placement`, `features/profile`) plus shared UI components, local data (builtin dictionary, placement bank), client libraries (`lib/`), and shared types (`types/`).
- `public/catalog/appewa/` — the lazy-loaded **catalog** serving the EWA library, dictionaries, learning courses, and extras (books, dictionary metadata, lesson indices). These files are produced by scripts and versioned so the web and APK can download them independently of the codebase.
- `scripts/` — automation for crawling/exporting/verifying/synchronizing EWA catalog content (books, dictionary, learning, extras), building frequency/stats, backing up audio, and scheduling periodic jobs.
- `supabase/` — optional backend resources: SQL migrations and Edge Functions for translate-word, translate-chapter, and generate-story; used when cloud sync and AI translation features are enabled.
- `android/` — the Capacitor-generated Android project wrapping the built web bundle, plus native plugins (speech recognition, update checker, study reminder).

```mermaid
graph TB
    subgraph "Web / Android (shared build)"
        App["React 19 App<br/>Vite + TS strict + Tailwind v4"]
    end
    subgraph "Static Catalog"
        Cat["public/catalog/appewa/<br/>books, dictionary, learning, extras"]
    end
    subgraph "Optional Backend"
        SB["Supabase<br/>Postgres + Auth + RLS + Edge Functions"]
    end
    subgraph "Platform Native"
        CAP["Capacitor Android wrapper"]
    end
    App --> Cat
    App -.->|"cloud sync (optional)"| SB
    App --> CAP
    CAP --> App
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

**Section sources**
- [README.md:1-60](file://README.md#L1-L60)
- [package.json:1-58](file://package.json#L1-L58)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)

## Core Components
The app is organised around the learner's journey rather than technical layers. The main functional areas correspond to the terminology used throughout the codebase:

- **Catalog** — the lazy-loaded index of books, dictionaries, learning courses, and extras pulled from `public/catalog/appewa`. The reader loads chapters, images, MP3 markers, and lesson exercise sets on demand.
- **Reader** — the bilingual page renderer with tap-to-lookup word definitions, sentence explainers, TTS playback bar, dictation mode, shadowing loop, progress slider, and chapter outline. It owns `useBookAudio`, `listeningMode`, `tokenizer`, and `readingNavigation` logic.
- **Vocabulary** — the saved-word journal with filtering, mining dialogs (add/define tags), vocabulary training sessions, and FSRS-spaced review scheduling.
- **Training** — the gamified hub hosting Memento, Wordcraft, Spin It, Word Corn, Pairfect, Duelling, Word Race, Word Snake, Quiz sessions, challenges, and the `lesson` player (courses/roadmap).
- **Tutor** — AI writing/guidance coach focused on the user's target words, with writing-check integration and topic-based dialogues derived from the EWA catalogue.
- **Placement test** — adaptive 48-question A1–B2 screening that surfaces the correct CEFR band and skill profile on onboarding and in settings.
- **Settings / Identity** — local display name and emoji avatar, Supabase credentials, Gemini key, voice selection, backup & restore, FSRS optimiser, Harper pack manager, import workbench, and account identity management.

Key technology pillars visible in the dependency surface:

| Pillar | Detail in the repository |
|---|---|
| Frontend framework | React 19, ReactDOM |
| Build tooling | Vite 7, `@vitejs/plugin-react` |
| Type safety | TypeScript `strict` mode, typecheck script |
| Styling | Tailwind CSS v4 with `@tailwindcss/vite` |
| Lint/format | Biome (`biome check`, `biome format --write`) |
| Tests | Vitest with `.test.ts` suites alongside the modules under test |
| Android runtime | Capacitor 7 + `@capacitor-community/text-to-tts`, speech recognition, updater, reminder plugins |
| Sync (optional) | Supabase JS client, migrations, edge functions |
| Spaced repetition | `fsrs-browser` (WASM), `ts-fsrs` |
| Spelling | harper.js WASM (~8 MB) |
| AI | Gemini API (translate-word/chapter, story generation) |
| Text-to-speech | Web Speech API + Capacitor TTS plugin |

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [README.md:1-40](file://README.md#L1-L40)

## Architecture Overview
LinguaFlow is a **one-codebase, two-target** product. The browser build and the Android APK share identical React features; the only platform divergence is thin native integrations provided by Capacitor (app lifecycle, TTS, speech recognition, notifications, auto-update). Static catalog assets live outside the JavaScript bundle and are fetched lazily by the running app, which means the APK never embeds every book or dictionary — both the web site and the APK stream the latest catalog from GitHub Pages while falling back to an embedded catalog when offline.

```mermaid
flowchart TD
    Start(["User opens LinguaFlow"]) --> Target{"Platform?"}
    Target -->|"Browser"| Web["Vite dev/build -> dist/*.js"]
    Target -->|"Android APK"| Cap["Capacitor wraps dist<br/>native plugins loaded"]
    Web --> LoadCatalog["Load public/catalog/appewa index/books/dictionary"]
    Cap --> LoadCatalog
    LoadCatalog --> ReaderUI["Reader: open book → show paragraphs"]
    ReaderUI --> TapWord{"Tap a word?"}
    TapWord -->|"Yes"| Lookup["Context dictionary lookup<br/>lemma matching, IPA, examples"]
    Lookup --> Save{"Save to vocabulary?"}
    Save -->|"Yes"| Vocab["Vocabulary journal<br/>FSRS review queue"]
    Save -->|"No"| Continue["Continue reading"]
    Lookup --> Continue
    Continue --> PlayTTS{"Listen / Shadowing?"}
    PlayTTS -->|"Yes"| Audio["UseBookAudio + tokenizer + listeningMode"]
    PlayTTS -->|"No"| Next
    Next["Continue reading"] --> Review["Daily reviews / Vocabulary training"]
    Review --> Cloud{"Logged in?"}
    Cloud -->|"Yes"| Sync["Cloud sync (profile, vocab, progress, streak, courses)"]
    Cloud -->|"No"| Local["Persist everything locally"]
```

[No sources needed since this diagram shows conceptual workflow, not actual code structure]

## Detailed Component Analysis

### Library and Catalog
The library view presents the EWA book collection, the "read continue" strip, search, favourites, and material items. Opening a book routes to the reader and streams that chapter's index, glossary entries, paragraph text, and audio timing markers from the static catalog. Because the catalog is JSON/GZ compressed and served lazily, each book becomes cheap to add without rebuilding the app.

Practical workflow example — opening a book:
1. User lands on the library tab and sees the curated grid of cover cards generated from the catalog index.
2. Tapping a book card navigates to the BookDetail view and then into the Reader.
3. The reader renders paragraphs with clickable tokens resolved against the local dictionary and lemma rules.
4. The TTS bar appears at the top once chapter audio metadata is loaded.

**Section sources**
- [README.md:1-40](file://README.md#L1-L40)
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Reader and Tap-to-Translate
The reader is the heart of the product. Each rendered word is a tap target: tapping reveals a bottom-sheet lookup populated from the context dictionary (IPA, part-of-speech meanings, definitions, examples, images, pronunciation links), while sentence-level explainers provide short grammar notes and phrasal verb/idiom extraction. Reading navigation supports a draggable progress slider and an outline listing chapters/pages. Playback uses true `audioStart`/`audioEnd` markers rather than guessing durations, enabling precise sentence looping.

```mermaid
sequenceDiagram
    participant U as "User"
    participant RV as "ReaderView"
    participant SR as "SentenceRow"
    participant WL as "WordLookupSheet"
    participant DI as "Dictionary (local)"
    participant AU as "useBookAudio"

    U->>RV: Open book chapter
    RV->>SR: Render paragraphs (tokenizer)
    SR->>WL: Tap word token
    WL->>DI: Resolve lemma + dictionary entry
    DI-->>WL: Meaning, IPA, examples
    WL-->>U: Show word detail sheet
    U->>AU: Press play / loop sentence
    AU->>AU: Seek to audioStart/audioEnd
```

**Diagram sources**
- [README.md:1-40](file://README.md#L1-L40)
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Vocabulary and Spaced Repetition
Words tapped from the reader or mined during dictionary study become vocabulary entries. The vocabulary screen supports filtering, editing definitions via the mining dialog, and launching a training session that pulls from the SRS due queue. Due scheduling is driven by FSRS (with SM-2 migration paths and a local review log), and reviews persist both locally and to the cloud when logged in. Daily reviews surface at the top of the dashboard, and unsaved mistakes flow back into the vocabulary queue.

Practical workflow example — saving and reviewing vocabulary:
1. In the reader, tap a word → use "Learn this word".
2. Open Vocabulary to see today's due set and quick-filter by difficulty/family/tag.
3. Start a training session; the session mixes meaning, hearing, and cloze prompts, scoring first-attempt-only.
4. Completion updates the FSRS schedule and writes a review log; if synced, the cloud wins on timestamp conflicts.

**Section sources**
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Training, Games, and Courses
The training hub mirrors the EWA game-and-course layout: large gradient cards per activity (Memento, Wordcraft, Spin It, Word Corn, Pairfect, Duelling, Word Race, Word Snake), plus quiz/session variants. The course player reproduces the EWA roadmap: sections broken into units and lessons with eight exercise formats (explanation cards, vocabulary cards, short reading, multiple choice, segment assembly, letter/phoneme assembly, speaking drills, multi-turn dialogue). Progress is tracked per lesson and aggregated per section, with bonus XP/coins awarded on completion thresholds.

Practical workflow example — starting training:
1. Tap the training/card from the side-nav or bottom bar.
2. Pick a game or select the course tab, choose a section within the current level (A1–B2).
3. Complete exercises; scores accumulate and are saved to localStorage, syncing when online.

**Section sources**
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Tutor, Placement Test, Profile, and Settings
- **Tutor** accepts up to four target words due today and returns corrections/notes validated against a contract, with offline fallback scoring. Writing checks also integrate the editor input fields used by tutor topics.
- **Placement test** is a 48-question A1–B2 adaptive assessment (15 questions per run, starts at A2, moves up after two correct and down after two incorrect) that produces a CEFR band and three-skill profile; it launches from onboarding and settings.
- **Profile** stores a display name and emoji avatar entirely locally, with choices enumerated in the identity module.
- **Settings** covers Supabase login/logout (cloud sync toggle), Gemini key, voice/TTS selection, backup & restore, FSRS weighting optimiser, Harper pack installation, and the Import Workbench for TXT/MD, EPUB (text only), and SRT/VTT (≤10 MB / ≤4 000 sentences) with timecode preservation.

**Section sources**
- [README.md:1-40](file://README.md#L1-L40)
- [src/lib/identity.ts:1-28](file://src/lib/identity.ts#L1-L28)
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Cloud Sync and Optional Supabase Extension
The Supabase backend is completely optional. When configured (migrations applied and Edge Functions deployed), users log in and sync the profile, vocabulary, reading progress for all books (including EWA books), courses, XP/coin/streak, favourites, shop inventory, and personal stories. On logout the app clears all local data to prevent account mixing. When Supabase is unavailable or unset, every feature falls back to `localStorage` persistence.

Practical workflow example — logging in for cloud sync:
1. Open Settings → Account section → enter Supabase URL and anon key.
2. Sign in; the app applies row-level security policies so each user only reads/writes their own rows.
3. Subsequent reads/writes go through the sync layer and merge on conflict (LWW semantics for SRS timestamps).

**Section sources**
- [README.md:1-40](file://README.md#L1-L40)
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

### Import Workbench
From the Library's create-flow button, users can import content without uploading anything to a server:
- Plain text and Markdown.
- EPUB (plain text extraction only).
- SRT/VTT subtitles, keeping timecodes and limited to 10 MB and 4 000 sentences.
Before creating the book the user can review title, assigned level, and the segmented chapters/sentences; SRT/VTT time ranges carry over into the reader's playback markers.

**Section sources**
- [README.md:1-40](file://README.md#L1-L40)
- [docs/features.md:1-80](file://docs/features.md#L1-L80)

## Dependency Analysis
High-level dependencies visible in the project manifest and configuration:

| Area | Primary Dependencies | Role |
|---|---|---|
| Rendering | `react`, `react-dom` | Component tree |
| Build | `vite`, `@vitejs/plugin-react` | Dev server and production bundle split |
| Types | `typescript`, `@types/react*` | Strict type checking |
| Styling | `tailwindcss`, `@tailwindcss/vite` | Utility-first styling and theme tokens |
| Lint/format | `@biomejs/biome` | Check and format |
| Tests | `vitest` | Unit tests beside implementations |
| Android | `@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, `@capacitor-community/text-to-speech` | Wrapper and native bridges |
| Sync | `@supabase/supabase-js` | Client for Postgres/auth/RLS/Edge Functions |
| SRS | `fsrs-browser`, `ts-fsrs` | Personalized interval scheduling |
| Spelling | `harper.js` | Offline spelling correction WASM |
| Icons | `lucide-react` | Icon primitives |
| Compression | `fflate` | Gzip handling for catalog assets |
| Webpack worker config | `worker.format: es` (Vite config) | Required by fsrs-browser Wasm workers |

The Vite configuration splits heavy feature chunks manually so that the reader, training hub, Supabase client, React runtime, and icons load lazily, improving initial load on both web and Android.

```mermaid
graph LR
    App["App shell"] --> Reader["Reader chunk"]
    App --> Training["Training chunk"]
    App --> Sup["Supabase chunk (conditional)"]
    App --> Icons["Icons chunk"]
    Reader --> Dict["Dictionary / Lemma"]
    Reader --> Audio["useBookAudio / listeningMode"]
    Reader --> Token["Tokenizer"]
    Reader --> Nav["ReadingNavigation"]
    Training --> Games["Mini-games"]
    Training --> Course["Lesson player"]
    Sup --> Sync["Cloud sync layer"]
```

**Diagram sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [package.json:1-58](file://package.json#L1-L58)

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

## Performance Considerations
- **Lazy catalog:** Books, dictionary, learning lessons, and extras are stored as compressed JSON/GZ assets and downloaded on demand, so the initial app payload stays small regardless of the full 1 985-book collection.
- **Code splitting:** Manual Rollup chunks separate React, Supabase, icons, training, and reader bundles. Feature-heavy areas (training, reader) download only when entered.
- **Streaming media:** Audio, images, and video stream directly from the EWA CDN rather than being embedded in the APK, avoiding massive APK growth while still allowing offline fallback to the embedded catalog.
- **Offline resilience:** If no network is available, the app serves the bundled catalog and keeps working entirely on `localStorage`; cloud features degrade gracefully rather than breaking the user flow.
- **WASM on demand:** Harper.js (spelling) and fsrs-browser are loaded only when needed, keeping cold startup fast.

[No sources needed since this section provides general guidance grounded in documented configuration]

## Troubleshooting Guide
Common operational issues and their locations in the codebase:

- **Catalog verification failures** — `scripts/verify-catalog.mjs` and `scripts/verify-public.mjs` check catalog integrity including image availability and audio markers; run these after crawl/export before committing.
- **Catalog sync token expiry** — `scripts/appewa-sync.mjs` exits with code 2 when the EWA session token is missing/expired and records a detailed report at `data/appewa-full/sync-report.json`. Use `scripts/register-sync-task.ps1` to keep a persistent scheduled job.
- **Missing audio or broken cover images** — run `scripts/appewa-download-media.mjs` to resume-copy missing assets; audio is deliberately excluded from Git due to size and copyright restrictions.
- **APK does not pick up new books** — ensure `npm run catalog:sync` or `npm run catalog:sync:push` has run and pushed `public/catalog/appewa`; the APK re-downloads the index from GitHub Pages on next launch when online.
- **Type/lint/test regressions** — run `npm run typecheck`, `npm run lint`, and `npm run test` before building; they guard the entire feature set.
- **Android build warnings with newer JDK** — the README notes Java 21 is required because the Android lint step currently fails on JDK 25. Set `JAVA_HOME` accordingly before `./gradlew assembleRelease`.

**Section sources**
- [README.md:1-120](file://README.md#L1-L120)

## Conclusion
LinguaFlow positions itself as an accessible, research-informed pathway for CEFR A1–B2 English learners who learn best through reading authentic texts. Its differentiator is the tight loop between reading, tapping a word to resolve its meaning in context, recording the word with its original sentence, and returning to it through a personalised spaced-repetition schedule — all within a familiar EWA-style interface available on both web and Android from a single codebase. The optional Supabase backend adds cross-device continuity, while the static catalog pipeline and Capacitor wrapper keep distribution simple. By respecting EWA's content copyright (personal study use only) and providing clear upgrade paths, release hygiene, and verification tooling, the project aims to be both learner-friendly and maintainable for contributors.

[No sources needed since this section summarizes without analyzing specific files]