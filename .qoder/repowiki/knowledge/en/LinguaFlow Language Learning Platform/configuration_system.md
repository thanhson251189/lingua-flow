## Overview

LinguaFlow is a client-side React SPA (Vite) packaged as an Android app via Capacitor, backed by Supabase Edge Functions and a small set of Node CLI scripts for EWA catalog tooling. There is no centralized application-config loader; each subsystem reads its own environment keys directly at startup or build time. Configuration is therefore split across four clearly separated domains.

## Build-time Configuration (Vite)

**File:** `vite.config.ts`

- Calls `loadEnv(mode, ".", "VITE_")`, so only variables with the `VITE_` prefix are exposed into the compiled bundle via `import.meta.env`.
- Exposed config surface:
  - `VITE_BASE_PATH` → injected into `define.base`; defaults to `/`. In-source comment explains the intent: GitHub Pages needs `/<repo>/`, while Capacitor APK and dev use `/`.
  - `VITE_APP_VERSION` → injected as the global constant `__APP_VERSION__`, resolved in priority order: process env > loaded env > `package.json` `version` (`0.37.1`).
  - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` → consumed by `src/lib/supabase.ts`.
  - `VITE_GEMINI_MODELS` → comma-separated model list consumed by `src/lib/geminiModels.ts`, mirrored in `supabase/functions/_shared/gemini.ts`.
- Non-public build knobs defined inline: Rollup `manualChunks` splits react, supabase, lucide-react icons, training and reader features into separate chunks; server `port: 5173`; watcher ignores `android/**`, `.dsh-tmp/**`, `*.tmpdir/**` because Windows watchers can deadlock on ephemeral files.
- The `worker.format = "es"` knob exists for wasm-bindgen-rayon (fsrs-browser), which creates worker modules needing ESM workers.

**Type declaration:** `src/vite-env.d.ts` declares the generated `__APP_VERSION__` type for TypeScript resolution.

**Reference:** `.env.example` documents all supported `VITE_*` keys and their intended deployment scenarios.

## Runtime Secrets — Frontend (`import.meta.env`)

All frontend secrets flow through Vite's compiled `import.meta.env` object and are guarded against placeholder values:

- **Supabase client** — `src/lib/supabase.ts` checks that URL and anon key are non-empty AND do not contain the literal placeholders `your-project-ref` / `your-supabase-anon-key`. On failure it sets `isSupabaseConfigured = false` and exposes a `null` client, so the app falls back to pure localStorage guest mode without crashing.
- **Gemini model override** — `src/lib/geminiModels.ts` parses `VITE_GEMINI_MODELS` into a readonly array; empty input falls back to `DEFAULT_GEMINI_MODELS` (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`).
- **Native platform probe** — `src/lib/platform.ts` delegates to `Capacitor.isNativePlatform()` to branch browser vs Android/iOS behavior; no configuration key needed.

The `.env.example` header instructs users NOT to place the Gemini API key in `.env` when deploying publicly, recommending the Supabase Edge Function secret (`GEMINI_API_KEY`) or the in-app settings screen instead.

## Capacitor & Android Configuration

**File:** `capacitor.config.ts` — plain TypeScript exporting `CapacitorConfig`: `appId: "com.linguaflow.app"`, `appName: "LinguaFlow"`, `webDir: "dist"`, plus `android.allowMixedContent: false`.
The corresponding JSON is emitted at build time into `android/app/src/main/assets/capacitor.config.json`.

**Android Gradle constants** live in `android/variables.gradle`, defining `minSdkVersion = 23`, `compileSdkVersion = 35`, `targetSdkVersion = 35`, and pinned androidx library versions used by the host shell and plugins.

Custom Android plugins ship configuration-less behavior and are wired from Java rather than YAML: speech recognition (`SpeechRecognizerPlugin.java`), APK auto-updater (`ApkUpdaterPlugin.java`), and daily study reminders (`StudyReminderPlugin.java` + `StudyReminderReceiver.java`).

## Supabase Edge Function Configuration

Edge Functions run under Deno inside Supabase and read secrets from Deno env, never `process.env`.

- `supabase/functions/_shared/auth.ts` reads `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from `Deno.env`. It validates the incoming `Authorization: Bearer <jwt>` header, verifies the user via `supabase.auth.getUser(token)`, and builds two clients: a user-scoped client (RLS applied) plus an optional service-role client for shared-cache tables.
- `supabase/functions/_shared/gemini.ts` reads `GEMINI_MODELS` (comma-separated, overrides embedded `DEFAULT_MODELS`) and constructs `generateGeminiJson`, which retries the next model when a 404 / deprecated-model response is returned.
- CORS headers and a `jsonResponse` helper live in `supabase/functions/_shared/http.ts`, reused by every handler (`translate-chapter`, `translate-word`, `generate-story`).
- Each function also consumes `GEMINI_API_KEY` (via `Deno.env`) and uses the `consumeQuota` RPC (`consume_ai_quota_by_feature`, fallback to legacy `consume_ai_quota`) to enforce per-feature daily AI quotas.

## Catalog Tooling Scripts Configuration

**File:** `scripts/_appewa-common.mjs` — the EWA crawler/exporter sync tooling.

- Token resolution order: `APPEMA_TOKEN` env var → `%TEMP%/appewa/token.txt` → `<repo>/data/appewa-full/token.txt`.
- API endpoint hardcoded as `APPEWA_API = "https://api.appewa.com"`.
- Retries with exponential-ish backoff on HTTP 429/5xx and stops immediately on 401/403 (token expired), throwing `AuthExpiredError`.

Other scripts referenced from `package.json` (`scripts/appewa-crawl-*.mjs`, `appewa-export-*.mjs`, `verify-catalog.mjs`, `verify-public.mjs`, `appewa-sync.mjs`) compose this common module.

## Conventions and Constraints

1. **All public frontend config keys use the `VITE_` prefix.** Enforced at build time by `loadEnv(mode, ".", "VITE_")` in `vite.config.ts`; anything else is hidden from the bundle.
2. **Placeholders guard initialization.** `src/lib/supabase.ts` refuses to create a client unless URL/key are present AND do not equal the literal placeholder strings from `.env.example`.
3. **Optional Supabase is first-class.** Missing `VITE_SUPABASE_*` does not crash; the app runs in guest/localStorage mode.
4. **Mirror convention for Gemini model lists.** The same default array exists in both `src/lib/geminiModels.ts` (client) and `supabase/functions/_shared/gemini.ts` (server); overrides come from `VITE_GEMINI_MODELS` (frontend) or `GEMINI_MODELS` (Edge Function secret).
5. **Android build SDK/API levels are centralized.** Pinned once in `android/variables.gradle`.
6. **Capacitor shell config is single-source TypeScript.** `capacitor.config.ts` is the only source; the JSON artifact is generated during `cap sync`.
7. **Edge Function secrets are Deno env only.** Never `process.env` — confirmed in every `_shared/*.ts` edge file.
