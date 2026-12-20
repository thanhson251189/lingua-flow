# Build, Deploy & Release Process

<cite>
**Referenced Files in This Document**
- [vite.config.ts](file://vite.config.ts)
- [package.json](file://package.json)
- [tsconfig.json](file://tsconfig.json)
- [.github/workflows/deploy-pages.yml](file://.github/workflows/deploy-pages.yml)
- [capacitor.config.ts](file://capacitor.config.ts)
- [android/app/build.gradle](file://android/app/build.gradle)
- [android/build.gradle](file://android/build.gradle)
- [android/settings.gradle](file://android/settings.gradle)
- [android/gradle.properties](file://android/gradle.properties)
- [android/gradlew.bat](file://android/gradlew.bat)
- [android/gradle/wrapper/gradle-wrapper.properties](file://android/gradle/wrapper/gradle-wrapper.properties)
- [scripts/verify-catalog.mjs](file://scripts/verify-catalog.mjs)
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

This document is a complete build, deploy, and release reference for **LinguaFlow**. It explains how the project is compiled into a static web application, published to GitHub Pages, turned into an Android APK through Capacitor, and versioned consistently across both targets.

The release surface is intentionally small: a single `version` field in `package.json` drives every downstream artifact (web bundle, `__APP_VERSION__`, Android `versionName`, Android `versionCode`). The GitHub Actions workflow automates verification and publication, while the Android Gradle script hard-wires the signing requirement so that unsigned release builds fail loudly instead of silently succeeding.

Key concepts you will encounter:
- **Vite build pipeline** — reads `package.json`, defines constants, splits chunks, configures the dev server with Windows-safe file watching.
- **NPM scripts** — a uniform surface (`build`, `preview`, `cap:sync`, `catalog:*`) that wraps TypeScript typechecking, Vite, and Capacitor CLI.
- **GitHub Pages CI** — a workflow that typechecks, lints, runs tests plus catalog verification, builds production, and pushes `dist/` directly to the `gh-pages` branch.
- **Version contract** — `major.minor.patch` where each part is 0–99, consumed by both Vite and Android Gradle.
- **Android release build** — `./gradlew assembleRelease` requiring JDK 21 via `JAVA_HOME` and a keystore stored outside the repository.

## Project Structure

The build-related configuration lives at three distinct layers: the root Node/Vite layer, the GitHub Actions layer, and the Android/Gradle layer. Capacitor bridges the first two with its generated Android project under `android/`.

```mermaid
graph TB
    subgraph "Root Web Layer"
        PKG["package.json<br/>version + scripts"]
        VITE["vite.config.ts<br/>base, define, manualChunks, worker, server"]
        TSC["tsconfig.json<br/>strict typecheck only"]
        CAP["capacitor.config.ts<br/>webDir = dist"]
    end

    subgraph "CI Layer"
        GHYML[".github/workflows/deploy-pages.yml<br/>push main / workflow_dispatch"]
    end

    subgraph "Android Layer"
        APP_GR["android/app/build.gradle<br/>versionName/versionCode from package.json"]
        ROOT_GR["android/build.gradle<br/>AGP 8.7.2, variables.gradle"]
        SETS["android/settings.gradle<br/>modules + capacitor.settings"]
        GRPROPS["android/gradle.properties<br/>org.gradle.jvmargs"]
        WRAP["android/gradle/wrapper/*<br/>Gradle 8.11.1"]
        BAT["android/gradlew.bat<br/>JAVA lookup + wrapper execution"]
    end

    PKG --> VITE
    PKG --> APP_GR
    VITE --> CAP
    GHYML --> PKG
    GHYML --> VITE
    APP_GR --> ROOT_GR
    APP_GR --> CAP
    ROOT_GR --> SETS
    SETS --> GRPROPS
    ROOT_GR --> WRAP
    BAT --> ROOT_GR
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)
- [android/settings.gradle:1-5](file://android/settings.gradle#L1-L5)
- [android/gradle.properties:1-22](file://android/gradle.properties#L1-L22)
- [android/gradlew.bat:1-94](file://android/gradlew.bat#L1-L94)
- [android/gradle/wrapper/gradle-wrapper.properties:1-7](file://android/gradle/wrapper/gradle-wrapper.properties#L1-L7)

### Layers at a Glance

| Layer | Primary File | Responsibility |
|---|---|---|
| Web bundling | `vite.config.ts` | Defines `__APP_VERSION__`, `base`, manual chunks, ESM workers, dev server watch exclusions |
| Script surface | `package.json` | `dev`, `build`, `preview`, `typecheck`, `lint`, `format`, `test`, `cap:sync`, `android:open`, `catalog:*` |
| Type system | `tsconfig.json` | Strict-only TypeScript compile with `noEmit` |
| Container bridge | `capacitor.config.ts` | App ID, name, `webDir: "dist"` |
| CI automation | `.github/workflows/deploy-pages.yml` | Lint → typecheck → test → verify → build → publish `dist/` |
| Android versioning | `android/app/build.gradle` | Parses `package.json` version, enforces format, computes `versionCode` |
| Gradle runtime | `android/build.gradle`, `settings.gradle`, `gradle.properties` | AGP 8.7.2, module setup, JVM args |
| Wrapper | `android/gradle/wrapper/*`, `gradlew.bat` | Downloads Gradle 8.11.1, resolves `JAVA_HOME` |

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)
- [android/settings.gradle:1-5](file://android/settings.gradle#L1-L5)

## Core Components

This section breaks down the four core components that drive the entire build/release pipeline.

### NPM Script Surface (`package.json`)

The script surface is the single entry point for every developer action. Two behaviors are notable:

- **`build`** runs `tsc --noEmit && vite build` — a *failing fast* chain. If TypeScript finds errors, Vite never compiles anything, preventing stale artifacts from reaching distribution.
- **`cap:sync`** runs `npm run build && npx cap sync android` — it rebuilds the web app first, then copies the resulting `dist/` into the Android project as defined by `capacitor.config.ts`.

Other useful scripts include `android:open` (launches Android Studio), `catalog:crawl` / `catalog:export` / `catalog:verify` / `catalog:pipeline` (used both locally and inside CI), and the standard `lint`, `format`, `test`, `typecheck`.

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)

### Vite Build Pipeline (`vite.config.ts`)

Vite is configured as a function that receives `{ mode }`, allowing environment overrides per mode. Key behaviors:

- **Version constant**: `__APP_VERSION__` is injected at build time from the fallback chain `process.env.VITE_APP_VERSION || env.VITE_APP_VERSION || pkg.version`. CI can override it via `VITE_APP_VERSION`; otherwise the value comes straight from `package.json` at build time.
- **Base path**: `base: env.VITE_BASE_PATH || "/"`. Locally this is `/`; on GitHub Pages it becomes `/<repo-name>/` as configured by `VITE_BASE_PATH` inside the workflow.
- **Manual chunks**: Rollup `manualChunks` splits large dependencies into deterministic files named `react`, `supabase`, `icons`, `training`, `reader`. Paths are normalized backslashes to forward slashes so matching works on Windows.
- **Worker format**: `worker: { format: "es" }` is required because the dependency `fsrs-browser` (wasm-bindgen-rayon) produces module workers that need ESM output.
- **Dev server**: port `5173`, host `true` (binds all interfaces). Watch ignores `**/android/**`, `**/.dsh-tmp/**`, and `**/*.tmpdir/**` to avoid `EBUSY` crashes caused by editors creating/removing temp files too quickly on Windows.

**Section sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

### GitHub Pages Workflow (`.github/workflows/deploy-pages.yml`)

The workflow declares triggers `push: branches: ["main"]` and `workflow_dispatch`, plus `contents: write` permission for pushing. A concurrency group named `"pages"` prevents overlapping deployments but does not cancel in-progress ones.

Build job steps:
1. `actions/checkout@v4`
2. `actions/setup-node@v4` with Node 22 and npm cache
3. `npm ci`
4. Lint, typecheck, test, plus `npm run catalog:verify:public`
5. `npm run build` with `VITE_BASE_PATH` derived from `github.event.repository.name`, plus Supabase credentials from GitHub vars
6. Publish step: initializes a bare git repo inside `dist/` on branch `gh-pages`, commits, and force-pushes using the `GITHUB_TOKEN`

Note the inline comment explaining why direct branch publishing was chosen over the Artifact API: GitHub Actions Pages deployment historically reported success while serving 404; publishing `dist/` to a dedicated `gh-pages` branch and configuring Pages to deploy from that branch is more reliable.

**Section sources**
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)

### Android Version Contract (`android/app/build.gradle`)

The Android build script parses `../package.json` using Groovy's `JsonSlurper` and validates the version string against a strict contract:

- Format must be exactly `major.minor.patch`.
- Each part must match `\d{1,2}` (0–99).
- On invalid input, a `GradleException` is thrown with a Vietnamese diagnostic message naming the offending `package.json`.
- `versionName` is set to `major.minor.patch`.
- `versionCode` is computed as `major * 10000 + minor * 100 + patch`.

The signing configuration reads `keystore.properties` if present. A `gradle.taskGraph.whenReady` hook inspects the task graph for any task whose name contains `"release"`; if such tasks exist and no `keystore.properties` is found, a `GradleException` is thrown. This means **only release tasks** are blocked without a keystore — debug builds continue to work.

**Section sources**
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)

## Architecture Overview

The full release flow connects the source tree to two independently distributed artifacts: a web site served from GitHub Pages, and a signed Android APK.

```mermaid
flowchart TD
    Dev["Developer edits src/"] --> Build{"Which target?"}

    Build -->|"Web"| NpmBuild["npm run build"]
    NpmBuild --> TSC["tsc --noEmit"]
    TSC -->|pass| ViteBuild["vite build"]
    TSC -->|fail| Abort["Fail fast - no artifact"]
    ViteBuild --> Dist["dist/"]
    Dist --> Pages["Push dist/ to gh-pages<br/>GH Actions"]
    Pages --> Site["GitHub Pages site"]

    Build -->|"Android"| CapSync["npm run cap:sync"]
    CapSync --> NpmBuild
    NpmBuild --> CapCLI["npx cap sync android"]
    CapCLI --> AndroidProj["android/"]
    AndroidProj --> Asm["cd android && ./gradlew assembleRelease"]
    Asm --> KsCheck{"keystore.properties exists?"}
    KsCheck -->|"No"| KsErr["GradleException: missing keystore"]
    KsCheck -->|"Yes"| Apk["Signed APK"]

    Catalog["npm run catalog:pipeline"] --> Ver["scripts/verify-catalog.mjs"]
    Ver --> Dist
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [.github/workflows/deploy-pages.yml:1-58](file://.github/workflows/deploy-pages.yml#L1-L58)
- [scripts/verify-catalog.mjs:1-265](file://scripts/verify-catalog.mjs#L1-L265)

### Version Propagation Diagram

The following diagram shows how a single version value flows through every consumer.

```mermaid
graph LR
    Pkg["package.json<br/>version field"] --> ViteDef["vite.config.ts<br/>__APP_VERSION__ define"]
    Pkg --> AppGr["android/app/build.gradle<br/>JsonSlurper parse"]
    ViteDef --> Runtime["Bundle __APP_VERSION__"]
    AppGr --> VName["versionName = major.minor.patch"]
    AppGr --> VCode["versionCode = major*10000+minor*100+patch"]
    VName --> Apk["Signed APK"]
    VCode --> Apk
```

**Diagram sources**
- [package.json:1-10](file://package.json#L1-L10)
- [vite.config.ts:9-19](file://vite.config.ts#L9-L19)
- [android/app/build.gradle:9-34](file://android/app/build.gradle#L9-L34)

## Detailed Component Analysis

### Vite Build Pipeline Deep Dive

The `vite.config.ts` is the central piece of the web build. Let us trace the exact order of operations inside `defineConfig`.

```mermaid
sequenceDiagram
    participant Caller as "npm run build"
    participant Vite as "vite.config.ts"
    participant Env as "loadEnv"
    participant Rollup as "rollupOptions.output"
    participant Worker as "worker.format"
    participant Server as "server.watch"

    Caller->>Vite: defineConfig({ mode })
    Vite->>Vite: readFileSync("./package.json")
    Vite->>Env: loadEnv(mode, ".", "VITE_")
    Env-->>Vite: { VITE_BASE_PATH, ... }
    Vite-->>Rollup: base = env.VITE_BASE_PATH || "/"
    Vite-->>Caller: define.__APP_VERSION__ from env chain
    Vite-->>Rollup: manualChunks(id) rules
    Vite-->>Worker: format: "es" for fsrs-browser
    Vite-->>Server: port 5173, host true, ignored paths
```

**Diagram sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

#### Manual Chunks Mapping

| Dependency Path Prefix | Chunk Name | Rationale |
|---|---|---|
| `/node_modules/react/`, `/node_modules/react-dom/`, `/node_modules/scheduler/` | `react` | React library cached across routes |
| `/node_modules/@supabase/` | `supabase` | Auth/sync client kept separate |
| `/node_modules/lucide-react/` | `icons` | Icon sprite bundle |
| `/src/features/training/` | `training` | Large training feature module |
| `/src/features/reader/` | `reader` | Reader UI and logic |
| (default) | `undefined` | Rollup falls back to auto-splitting |

Because `manualChunks` returns `undefined` for unrecognized ids, everything else follows Vite/Rollup default splitting behavior. Note the backslash normalization on line 40 — this is what makes chunking deterministic on Windows drive letters and path separators.

#### Worker Format Requirement

`worker: { format: "es" }` is mandatory. The `fsrs-browser` dependency is compiled via `wasm-bindgen-rayon` and emits a Web Worker using ES module syntax. Without `format: "es"`, the worker fails to import at runtime.

#### Dev Server Watch Exclusions

Three glob patterns are excluded:
- `**/android/**` — the generated native project should never be watched during frontend development.
- `**/.dsh-tmp/**` — Dropbox sync temporary directories.
- `**/*.tmpdir/**` — editor-generated temporary directories.

Each pattern is intended to prevent a specific class of `EBUSY` watcher crash on Windows, where a file handle held by one process cannot be deleted by another while an edit is being saved.

**Section sources**
- [vite.config.ts:1-63](file://vite.config.ts#L1-L63)

### Version Bump Rules

The version contract is enforced in two places. Both consumers require the same shape:

| Rule | Description | Enforced By |
|---|---|---|
| Format | `major.minor.patch` | `android/app/build.gradle` split length check |
| Part range | Each component 0–99 | `android/app/consumers`\d{1,2} regex |
| Web consumer | Injected as `__APP_VERSION__` | `vite.config.ts` define fallback chain |
| Android `versionName` | `major.minor.patch` joined | `android/app/build.gradle` join |
| Android `versionCode` | `major*10000 + minor*100 + patch` | `android/app/build.gradle` math |

**Important constraint**: because `versionCode` is monotonic (each part capped at 99), you cannot reuse an older number. For example, bumping `0.37.0` to `0.38.0` yields `3800` > `3700`, which is valid; but setting `versionCode` manually would break this guarantee.

A malformed version — for instance `"0.37.1.2"` or `"0.37.A"` — produces a `GradleException` with a message identifying the offending `package.json` path and the expected format.

```mermaid
flowchart TD
    Start(["Read ../package.json version"]) --> Parse["Split on '.'"]
    Parse --> Len{"parts.length === 3?"}
    Len -->|"No"| Err1["GradleException: invalid format"]
    Len -->|"Yes"| Digits{"every part matches \\d{1,2}?"}
    Digits -->|"No"| Err2["GradleException: parts must be 0-99"]
    Digits -->|"Yes"| Assign["versionName = join('.')"]
    Assign --> Code["versionCode = m*10000+n*100+p"]
    Code --> Done(["Proceed to android block"])
```

**Diagram sources**
- [android/app/build.gradle:9-34](file://android/app/build.gradle#L9-L34)

**Section sources**
- [android/app/build.gradle:9-34](file://android/app/build.gradle#L9-L34)

### Production Build Command

`npm run build` executes `tsc --noEmit && vite build`. The `&&` operator short-circuits: a non-zero exit from TypeScript aborts the Vite build entirely, so you never get a working-looking build with type errors.

`tsconfig.json` is deliberately strict:
- `noEmit: true` — TypeScript is used purely for verification.
- `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCases在Switch`, `noUncheckedIndexedAccess` — maximum safety.
- `moduleDetection: "force"`, `isolatedModules`, `moduleResolution: "bundler"` — modern bundler-compatible settings.
- Includes `src`, `vite.config.ts`, `capacitor.config.ts`.

**Section sources**
- [package.json:1-20](file://package.json#L1-L20)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)

### Preview Command

`npm run preview` runs `vite preview`, which serves the previously built `dist/` directory over a local HTTP server. This is the recommended way to validate production optimizations (asset hashing, minification, chunk boundaries) before committing or publishing.

**Section sources**
- [package.json:1-20](file://package.json#L1-L20)

### NPM Script Surface Reference

| Script | Command | Purpose |
|---|---|---|
| `dev` | `vite` | Local development server on port 5173 |
| `build` | `tsc --noEmit && vite build` | Typecheck then production build |
| `preview` | `vite preview` | Serve `dist/` locally for verification |
| `typecheck` | `tsc --noEmit` | Standalone TypeScript verification |
| `lint` | `biome check .` | Biome lint pass |
| `format` | `biome format --write .` | Biome automatic formatting |
| `test` | `vitest run` | Run Vitest test suite |
| `test:watch` | `vitest` | Vitest interactive watcher |
| `cap:sync` | `npm run build && npx cap sync android` | Rebuild web + copy into `android/` |
| `android:open` | `npx cap open android` | Open Android Studio |
| `catalog:crawl` | `node scripts/appewa-crawl-full.mjs all` | Crawl full AppEWA catalog |
| `catalog:export` | `node scripts/appewa-export-full.mjs` | Export full catalog |
| `catalog:verify` | `node scripts/verify-catalog.mjs` | Validate export against sources |
| `catalog:verify:public` | `node scripts/verify-public.mjs` | Validate `public/catalog/appewa` assets |
| `catalog:media` | `node scripts/appewa-download-media.mjs all` | Download catalog media |
| `catalog:learning` | crawl learning + export learning | Learning content pipeline |
| `catalog:extras` | crawl extras + export extras | Extras content pipeline |
| `catalog:frequency` | `python scripts/build-word-frequency.py` | Build word frequency data |
| `catalog:stats` | `node scripts/build-book-stats.mjs` | Compute book statistics |
| `catalog:backup-audio` | `node scripts/backup-appewa-audio.mjs` | Backup audio assets |
| `catalog:sync` | `node scripts/appewa-sync.mjs` | Sync catalog to remote |
| `catalog:sync:push` | `node scripts/appewa-sync.mjs --push` | Push synced catalog |
| `catalog:pipeline` | crawl + export + learning + extras + verify | Full catalog pipeline |

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)

### Catalog Verification Internals (`scripts/verify-catalog.mjs`)

The verify script performs structural validation of the exported AppEWA catalog:

- Loads gzipped JSON from `data/appewa-full/books` and compares filenames/counts against outputs in `public/catalog/appewa/books`.
- Validates `index.json` completeness (all IDs present, sentence counts match).
- Rejects multi-chapter exports (expects exactly one chapter with empty title).
- Compares original sentence text, translation presence, heading flags, and heading levels.
- Validates audio timing marks (`audioStart`, `audioEnd`) against the source `playmap`, including monotonicity checks.
- Reports overlaps, backwards audio, and long segments (>60 s) as statistics rather than errors, since those reflect source data anomalies.

The CI step `npm run catalog:verify:public` invokes `scripts/verify-public.mjs` which validates the committed `public/catalog/appewa` tree — this is the gate that blocks a Pages deployment when the published catalog is out of date.

**Section sources**
- [scripts/verify-catalog.mjs:1-265](file://scripts/verify-catalog.mjs#L1-L265)

### Android Release Build

To produce a release APK:

```bash
cd android && ./gradlew assembleRelease
```

Requirements:
- **JDK 21** pointed to by `JAVA_HOME`. Android Gradle Plugin 8.7.2 requires it; newer JDKs (e.g., JDK 25) currently fail Android lint, so stick to JDK 21.
- **Gradle wrapper** — `gradlew.bat` on Windows or the Unix equivalent, which resolves `JAVA_HOME` and launches `GradleWrapperMain` with the wrapper JAR located at `gradle/wrapper/gradle-wrapper.jar`.
- **`keystore.properties`** — placed outside the repository at the `android` root (read via `rootProject.file("keystore.properties")`). Must contain `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Its absence causes the release task to throw a `GradleException` referencing `docs/setup-android-supabase.md` for instructions.

After building, use the opening command to bring up Android Studio for final signing and distribution:

```bash
npm run android:open
```

Gradle JVM arguments are tuned in `android/gradle.properties` (`org.gradle.jvmargs=-Xmx1536m`), and parallelism is disabled by default. Module discovery lives in `android/settings.gradle` which includes `:app`, `:capacitor-cordova-android-plugins`, and applies `capacitor.settings.gradle`. Top-level `android/build.gradle` pins AGP `8.7.2` and applies `variables.gradle`.

**Section sources**
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [android/gradlew.bat:1-94](file://android/gradlew.bat#L1-L94)
- [android/gradle/wrapper/gradle-wrapper.properties:1-7](file://android/gradle/wrapper/gradle-wrapper.properties#L1-L7)
- [android/gradle.properties:1-22](file://android/gradle.properties#L1-L22)
- [android/settings.gradle:1-5](file://android/settings.gradle#L1-L5)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)

### Post-Build Steps Summary

The end-to-end sequence for an Android release is:

```mermaid
sequenceDiagram
    participant Dev as "Developer"
    participant NPM as "npm run cap:sync"
    participant TSC as "tsc --noEmit"
    participant VITE as "vite build"
    participant CAP as "npx cap sync android"
    participant GRADLE as "./gradlew assembleRelease"

    Dev->>NPM: npm run cap:sync
    NPM->>TSC: tsc --noEmit
    TSC-->>NPM: exit 0
    NPM->>VITE: vite build
    VITE-->>NPM: dist/ written
    NPM->>CAP: cap sync android
    CAP-->>Dev: android/ updated
    Dev->>GRADLE: ./gradlew assembleRelease
    GRADLE-->>Dev: Signed APK
```

**Diagram sources**
- [package.json:1-20](file://package.json#L1-L20)
- [capacitor.config.ts:1-12](file://capacitor.config.ts#L1-L12)
- [android/app/build.gradle:1-101](file://android/app/build.gradle#L1-L101)

## Dependency Analysis

### Build-Time Dependencies

| Dependency | Declared In | Role |
|---|---|---|
| `@vitejs/plugin-react` | `devDependencies` | React JSX transform plugin |
| `@tailwindcss/vite` | `devDependencies` | Tailwind integration |
| `typescript` | `devDependencies` | Typechecker invoked by `build` and `typecheck` |
| `vite` | `devDependencies` | Bundler and dev server |
| `vitest` | `devDependencies` | Test runner invoked by `test` |
| `@biomejs/biome` | `devDependencies` | Linter/formatter |
| `@capacitor/cli`, `@capacitor/android` | `devDependencies` | `cap:sync` and `android:open` |
| `fsrs-browser` | `dependencies` | Requires ESM worker (`worker.format: "es"`) |
| `lucide-react` | `dependencies` | Icons manual chunk |
| `@supabase/supabase-js` | `dependencies` | Supabase client manual chunk |
| `react`, `react-dom` | `dependencies` | React manual chunk |
| `com.android.tools.build:gradle:8.7.2` | `android/build.gradle` | AGP pinned in buildscript classpath |
| `gradle 8.11.1` | `android/gradle/wrapper/...` | Declared `distributionUrl` |

### Cross-Module Dependency Graph

```mermaid
graph TB
    subgraph "Node / Vite"
        REACT["react"]
        SUPER["@supabase/supabase-js"]
        LUCIDE["lucide-react"]
        FSRS["fsrs-browser"]
        TSC["typescript"]
        VITEK["vite"]
        BIOME["@biomejs/biome"]
        CAPC["@capacitor/cli"]
    end

    subgraph "Android"
        AGP["AGP 8.7.2"]
        GR811["Gradle 8.11.1"]
        ANDRUIX["androidx.*", "junit", "espresso"]
    end

    subgraph "Runtime"
        APP["LinguaFlow app"]
    end

    TSC --> APP
    VITEK --> APP
    BIOME --> APP
    CAPC --> APP
    REACT --> APP
    SUPER --> APP
    LUCIDE --> APP
    FSRS --> APP
    AGP --> APP
    GR811 --> AGP
    ANDRUIX --> APP
```

**Diagram sources**
- [package.json:1-58](file://package.json#L1-L58)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)
- [android/gradle/wrapper/gradle-wrapper.properties:1-7](file://android/gradle/wrapper/gradle-wrapper.properties#L1-L7)

**Section sources**
- [package.json:1-58](file://package.json#L1-L58)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)

## Performance Considerations

- **Manual chunking reduces repeat downloads.** React, Supabase, icons, training, and reader are extracted into deterministic chunks, allowing the browser cache them across navigation between views.
- **Typechecking is decoupled from bundling** via `tsc --noEmit`, so IDE feedback remains instantaneous while the slower bundling happens on demand.
- **Gradle heap tuning.** `android/gradle.properties` sets `org.gradle.jvmargs=-Xmx1536m`, which balances memory usage with the cost of large Android dependency graphs.
- **Parallel execution is off by default** (`org.gradle.parallel=true` is commented out), avoiding contention on shared caches in constrained CI environments.
- **Monorepo-style catalog scripts** run sequentially by design (`catalog:pipeline` chains them), which avoids I/O thrash when processing large gzipped catalog archives.

## Troubleshooting Guide

### Missing JDK 21

**Symptom:** Gradle reports a toolchain mismatch or fails to resolve the Java installation.

**Cause:** AGP 8.7.2 requires a compatible JDK and the wrapper relies on `JAVA_HOME`. Newer toolchains (JDK 25+) currently trigger Android lint failures.

**Fix:** Point `JAVA_HOME` at JDK 21, then retry:

```bash
# Windows (PowerShell)
$env:JAVA_HOME="C:\Program Files\Java\jdk-21"
cd android && .\gradlew assembleRelease

# Linux/macOS
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk
cd android && ./gradlew assembleRelease
```

If `java` is not on `PATH`, inspect the wrapper failure printed by `gradlew.bat`, which explicitly calls out missing `JAVA_HOME` or an invalid directory.

**Section sources**
- [android/gradlew.bat:40-70](file://android/gradlew.bat#L40-L70)
- [android/build.gradle:1-28](file://android/build.gradle#L1-L28)

### Gradle Wrapper Issues

**Symptom:** `Could not resolve org.gradle:wrapper-distribution` or checksum mismatch.

**Cause:** The wrapper properties declare `validateDistributionUrl=true` with a fixed URL. A transient network issue or checksum rotation breaks download.

**Fix:** Verify that `android/gradle/wrapper/gradle-wrapper.properties` still declares the expected URL and that `distributionPath` points at the user-local `GRADLE_USER_HOME`. Clear the cached wrapper distribution under `$GRADLE_USER_HOME/wrapper/dists` and rerun — the wrapper redownloads.

**Section sources**
- [android/gradle/wrapper/gradle-wrapper.properties:1-7](file://android/gradle/wrapper/gradle-wrapper.properties#L1-L7)

### GitHub Pages Returns 404 After Deployment

**Symptom:** Pushes succeed, the workflow logs a successful publish, but `https://<user>.github.io/<repo>/` serves 404.

**Likely causes and fixes:**
1. **Wrong `base` path.** If `base` is left at `/` while Pages serves under `<repo>/`, all asset requests miss and the page blanks. Confirm `VITE_BASE_PATH` is set from `${{ github.event.repository.name }}` in the workflow, which resolves to `/<repo-name>/`.
2. **Branch mismatch.** Ensure Pages is configured to deploy from the `gh-pages` branch (the branch the publish step creates), not from `main`.
3. **Stale commit.** The publish step force-pushes a fresh commit; confirm the commit SHA in the workflow log matches the last successful build.

**Section sources**
- [.github/workflows/deploy-pages.yml:38-58](file://.github/workflows/deploy-pages.yml#L38-L58)
- [vite.config.ts:14-15](file://vite.config.ts#L14-L15)

### EBUSY Crash on the Windows Dev Server

**Symptom:** The Vite dev server hangs or exits with an `EBUSY` error after saving a file.

**Cause:** An editor, Dropbox, or backup tool writes a temporary file and deletes it faster than the chokidar watcher can react, leaving a locked handle.

**Fix:** The config already excludes `**/android/**`, `**/.dsh-tmp/**`, and `**/*.tmpdir/**`. If the crash persists, add the offending pattern to the `ignored` array in the `server.watch` block of `vite.config.ts`.

**Section sources**
- [vite.config.ts:51-60](file://vite.config.ts#L51-L60)

### Checksum Mismatches in Catalog Verify Jobs

**Symptom:** `npm run catalog:verify:public` fails inside the CI workflow, blocking the build.

**Cause:** The committed `public/catalog/appewa` tree does not match what `scripts/verify-catalog.mjs` derives from `data/appewa-full`. Common triggers are a regenerated index, a renamed book ID, or a chapter structure change.

**Fix:** Rerun the full pipeline locally and commit the result:

```bash
npm run catalog:pipeline
```

This crawls, exports, runs learning/extras pipelines, and verifies — producing output identical to CI. Then commit `public/catalog/appewa`.

Note that some anomalies (overlapping playmap segments, backward audio, untranslatable sentences) are reported as statistics, not errors; they do not block publishing unless the source files themselves are inconsistent (missing chapters, wrong sentence counts, header flag mismatches).

**Section sources**
- [scripts/verify-catalog.mjs:1-265](file://scripts/verify-catalog.mjs#L1-L265)

### Unsigned Release APK

**Symptom:** `assembleRelease` succeeds but the APK is unsigned, or it fails with a `GradleException` mentioning a missing keystore.

**Cause:** `android/app/build.gradle` blocks release tasks when `keystore.properties` is absent. The hook fires only for tasks whose names contain `"release"`, so debug builds remain unaffected.

**Fix:** Create `keystore.properties` at the `android` root (outside version control) with `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`. See `docs/setup-android-supabase.md` referenced by the exception message for keystore creation instructions.

**Section sources**
- [android/app/build.gradle:35-99](file://android/app/build.gradle#L35-L99)

### Typecheck Fails Before Bundle

**Symptom:** `npm run build` prints a TypeScript error and stops before `vite build` runs.

**Cause:** Strict flags in `tsconfig.json` catch issues that the bundler alone might skip. Because the build script chains through `&&`, this is intentional — it prevents shipping broken code.

**Fix:** Resolve the reported typescript errors first, then re-run `npm run build`. You can also isolate the check with `npm run typecheck` for faster iteration.

**Section sources**
- [package.json:1-20](file://package.json#L1-L20)
- [tsconfig.json:1-21](file://tsconfig.json#L1-L21)

### Version Not Applied to Android Build

**Symptom:** Android `versionName` or `versionCode` differs from expectations.

**Cause:** The Gradle script reads `../package.json` relative to the `app` module. A different working directory or a stale `node_modules` lockfile does not matter here — only the checked-in `version` field matters.

**Fix:** Update the `version` field in the root `package.json` following the `major.minor.patch` (0–99) rule, then rebuild. Confirm by inspecting the generated manifest or installed APK metadata.

**Section sources**
- [android/app/build.gradle:9-34](file://android/app/build.gradle#L9-L34)
- [package.json:1-10](file://package.json#L1-L10)

## Conclusion

LinguaFlow's build/release system is built around a single source of truth — the `version` field in `package.json` — and a small, explicit pipeline:

1. **`npm run build`** runs a failing-fast TypeScript verification followed by Vite, injecting `__APP_VERSION__` and emitting a split `dist/` bundle with `base` adapted for either dev or GitHub Pages.
2. **`.github/workflows/deploy-pages.yml`** orchestrates lint, typecheck, test, catalog verification, production build (with correct `VITE_BASE_PATH`), and a direct push of `dist/` to the `gh-pages` branch for reliable Pages hosting.
3. **`npm run cap:sync`** rebuilds the web layer and copies it into the generated Android project, after which `./gradlew assembleRelease` reads the same `package.json` version to derive both `versionName` and `versionCode`, enforcing the 0–99-per-part contract and requiring a keystore for release builds.
4. **`npm run android:open`** hands off to Android Studio for signing and distribution.

The troubleshooting sections above address the most common failure modes: JDK versioning, Gradle wrapper resolution, incorrect `base` paths causing 404s, Windows watcher `EBUSY` crashes, catalog verification drift, unsigned releases, and version propagation gaps. Together these constitute a complete, auditable reference for releasing LinguaFlow.