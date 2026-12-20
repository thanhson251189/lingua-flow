# Error Handling

## What system/approach is used

The LinguaFlow repository uses **plain JavaScript/TypeScript runtime errors** only — there is no dedicated error-class hierarchy, no error-code enums, and no error-handling middleware layer. Errors are represented by:

- `new Error(message)` for application/validation failures (mostly with Vietnamese messages).
- Platform-specific native errors such as `RangeError` (`src/lib/placement.ts`) and DOM exceptions from `localStorage`. Supabase SDK errors carry `.code`, `.message` strings.
- Promises rejected by third-party SDKs; callers catch them as `unknown` / `error: unknown`.

The only reusable HTTP helper is `fetchWithTimeout` + `readMaybeGzipText` in `src/lib/http.ts`; it throws a descriptive `Error` when gzip decompression is not supported rather than returning a typed value. Network I/O uses native Promise rejections plus manual timeout wrappers.

## Key files and packages

- `src/lib/http.ts` — fetch wrapper, the only non-trivial low-level error entry point.
- `src/lib/supabase.ts` — returns a nullable `SupabaseClient` (`supabase` is `null` when config/env is missing), so callers must handle a null client instead of receiving an error object.
- `src/lib/cloudSync.ts` — wraps every Supabase call in `try/catch` and re-throws into localized `Error` messages; the single largest source of throw sites.
- `src/lib/storage.ts` — detects quota-exceeded conditions via `error.code === 22 || error.code === 1014` and `/quota/i` on the message.
- `src/lib/appUpdate.ts`, `src/lib/ai.ts`, `src/lib/catalog.ts`, `src/lib/importContent.ts`, `src/lib/dictionary.ts`, `src/lib/course.ts`, `src/lib/stt.ts`, `src/lib/tts.ts`, `src/lib/writingCheck.ts`, `src/lib/placement.ts`, `src/lib/wordBank.ts` — each validates data and throws localized `Error`s on malformed input or unsupported platform.
- `supabase/functions/_shared/gemini.ts`, `supabase/functions/_shared/auth.ts`, `supabase/functions/generate-story/index.ts`, `translate-word/index.ts`, `translate-chapter/index.ts` — Edge Functions use `try/catch`, map Deno/Supabase errors to JSON `{ error }` responses with HTTP status codes (401, 503, 429) produced by `jsonResponse()`.

## Architecture and conventions

Observational conventions across the codebase:

1. **Throw localized Vietnamese strings**, not technical details. Almost every user-visible `throw new Error(...)` starts with a human sentence such as `"Không tải được sổ từ từ Supabase: ${error.message}"` or `"Trình duyệt này chưa hỗ trợ nhận diện giọng nói."`
2. **Safely coerce incoming `error` values** before reading `.message`. The project consistently applies this guard:
   - `error instanceof Error ? error.message : "lỗi mạng"`
   - `error instanceof Error && error.message ? error.message : "fallback"`
   - `error.message ?? ""` followed by `.toString()` fallbacks.
   This pattern appears in `src/lib/ai.ts`, `src/lib/ai.test.ts`, `src/lib/backup.ts`, `src/lib/cloudSync.ts`, `src/features/reader/useListeningPractice.ts`, and every Edge Function index file.
3. **Distinguish domain failure from unexpected crashes.** Most `catch` blocks log (`console.warn`/`console.error`/`console.log("... thất bại:")`) then either re-throw a cleaner message upward or surface a default string into React state, e.g. `setCatalogError(error instanceof Error ? error.message : "Không tải được danh mục sách.")` in `src/App.tsx`.
4. **Quota/storage errors are special-cased by code/value.** In `src/lib/storage.ts` the function checks `error.code === 22 || error.code === 1014` and `/quota/i` on the message. In `supabase/functions/_shared/auth.ts`, `consumeQuota` matches `/quota/i` on the Supabase RPC error to return HTTP 429, and falls back through `does not exist|schema cache|PGRST202|could not find` to HTTP 503.
5. **Edge Functions translate errors into `jsonResponse({ error }, status)`** rather than rejecting promises, using regex guards on `error.message` to pick 401 / 429 / 503.
6. **Top-level unhandled rejection is intentionally swallowed** at one place: `App.tsx` line ~228 catches the view-transition promise `.catch(() => {})`, and `void syncRetryKey` + `void task.catch(...)` patterns drain fire-and-forget async work.
7. **No custom class hierarchy.** There is no `class AppError extends Error`, no error-type union, and no `errorCode` field anywhere — discovered by grepping `ErrorType | ErrorCode | error_code | errorCode` across the repo, which returned zero results.

## Conventions and constraints observed

- Validation failures propagate via `throw new Error(…)` with a Vietnamese user-facing message (observed in `importContent.ts`, `catalog.ts`, `course.ts`, `dictionary.ts`, `stt.ts`, `tts.ts`, `writingCheck.ts`, `placement.ts`, `wordBank.ts`).
- Unknown error values are normalized through `instanceof Error` / `.message ?? String(...)` before display (pattern found in `ai.ts`, `cloudSync.ts`, `auth.ts`, Gemini retry loop).
- Supabase calls go through `src/lib/cloudSync.ts`, where each failing branch logs the raw error and rethrows a localized message including `error.message` — downstream callers (e.g. `App.tsx`) treat it as a generic error and set a UI error banner.
- Storage/quota errors require explicit code matching: `storage.ts` inspects `error.code` (22, 1014) and `/quota/i` to decide whether localStorage exceeded its quota; callers elsewhere cannot rely on the message alone.
- Edge Functions enforce HTTP status semantics through `consumedQuota`: 429 on quota exhaustion, 503 when the AI-quota migration/RPC is unavailable, 401 for missing/expired JWT.
- Unhandled top-level Promise rejections are generally ignored with empty handlers or logged-only branches, meaning transient network failures do not crash the app but leave the associated UI feature broken (e.g. catalog download, personal book reload, word-list reload all end in `.catch((error: unknown) => console.warn(...))`).

Because there is no framework or shared error type, the conventions above are purely behavioral — they describe what the code does today, rather than being enforced by a compiler or linter.
