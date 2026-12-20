# Directory Structure Breakdown

<cite>
**Referenced Files in This Document**
- [.github/workflows/deploy-pages.yml](file://.github/workflows/deploy-pages.yml)
- [android/app/src/main/AndroidManifest.xml](file://android/app/src/main/AndroidManifest.xml)
- [android/build.gradle](file://android/build.gradle)
- [android/app/src/main/java/com/linguaflow/app/MainActivity.java](file://android/app/src/main/java/com/linguaflow/app/MainActivity.java)
- [package.json](file://package.json)
- [capacitor.config.ts](file://capacitor.config.ts)
- [vite.config.ts](file://vite.config.ts)
- [tsconfig.json](file://tsconfig.json)
- [biome.json](file://biome.json)
- [index.html](file://index.html)
- [docs/architecture.md](file://docs/architecture.md)
- [README.md](file://README.md)
- [public/catalog/appewa/dictionary/meta.json](file://public/catalog/appewa/dictionary/meta.json)
- [scripts/_appewa-common.mjs](file://scripts/_appewa-common.mjs)
- [scripts/appewa-crawl-full.mjs](file://scripts/appewa-crawl-full.mjs)
- [src/types/models.ts](file://src/types/models.ts)
</cite>

## Table of Contents

1. [Introduction](#introduction)
2. [Project Structure Overview](#project-structure-overview)
3. [Top-Level Directories and Configuration Files](#top-level-directories-and-configuration-files)
4. [Android Native Wrapper](#android-native-wrapper)
5. [Public Catalog and Web Assets](#public-catalog-and-web-assets)
6. [Catalog Build and Maintenance Scripts](#catalog-build-and-maintenance-scripts)
7. [Source Tree: Components, Data, Features, and Library Layer](#source-tree-components-data-features-and-library-layer)
8. [Cross-Cutting Types, Storage, and Business Logic](#cross-cutting-types-storage-and-business-logic)
9. [CI Deploy Pipeline](#ci-deploy-pipeline)
10. [Naming Conventions and Where New Code Should Go](#naming-conventions-and-where-new-code-should-go)

## Introduction

LinguaFlow is a bilingual reading and vocabulary-learning application that compiles to both a GitHub Pages web site and an Android APK using Capacitor. Most of the application is written as a single React + TypeScript codebase under `src`; native Android behavior is provided through a small wrapper and Capacitor plugins rather than a separate Android framework implementation.

The directory layout reflects four concerns:

- **Delivery**: `dist`, `public`, CI workflow, and Android Gradle artifacts are build outputs or deployment inputs.
- **Feature UI**: `src/features` contains one top-level folder per user-visible domain.
- **Shared business logic**: `src/lib` centralizes storage, catalog access, Supabase integration, spaced repetition, text-to-speech, speech recognition, backups, sync, and statistics.
- **Support tooling**: `scripts` maintains the offline EWA library cache; `docs` records architecture decisions, feature history, and OSS research notes.

The remainder of this document maps each top-level path to its responsibility and shows where related implementation lives.

```mermaid
graph TB
    Root["LinguaFlow Repository Root"]
    Src["src<br/>Web application source"]
    Android["android<br/>Capacitor Android wrapper"]
    Public["public<br/>Static assets and packaged catalog"]
    Scripts["scripts<br/>EWA catalog crawl, export, verify, and sync"]
    Docs["docs<br/>Architecture, features, and research notes"]
    SupabaseDir["supabase<br/>Migrations and Edge Functions"]
    Workflows[".github/workflows<br/>GitHub Pages deploy pipeline"]
    Configs["Root configs<br/>package.json, vite.config.ts, tsconfig.json,<br/>capacitor.config.ts, biome.json, index.html"]

    Root --> Src
    Root --> Android
    Root --> Public
    Root --> Scripts
    Root --> Docs
    Root --> SupabaseDir
    Root --> Workflows
    Root --> Configs

    Src --> Components["src/components"]
    Src --> FeatureData["src/data"]
    Src --> Features["src/features"]
    Src --> Lib["src/lib"]
    Src --> Types["src/types"]
    Features --> Reader["reader"]
    Features --> Training["training"]
    Features --> Dictionary["dictionary"]
    Features --> Vocabulary["vocabulary"]
    Features --> Tutor["tutor"]
    Features --> Library["library"]
    Features --> Profile["profile"]
    Features --> Placement["placement"]
    Features --> Settings["settings"]
    Features --> Chats["chats"]
```

[No sources needed since this diagram shows conceptual repository structure, not code-level relationships]

## Project Structure Overview

The project follows a feature-sliced frontend layered on a shared business-logic library:

| Path | Responsibility | Primary Consumers |
|---|---|---|
| `src/features/*` | User-facing screens, views, sheets, and session logic for a single domain | Routing and shell components |
| `src/components/*` | Reusable UI building blocks without a full domain view | All features |
| `src/lib/*` | Domain-independent operations such as storage, catalog access, SRS, TTS, STT, sync, backup, and stats | `src/features/*` and `src/components/*` |
| `src/data/*` | Small static datasets embedded into the bundle | `src/lib/*` and features with immediate local needs |
| `src/types/models.ts` | Shared TypeScript interfaces used by features and libraries | Entire app |
| `public/catalog/appewa/**` | Packaged EWA library data served at origin | `src/lib/catalog.ts`, `src/lib/catalogSource.ts`, reader and training features |
| `data/` | Working copy of crawled EWA data, excluded from git except committed artifacts | Developer scripts only |
| `android/` | Capacitor-generated Android project plus custom native plugins | Vite build output and Gradle pipeline |
| `scripts/` | Node and Python maintenance tools for crawling, exporting, verifying, backing up, and syncing catalog content | Developer machine or Windows Task Scheduler |
| `.github/workflows/deploy-pages.yml` | Build, test, lint, typecheck, verify, and publish `dist/` to GitHub Pages | GitHub Actions |
| `docs/` | Human documentation about architecture, parity with the legacy app, and research outcomes | Maintainers |
| `supabase/` | Migrations and Edge Functions used by `src/lib/supabase.ts` and the client when cloud mode is enabled | Cloud backend |

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [README.md:1-50](file://README.md#L1-L50)
- [docs/architecture.md:1-60](file://docs/architecture.md#L1-L60)

## Top-Level Directories and Configuration Files

### `.github/workflows/deploy-pages.yml`

This workflow publishes the web bundle to GitHub Pages. It checks out `main`, installs dependencies with npm caching, then runs lint, TypeScript check, Vitest tests, and `npm run catalog:verify:public`. The production build injects `VITE_BASE_PATH` so pages can be served from `/repo-name/`, while Supabase URL and anon key come from repository variables.

The workflow deliberately skips GitHub's artifact-based Pages upload in favor of pushing directly to the `gh-pages` branch. The repository comment explains that repeated API deployment jobs sometimes reported success while leaving the site returning 404; publishing the built `dist/` folder as its own branch keeps Pages source selection explicit and deterministic.

Important characteristics:

- Triggered by pushes to `main` and by manual dispatch.
- Single concurrency group named `pages` to avoid overlapping deployments.
- Uses Node.js 22 and caches npm artifacts.
- Treats verification as a hard gate before building.
- Publishes with a bot identity and force-pushes the generated commit to `gh-pages`.

**Section sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

### `android/`

The `android/` directory is the Capacitor-generated Android project. It builds the same compiled JavaScript and CSS produced by Vite into an Android WebView, then layers native capabilities on top.

| Aspect | Location | Role |
|---|---|---|
| Application manifest | `android/app/src/main/AndroidManifest.xml` | Declares `MainActivity`, launcher intent, FileProvider, boot-receiver reminder, speech recognition query, and runtime permissions |
| App Java entry point | `android/app/src/main/java/com/linguaflow/app/MainActivity.java` | Extends Capacitor's `BridgeActivity` and registers three native plugins before calling the platform constructor |
| Native plugins | `ApkUpdaterPlugin.java`, `SpeechRecognizerPlugin.java`, `StudyReminderPlugin.java` | Bridges APK updater, system speech recognition, and study reminder behavior to the JS layer |
| Reminder scheduling | `StudyReminderReceiver.java` | Receives `BOOT_COMPLETED` intents and resumes scheduled reminders after device reboot |
| Resource directories | `android/app/src/main/res/...` | Drawables, layouts, mipmap icons, localized values, XML resources, and version-specific value qualifiers |
| Gradle roots | `build.gradle`, `variables.gradle`, `gradle.properties`, `settings.gradle` | Plugin versions, repositories, task cleanup, and module settings |
| Capacitor bridge | `capacitor-cordova-android-plugins/` | Compiled Cordova/Capacitor plugin metadata and generated intermediates for plugin integration |
| Build artifacts | `android/app/.gitignore`, `capacitor-cordova-android-plugins/build/`, `gradle/wrapper/` | Excluded outputs and Gradle wrapper distribution |

The manifest declares `usesCleartextTraffic=false`, disables app backup, uses RTL support, and requires `INTERNET`, `REQUEST_INSTALL_PACKAGES`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `POST_NOTIFICATIONS`, and `RECEIVE_BOOT_COMPLETED`. A `queries` block requests detection of Android's speech recognition service. The receiver is non-exported but listens for boot completion, which lets the app reschedule reminders after restart.

**Section sources**
- [android/app/src/main/AndroidManifest.xml:1-62](file://android/app/src/main/AndroidManifest.xml#L1-L62)
- [android/app/src/main/java/com/linguaflow/app/MainActivity.java:1-15](file://android/app/src/main/java/com/linguaflow/app/MainActivity.java#L1-L15)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)

### `data/`

The `data/` directory is a developer working area for large EWA assets produced by scripts. It is explicitly excluded from git except where the workflow or release process commits published catalogs.

Current responsibilities include:

- Crawl staging under subpaths such as `data/appewa-full/`.
- Incremental book bundles, dictionary parts, playmaps, tokens, logs, and sync reports.
- Local media backups such as `data/appewa-audio/` containing downloaded MP3 files and manifests.
- Files large enough or legally sensitive enough that they should not become part of the public repository.

Scripts treat this tree as ephemeral. Crawls resume when target files already exist; verifications run against committed catalog data when CI executes `catalog:verify:public`; and backups write SHA-256 checksums alongside audio URLs so re-runs can skip unchanged files.

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-crawl-full.mjs:1-220](file://scripts/appewa-crawl-full.mjs#L1-L220)
- [README.md:90-160](file://README.md#L90-L160)

### `docs/`

`docs/` holds human-readable development notes, not executable source. Its current shape includes:

| File | Purpose |
|---|---|
| `architecture.md` | Web-first single codebase design, guest versus Supabase modes, contextual word lookup priority, hybrid TTS handling, quota protection, two-way sync rules, and static learning catalogs |
| `features.md` | Feature inventory and behavioral specifications |
| `appewa-analysis.md` | Analysis of the EWA application’s structure |
| `appewa-ui-spec.md` | Reference specification describing the UI it emulates |
| `ewa-parity.md` | Tracking of differences between LinguaFlow and the existing EWA experience |
| `shadowing-recording-research.md` | Notes behind listening practice and shadowing recording |
| `oss-research/` | Older research covering ecosystem, gamification, immersion, reading, speaking AI, and SRS |
| `oss-research-v2/` | Updated research feeding newer deep-learning features |
| `setup-android-supabase.md` | Android and Supabase setup notes |

A key architectural decision recorded there is that network availability determines whether the app loads new catalog material from GitHub Pages or falls back to the APK-bundled copy. The fallback ensures newly published books appear across web and installed APKs without releasing a fresh binary for every addition.

**Section sources**
- [docs/architecture.md:1-60](file://docs/architecture.md#L1-L60)
- [README.md:50-90](file://README.md#L50-L90)

### `public/catalog/appewa/`

This subtree contains the packaged language-learning catalog distributed with the web and Android releases. It is loaded lazily and may also fall back to the APK copy when deployed offline.

| Path | Meaning |
|---|---|
| `books/` | Per-book content such as chapters, sentences, chapter markers, and linked media references |
| `dictionary/` | Word entries, pronunciation, definitions, examples, and cover metadata |
| `dictionary/meta.json` | Summary count of words and letter-group segments |
| `extras/` | Non-reading content such as Memento games, character dialogues, and tutor topics |
| `frequency/` | Frequency statistics derived from the corpus |
| `learning/lessons/` | Learning roadmap JSON and individual lesson bundles |

`dictionary/meta.json` stores both total word counts and per-letter breakdowns including compressed kilobyte size. Those numbers help loaders estimate cost and choose which dictionary partitions to fetch. Because the file is plain JSON with gzipped segments beside it, the browser or worker can request only the first letter group a sentence actually needs.

**Section sources**
- [public/catalog/appewa/dictionary/meta.json:1-1](file://public/catalog/appewa/dictionary/meta.json#L1-L1)
- [docs/architecture.md:45-60](file://docs/architecture.md#L45-L60)
- [README.md:40-60](file://README.md#L40-L60)

### `public/site.webmanifest`

`site.webmanifest` describes the progressive web application metadata used by browsers: application name, short name, theme color, icon set, start URL, display mode, and related launch parameters. It enables install prompts, home-screen shortcuts, and consistent status-bar theming when the user adds LinguaFlow to their device or operating system.

It is independent from the Electron/Android package configuration: the Android application name comes from `capacitor.config.ts` and `AndroidManifest.xml`, while the manifest handles browser install behavior.

**Section sources**
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [android/app/src/main/AndroidManifest.xml:1-20](file://android/app/src/main/AndroidManifest.xml#L1-L20)
- [README.md:1-25](file://README.md#L1-L25)

### `scripts/`

`scripts/` is a maintenance toolchain rather than runtime application code. Every script assumes it is executed from the repository root unless it resolves relative paths through `import.meta.url`.

Primary responsibilities include:

| Group | Files | Purpose |
|---|---|---|
| Common utilities | `_appewa-common.mjs` | Token resolution, header construction, retryable HTTP, gzip JSON helpers, safe filename generation |
| Full crawl | `appewa-crawl-full.mjs` | Loads complete library, per-book content, and dictionary metadata |
| Exporters | `appewa-export-extras.mjs`, `appewa-export-learning.mjs`, `appewa-export-full.mjs` | Converts staged crawl output into `public/catalog/appewa/` |
| Subdomain crawlers | `appewa-crawl-learning.mjs`, `appewa-crawl-extras.mjs` | Specialized crawls for lessons and extras |
| Media | `appewa-download-media.mjs` | Downloads book audio, covers, pronunciation files, and images |
| Backups | `backup-appewa-audio.mjs` | Builds an indexed local audio archive outside git |
| Verification | `verify-catalog.mjs`, `verify-public.mjs` | Validates committed data and CI-friendly public catalogs |
| Statistics | `build-book-stats.mjs`, `build-word-frequency.py` | Produces readability metrics and frequency assets |
| Automation | `appewa-sync.mjs`, `appewa-sync-scheduled.ps1`, `register-sync-task.ps1` | Incremental update, commit, push, and optional Windows Task Scheduler registration |

Crawl scripts use incremental naming based on input IDs so running them again overwrites deterministically instead of creating duplicate packages. Retry logic treats expired EWA sessions as fatal, backs off on rate limits, and preserves partially downloaded intermediate files.

```mermaid
flowchart TD
    Start["Developer runs catalog script"] --> ResolveToken["Resolve EWA token from environment or local file"]
    ResolveToken --> HasToken{"Token available?"}
    HasToken -->|No| Abort["Abort with authentication error"]
    HasToken -->|Yes| SelectStage{"Select crawl stage"}
    SelectStage --> Library["Fetch library metadata"]
    SelectStage --> Books["Download per-book bundles"]
    SelectStage --> Dictionary["Load dictionary batches"]
    SelectStage --> Extras["Extract lessons, games, dialogues"]
    Library --> Staging["Stage into data/appewa-full"]
    Books --> Staging
    Dictionary --> Staging
    Extras --> Staging
    Staging --> Export["Export to public/catalog/appewa"]
    Export --> Verify["Run verification script"]
    Verify --> CommitAndSync["Commit published assets and optionally push"]
    CommitAndSync --> End["Web and APK see updated catalog after deployment or sync"]
    Abort --> End
```

**Diagram sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-crawl-full.mjs:1-220](file://scripts/appewa-crawl-full.mjs#L1-L220)

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-crawl-full.mjs:1-220](file://scripts/appewa-crawl-full.mjs#L1-L220)
- [package.json:1-58](file://package.json#L1-L58)

### Root configuration files

| File | Role |
|---|---|
| `package.json` | App metadata, npm scripts, dependencies, dev dependencies, and catalog automation hooks |
| `vite.config.ts` | Base path, app version injection, Tailwind + React plugins, chunk splitting, WASM worker format, and dev server tuning |
| `tsconfig.json` | Target ES2022, bundler module resolution, strict checks, unused-variable enforcement, React JSX transform, and included source roots |
| `capacitor.config.ts` | Capacitor application identifier, friendly name, web directory, and Android WebView mixed-content policy |
| `biome.json` | Git-aware linter and formatter with tab indentation, double quotes, Tailwind CSS directive parsing, and included file patterns |
| `index.html` | Entry HTML page loading the Vite-built React bundle |

Vite sets `worker.format: "es"` because `fsrs-browser` creates a bundled Web Worker expecting ESM. Chunk splitting separates React, ReactDOM, Scheduler, Supabase SDK, Lucide icons, `src/features/training`, and `src/features/reader` so the browser downloads only what it needs. The same config also watches less aggressively around Android and temporary editor directories to avoid Windows `EBUSY` watcher crashes.

Biome formats only `src/**`, `scripts/**`, `supabase/functions/**`, and root configuration files relevant to formatting. Tailwind directives are parsed inside CSS so utility classes remain valid during linting.

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [biome.json:1-39](file://biome.json#L1-L39)

## Android Native Wrapper

The Android side does not reimplement the learning domains. Instead, it exposes three narrow native behaviors:

1. **APK updates** — `ApkUpdaterPlugin` lets the app download and install a newer signed APK.
2. **Speech recognition** — `SpeechRecognizerPlugin` hands typed or recognized voice input to writing fields, speaking cards, or AI tutoring fields.
3. **System reminders** — `StudyReminderPlugin` schedules daily reminders through `AlarmManager`, and `StudyReminderReceiver` reinstates them after device boot.

`MainActivity` extends Capacitor's `BridgeActivity` and registers these plugins before invoking `super.onCreate()`. That ordering guarantees the bridge has accepted the plugins before the JavaScript runtime begins invoking them. The `queries` block in the manifest allows the system to confirm whether an Android speech recognizer is present.

```mermaid
sequenceDiagram
    participant OS as "Android System"
    participant MainActivity as "MainActivity"
    participant Bridge as "Capacitor Bridge"
    participant JsLayer as "App JavaScript Layer"
    participant Plugins as "Native Plugins"
    participant Storage as "Local Storage"

    OS->>MainActivity: Launch activity
    MainActivity->>Bridge: Register plugins
    MainActivity->>Bridge: Call onCreate
    Bridge-->>JsLayer: Initialize web container
    JsLayer->>Plugins: Open reminder settings
    Plugins->>Storage: Store schedule preferences
    JsLayer->>Plugins: Request speech recognition
    Plugins-->>JsLayer: Return recognized text
    JsLayer->>JsLayer: Save result locally or send to tutoring flow
```

**Diagram sources**
- [android/app/src/main/java/com/linguaflow/app/MainActivity.java:1-15](file://android/app/src/main/java/com/linguaflow/app/MainActivity.java#L1-L15)
- [android/app/src/main/AndroidManifest.xml:1-62](file://android/app/src/main/AndroidManifest.xml#L1-L62)

**Section sources**
- [android/app/src/main/java/com/linguaflow/app/MainActivity.java:1-15](file://android/app/src/main/java/com/linguaflow/app/MainActivity.java#L1-L15)
- [android/app/src/main/AndroidManifest.xml:1-62](file://android/app/src/main/AndroidManifest.xml#L1-L62)

## Public Catalog and Web Assets

`public/catalog/appewa/` acts as the default catalog authority when the app runs at origin. The reader, training, dictionary, and vocabulary features consume this data instead of requiring a database connection for book content.

Two important behaviors emerge from its structure:

1. **Lazy loading.** Book chapters and individual lesson bundles are large; the app fetches only the current book or lesson, keeping initial payload small.
2. **Origin-fallback pairing.** The Android variant prefers a remote catalog base when online but returns to the packaged copy when offline or when the web copy is missing. Therefore the shipped catalog is a safety net, while ongoing development adds new books through the sync scripts rather than rebuilding the entire APK.

The dictionary metadata file demonstrates the partitioning strategy: rather than shipping one massive dictionary array, data is grouped by first letter and referenced from summary JSON. The reader performs normalization and lemma matching, then chooses between cached lookups, Sup Edge Functions, direct Gemini access in BYOK mode, or the bundled offline dictionary.

**Section sources**
- [public/catalog/appewa/dictionary/meta.json:1-1](file://public/catalog/appewa/dictionary/meta.json#L1-L1)
- [docs/architecture.md:15-45](file://docs/architecture.md#L15-L45)

## Catalog Build and Maintenance Scripts

Catalog maintenance is driven by scripts rather than by application code. The intended developer workflow is sequential because each step depends on the previous artifact.

| Script Group | Expected Input | Output | Failure Behavior |
|---|---|---|---|
| Crawler | EWA session token and selected scope | Gzipped JSON under `data/appewa-full/` | Retries transient errors; stops immediately for expired credentials |
| Exporter | Clean staged crawl | Compressed published catalog under `public/catalog/appewa/` | Fails if required bundle, chapter, dictionary, or lesson data is missing |
| Verifier | Published catalog | Exit failure or report when counts, links, or audio marks disagree | Blocks release if data is inconsistent |
| Sync tool | Partial local state and optional `--push` | Incrementally updates catalog, media, and optionally `gh-pages` | Preserves logs and reports per-session results |

The most important resilience rule is **do not commit raw crawl output**. Only verified, exported, and audited assets reach `public/catalog/appewa/`. The raw crawl directory, large audio backup, token files, generated indexes, and logs must remain outside the repository.

**Section sources**
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [scripts/appewa-crawl-full.mjs:1-220](file://scripts/appewa-crawl-full.mjs#L1-L220)
- [README.md:60-160](file://README.md#L60-L160)

## Source Tree: Components, Data, Features, and Library Layer

### `src/components/`

`src/components/` contains presentation-oriented React modules intended to be reused across more than one feature. Examples include navigation containers, branding, mobile headers, top stats, book cover rendering, onboarding modals, bottom sheets, word detail sheets, reminder banners, update banners, and rating prompts.

These files should avoid hosting full domain state. They receive props and raise events; persistent or global business state belongs in features, lib, storage, or Supabase abstraction layers.

### `src/data/`

`src/data/` holds very small, fast-static datasets consumed without a network call or complex initialization. Current files include a built-in dictionary reference and the placement bank used by the assessment modal.

Because this directory ships in the final bundle, entries added here increase installation and startup size. Larger collections belong in `public/catalog/appewa/` or Supabase-backed tables.

### `src/features/`

`src/features/` is organized by domain, not by technical layer. Each top-level folder represents a coherent user capability and may contain multiple views, sheets, session runners, hook-like utilities, and associated unit tests.

| Feature folder | User-facing purpose |
|---|---|
| `library/` | Browse books, open details, import workbench content, create AI stories, and manage imported libraries |
| `reader/` | Bilingual reading, tokenizer, listening practice, dictation, sentence explanation, outline, progress tracking, settings panel, and audio usage hooks |
| `training/` | Courses, challenges, flashcards, duels, quizzes, mini-games, shops, and lesson rendering |
| `dictionary/` | Search, learn-focused dictionary screen, and saved-dictionary learning flows |
| `vocabulary/` | Saved-word list, mining dialog, vocabulary training sessions, and word family interactions |
| `tutor/` | Tutor topics, focus chips, used-word history, writing checks, and AI-assisted review entry |
| `vocabulary/` | Managed vocabulary items, drills, and SRS-integrated vocabulary sessions |
| `placement/` | Adaptive placement test modal that estimates CEFR level and skill profile |
| `profile/` | Achievements, ranks, statistics, and profile display |
| `settings/` | Identity, Supabase, Harper pack, FSRS optimizer, backup, and export controls |
| `chats/` | Chat-style tutoring or conversation views |

`reader/` contains some unusually focused non-component files such as tokenizer logic, listening-mode state machines, practice-recorder utilities, and test files co-located with their behavior. Keep such helpers near the feature that owns their contract.

```mermaid
classDiagram
    class AppShell {
        +NavigationContainer BottomNav
        +Sidebar
        +MobileHeader
        +TopStats
    }

    class Features {
        <<folder>>
        +LibraryView
        +ReaderView
        +DictionaryView
        +TrainingView
        +VocabularyView
        +TutorView
        +PlacementTestModal
        +ProfileView
        +SettingsView
        +ChatsView
    }

    class SharedComponents {
        <<folder>>
        +BookCover
        +BottomSheet
        +OnboardingModal
        +WordDetailSheet
        +UpdateBanner
        +ReminderBanner
        +RatingPrompt
        +BrandLogo
    }

    class BusinessLogic {
        <<folder>>
        +storage
        +catalog
        +catalogSource
        +supabase
        +fsrs
        +tts
        +stt
        +sync
        +bookStats
        +backup
    }

    AppShell --> Features : "renders"
    Features --> SharedComponents : "composes"
    Features --> BusinessLogic : "uses"
    SharedComponents --> BusinessLogic : "reads settings or storage"
```

**Diagram sources**
- [src/features/library/LibraryView.tsx](file://src/features/library/LibraryView.tsx)
- [src/features/reader/ReaderView.tsx](file://src/features/reader/ReaderView.tsx)
- [src/features/training/TrainingView.tsx](file://src/features/training/TrainingView.tsx)
- [src/lib/storage.ts](file://src/lib/storage.ts)
- [src/lib/catalogSource.ts](file://src/lib/catalogSource.ts)
- [src/lib/supabase.ts](file://src/lib/supabase.ts)

**Section sources**
- [src/types/models.ts:1-175](file://src/types/models.ts#L1-L175)
- [README.md:25-50](file://README.md#L25-L50)

## Cross-Cutting Types, Storage, and Business Logic

### `src/types/models.ts`

This file is the canonical place for shared domain contracts. It defines CEFR levels, book and chapter structures, sentence metadata with EWA audio timestamps, SRS card state, review logs, saved words, reading progress, word lookup results, sentence explanations, and application settings.

Notably, it models two parallel word-progress systems:

- **Legacy SM-2 compatibility fields** such as `masteryLevel`, `nextReviewAt`, `intervalDays`, and `easeFactor`.
- **FSRS-6 state** through `SrsCardState`, stored as serializable strings so dates do not leak into `localStorage` or Supabase rows.

This dual representation supports migration. New writes should prefer `SrsCardState`; older reads are migrated when touched.

**Section sources**
- [src/types/models.ts:1-175](file://src/types/models.ts#L1-L175)

### `src/lib/`

`src/lib/` owns the reusable operations underlying every feature. Examples include:

| Area | Responsible files | Why it is cross-cutting |
|---|---|---|
| Storage | `storage.ts`, `platform.ts` | Normalizes `localStorage` and Capacitor/native filesystem access |
| Catalog source | `catalogSource.ts`, `catalog.ts` | Selects remote or packaged EWA catalog |
| Supabase | `supabase.ts` | Client factory, RLS-aware calls, and auth boundary |
| Spaced repetition | `fsrs.ts`, `fsrsPlan.ts`, `spacedRepetition.ts`, `wordStates.ts` | Due-date calculation, retention modeling, and review state |
| Audio and microphone | `tts.ts`, `stt.ts`, `nativeReminder.ts`, `apkUpdater.ts` | Platform-specific media and permission boundaries |
| Progress and statistics | `bookStats.ts`, `userStats.ts`, `readingStats.ts`, `reviewLogs.ts` | Shared counters and summaries |
| Backup and restore | `backup.ts`, `identity.ts` | Local export, restore rollback, and account identity |
| Import | `importContent.ts` | Processes TXT, MD, EPUB, SRT, and VTT without uploading to DB |
| Word processing | `lemma.ts`, `text.ts`, `mining.ts`, `wordFamily.ts`, `wordFrequency.ts`, `wordKeys.ts`, `wordCoverage.ts` | Normalization, grouping, Zipf ranking, and coverage math |
| Features with multi-file contracts | `ai.ts`, `writingCheck.ts`, `tutor.ts`, `tutorEvidence.ts`, `challenge.ts`, `shop.ts`, `course.ts`, `bookSets.ts`, `placement.ts`, `placementRecord.ts` | Validation, contracts, evidence rules, and progression |
| Networking | `http.ts`, `cloudSync.ts`, `syncMerge.ts` | HTTP primitives and merge conflict handling |
| Utility models | `geminiModels.ts`, `designTokens.ts` | AI type definitions and style tokens |

When adding logic, prefer putting the pure operation in `src/lib` and letting features render it. Tests should live next to implementation; Vitest is already wired through `npm run test` and `npm run test:watch`.

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [docs/architecture.md:1-60](file://docs/architecture.md#L1-L60)

## CI Deploy Pipeline

GitHub Pages deployment is intentionally defensive: failures in lint, type checking, unit tests, or public-catalog verification prevent a broken bundle from being published.

```mermaid
sequenceDiagram
    participant Git as "Git Push to main"
    participant GH as "GitHub Actions"
    participant Node as "Node 22 Job"
    participant Npm as "npm Scripts"
    participant Dist as "dist Output"
    participant Pages as "gh-pages Branch"

    Git->>GH: Workflow trigger
    GH->>Node: Start Ubuntu runner
    Node->>Npm: Install dependencies
    Npm->>Npm: Lint, typecheck, test
    Npm->>Npm: Verify public catalog
    Npm->>Dist: Run Vite production build
    Dist-->>GH: Generated static site
    GH->>Pages: Commit and force-push dist to gh-pages
    Pages-->>Users: Live GitHub Pages website
```

**Diagram sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

The pipeline passes environment variables into the build step. This keeps Supabase URLs and anon keys out of source control while allowing CI to produce a usable web build.

**Section sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

## Naming Conventions and Where New Code Should Go

Use this table as the default decision guide when deciding where to add code.

| Requirement | Recommended location | Example pattern |
|---|---|---|
| New user-facing screen for an existing domain | `src/features/<domain>/` | `<Domain>View.tsx` or another feature-scoped component |
| Multi-step flow with independent session state | Add files inside `src/features/<domain>/`, tests alongside logic | `Session.tsx`, `session.ts`, `session.test.ts` |
| Shared button, sheet, banner, or navigation widget | `src/components/` | `BottomSheet.tsx`, `ReminderBanner.tsx` |
| Cross-domain model shared across features and libs | `src/types/models.ts` | Interface with stable name and explicit optionality |
| Reusable business rule without DOM | `src/lib/` | `<rule>.ts` with `<rule>.test.ts` |
| Very small synchronous static dataset | `src/data/` | `builtinDictionary.ts`, `placementBank.ts` |
| Large external dataset loaded lazily or offline | `public/catalog/appewa/` | Index JSON plus gzipped segment files |
| Temporary large crawl data | `data/appewa-full/`, excluding tokens, logs, media, and partial exports | Never commit unverified output |
| Android permission, launcher, provider, or receiver changes | `android/app/src/main/AndroidManifest.xml` | One change per declared component |
| Capacitor plugin registration | `android/app/src/main/java/com/linguaflow/app/MainActivity.java` | Register only plugins actually imported |
| New native bridge method | Create `*Plugin.java` and bind in `MainActivity`, expose via Capacitor bridge | Follow existing `SpeechRecognizerPlugin` shape |
| New catalog script | Add under `scripts/` and import from `_appewa-common.mjs` | Named by stage, documented in README |
| Deployment or packaging change | Update matching config file and CI job | Do not embed secrets in YAML |
| Architecture, parity, or research note | `docs/` | Prefer narrative over inline comments for decisions |

### General conventions

- **Folders follow PascalCase domain names**; implementation files usually match the exported component or module name.
- **Tests use `.test.ts`** next to TypeScript implementation so Vitest discovers them without extra configuration.
- **Script filenames describe the stage**, not just the tool. `appewa-crawl-learning.mjs` is clearer than `crawl.mjs`.
- **Types avoid leaking Date into persistence** when they will be stored in `localStorage` or Supabase rows. Use ISO strings, as shown in the review-log and SRS-card models.
- **Platform-specific logic belongs near the platform boundary.** `tts.ts`, `stt.ts`, `platform.ts`, and native Android code handle differences; features receive normalized capabilities.
- **Public catalog assets stay immutable once committed.** Changes go through scripts → verification → manual or automated publish, never by editing published files during development.

**Section sources**
- [README.md:1-50](file://README.md#L1-L50)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [biome.json:1-39](file://biome.json#L1-L39)
- [scripts/_appewa-common.mjs:1-120](file://scripts/_appewa-common.mjs#L1-L120)
- [src/types/models.ts:1-175](file://src/types/models.ts#L1-L175)