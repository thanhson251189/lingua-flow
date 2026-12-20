# Technology Stack & Dependencies

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [vite.config.ts](file://vite.config.ts)
- [tsconfig.json](file://tsconfig.json)
- [biome.json](file://biome.json)
- [capacitor.config.ts](file://capacitor.config.ts)
- [.github/workflows/deploy-pages.yml](file://.github/workflows/deploy-pages.yml)
- [README.md](file://README.md)
- [src/lib/fsrs.ts](file://src/lib/fsrs.ts)
- [src/lib/ai.ts](file://src/lib/ai.ts)
- [src/lib/stt.ts](file://src/lib/stt.ts)
- [src/lib/platform.ts](file://src/lib/platform.ts)
- [android/app/capacitor.build.gradle](file://android/app/capacitor.build.gradle)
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
10. Appendices

## Introduction
LinguaFlow is a web-first language-learning application built for both browser and Android. It uses React, Vite, and TypeScript to share one codebase across platforms through Capacitor. The app supports spaced repetition with FSRS, offline dictionary lookup, Harper-based grammar checking, Supabase sync, Gemini-powered AI, native text-to-speech, speech recognition, and manual chunked bundle optimization. This reference focuses only on the technology stack, runtime dependencies, native wrappers, build toolchain, configuration files, deployment workflow, version compatibility, deprecated or transitional items, and migration guidance.

[No sources needed since this section provides a project overview rather than analyzing specific files]

## Project Structure
The repository separates front-end source code under `src`, shared scripts under `scripts`, generated Android assets under `android`, database schema and Edge Functions under `supabase`, and platform configuration at the repository root:

- Build and bundling: `vite.config.ts` configures Vite 7, React plugin, Tailwind CSS v4 via `@tailwindcss/vite`, version injection, worker format, GitHub Pages base path, Windows file watcher exclusions, and Rollup `manualChunks`.
- Type checks: `tsconfig.json` enables strict mode, ESNext module resolution tuned for a bundler, JSX transform, and includes `src`, `vite.config.ts`, and `capacitor.config.ts`.
- Lint/format: `biome.json` defines git-aware file includes, tab indentation, double quotes, Tailwind directive parsing, and the recommended rule preset.
- App identity: `capacitor.config.ts` sets `appId`, `appName`, `webDir`, and Android security settings.
- Deployment: `.github/workflows/deploy-pages.yml` builds under GitHub Actions and publishes `dist` to the `gh-pages` branch.

```mermaid
flowchart TD
  Dev["Developer"] --> Scripts["npm scripts<br/>in package.json"]
  Scripts --> Vite["Vite 7 + React<br/>+ Tailwind v4"]
  Vite --> Ts["TypeScript 5 strict check"]
  Ts --> Biome["Biome lint/format"]
  Vite --> Dist["public dist bundle"]
  Dist --> GithubPages["GitHub Pages gh-pages"]
  Dist --> Cap["Capacitor CLI"]
  Cap --> Android["Android APK"]
  Dist --> Web["Browser Runtime"]
```

**Diagram sources**
- [package.json:5-28](file://package.json#L5-L28)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [biome.json:1-39](file://biome.json#L1-L39)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [biome.json:1-39](file://biome.json#L1-L39)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

## Core Components
This section summarizes each primary dependency and its concrete role in LinguaFlow.

### Frontend runtime dependencies
- **react and react-dom**: Provide the component model, state, rendering pipeline, and DOM bridge for both browser and WebView.
- **@supabase/supabase-js**: Client used by feature modules for optional auth, database sync, storage fallbacks, and real-time features defined in the Supabase project.
- **fsrs-browser and ts-fsrs**: Implement spaced-repetition scheduling. `ts-fsrs` supplies card creation, rating mapping, and type contracts, while `fsrs-browser` performs optimized WASM scheduling.
- **harper.js**: Provides local grammar and spelling checks. Grammar data can be downloaded lazily and cached; checks run without calling a network AI when requested as a quick machine-level correction.
- **fflate**: Performs gzip decompression for compressed catalog assets such as book, dictionary, learning-course, and frequency assets.
- **lucide-react**: Supplies lightweight SVG icons used throughout navigation, training sessions, settings panels, and reader controls.

Spaced repetition relies on `ts-fsrs` types and state mappings, legacy SM-2 migration, retention goals, stability thresholds, and review logging. The scheduler accepts explicit weights for personalization and guards invalid input before rebuilding the internal instance.

Offline dictionary, reading metadata, and lesson catalogs are loaded through library functions that may read local assets or stream compressed content. Decompression happens at load time for large JSON datasets.

AI helpers wrap Gemini requests with timeout handling, model availability checks, model retry ordering, loose JSON extraction, and descriptive error messages. Edge Functions act as backend proxies for translation, story generation, and word translation when authentication or environment configuration is present.

Speech recognition uses a unified interface that tries Capacitor SpeechRecognizer first and falls back to Web Speech API when available. It stops ongoing TTS output before starting microphone capture to avoid recording speaker audio.

Platform detection delegates to Capacitor to distinguish native runtime from browser runtime.

**Section sources**
- [package.json:30-47](file://package.json#L30-L47)
- [src/lib/fsrs.ts:1-60](file://src/lib/fsrs.ts#L1-L60)
- [src/lib/fsrs.ts:60-200](file://src/lib/fsrs.ts#L60-L200)
- [src/lib/ai.ts:1-200](file://src/lib/ai.ts#L1-L200)
- [src/lib/stt.ts:1-110](file://src/lib/stt.ts#L1-L110)
- [src/lib/platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

### Native wrappers and Android integration
- **@capacitor/core**: Provides `isNativePlatform`, plugin registration, and cross-platform detection.
- **@capacitor/android**: Brings Android-specific tooling into the development and build workflow alongside `@capacitor/cli`.
- **@capacitor-community/text-to-speech**: Enables Android native text-to-speech usage where the browser lacks adequate voice APIs.
- **@capacitor/app**: Allows application-level capabilities such as back-navigation behavior or update-check triggers.
- **@capacitor/browser**: Opens external links safely inside a system or in-app browser controlled by the native shell.

The Android Gradle wrapper compiles Java targets with Java 21 source and target compatibility. This configuration is regenerated by Capacitor whenever `capacitor update` runs. Custom native plugins are added by updating the application manifest and Gradle include blocks.

**Section sources**
- [package.json:30-38](file://package.json#L30-L38)
- [package.json:49-58](file://package.json#L49-L58)
- [src/lib/platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [src/lib/stt.ts:1-20](file://src/lib/stt.ts#L1-L20)
- [android/app/capacitor.build.gradle:1-21](file://android/app/capacitor.build.gradle#L1-L21)

### Build and developer toolchain
| Tool | Version Scope | Role |
|---|---:|---|
| Vite | 7.1.x | Development server, incremental builds, ESM worker output, GitHub Pages base path, rollup chunking, environment loading, version replacement |
| @vitejs/plugin-react | 5.0.x | JSX and React Fast Refresh support |
| TypeScript | 5.9.x | Strict compilation, no emit, module detection, JS X transform, unused-variable and index-access checks |
| Tailwind CSS v4 | 4.1.x | Styling engine loaded through `@tailwindcss/vite` |
| Biome | 2.2.x | Linting and formatting using the recommended preset and tailwind directive parsing |
| Vitest | 3.2.x | Unit test runner executed through `npm test` and `npm run test:watch` |
| Capacitor CLI | 7.4.x | `cap sync`, Android project generation, and `cap open android` |
| @capacitor/android | 7.4.x | Android build integration and Gradle plugin wiring during development |

Scripts enforce type checks before building, run Biome checks and formatter commands, invoke Vitest, and coordinate catalog crawling, exporting, and verification tasks. Android release builds require JDK 21 because the generated Gradle block uses Java 21 source and target compatibility, and the existing Android lint cannot currently run on JDK 25.

**Section sources**
- [package.json:5-48](file://package.json#L5-L48)
- [package.json:49-58](file://package.json#L49-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [biome.json:1-39](file://biome.json#L1-L39)
- [README.md:60-95](file://README.md#L60-L95)

### Capacitor application configuration
`capacitor.config.ts` defines:
- Application identifier `com.linguaflow.app`
- Display name `LinguaFlow`
- Web directory `dist`
- Android setting `allowMixedContent: false`

The `webDir` value matches Vite’s production output folder. Mixed-content restriction prevents loading insecure HTTP resources from the WebView and aligns with modern security expectations.

```mermaid
flowchart LR
  AppId["App ID com.linguaflow.app"] --> Config["capacitor.config.ts"]
  Name["Display Name LinguaFlow"] --> Config
  WebDir["Web Directory dist"] --> Config
  Security["Android allowMixedContent false"] --> Config
  Config --> Sync["capacitor sync / update"]
  Sync --> Generated["Generated Android assets"]
```

**Diagram sources**
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)

**Section sources**
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)

### GitHub Pages deployment action
The GitHub Actions workflow triggers on push to `main` or manual dispatch. It:
1. Checks out code
2. Installs Node.js 22
3. Runs `npm ci`
4. Executes Biome lint, TypeScript checks, Vitest tests, and public-catalog verification
5. Builds production bundles with `VITE_BASE_PATH` set to `/repository-name/` and forwards Supabase URLs and keys through repository variables
6. Pushes the generated `dist` directory to the `gh-pages` branch so GitHub Pages can serve it reliably

The action comment explains that direct GitHub Pages artifact deployment was historically unreliable, so publishing `dist` directly to the `gh-pages` branch produces more predictable results.

**Section sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [vite.config.ts:10-16](file://vite.config.ts#L10-L16)
- [README.md:70-77](file://README.md#L70-L77)

## Architecture Overview
The runtime architecture divides naturally into front-end UI logic, platform abstraction, spaced-repetition scheduling, compression handling, local AI features, and optional cloud services.

```mermaid
graph TB
  subgraph BrowserRuntime["Browser Runtime"]
    React["React 19 + ReactDOM"]
    TS["TypeScript 5"]
    Tailwind["Tailwind CSS v4"]
    BiomeStage["Biome (dev lint/format)"]
    VitestStage["Vitest (tests)"]
    Routes["Feature Views<br/>Reader, Training, Dictionary, Profile"]
  end

  subgraph BundleLayer["Build Layer"]
    Vite["Vite 7 + React Plugin"]
    TailwindPlugin["@tailwindcss/vite"]
    Rollup["Rollup manualChunks"]
    Compressor["fflate decompress"]
    Worker["ESM worker for fsrs-browser"]
  end

  subgraph PlatformLayer["Platform Layer"]
    CapacitorCore["@capacitor/core"]
    TextToSpeech["@capacitor-community/text-to-speech"]
    BrowserWrapper["@capacitor/browser"]
    AppWrapper["@capacitor/app"]
    SttFallback["Web Speech API"]
  end

  subgraph FeatureLayer["Feature Layer"]
    FSRS["fsrs-browser + ts-fsrs"]
    Harper["harper.js"]
    SupabaseClient["@supabase/supabase-js"]
    Gemini["Gemini HTTP Helpers"]
  end

  React --> Routes
  Routes --> FSRS
  Routes --> Harper
  Routes --> SupabaseClient
  Routes --> Gemini
  Routes --> CapacitorCore
  CapacitorCore --> TextToSpeech
  CapacitorCore --> SttFallback
  CapacitorCore --> BrowserWrapper
  CapacitorCore --> AppWrapper
  FSRS --> Worker
  Compressor --> Routes
  Vite --> TailwindPlugin
  Vite --> Rollup
  Vite --> React
  Vite --> TS
  BiomeStage --> TS
  VitestStage --> Routes
```

**Diagram sources**
- [package.json:30-58](file://package.json#L30-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [src/lib/fsrs.ts:1-60](file://src/lib/fsrs.ts#L1-L60)
- [src/lib/stt.ts:1-20](file://src/lib/stt.ts#L1-L20)
- [src/lib/platform.ts:1-6](file://src/lib/platform.ts#L1-L6)

## Detailed Component Analysis

### Spaced repetition dependency chain
FSRS state flows from persisted storage into normalized objects, then into `ts-fsrs` cards, with legacy SM-2 fields reconstructed for older databases or UI components. Scheduler creation accepts typed weight arrays, validates numeric ranges, and rebuilds the instance only when active weights change. Mastered words use a stability threshold of 21 days consistent with other vocabulary-index tools. Review logs, last review timestamps, and interval calculations are mapped between string dates, ISO strings, and numeric day values.

```mermaid
flowchart TD
  Storage["Persisted SRS Record"] --> Normalize["normalizeSrsCardState"]
  Normalize --> Valid{"Valid state?"}
  Valid -->|No| Drop["Drop or use default scheduler"]
  Valid -->|Yes| ToCard["toFsrsCard"]
  ToCard --> TSFsrs["ts-fsrs Card"]
  TSFsrs --> FsrBrowser["fsrs-browser WASM schedule"]
  FsrBrowser --> FromCard["fromFsrsCard"]
  FromCard --> Persist["Normalized record for UI and sync"]
  Legacy["Legacy SM-2 Word"] --> Migration["srsStateFromLegacyWord"]
  Migration --> ToCard
```

**Diagram sources**
- [src/lib/fsrs.ts:1-60](file://src/lib/fsrs.ts#L1-L60)
- [src/lib/fsrs.ts:60-200](file://src/lib/fsrs.ts#L60-L200)

**Section sources**
- [src/lib/fsrs.ts:1-200](file://src/lib/fsrs.ts#L1-L200)

### Offline and native speech processing
Speech recognition detects whether Capacitor’s native SpeechRecognizer plugin is available. When running on Android with the plugin installed, it subscribes to partial-result events, starts listening, races the native promise against a configurable timeout, and stops listening after completion or cancellation. On browsers without Capacitor, it attempts Web Speech API with interim results, maximum alternatives, and a bounded lifetime. Regardless of path, it stops any active TTS before capturing microphone input to prevent loopback artifacts.

```mermaid
sequenceDiagram
  participant Caller as "Caller"
  participant STT as "startSpeechRecognition"
  participant Native as "Capacitor SpeechRecognizer"
  participant TTS as "stopSpeaking"
  participant Browser as "Web Speech API"

  Caller->>STT: start(options)
  STT->>TTS: stop()
  STT->>STT: detect native availability
  alt Native plugin available
    STT->>Native: startListening(lang)
    Native-->>STT: partialResult or completed text
    STT-->>Caller: Promise<string>
  else Web Speech available
    STT->>Browser: new SpeechRecognition()
    Browser-->>STT: result or error
    STT-->>Caller: Promise<string>
  else Neither supported
    STT-->>Caller: throw unsupported error
  end
```

**Diagram sources**
- [src/lib/stt.ts:1-110](file://src/lib/stt.ts#L1-L110)
- [src/lib/stt.ts:110-200](file://src/lib/stt.ts#L110-L200)

**Section sources**
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

### AI and Supabase integration points
AI helpers validate model availability, apply temperature control only to supported Gemini models, request JSON response MIME type, parse flexible fenced or inline JSON payloads, and convert status-code details into readable Vietnamese feedback. If authenticated through Supabase, Edge Functions provide additional translation and story-generation endpoints. Timeout handling distinguishes network abort scenarios from general connectivity failures.

```mermaid
sequenceDiagram
  participant UI as "Feature UI"
  participant AI as "AI Helper"
  participant Models as "Model List"
  participant Gemini as "generativelanguage.googleapis.com"
  participant Edge as "Supabase Edge Function"
  participant Storage as "Local Cache / Supabase"

  UI->>AI: call with prompt and key
  AI->>Models: orderedModels()
  Models-->>AI: fallback order
  AI->>Gemini: generateContent(request)
  Gemini-->>AI: JSON or error
  AI->>AI: parseJsonObjectLoose()
  AI-->>UI: parsed payload or error
  alt Authenticated and endpoint enabled
    UI->>Edge: translate-word/generate-story
    Edge-->>UI: transformed content
  end
  UI->>Storage: cache sentence explanation or word lookup
```

**Diagram sources**
- [src/lib/ai.ts:1-200](file://src/lib/ai.ts#L1-L200)

**Section sources**
- [src/lib/ai.ts:1-200](file://src/lib/ai.ts#L1-L200)

## Dependency Analysis
The following diagram maps runtime dependencies to their functional purpose and shows how they enter the application through entry modules and build configuration.

```mermaid
graph LR
  Pkg["package.json<br/>runtime + devDependencies"] --> ReactDep["react + react-dom"]
  Pkg --> SupabaseDep["@supabase/supabase-js"]
  Pkg --> FsrsDeps["fsrs-browser + ts-fsrs"]
  Pkg --> HarperDep["harper.js"]
  Pkg --> FflateDep["fflate"]
  Pkg --> IconsDep["lucide-react"]
  Pkg --> CapDeps["@capacitor/*"]

  ReactDep --> Vite["vite.config.ts"]
  SupabaseDep --> AppLogic["lib/modules using Supabase client"]
  FsrsDeps --> FSRSScheduler["FSRS scheduling"]
  FflateDep --> CatalogLoader["Catalog decompression"]
  IconsDep --> ChunkRule["icons chunk"]
  CapDeps --> PlatformCheck["isNativePlatform"]
  AppLogic --> WebOrNative["Web or Capacitor WebView"]
  FSRSScheduler --> WorkerChunk["worker.format es"]
  Vite --> PagesDeploy[".github/workflows/deploy-pages.yml"]
```

**Diagram sources**
- [package.json:30-58](file://package.json#L30-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [src/lib/platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [src/lib/fsrs.ts:1-60](file://src/lib/fsrs.ts#L1-L60)

**Section sources**
- [package.json:30-58](file://package.json#L30-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [src/lib/platform.ts:1-6](file://src/lib/platform.ts#L1-L6)
- [src/lib/fsrs.ts:1-60](file://src/lib/fsrs.ts#L1-L60)

## Performance Considerations
- Use `manualChunks` to isolate React core libraries, Supabase client, icon assets, training screens, and reader screens. This improves repeat-load caching when those groups change independently.
- Keep the worker format as ESM so `fsrs-browser` correctly loads its compiled WebAssembly worker with code splitting.
- Avoid importing large Harp grammar packs eagerly if quick local checks can run before download completes; lazy-loading reduces initial bundle size.
- Compressed catalog assets should continue to be streamed and decompressed per dataset rather than loading entire archives synchronously.
- CI validation of the public catalog ensures large committed assets remain deterministic without relying on local temporary downloads.

[No sources needed since this section provides general guidance tied to already documented configuration and modules]

## Troubleshooting Guide
- **GitHub Pages returns 404 after successful deploy**: Ensure `VITE_BASE_PATH` contains the repository name suffix and that `dist` is pushed to the `gh-pages` branch as the workflow does. Do not rely solely on GitHub Actions Pages artifact upload unless the repository settings are explicitly configured for it.
- **Capacitor web path issues locally**: Development and Capacitor builds resolve base path to `/` when `VITE_BASE_PATH` is absent. Only GitHub Pages requires a non-root base.
- **Android build fails on newer JDK**: Set `JAVA_HOME` to JDK 21 because `capacitor.build.gradle` specifies Java 21 source and target compatibility and current lint configuration does not run successfully on JDK 25.
- **WebView refuses mixed content**: The Capacitor configuration sets `allowMixedContent` to `false`. External resources must use HTTPS.
- **Speech recognition does not start on browser**: Confirm microphone permission, presence of Web Speech API, and absence of an active TTS session. The implementation stops speaking before requesting microphone access.
- **Grammar checker unavailable offline**: Harper grammar data is loaded separately; missing or corrupted data may force fallback to network AI or disable quick local checks. Verify data download and CacheStorage behavior.
- **FSRS state becomes inconsistent after migration**: Input normalization validates due date, integer state bounds, stability, difficulty range, and non-negative counters. Invalid records are rejected rather than silently converted, preventing worse corruption during import.

**Section sources**
- [.github/workflows/deploy-pages.yml:30-58](file://.github/workflows/deploy-pages.yml#L30-L58)
- [vite.config.ts:10-16](file://vite.config.ts#L10-L16)
- [README.md:70-77](file://README.md#L70-L77)
- [android/app/capacitor.build.gradle:1-10](file://android/app/capacitor.build.gradle#L1-L10)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [src/lib/stt.ts:1-200](file://src/lib/stt.ts#L1-L200)
- [src/lib/fsrs.ts:60-140](file://src/lib/fsrs.ts#L60-L140)

## Conclusion
LinguaFlow combines modern React tooling with carefully selected runtime packages to deliver spaced repetition, offline grammar assistance, audio processing, and optional cloud synchronization. Vite 7 provides explicit control over base paths, worker output, and manual chunks. TypeScript strictness, Biome rules, Vitest testing, and Capacizer configuration together keep browser and Android outputs consistent. For long-term maintenance, pin versions when upgrading, verify Android JDK 21 compatibility, ensure `VITE_BASE_PATH` differs between GitHub Pages and native builds, and treat deprecated or transitional packages as candidates for replacement once ecosystem support stabilizes.

[No sources needed since this section summarizes previously analyzed configurations and workflows]

## Appendices

### Manual chunking strategy
| Chunk | Trigger Condition | Purpose |
|---|---|---|
| `react` | Paths under `react`, `react-dom`, or `scheduler` | Share framework core between routes |
| `supabase` | Paths under `@supabase/` | Isolate networking client and protocol helpers |
| `icons` | Paths under `lucide-react` | Separate icon assets for independent caching |
| `training` | Paths under `src/features/training/` | Bundle training games and sessions |
| `reader` | Paths under `src/features/reader/` | Bundle reader, dictation, and listening features |

**Section sources**
- [vite.config.ts:18-63](file://vite.config.ts#L18-L63)

### Dependency matrix summary
| Category | Package | Primary Responsibility |
|---|---|---|
| Framework | `react`, `react-dom` | Component model and rendering |
| Backend client | `@supabase/supabase-js` | Optional auth, sync, storage, real-time client |
| Spaced repetition | `fsrs-browser`, `ts-fsrs` | WASM scheduler and type/model contract |
| Grammar | `harper.js` | Local grammar and spelling helper |
| Compression | `fflate` | Gzip decompression for packaged assets |
| Icons | `lucide-react` | Lightweight vector icons |
| Capacitor runtime | `@capacitor/core` | Native/bundler detection and plugin API |
| Android | `@capacitor/android` | Android integration during build/dev |
| TTS | `@capacitor-community/text-to-speech` | Android native speech synthesis |
| Application | `@capacitor/app` | Application lifecycle capabilities |
| Browser wrapper | `@capacitor/browser` | Controlled external link opening |
| Build | `vite`, `@vitejs/plugin-react` | Bundling and React transformation |
| Styles | `tailwindcss`, `@tailwindcss/vite` | Tailwind CSS v4 setup |
| Types | `typescript` | Strict type checking and module resolution |
| Format/lint | `@biomejs/biome` | Rule enforcement and formatter |
| Tests | `vitest` | Test execution and watch mode |
| CLI | `@capacitor/cli` | Android synchronization and project generation |

**Section sources**
- [package.json:30-58](file://package.json#L30-L58)

### Version compatibility notes
- **JDK**: Use JDK 21 for Android builds because Capacitor-generated Gradle files specify Java 21 source and target compatibility and lint cannot run on JDK 25.
- **Node.js**: CI installs Node.js 22. Developer machines should use a supported LTS aligned with Vite 7 and TypeScript 5 behavior.
- **Base path**: GitHub Pages requires `VITE_BASE_PATH` to match the repository name. Capacitor Android and local development should leave `base` as `/`.
- **Capacitor and Android**: Keep `@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, `@capacitor/app`, `@capacitor/browser`, and `@capacitor-community/text-to-speech` at compatible major versions around Capacitor 7.

**Section sources**
- [vite.config.ts:10-16](file://vite.config.ts#L10-L16)
- [.github/workflows/deploy-pages.yml:19-28](file://.github/workflows/deploy-pages.yml#L19-L28)
- [android/app/capacitor.build.gradle:1-10](file://android/app/capacitor.build.gradle#L1-L10)

### Deprecated and transitional migration guidance
- **Transition from SM-2 to FSRS**: The codebase includes a migration path from legacy mastery, interval, and ease-factor fields into FSRS stability, difficulty, scheduled days, and review logs. Existing database records can be migrated without immediately changing stored values.
- **Gradle regeneration warning**: `android/app/capacitor.build.gradle` is marked as generated by Capacitor. Always synchronize with `capacitor sync` or `capacitor update` instead of editing Gradle blocks manually.
- **Manual chunk list maintenance**: If new large route groups are introduced, add them to `manualChunks` in `vite.config.ts` only after profiling first-screen performance and network waterfall charts.
- **Harper lazy load**: Continue treating grammar packs as downloadable offline assets rather than including them unconditionally in every bundle.
- **Deprecated model names**: AI model selection already retries ordered models and treats 404 or deprecation responses as signals to fall back, but callers should surface user-friendly errors instead of exposing raw status codes.

**Section sources**
- [src/lib/fsrs.ts:140-200](file://src/lib/fsrs.ts#L140-L200)
- [android/app/capacitor.build.gradle:1-3](file://android/app/capacitor.build.gradle#L1-L3)
- [vite.config.ts:18-63](file://vite.config.ts#L18-L63)
- [src/lib/ai.ts:1-200](file://src/lib/ai.ts#L1-L200)