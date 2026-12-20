# Logging System

## What system/approach is used

LinguaFlow does **not** use a logging framework. Across the entire repository there are no imports of `pino`, `winston`, `bunyan`, `debug`, `log4js`, or any other logging library (confirmed by grepping both the source tree and `package.json` dependencies). Every piece of output goes directly through the platform-native `console.*` primitives (`console.log`, `console.warn`, `console.error`).

There is no centralized logger module, no logging middleware, no log-level management, and no sink abstraction. The `vite.config.ts`, `biome.json`, and root config files contain no logging configuration either.

## Key files and packages

- **Frontend / shared lib** — direct `console.*` calls scattered across many modules: `src/lib/cloudSync.ts` (8+ calls), `src/lib/storage.ts`, `src/lib/backup.ts`, `src/lib/appUpdate.ts`, `src/lib/ai.ts`, `src/lib/stt.ts`, `src/lib/nativeReminder.ts`, plus a few others under `src/lib/`. A grep counted ~53 occurrences across ~20 files in `src/lib/`.
- **Supabase Edge Functions** — direct `console.*` calls in `supabase/functions/translate-word/index.ts`, `supabase/functions/translate-chapter/index.ts`, and `supabase/functions/_shared/auth.ts`.
- **Node.js tooling scripts** — the `scripts/` directory (`appewa-crawl-full.mjs`, `appewa-export-full.mjs`, `verify-catalog.mjs`, `verify-public.mjs`, `appewa-download-media.mjs`, `appewa-crawl-learning.mjs`, etc.) uses `console.log` / `console.warn` / `console.error` as its only output channel.

No dedicated `log/` or `logging/` directory exists; searching for it yielded no results.

## Architecture and conventions

### Observations of what the code does

- Calls are grouped by concern (each module logs errors/warnings in its own error-handling paths) rather than being funneled through a shared module.
- Error messages tend to include a Vietnamese label followed by the caught error's `message`: e.g. `"Đồng bộ từ vựng lên Supabase thất bại:" + error.message`, `"Xóa sách trên Supabase thất bại:"`, `"Không kiểm tra được hạn mức AI:", message`, `"Lưu word_cache thất bại:"`. This makes console output self-describing but not machine-parseable.
- No attempt is made to mask secrets or normalize fields; strings are interpolated verbatim into console arguments.
- Level choice is driven by the developer's call-site convention: informational progress lines use `console.log`, non-fatal problems use `console.warn`, and failures/errors use `console.error`.

### Rules that are genuinely enforced

There are **no enforceable rules** about this concern beyond what the code itself does. There is no lint rule, no CI check, no TypeScript type, and no wrapper that forces structured fields or a minimum log level. Adding structured JSON fields, renaming keys, or changing severity would be purely human-governed; nothing in this repo mechanically rejects deviation.

In other words: the "convention" is informal and unenforced — the only invariant is "output is produced via `console.*` on the current runtime".