# Getting Started & Setup

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [vite.config.ts](file://vite.config.ts)
- [.gitignore](file://.gitignore)
- [docs/setup-android-supabase.md](file://docs/setup-android-supabase.md)
- [android/app/build.gradle](file://android/app/build.gradle)
- [scripts/appewa-sync.mjs](file://scripts/appewa-sync.mjs)
- [scripts/backup-appewa-audio.mjs](file://scripts/backup-appewa-audio.mjs)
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

LinguaFlow is a bilingual reading application that runs on both Web and Android from one shared codebase. It lets readers tap words for contextual definitions, maintain vocabulary lists, and play text-to-speech or native TTS audio while navigating books and lessons. The project uses React 19 with TypeScript, Tailwind CSS, Vite, Biome for linting and formatting, Vitest for unit tests, Capacitor to wrap the web build into an Android app, and optional Supabase for cross-device sync, Auth, real-time state, role-based security policies, and Edge Functions.

This guide walks you through preparing your environment, installing dependencies, running the development server, verifying quality, building, syncing to Android, opening Android Studio, producing a release APK, generating catalog data, setting up Supabase secrets, updating the package version, and resolving common setup problems. Keep this document as your single start-up reference before creating branches, editing features, or deploying updates.

## Project Structure

The repository keeps source code under `src`, assets under `public/catalog`, reusable scripts under `scripts`, Android configuration under `android`, Supabase SQL migrations and functions under `supabase`, documentation under `docs`, and production metadata under `package.json`. The root also contains TypeScript, Vite, Biome, and Git configuration files.

```mermaid
graph TB
    Root["Repository Root"]
    Src["Source Code<br/>React Features, Shared Libraries, Types"]
    Public["Public Catalog<br/>appewa index, books, dictionary, extras"]
    Scripts["Data Pipeline Scripts<br/>crawl, export, verify, backup"]
    Android["Android App Wrapper<br/>Capacitor Gradle Build"]
    Supabase["Supabase Schema and Functions"]
    Docs["Setup and Research Docs"]
    Package["Package Metadata<br/>Version, NPM Scripts, Dependencies"]
    Vite["Vite Configuration"]
    GitIgnore[".gitignore Rules"]

    Root --> Src
    Root --> Public
    Root --> Scripts
    Root --> Android
    Root --> Supabase
    Root --> Docs
    Root --> Package
    Root --> Vite
    Root --> GitIgnore
```

The build pipeline reads `package.json` in two places: Vite embeds the declared version into the compiled bundle, and the Android Gradle script derives `versionName` and `versionCode` directly from the same file. This prevents drift between the Web and Android version numbers. Large generated outputs such as crawled JSON, MP3 files, Gradle caches, `.env` files, APKs, keystore files, and lock files are excluded by `.gitignore`, so the main branch stays small and reproducible.

**Section sources**
- [README.md:1-60](file://README.md#L1-L60)
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [docs/setup-android-supabase.md:1-84](file://docs/setup-android-supabase.md#L1-L84)
- [.gitignore:1-38](file://.gitignore#L1-L38)

## Core Components

Start by preparing three environments before installing anything else: Node.js for JavaScript tooling, Python only when running word-frequency analysis, and JDK 21 for Android builds. Install dependencies with a fresh install after cloning, then run the development server. Run typecheck, lint, format, unit tests, and production Web build commands before adding new features. Use the CapaCtor sync command to copy the built Web assets into the Android module and open Android Studio for device debugging or release packaging.

| Task | Command | Purpose | Environment Notes |
|---|---|---|---|
| Install dependencies | `npm install` | Populates `node_modules` | Requires Node.js and npm |
| Start development server | `npm run dev` | Runs Vite on port 5173 | Watch mode ignores generated directories |
| Type check | `npm run typecheck` | TypeScript strict checks without emitting | Fast CI gate |
| Lint and format | `npm run lint` and `npm run format` | Biome checks and writes fixes | Format first if the repo has loose code |
| Run unit tests | `npm run test` | Executes Vitest suites | Tests live next to their modules |
| Build Web output | `npm run build` | Typechecks then compiles dist output | Version embedded from `package.json` |
| Sync to Android | `npm run cap:sync` | Builds Web then copies assets to `android/` | Requires existing Gradle wrapper and SDK |
| Open Android Studio | `npm run android:open` | Loads generated Android project | Uses installed Android SDK location |
| Build signed release APK | `cd android && ./gradlew assembleRelease` | Packages signed APK | Requires `keystore.properties` and JDK 21 |

Catalog data requires additional care because it comes from AppEWA and often depends on authentication tokens. The full crawl writes raw material into `data/appewa-full`, export moves it into the committed `public/catalog/appewa` tree, and learning plus extras commands generate lesson and extra content. Verification steps check books, dictionaries, timing markers, and the published catalog. Frequency and stats scripts need Python because they call the `wordfreq` library; they produce compressed assets already consumed by runtime logic.

**Section sources**
- [README.md:36-120](file://README.md#L36-L120)
- [package.json:5-33](file://package.json#L5-L33)
- [vite.config.ts:27-62](file://vite.config.ts#L27-L62)

## Architecture Overview

At run time, Vite serves the React application during development and produces optimized chunks for production. The Android shell hosts the same HTML, CSS, JavaScript, and catalog assets through Capacitor. Optional client-side Supabase integration enables account-backed vocabulary state, progress tracking, favorites, shop inventory, quotas, and real-time changes. Supabase Edge Functions move sensitive Gemini API calls off the browser and enforce daily usage limits per user, while database migrations define schema, role-based security policies, pagination tables, story translations, usage tracking, user state storage, and word spaced-repetition logs.

```mermaid
graph TB
    Dev["Developer Terminal"]
    NpmScripts["NPM Catalog Scripts"]
    NodePipeline["Node Data Pipeline"]
    Catalog["Generated Catalog<br/>public/catalog/appewa"]
    Build["Vite Web Build"]
    Dist["Production Static Bundle"]
    CapSync["Capacitor Asset Sync"]
    AndroidGradle["Android Gradle Build"]
    ReleaseApk["Signed Release APK"]
    Browser["Web Browser or WebView"]
    Capacitor["Capacitor Android Host"]
    SupabaseClient["Supabase Client Library"]
    EdgeFunctions["Supabase Edge Functions"]
    Database["PostgreSQL with RLS"]

    Dev --> NpmScripts
    NpmScripts --> NodePipeline
    NodePipeline --> Catalog
    Dev --> Build
    Build --> Dist
    Dev --> CapSync
    CapSync --> AndroidGradle
    AndroidGradle --> ReleaseApk
    Dist --> Browser
    Dist --> Capacitor
    Browser --> SupabaseClient
    Capacitor --> SupabaseClient
    SupabaseClient --> Database
    SupabaseClient --> EdgeFunctions
    EdgeFunctions --> Database
```

The catalog pipeline is deliberately sequential. Crawling must happen before exporting, and verification should run before committing public assets. Sync pushes only touch `public/catalog/appewa`, which avoids accidentally publishing temporary files, large audio backups, `.env` credentials, or generated build artifacts. When GitHub Pages runs the deployed workflow, it rebuilds from the committed bundle rather than re-running network-heavy crawling.

```mermaid
flowchart TD
    Start(["Catalog Start"]) --> TokenCheck{"APPEMA_TOKEN Ready?"}
    TokenCheck -->|No| ExitToken["Exit with token error"]
    TokenCheck -->|Yes| FullCrawl["Full crawl into data/appewa-full"]
    FullCrawl --> ExportBooks["Export book and dictionary assets"]
    ExportBooks --> LearningLessons["Crawl and export learning lessons"]
    LearningLessons --> ExtrasContent["Crawl and export extras"]
    ExtrasContent --> VerifyAll["Verify full catalog"]
    VerifyAll --> VerifyPublic["Verify committed public catalog"]
    VerifyPublic --> FrequencyScript{"Python wordfreq Available?"}
    FrequencyScript -->|Yes| GenerateFrequency["Build frequency assets"]
    FrequencyScript -->|No| SkipFrequency["Skip frequency asset generation"]
    GenerateFrequency --> StatsScript["Build book statistics"]
    SkipFrequency --> StatsScript
    StatsScript --> BackupAudio{"Manual Audio Backup?"}
    BackupAudio -->|Yes| DownloadAudio["Download audio into data/appewa-audio"]
    BackupAudio -->|No| PublishCatalog{"Sync With Push?"}
    DownloadAudio --> PublishCatalog
    PublishCatalog -->|No| Done(["Done Locally"])
    PublishCatalog -->|Yes| CommitAndPush["Commit public catalog and push"]
    CommitAndPush --> DeployPages(["GitHub Pages Rebuild"])
    DeployPages --> Done
```

**Diagram sources**
- [package.json:16-33](file://package.json#L16-L33)
- [scripts/appewa-sync.mjs:1-260](file://scripts/appewa-sync.mjs#L1-L260)
- [scripts/backup-appewa-audio.mjs:1-240](file://scripts/backup-appewa-audio.mjs#L1-L240)
- [.gitignore:1-38](file://.gitignore#L1-L38)

## Detailed Component Analysis

### Environment Preparation and First Run

Install Node.js and make sure it is reachable from your terminal. Windows users can use the Android Studio bundled JDK for Android work or explicitly set `JAVA_HOME` to a JDK 21 installation for release builds. macOS and Linux users typically point `JAVA_HOME` at `/Library/Java/JavaVirtualMachines/jdk-21.jdk/Contents/Home` or the equivalent system path. If you do not need word-frequency generation, skip Python installation entirely. After installing tools, run `npm install` once from the repository root.

Run `npm run dev` to start Vite. The default port is 5173 and the host is enabled so devices on the same network can load the page. During development, watch rules ignore `android/**` and editor temporary directories to prevent watcher failures on Windows when temporary files appear and disappear quickly.

After making feature changes, run typecheck, lint, tests, and build before pushing. The build script first runs TypeScript with no emit to catch compilation errors, then performs the Vite production build. The resulting bundle embeds the current `package.json` version unless an environment variable overrides it.

**Section sources**
- [README.md:40-70](file://README.md#L40-L70)
- [vite.config.ts:11-62](file://vite.config.ts#L11-L62)

### Catalog and Data Pipeline Commands

Every catalog command lives in `package.json` and wraps a Node or Python script. Use the documented order so dependent outputs remain consistent:

| Command | Script | Main Responsibility | Important Inputs or Outputs |
|---|---|---|---|
| `npm run catalog:crawl` | `scripts/appewa-crawl-full.mjs` | Downloads metadata, levels, full catalog, playmap, and dictionary into `data/appewa-full` | Needs `APPEMA_TOKEN` |
| `npm run catalog:export` | `scripts/appewa-export-full.mjs` | Converts internal crawl output into committed `public/catalog/appewa` assets | Reads `data/appewa-full` |
| `npm run catalog:learning` | Crawl and export learning scripts | Produces roadmap and lessons under `public/catalog/appewa/learning` | Lesson JSON assets |
| `npm run catalog:extras` | Crawl and export extras scripts | Produces memento games, character dialogues, and AI tutor topics | Extra JSON assets |
| `npm run catalog:verify` | `scripts/verify-catalog.mjs` | Cross-checks source books, dictionary entries, and per-sentence audio timestamps | Requires full crawl output |
| `npm run catalog:verify:public` | `scripts/verify-public.mjs` | Validates committed public catalog without needing local crawl data | Safe for CI |
| `npm run catalog:frequency` | `scripts/build-word-frequency.py` | Generates top-50,000 word-frequency assets | Needs Python and `pip install wordfreq` |
| `npm run catalog:stats` | `scripts/build-book-stats.mjs` | Creates compressed book statistics | Reads published books |
| `npm run catalog:backup-audio` | `scripts/backup-appewa-audio.mjs` | Downloads roughly 27 GB of EWA audio for personal backup | Writes `data/appewa-audio` |

The cron-style sync command supports incremental operation. It acquires a process-level lock, refreshes the token against the AppEWA API, crawls only new books and words, exports the catalog, verifies results, optionally downloads newly added media, writes a structured report with up to 60 history entries, and can commit and push only the catalog path.

When `--push` is used, the script sets non-interactive Git and Credential Manager flags so scheduled tasks cannot hang waiting for credentials. Token expiration returns exit code 2 with a clear message directing you to log back into the AppEWA site and replace the token. A concurrent runner returns exit code 3 instead of corrupting another running session. Reports land in `data/appewa-full/sync-report.json`, and logs go under `data/appewa-full/logs`.

```mermaid
sequenceDiagram
    participant Dev as "Developer or Scheduler"
    participant SyncScript as "AppEWA Sync Script"
    participant Token as "AppEWA Token Store"
    participant AppewaApi as "AppEWA API"
    participant LocalData as "data/appewa-full"
    participant PublicCat as "public/catalog/appewa"
    participant Git as "Git Repository"

    Dev->>SyncScript: "npm run catalog:sync [--push]"
    SyncScript->>Token: "Read APPEMA_TOKEN"
    Token-->>SyncScript: "Session token or missing value"
    SyncScript->>AppewaApi: "Validate token via library endpoint"
    AppewaApi-->>SyncScript: "Success or 401/403"
    SyncScript->>LocalData: "Crawl only new items"
    SyncScript->>LocalData: "Store reports and logs"
    SyncScript->>PublicCat: "Export updated catalog"
    SyncScript->>PublicCat: "Optional new media download"
    alt Push enabled and catalog changed
        SyncScript->>Git: "Stage and commit only public/catalog/appewa"
        SyncScript->>Git: "Push for Pages deployment"
    end
    SyncScript-->>Dev: "Exit 0 on success, 2 on expired token, 3 on concurrent lock"
```

**Diagram sources**
- [scripts/appewa-sync.mjs:1-260](file://scripts/appewa-sync.mjs#L1-L260)
- [package.json:16-33](file://package.json#L16-L33)

The backup script is designed for offline resilience rather than in-app playback. It reads the published `index.json`, computes SHA-256 digests, detects audio formats, retries failed requests, skips completed files, pauses between retries, and periodically writes both a compact manifest and a UTF-8 BOM–prefixed table compatible with spreadsheet tools. Set `--concurrency`, `--retries`, and `--limit` through named arguments. Do not commit the resulting directory.

**Section sources**
- [package.json:16-33](file://package.json#L16-L33)
- [scripts/appewa-sync.mjs:1-260](file://scripts/appewa-sync.mjs#L1-L260)
- [scripts/backup-appewa-audio.mjs:1-240](file://scripts/backup-appewa-audio.mjs#L1-L240)

### Supabase Setup Flow

Supabase is optional but strongly recommended for cloud synchronization, usage quotas, and Gemini-powered features. Create a Supabase project, then run each migration in alphabetical order from `supabase/migrations`:

1. Initial schema and basic role-based row-level security.
2. Pagination and slug support for large libraries.
3. Shared story translation cache.
4. Daily AI usage quota per user.
5. User state synchronization for reading progress, course progress, statistics, favorites, and shop inventory.
6. Feature-separated AI quota tracking.
7. Enable realtime replication for synchronized tables.
8. Enable full delete replica identity so deletions replicate correctly.
9. Word spaced-repetition logging migration.

Next, create environment variables pointing to your project URL and anonymous key. Then deploy the three Edge Functions, link the project, store `GEMINI_API_KEY` as a Supabase secret, and deploy `translate-word`, `translate-chapter`, and `generate-story`. The Edge Functions enforce JWT authentication and daily limits, while the client connects through Vite-prefixed environment variables read at build time.

| Setting | Value | Where Configured |
|---|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL | `.env` for Vite client |
| `VITE_SUPABASE_ANON_KEY` | Anonymous key with RLS permissions | `.env` for Vite client |
| `GEMINI_API_KEY` | Gemini model key | Supabase Function secret |
| Realtime enable | Migration `202612070002_enable_realtime.sql` | Supabase SQL Editor |
| Delete replica identity | Migration `202612070003_realtime_delete_replica.sql` | Supabase SQL Editor |
| Word SRS logs | Migration `202612170001_word_srs.sql` | Supabase SQL Editor |

Role-based security restricts each table so authenticated users can only write their own rows. Realtime subscriptions allow the browser and Android app to see vocabulary, reading progress, favorites, and related table changes within milliseconds of a remote update. Deleting replicas ensures that removals from one device propagate to others; without it, clients may continue seeing deleted rows.

**Section sources**
- [docs/setup-android-supabase.md:1-84](file://docs/setup-android-supabase.md#L1-L84)

### Android Build and Signing

To develop on Android, run `npm run cap:sync` and then `npm run android:open`. The sync step builds the Vite output first and copies assets into the Capacitor-generated Android module. Android Studio then loads the native project, allowing you to attach a physical device or emulator.

For a release APK, prepare a secure keystore exactly once. Protect the file, the alias, and the passwords because losing them makes future updates impossible. Place `android/keystore.properties` next to the project without committing it. The Android build script refuses to proceed when a release task is requested but the keystore properties file is missing, so missing credentials fail loudly instead of producing unsigned packages.

| Step | Action | Result |
|---|---|---|
| Create keystore | `keytool -genkeypair` | Stores long-term signing identity |
| Create properties | `android/keystore.properties` | Supplies store file, password, alias, key password |
| Sync assets | `npm run cap:sync` | Copies latest Web build into Android module |
| Open IDE | `npm run android:open` | Loads Android Studio project |
| Build release | `./gradlew assembleRelease` with JDK 21 | Produces signed `app-release.apk` |
| Read version | Import `package.json` | Sets `versionName` and `versionCode` |

The Gradle script splits `package.json/version` into major, minor, and patch values. It rejects malformed versions and converts the parts into `versionCode = major * 10000 + minor * 100 + patch`. This convention guarantees monotonically increasing package numbers while keeping a human-readable name aligned with Web deployments.

**Section sources**
- [docs/setup-android-supabase.md:42-84](file://docs/setup-android-supabase.md#L42-L84)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)

### Version Bump Rules

Change only `"version"` in `package.json` when releasing. Keep the form `major.minor.patch`, where each component is between zero and ninety-nine. Neither Vite nor Gradle accepts arbitrary version strings.

Vite parses `package.json` synchronously during configuration loading and assigns the result to a compile-time constant. You can override it through `VITE_APP_VERSION` or `process.env.VITE_APP_VERSION`, which allows older test builds without editing source files. Android Gradle reads the same file independently and throws a descriptive exception if it finds fewer than three numeric parts or non-numeric components.

| Rule | Expected Behavior |
|---|---|
| Valid version | Both Web bundle and Android package share the same semantic identifier |
| Malformed version | Gradle aborts before compiling Android resources |
| Missing `package.json` | Gradle throws an explicit reader error |
| Version override | Test builds can show a different version without changing repository metadata |
| Version code overflow | Values over ninety-nine break the fixed-digit code calculation and should be avoided |

Before bumping for a release, always run the full verification sequence. Version bumps should follow failing lints, passing type checks, successful unit tests, and verified public catalog snapshots.

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-32](file://vite.config.ts#L1-L32)
- [android/app/build.gradle:1-50](file://android/app/build.gradle#L1-L50)

## Dependency Analysis

NPM scripts form the orchestrator layer. They spawn Node and Python processes and reuse shared helpers for AppEWA headers and token retrieval. The shared token loader searches the environment variable first, then a stable `data/appewa-full/token.txt` location, and finally the legacy `%TEMP%` location. This order matters most for Windows Task Scheduler, where the temporary directory can change between sessions.

```mermaid
flowchart LR
    NPM["NPM Scripts"] --> Crawl["AppEWA Crawler"]
    NPM --> Export["AppEWA Exporter"]
    NPM --> Learning["Learning Pipeline"]
    NPM --> Extras["Extras Pipeline"]
    NPM --> Verify["Catalog Verifier"]
    NPM --> VerifyPublic["Public Verifier"]
    NPM --> Stats["Book Stats Builder"]
    NPM --> Frequency["Python Word-Frequency Script"]
    NPM --> Backup["Audio Backup Script"]
    NPM --> Sync["Incremental Sync"]

    Sync --> Common["Shared Helper Module"]
    Common --> TokenLoader["Token Resolver"]
    TokenLoader --> EnvVar["APPEMA_TOKEN"]
    TokenLoader --> StableFile["data/appewa-full/token.txt"]
    TokenLoader --> LegacyTemp["%TEMP%\\appewa\\token.txt"]
```

The dependency order among data operations is strict. New catalogs depend on exported JSON. Public verification depends on committed assets. Frequency depends on dictionary content. Backup depends on published audio URLs. Incremental sync can operate safely on partially downloaded media because it records downloaded bytes and resumes later runs.

Security-sensitive paths are protected structurally: `.gitignore` blocks token files, environment files, logs, Gradle caches, APKs, keystores, and massive catalog directories. The sync script further isolates commits by staging and committing only `public/catalog/appewa`. Together, these guards reduce the chance of accidental credential or license-bound audio publication.

**Section sources**
- [scripts/appewa-sync.mjs:1-260](file://scripts/appewa-sync.mjs#L1-L260)
- [scripts/backup-appewa-audio.mjs:1-240](file://scripts/backup-appewa-audio.mjs#L1-L240)
- [.gitignore:1-38](file://.gitignore#L1-L38)

## Performance Considerations

Development watch performance improves when temporary editor files are ignored. The configured watcher ignores the Android module and editor temp directories to avoid Windows `EBUSY` crashes caused by rapid rename and delete operations. Production bundling separates React, ReactDOM, Supabase, Lucide icons, training features, and reader features into manual chunks, reducing first-load payload size.

Large data operations should be split into smaller phases. Full crawl and 27 GB audio backup should run separately, preferably overnight or on a dedicated machine. Limit concurrency when network or disk bandwidth is constrained. The backup script persists its manifest every few completed books so a partial run does not lose previously saved checksum information.

Android release builds are slower than debug builds because Gradle signs and validates outputs. Avoid rerunning the full pipeline repeatedly while iterating; prefer `npm run dev` for UI changes and trigger the Android workflow only when assets or native behavior have changed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

**Missing or wrong JDK for Android**

Set `JAVA_HOME` to JDK 21 before running release tasks. The setup documentation states that Gradle 8.11 does not fully support Java 24 or newer, and Android lint validation expects JDK 21. Confirm the installation with `java -version` and re-run the sync-and-open sequence afterward.

**Gradle lint failure on newer JDKs**

If you see a JDK-related Gradle failure, downgrade to JDK 21 or configure Gradle’s toolchain to target Java 21. Do not silently bypass the failure by skipping lint unless you understand why it failed; release lint protects APK structure and resource safety.

**Token expiration exits with code 2**

The incremental sync script checks the AppEWA session before proceeding. A `401` or `403` response immediately raises a typed error with exit code 2 and a message instructing you to log into the AppEWA website and replace the token. Refresh the token and rerun the command. Scheduled tasks will otherwise stop silently with a non-zero status.

**Concurrent sync attempts**

Exit code 3 indicates another sync process is still running. The script detects a previous active process ID written to the lock file and refuses to overwrite it. Wait for the earlier job or terminate the stale process before rescheduling.

**`.gitignore` blocking unintentional commits**

If you accidentally stage large crawl outputs, audio backups, logs, or `.env` files, unstage them and inspect `.gitignore`. Protected paths include `data/appewa/`, `data/appewa-full/`, `data/appewa-audio/`, `*.log`, `*.apk`, `*.keystore`, `android/**/*.gradle`, and all environment files. Restore missed entries by reverting staged artifacts and rerunning `git status`.

**Supabase connection fails in the browser**

Confirm that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present in your build environment. Check whether the required migrations ran successfully and whether row-level security grants access to your anonymous user. Enable realtime only after confirming that the base tables exist.

**Edge Function key missing or rejected**

The Edge Functions require a real user JWT rather than the anonymous key. Set `GEMINI_API_KEY` as a Supabase secret and redeploy `translate-word`, `translate-chapter`, and `generate-story`. If you see model-name errors, adjust the `GEMINI_MODELS` secret without redeploying code.

**Build completes but no `keystore.properties`**

A missing keystore stops release builds intentionally. Create the properties file and retry. Debug builds are unaffected, which is useful for iterative testing before committing release signing files.

**Version mismatch between Web and Android**

Edit only `package.json`. Rebuild both targets and verify the reported app version and packaged version code. A malformed semantic version causes Gradle to fail early, which helps you catch typos before reaching the Play Store or distribution channel.

**Section sources**
- [docs/setup-android-supabase.md:42-84](file://docs/setup-android-supabase.md#L42-L84)
- [scripts/appewa-sync.mjs:88-260](file://scripts/appewa-sync.mjs#L88-L260)
- [android/app/build.gradle:50-101](file://android/app/build.gradle#L50-L101)
- [.gitignore:1-38](file://.gitignore#L1-L38)

## Conclusion

Start LinguaFlow by preparing Node.js, optional Python, and JDK 21, then install dependencies and launch the development server. Validate changes with typecheck, lint, tests, and build before touching Android. Use the documented catalog order, keep tokens out of the repository, run verifications against the published catalog, and reserve audio backup as an offline archive. Configure Supabase environment variables, migrations, real-time replication, and Edge Function secrets only after the underlying schema is ready. Finally, bump `package.json/version` for every release so Web and Android stay synchronized through a single source of truth.