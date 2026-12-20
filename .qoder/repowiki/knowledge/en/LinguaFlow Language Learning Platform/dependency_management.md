## Overview

LinguaFlow is a multi-toolchain repository: the frontend and tooling scripts depend on **Node.js / npm** packages declared in `package.json` with a lockfile; the Android shell uses **Gradle 8.11.1** (wrapper) with Maven Central and Google maven repositories; Deno is used at runtime for Supabase Edge Functions with no local manifest.

## Node.js dependencies — NPM + lockfile

- Manifest: root `package.json` defines the project as `private`, version `0.37.1`, `"type": "module"`. It declares both runtime (`dependencies`) and development (`devDependencies`) packages.
- Runtime deps include React 19.1.x ecosystem (`react`, `react-dom`, `@types/react`, `@types/react-dom`), Vite 7.x with the React plugin, Capacitor SDKs (`@capacitor/core ^7.4.3`, `@capacitor/app`, `@capacitor/browser`, `@capacitor-community/text-to-speech`), Supabase client `^2.57.4`, plus `fflate`, `fsrs-browser`, `harper.js`, `lucide-react`, `ts-fsrs`.
- Dev deps cover lint/format (`@biomejs/biome ^2.2.4`), TypeScript `^5.9.2`, Tailwind CSS 4 (`tailwindcss`, `@tailwindcss/vite`), Vitest `^3.2.4`, `@capacitor/cli`/`@capacitor/android`.
- Lockfile: root `package-lock.json` pins exact transitive resolutions alongside the caret-ranged specifiers. This is the single source of truth for reproducible installs across tools/scripts/features.
- No `pnpm-lock.yaml`, `yarn.lock`, or private npm registry settings are present.

Scripts under `scripts/` and `package.json` commands use `node`, `npx cap sync`, and `python` (`catalog:frequency` runs `scripts/build-word-frequency.py`). The catalog pipeline (`npm run catalog:pipeline`) orchestrates crawl/export/verify steps using these local scripts rather than additional NPM-scoped binaries.

## Android / Gradle dependencies

- Wrapper: `android/gradle/wrapper/gradle-wrapper.properties` pins Gradle distribution `8.11.1-all` from `services.gradle.org` with `validateDistributionUrl=true`; cached copies land under `android/.gradle/...checksums/*.lock`.
- Repositories: root `android/build.gradle` configures `google()` and `mavenCentral()` for both `buildscript` classpath and `allprojects`; version ranges are resolved from those maven repos.
- Version centralization: `android/variables.gradle` holds shared constants (`compileSdkVersion = 35`, `minSdkVersion = 23`, `targetSdkVersion = 35`, and all androidx/junit/espresso versions). These are consumed via `rootProject.ext.*` throughout `android/app/build.gradle`.
- Module dependencies live in `android/app/build.gradle`: AppCompat, CoordinatorLayout, Core SplashScreen, plus two `implementation project(...)` references to `:capacitor-android` and `:capacitor-cordova-android-plugins` (the latter builds locally from `capacitor-cordova-android-plugins/`, which itself has its own `build.gradle` pulling from Maven Central).
- A flatDir repo points at `capacitor-cordova-android-plugins/src/main/libs` and `libs/` for bundled JARs.

## Cross-toolchain conventions

### Version alignment between web and native app
`android/app/build.gradle` parses `../package.json` with `JsonSlurper`, reads the `version` field, validates it matches `major.minor.patch` (each part numeric ≤ 99), then derives:
- `versionName` = `major.minor.patch` string, 
- `versionCode` = `major*10000 + minor*100 + patch`.
Any malformed value throws a `GradleException`. The comment notes that changing the APK/web version requires editing only `package.json`'s `version`.

### Keystore gated release build
The same `app/build.gradle` checks whether `keystore.properties` exists; when any task name contains `release` but the file is missing, it throws a `GradleException` stating signing is required for release builds (debug is unaffected). Release signing config reads `storeFile`, `storePassword`, `keyAlias`, `keyPassword` from that properties file.

### Supabase Edge Functions have no dependency manifest
Functions under `supabase/functions/` import local modules by path (`../_shared/auth.ts`, `gemini.ts`, `http.ts`) — the `_shared/` directory acts as an internal module boundary. Runtime secrets come from `Deno.env.get("GEMINI_API_KEY")`. There is no `deno.json`/`package.json` in `supabase/`; the Deno standard library is supplied by the Supabase runtime.

### Build-time tooling not deployed
`@tailwindcss/vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@biomejs/biome`, and `@capacitor/cli` are declared only under `devDependencies` and used through `npm run` scripts — they are build tooling rather than application runtime dependencies.

## Constraints observed in source

- APK version code/name must be derived from a valid `package.json` `version` string (enforced by the `GradleException` branch in `android/app/build.gradle`).
- Release builds require `keystore.properties` to exist (enforced by `gradle.taskGraph.whenReady` in `android/app/build.gradle`).
- Gradle distribution URL is validated (`validateDistributionUrl=true`) so mismatched checksums fail the build.
- `compileSdk` / `targetSdk` / `minSdk` values are centralized in `android/variables.gradle` and referenced indirectly, not hard-coded per module.