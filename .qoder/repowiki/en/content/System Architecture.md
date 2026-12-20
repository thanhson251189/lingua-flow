# System Architecture

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [vite.config.ts](file://vite.config.ts)
- [capacitor.config.ts](file://capacitor.config.ts)
- [docs/architecture.md](file://docs/architecture.md)
- [.github/workflows/deploy-pages.yml](file://.github/workflows/deploy-pages.yml)
- [scripts/appewa-sync.mjs](file://scripts/appewa-sync.mjs)
- [src/main.tsx](file://src/main.tsx)
- [src/App.tsx](file://src/App.tsx)
- [src/lib/storage.ts](file://src/lib/storage.ts)
- [src/lib/tts.ts](file://src/lib/tts.ts)
- [src/lib/platform.ts](file://src/lib/platform.ts)
- [src/lib/cloudSync.ts](file://src/lib/cloudSync.ts)
- [src/lib/supabase.ts](file://src/lib/supabase.ts)
- [src/lib/catalogSource.ts](file://src/lib/catalogSource.ts)
- [src/lib/http.ts](file://src/lib/http.ts)
- [src/lib/dictionary.ts](file://src/lib/dictionary.ts)
- [src/lib/ai.ts](file://src/lib/ai.ts)
- [src/lib/backup.ts](file://src/lib/backup.ts)
- [src/lib/apkUpdater.ts](file://src/lib/apkUpdater.ts)
- [src/lib/appUpdate.ts](file://src/lib/appUpdate.ts)
- [supabase/functions/translate-word/index.ts](file://supabase/functions/translate-word/index.ts)
- [supabase/migrations/202612030004_ai_usage_quota.sql](file://supabase/migrations/202612030004_ai_usage_quota.sql)
- [android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java)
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
LinguaFlow is a bilingual reading, vocabulary, and spaced-repetition application that ships one React + TypeScript codebase as both a web site and an Android APK. The build target is a static `dist/` directory deployed to GitHub Pages; Capacitor embeds that same `dist/` into a native WebView with small Java plugins for speech recognition, reminders, TTS bridging, and APK updates. The design prioritizes instant offline usability, cloud persistence when available, graceful AI fallback, and a catalog pipeline that updates content without requiring a new application release.

This document describes the hybrid storage model, tap-to-translate lookup ordering, cross-platform text-to-speech layer, authentication-and-quota security posture, data synchronization rules, catalog source strategy, auto-update pipeline, and cross-cutting concerns such as monitoring, disaster recovery, and large-catalog performance.

## Project Structure
The repository follows a clear separation between runtime application code, deployment configuration, backend migrations and Edge Functions, Android native extensions, offline media scripts, and shared documentation.

```mermaid
graph TB
  A["Git Repository"] --> B["Build Output: dist/"]
  A --> C["Static Catalog Assets<br/>public/catalog/appewa"]
  A --> D["Supabase Migrations"]
  A --> E["Supabase Edge Functions"]
  A --> F["Android Native Plugins"]
  A --> G["Catalog Sync Scripts"]
  H["GitHub Actions<br/>deploy-pages.yml"] --> B
  I["Windows Task Scheduler"] --> G
  J["GitHub Pages"] --> K["WebView Browser Runtime"]
  L["Capacitor WebView"] --> K
  B --> L
  C --> K
  E --> K
  F --> L
```

**Diagram sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [scripts/appewa-sync.mjs:1-200](file://scripts/appewa-sync.mjs#L1-L200)

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [README.md:1-157](file://README.md#L1-L157)

The frontend entry points are `src/main.tsx` and `src/App.tsx`, while runtime behavior is primarily defined under `src/lib`, feature folders under `src/features`, static dictionaries under `src/data`, and platform-specific logic through Capacitor and Supabase integrations. Version strings flow from `package.json` into `__APP_VERSION__`, which `appUpdate.ts` exposes to the UI for update banners and version display.

## Core Components
The system centers on five runtime abstractions:

| Component | Responsibility | Key Files |
|---|---|---|
| Web and native runtime | React + TypeScript compiled by Vite, wrapped by Capacitor WebView | [vite.config.ts](file://vite.config.ts), [capacitor.config.ts](file://capacitor.config.ts) |
| Storage layer | Guest Mode `localStorage` keys and quota-aware JSON read/write | [storage.ts](file://src/lib/storage.ts) |
| Cloud sync layer | Pagination-safe Supabase read/write with Row Level Security scoping | [cloudSync.ts](file://src/lib/cloudSync.ts), [supabase.ts](file://src/lib/supabase.ts) |
| Translation and dictionary engine | Cache → Edge Function → Gemini BYOK → gzip catalog dictionary → offline builtin fallback | [dictionary.ts](file://src/lib/dictionary.ts), [ai.ts](file://src/lib/ai.ts) |
| Cross-platform TTS | Android TextToSpeech plugin versus browser speech synthesis | [tts.ts](file://src/lib/tts.ts), [platform.ts](file://src/lib/platform.ts) |

Guest Mode persists learning progress, custom books, saved words, review logs, word states, cached translations, and settings under predictable `LINGUAFLOW.*.v1`-style keys. Cloud Sync Mode activates when Supabase URL and anon key are present, using RLS policies so each authenticated user can only access their own rows.

**Section sources**
- [docs/architecture.md:1-60](file://docs/architecture.md#L1-L60)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)
- [dictionary.ts:1-100](file://src/lib/dictionary.ts#L1-L100)
- [ai.ts:1-80](file://src/lib/ai.ts#L1-L80)

## Architecture Overview
LinguaFlow implements a single-codebase Web-first application with a native bridge:

- Build step: Vite compiles React, TypeScript, Tailwind, and shared libraries into an optimized `dist/`.
- Deployment step: GitHub Actions builds the project and pushes `dist/` to a `gh-pages` branch configured for GitHub Pages.
- Native step: Capacitor consumes `dist/` and renders it inside `android/app/src/main/assets/public`; native plugins extend Android capabilities.
- Data layer: Local JSON-backed guest storage combines with a PostgreSQL-backed Supabase profile after login.
- AI layer: Supabase-hosted Edge Functions call Gemini behind server-side secrets, or clients fall back to BYOK Gemini, then to offline assets.

```mermaid
graph TB
  subgraph "Client Layer"
    Dev["Developer Console<br/>npm run dev"]
    Build["Vite Build<br/>package.json scripts"]
    Dist["dist/ Static Bundle"]
    Web["Web Runtime<br/>Browser"]
    Apk["Android APK<br/>Capacitor WebView"]
  end

  subgraph "Content Layer"
    Catalog["public/catalog/appewa/<br/>gzip index, books, dictionary"]
    OfflineDict["src/data/builtinDictionary.ts"]
  end

  subgraph "Cloud Layer"
    Edge["Supabase Edge Functions"]
    DB["PostgreSQL + RLS"]
    Quota["ai_usage + consume_ai_quota"]
    Gemini["Gemini API via Server Secrets"]
  end

  Dev --> Build
  Build --> Dist
  Dist --> Web
  Dist --> Apk
  Catalog --> Web
  Catalog --> Apk
  Web --> Catalog
  Apk --> Catalog
  Web --> Edge
  Apk --> Edge
  Edge --> DB
  Edge --> Quota
  Edge --> Gemini
  Web --> OfflineDict
  Apk --> OfflineDict
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [src/lib/catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [src/lib/ai.ts:1-80](file://src/lib/ai.ts#L1-L80)
- [supabase/functions/translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [supabase/migrations/202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)

## Detailed Component Analysis

### Single Codebase Build and Deploy Pipeline
Vite reads `package.json` to obtain the application version and injects it into the bundle via `define`. The production build separates large dependency graphs into distinct chunks, including React, Supabase client, icon sets, training features, and reader modules. Tailwind CSS is applied through the Vite plugin, and the worker format is set to ESM because `fsrs-browser` relies on WebAssembly module workers.

Deployment uses a GitHub Actions workflow that installs dependencies, runs linting, type checking, unit tests, public catalog verification, builds the production bundle with environment values, and publishes `dist/` to a `gh-pages` branch rather than relying on artifact-based Pages publishing.

```mermaid
sequenceDiagram
  participant CI as "GitHub Actions"
  participant NPM as "npm / Vite"
  participant GIT as "Git Branches"
  participant PAGES as "GitHub Pages"

  CI->>NPM: Install and test
  NPM-->>CI: Pass or fail
  CI->>NPM: Run build with VITE_* env
  NPM-->>CI: Emit dist/
  CI->>GIT: Push dist/ to gh-pages
  PAGES->>PAGES: Serve static website
```

**Diagram sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [package.json:1-58](file://package.json#L1-L58)

**Section sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

### Hybrid Two-Mode Storage Architecture
Guest Mode treats `localStorage` as the single source of truth until Supabase credentials are configured and a session exists. Storage keys follow the pattern used in the storage module, grouping settings, learning progress, saved words, SRS review logs, mined vocabulary, chat history, course state, shop inventory, favorites, mistakes, onboarding state, placement assessment result, rating, and reminder configuration.

When writing exceeds browser limits, storage attempts to reclaim evictable cache space such as chapter translations, sentence explanations, or recent word lookups before retrying. If successful, writes continue without losing primary learning data; if not, a timestamp event allows the UI to warn the user.

Cloud Sync Mode reads and writes through Supabase with pagination helpers for large word lists and mapping functions that normalize rows into application types. Rows include identifiers, normalized lemmas, translation fields, part-of-speech metadata, book scope, and optional FSRS card state plus update timestamps. Progress rows are normalized by book and capped to a bounded percentage range.

```mermaid
flowchart TD
  Start["Client Action"] --> AuthCheck{"Supabase configured and logged in?"}
  AuthCheck -->|No| LocalWrite["Write localStorage under linguaflow.*.v1 keys"]
  AuthCheck -->|Yes| RemoteOp["Call Supabase with RLS-scoped user_id"]
  RemoteOp --> ReadRemote{"Read succeeds?"}
  ReadRemote -->|Yes| Merge["Merge local and cloud records"]
  ReadRemote -->|No| FallBack["Fall back to local-only or empty cloud view"]
  LocalWrite --> SaveLocal{"Save succeeded?"}
  SaveLocal -->|Quota exceeded| Reclaim["Evict nonessential cache"]
  Reclaim --> Retry{"Retry write succeeds?"}
  Retry -->|Yes| Done["Complete"]
  Retry -->|No| Warn["Notify UI storage limit"]
  Done --> End(["Idle"])
  Merge --> End
  FallBack --> End
  Warn --> End
```

**Diagram sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)

**Section sources**
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)

### Tap-to-Translate Lookup Ordering Chain
Word lookup applies deterministic preference ordering:

1. Normalize and cache a request in `linguaflow.word_cache.v1`.
2. Return a stored result if present.
3. Call Supabase Edge Function when authenticated, allowing server-side caching and Gemini invocation.
4. Call Gemini directly if the user supplied a BYOK API key in app settings.
5. Load the letter-scoped gzipped dictionary from `catalog/appewa/dictionary`.
6. Fall back to the offline builtin dictionary when no network or API response is usable.

Edge Function input validation caps word and context length, sanitizes language codes and prompt labels, hashes context sentences, consults `word_cache`, enforces daily quota, then calls Gemini with a constrained schema and returns structured metadata. When service credentials are missing, the function returns a distinguishable error instead of throwing internally. Client-side AI wrappers translate HTTP status codes and quota errors into readable prompts, retry once after a short delay, and downgrade to cached results or the offline dictionary.

```mermaid
flowchart TD
  Tap["User taps a word in Reader"] --> Normalize["Normalize lemma form"]
  Normalize --> LocalCache{"Match in linguaflow.word_cache.v1?"}
  LocalCache -->|Yes| Show["Show cached definition"]
  LocalCache -->|No| Edge{"Supabase configured and session active?"}
  Edge -->|Yes| CallEdge["Edge Function translate-word"]
  CallEdge --> EdgeResult{"Response received?"}
  EdgeResult -->|Hit| Use["Use cached meaning"]
  EdgeResult -->|AI result| Store["Store in local cache and UI"]
  EdgeResult -->|Error| BYOK{"Client BYOK Gemini key present?"}
  BYOK -->|Yes| DirectGemini["Call Gemini directly"]
  BYOK -->|No| OnlineDict{"Online dictionary reachable?"}
  DirectGemini --> BYOKResult{"Valid answer?"}
  BYOKResult -->|Yes| Use
  BYOKResult -->|No| OfflineDict{"Builtin dictionary available?"}
  OnlineDict -->|Yes| DictionaryEntry["Load letter-scoped .json.gz"]
  OnlineDict -->|No| OfflineDict
  DictionaryEntry --> Found{"Exact or lemmatized match?"}
  Found -->|Yes| Use
  Found -->|No| Fallback["Show offline fallback or retry later"]
  OfflineDict --> Found2{"Offline match?"}
  Found2 -->|Yes| Use
  Found2 -->|No| Fallback
```

**Diagram sources**
- [ai.ts:1-100](file://src/lib/ai.ts#L1-L100)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [supabase/functions/translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [http.ts:1-47](file://src/lib/http.ts#L1-L47)

**Section sources**
- [ai.ts:1-100](file://src/lib/ai.ts#L1-L100)
- [dictionary.ts:1-200](file://src/lib/dictionary.ts#L1-L200)
- [supabase/functions/translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)

### Cross-Platform Text-to-Speech Layer
TTS selects its implementation at runtime using `Capacitor.isNativePlatform()` exposed through the platform wrapper:

- On Android, it stops any active TTS session, waits for sequence safety, and delegates to `@capacitor-community/text-to-speech`.
- On the browser, it obtains `speechSynthesis`, resolves voices asynchronously, prefers neural or enhanced voices, matches language tags, cancels previous utterances safely, and applies duration-based timeouts to prevent hanging playback.

The native path avoids reliance on unstable browser voice availability; the browser path compensates for asynchronous voice loading and engine quirks common in Chromium-based WebViews.

```mermaid
classDiagram
  class Platform {
    +isNativePlatform() boolean
  }

  class TTS {
    +listVoices(timeoutMs) VoiceOption[]
    +stopSpeaking() void
    +speakText(options) Promise
  }

  class AndroidTTS {
    +stop() Promise
    +speak(payload) Promise
  }

  class BrowserTTS {
    +cancel() void
    +getVoices() SpeechSynthesisVoice[]
    +enqueueSpeak(utterance) void
  }

  Platform --> TTS : "runtime detection"
  TTS --> AndroidTTS : "when native"
  TTS --> BrowserTTS : "when web"
```

**Diagram sources**
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

**Section sources**
- [tts.ts:1-200](file://src/lib/tts.ts#L1-L200)
- [platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

### Security Model
Security follows zero-trust-by-default assumptions:

- No hardcoded API keys exist in committed frontend code. Supabase connection information is consumed from injected Vite environment variables and considered unconfigured unless both URL and anon key are non-placeholder values.
- Supabase Edge Functions enforce JWT authentication and use a database policy restricted to `auth.uid()` for row visibility. Insert/update on sensitive quota tables is deliberately disallowed, forcing all quota operations through `consume_ai_quota`.
- Daily AI call quotas are tracked per day per authenticated user, and the PL/pgSQL function increments the counter atomically, raises an exception when the limit is reached, and returns remaining allowance.
- Edge Functions perform input validation, context hashing, service-client caching where appropriate, sanitized prompt label handling, explicit Gemini secret consumption, and structured JSON schema enforcement.
- Client-side AI wrappers convert 401/403/400/429/5xx status responses into actionable Vietnamese messages and provide retry or fallback behavior.
- Backup export strips sensitive settings and rejects imports containing hidden keys, preventing accidental credential leakage across exported snapshots.
- The APK updater restricts URLs to HTTPS hosts within the allowed repository path, verifies package name, rejects downgrades, and validates cryptographic signature equality with the installed application.

```mermaid
flowchart TD
  ClientRequest["Authenticated HTTP Request"] --> EdgeAuth["JWT Authentication"]
  EdgeAuth --> Valid{"Valid Session?"}
  Valid -->|No| Deny["Return Unauthorized"]
  Valid -->|Yes| Validate["Validate inputs and sanitize labels"]
  Validate --> Quota["consume_ai_quota(limit, feature)"]
  Quota --> Allowed{"Under daily limit?"}
  Allowed -->|No| RateLimit["Reject with quota message"]
  Allowed -->|Yes| ServiceCall["Call Gemini via server secret"]
  ServiceCall --> Response["Return JSON or structured error"]
```

**Diagram sources**
- [supabase/migrations/202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)
- [supabase/functions/translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [ai.ts:1-120](file://src/lib/ai.ts#L1-L120)
- [backup.ts:1-100](file://src/lib/backup.ts#L1-L100)
- [android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java:1-200](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L1-L200)

**Section sources**
- [supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)
- [ai.ts:1-120](file://src/lib/ai.ts#L1-L120)
- [supabase/migrations/202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)
- [supabase/functions/translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [backup.ts:1-100](file://src/lib/backup.ts#L1-L100)
- [apkUpdater.ts:1-67](file://src/lib/apkUpdater.ts#L1-L67)
- [android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java:1-200](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L1-L200)

### Data Synchronization Rules
Synchronization distinguishes guest-originated UUID-less records from cloud-owned records with Supabase UUID identifiers. Word mappings and progress normalization are performed during fetch and upsert paths. Saved-word pagination loads at most 1,000 rows per page, whereas bulk upsert batches at 50 rows to avoid excessive parallel requests. Progress records are keyed by book identifier and clamped to valid index and percentage bounds.

The intended conflict semantics follow last-write-wins using updated-at or SRS update timestamps, meaning newer local or cloud records overwrite older ones in merged views. Logout clears local state, ensuring no stale Guest data remains tied to the next user. Books scoped by `user_id` are loaded exclusively for the current session, while sample content without a specific owner is readable in library listings.

```mermaid
flowchart LR
  Login["Login with Supabase"] --> FetchWords["Paginate saved_words by auth.uid()"]
  FetchWords --> FetchBooks["Fetch books and nested chapters by auth.uid()"]
  FetchBooks --> FetchProgress["Fetch reading_progress by auth.uid()"]
  FetchProgress --> MergeLocal["Merge local guest progress and saved words"]
  MergeLocal --> UpsertMissing["Upsert guest-only books and words"]
  UpsertMissing --> ActiveSession["Active synchronized session"]
  ActiveSession --> Logout["Logout"]
  Logout --> ClearLocal["Clear local guest-only data"]
```

**Diagram sources**
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)

**Section sources**
- [cloudSync.ts:1-200](file://src/lib/cloudSync.ts#L1-L200)

### Catalog Source Strategy and Auto-Update Pipeline
The remote catalog base points to GitHub Pages under `catalog/appewa/`. For native applications, the catalog resolution order is remote-first when online, falling back to packaged assets inside the APK when offline or when the remote file is unavailable. Network failure marks subsequent requests locally prefer offline candidates until the `online` event flips preference back to remote. Individual dictionary and book files use a per-source timeout to prevent a hanging remote fetch from canceling offline asset retrieval. Gzip support handles raw compressed payloads in WebViews where gzip headers may be preserved differently.

```mermaid
flowchart TD
  AppStart["Application startup"] --> DecidePlatform{"Capacitor native platform?"}
  DecidePlatform -->|No| WebOnly["Resolve same-origin catalog URL"]
  DecidePlatform -->|Yes| Candidate["Remote GitHub Pages URL, then packaged URL"]
  Candidate --> TryRemote{"Remote responds OK within timeout?"}
  TryRemote -->|Yes| UseRemote["Set preferRemote=true and load file"]
  TryRemote -->|No| TryLocal{"Packaged file exists?"}
  TryLocal -->|Yes| UseLocal["Load from APK assets"]
  TryLocal -->|No| Fail["Return null for caller to fallback"]
  WebOnly --> LoadFile["Load catalog file"]
  UseRemote --> LoadFile
  UseLocal --> LoadFile
  networkUp["System goes online"] --> PreferReset["preferRemote becomes true"]
```

**Diagram sources**
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [http.ts:1-47](file://src/lib/http.ts#L1-L47)

The incremental sync script acquires a process lock, validates the EWA token with an HTTP probe, crawls only newly added books or words, exports compressed catalog artifacts, verifies public integrity, downloads additional media into gitignored data directories, reports word count and media counts, and optionally commits and pushes changes so GitHub Actions rebuilds Pages. It disables interactive Git prompting for background automation and retains recent sync reports and logs.

**Section sources**
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [http.ts:1-47](file://src/lib/http.ts#L1-L47)
- [scripts/appewa-sync.mjs:1-200](file://scripts/appewa-sync.mjs#L1-L200)

### Application Update Mechanism
Version detection differs by platform. Native releases resolve the running version through Capacitor's App plugin; browsers receive the build-time `__APP_VERSION__`. Release metadata is fetched from GitHub Releases with HTTP status and timeout handling, cached for approximately one hour, and compared numerically with pre-release tagging rules. Dismissal is persisted in local storage per version. In native environments, the UI can open the system browser for download, while the Java plugin downloads an APK strictly bound to allowed repository paths, cleans old temporary files, checks signing identity, prevents downgrade installation, and streams periodic progress events through Capacitor.

**Section sources**
- [appUpdate.ts:1-181](file://src/lib/appUpdate.ts#L1-L181)
- [apkUpdater.ts:1-67](file://src/lib/apkUpdater.ts#L1-L67)
- [android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java:1-200](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L1-L200)

## Dependency Analysis
The technology stack is intentionally minimal and modern:

| Layer | Dependencies | Role |
|---|---|---|
| Frontend framework | React, React DOM, TypeScript | Component tree and type-safe business logic |
| Build tooling | Vite, Tailwind CSS v4, @tailwindcss/vite | Development server, static optimization, CSS processing |
| State and persistence | Supabase JS client | Authenticated database query and RLS usage |
| Android bridge | Capacitor Core, @capacitor/android, text-to-speech community plugin | WebView hosting and native feature exposure |
| Spaced repetition | `ts-fsrs`, `fsrs-browser` | Local scheduling and WASM optimizer |
| Spelling and grammar | `harper.js` | Optional offline mechanical check with lazy WASM loading |
| Compression | `fflate` and browser `DecompressionStream` | Gzip handling for catalog content |
| Icons | `lucide-react` | Lightweight SVG icons bundled as a separate manual chunk |

```mermaid
graph LR
  React["React + TypeScript"] --> Vite["Vite + Tailwind CSS"]
  Vite --> Dist["dist/ Static Site"]
  Dist --> WebView["Capacitor WebView"]
  WebView --> NativePlugins["TTS, Reminder, Recognition, Update Plugins"]
  WebView --> Supabase["@supabase/supabase-js"]
  Supabase --> Database["PostgreSQL + RLS"]
  Supabase --> EdgeFunctions["Edge Functions"]
  EdgeFunctions --> Gemini["Gemini API (server secret)"]
  WebView --> Catalog["Gzipped Catalog"]
  WebView --> BuiltinDict["Builtin Dictionary"]
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [catalogSource.ts:1-103](file://src/lib/catalogSource.ts#L1-L103)
- [supabase.ts:1-15](file://src/lib/supabase.ts#L1-L15)

Major direct runtime dependencies are React 19, Supabase JS client, Capacitor components, tokenizer and spaced-repetition packages, and compression utilities. Development dependencies cover Biome linting/formatting, Vitest testing, TypeScript type checks, Vite builder, and Tailwind v4 integration.

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)

## Performance Considerations
Large catalogs impose three primary constraints: network latency, memory growth from in-memory chunks, and expensive JSON serialization under limited browser storage.

Key mitigations include:

- Manual Rollup chunking isolates React, Supabase client, icons, reader, and training features so rarely used routes do not block initial page weight.
- Catalog fetching supports per-source timeout and gzip decompression, avoiding global cancellation of local assets when the remote host is slow.
- Dictionary chunks are bounded by `MAX_CACHED_CHUNKS`, keeping memory use predictable even after hundreds of word lookups.
- Pending dictionary promises coalesce concurrent requests for the same letter.
- Saved-word fetch pages at 1,000 rows and batch writes at 50 rows to balance throughput and SQLite/PostgreSQL pressure.
- Reading progress maps are computed incrementally and clamped.
- Storage quota handling proactively evicts explain caches, translation chapter caches, and recent word lookup caches before persisting important learning data.
- TTS cancellation preserves sequence numbers, cancels active browser speech, and uses adaptive timeouts based on text length and speech rate.
- Asset delivery uses GitHub Pages for static content and stream MP3 audio directly from external EWA CDNs rather than embedding every binary in the APK.

Optimization opportunities remain in limiting concurrent Gemini retries, adding a circuit breaker around failed remote catalog endpoints beyond simple preference flipping, paginating dictionary chunks on demand, and profiling renderer-heavy textbook trees before virtualizing long readers.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Likely Cause | Recommended Check |
|---|---|---|
| Word lookup shows network error but offline definitions are expected | Remote dictionary or Edge Function timed out | Inspect timeout parameters and confirm packaged `.json.gz` files exist under `catalog/appewa/dictionary` |
| Translation always fails with invalid key message | Missing or expired Gemini BYOK or server secret | Verify client settings key for BYOK or deploy-time Edge Function secret |
| Quota errors appear immediately | Daily `ai_usage` table limit already reached | Review `consume_ai_quota` limit value and existing usage records |
| Storage warnings appear even without visible large datasets | Long-running cached explanations or translations | Trust built-in `reclaimStorageSpace` eviction or trigger backup/export |
| TTS does not start on Android | Plugin method not bound, or WebView denies speech permissions | Confirm `@capacitor-community/text-to-speech` registration and system voice availability |
| APK update banner appears repeatedly | Release comparison ignores dismissed versions incorrectly | Check dismiss key and version parsing, including pre-release suffix handling |
| Background sync never completes | Stale process lock or invalid EWA token | Examine `sync-report.json`, logs, lock file PID, and token refresh instructions |
| GitHub Pages shows 404 after push | Deploy step did not publish `dist/` to the correct branch | Review workflow permissions and `gh-pages` branch publishing command |

**Section sources**
- [ai.ts:1-120](file://src/lib/ai.ts#L1-L120)
- [storage.ts:1-200](file://src/lib/storage.ts#L1-L200)
- [appUpdate.ts:1-181](file://src/lib/appUpdate.ts#L1-L181)
- [scripts/appewa-sync.mjs:1-200](file://scripts/appewa-sync.mjs#L1-L200)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

## Conclusion
LinguaFlow’s architecture is a compact example of hybrid modern development: one React and TypeScript codebase producing both a static website and a native-capable APK, backed by optional cloud synchronization with strict per-user row isolation. Guest Mode guarantees immediate usability without infrastructure, while Supabase adds scalable persistence, authenticated Edge Functions, and controlled Gemini access with quota accounting. Tap-to-translate degrades predictably across four tiers, from fast client cache to server-backed AI and finally to offline dictionaries. TTS abstracts away platform differences with safe cancellation and adaptive timeout handling, and the catalog pipeline decouples content updates from application releases. With backup and restore guarded by allowlists, careful version comparisons, automated Pages deployment, and native update validation, the system balances rapid feature delivery with strong operational safeguards.

[No sources needed since this section summarizes without analyzing specific files]