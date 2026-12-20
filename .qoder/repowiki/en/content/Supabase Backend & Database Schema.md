# Supabase Backend & Database Schema

<cite>
**Referenced Files in This Document**
- [202612030001_init_schema.sql](file://supabase/migrations/202612030001_init_schema.sql)
- [202612030002_library_pagination_and_slug.sql](file://supabase/migrations/202612030002_library_pagination_and_slug.sql)
- [202612030003_story_translations.sql](file://supabase/migrations/202612030003_story_translations.sql)
- [202612030004_ai_usage_quota.sql](file://supabase/migrations/202612030004_ai_usage_quota.sql)
- [202612060001_user_state.sql](file://supabase/migrations/202612060001_user_state.sql)
- [202612070001_ai_usage_by_feature.sql](file://supabase/migrations/202612070001_ai_usage_by_feature.sql)
- [202612070002_enable_realtime.sql](file://supabase/migrations/202612070002_enable_realtime.sql)
- [202612070003_realtime_delete_replica.sql](file://supabase/migrations/202612070003_realtime_delete_replica.sql)
- [202612170001_word_srs.sql](file://supabase/migrations/202612170001_word_srs.sql)
- [storage.ts](file://src/lib/storage.ts)
- [auth.ts](file://supabase/functions/_shared/auth.ts)
- [gemini.ts](file://supabase/functions/_shared/gemini.ts)
- [http.ts](file://supabase/functions/_shared/http.ts)
- [translate-word/index.ts](file://supabase/functions/translate-word/index.ts)
- [translate-chapter/index.ts](file://supabase/functions/translate-chapter/index.ts)
- [generate-story/index.ts](file://supabase/functions/generate-story/index.ts)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Data Model](#core-data-model)
4. [Entity Relationships and Constraints](#entity-relationships-and-constraints)
5. [Row Level Security and Access Control](#row-level-security-and-access-control)
6. [Migration History and Schema Versioning](#migration-history-and-schema-versioning)
7. [Supabase Authentication Surface](#supabase-authentication-surface)
8. [Edge Function API Reference](#edge-function-api-reference)
9. [Quota Enforcement and Rate Limiting](#quota-enforcement-and-rate-limiting)
10. [Data Validation Rules](#data-validation-rules)
11. [Realtime Settings and Live-Sync Implications](#realtime-settings-and-live-sync-implications)
12. [Local Storage Synchronization Keys](#local-storage-synchronization-keys)
13. [Security and Privacy Considerations](#security-and-privacy-considerations)
14. [Sample Data and Query Patterns](#sample-data-and-query-patterns)
15. [Performance Considerations](#performance-considerations)
16. [Troubleshooting Guide](#troubleshooting-guide)
17. [Conclusion](#conclusion)

## Introduction

This document describes the Supabase backend and database schema used by LinguaFlow. It covers entity definitions, foreign keys, indexes, constraints, Row Level Security policies, schema versioning across migrations from `202612030001` to `202612170001`, authentication behavior, the Gemini-backed Edge Function surface, quota enforcement, validation rules, Realtime implications, local synchronization keys, and security considerations.

The system uses two primary data separation strategies:

- **Public catalog data**: Book records with `user_id IS NULL`, shared story translations, and word translation cache entries that authenticated clients can read but only privileged service calls can modify.
- **User-owned data**: Books, saved words, reading progress, user state, AI usage counters, review logs, and per-feature daily quotas restricted through `auth.uid()`.

In addition to server-side tables, the application maintains a small number of local storage keys that survive network failure so users do not lose their deleted-book selections or incomplete chapter-sync retries.

## Project Structure

The relevant backend code is organized into three areas:

- `supabase/migrations`: PostgreSQL DDL and RLS definitions applied incrementally.
- `supabase/functions`: TypeScript Deno functions for Gemini-powered translation and story generation.
- `supabase/functions/_shared`: Shared authentication, HTTP helper, and Gemini client utilities.
- `src/lib/storage.ts`: Client-side local storage keys persisted outside Postgres.

```mermaid
graph TB
    Client["Client App"]
    LocalStore["localStorage<br/>deletedBooks, pendingChapterSync"]
    RLS["Supabase RLS Policies"]
    DB[("PostgreSQL Tables")]
    RT["Supabase Realtime"]
    TF["Edge Functions"]
    SHARED["Shared Helpers"]
    GEMINI["Gemini REST API"]

    Client --> LocalStore
    Client --> RLS
    Client --> TF
    TF --> SHARED
    SHARED --> DB
    DB --> RT
    TF --> GEMINI
    RLS --> DB
```

This diagram shows how authenticated clients interact with tables behind Row Level Security, how Edge Functions validate callers before performing Gemini calls, which tables are enabled for Realtime synchronization, and how two small local storage arrays hold retry and deletion state that is not replicated to the server.

## Core Data Model

The active schema consists of public library books, per-user chapters and saved words, a public translation cache, shared story translations, per-user JSON state, AI usage counters, FSRS-aligned SRS metadata, and an append-only review log. The objective mentions `book_pages`; this repository's current migration surface defines `chapters` under `public.chapters` rather than `book_pages`. A later `book_pages` model should be introduced as a separate migration instead of being assumed present.

| Table | Purpose | Primary Key | Notable Fields |
|---|---|---|---|
| `books` | Public catalog and per-user books | `id uuid` | `user_id`, `title`, `author`, `description`, `level`, `source_lang`, `target_lang`, `cover_accent`, `created_at`, plus optional `source_slug`, `chapter_count`, `sentence_count` added by pagination migration |
| `chapters` | Per-book chapter container with sentence arrays | `id uuid` | `book_id`, `order_index`, `title`, `sentences jsonb`, `created_at` |
| `saved_words` | Per-user vocabulary plus legacy SM-2 and new FSRS fields | `id uuid` | `user_id`, `word`, `normalized_word`, `translation`, `ipa`, `part_of_speech`, `context_sentence`, `book_id`, `mastery_level`, `next_review_at`, `interval_days`, `ease_factor`, nullable `srs jsonb`, nullable `srs_updated_at` |
| `reading_progress` | Per-user reading position per book | `(user_id, book_id)` | `book_id`, `chapter_id`, `sentence_index`, `percent`, `updated_at` |
| `word_cache` | Cached single-word translation results | `id uuid` | `normalized_word`, `context_hash`, `source_lang`, `target_lang`, `translation`, `ipa`, `part_of_speech`, `example` |
| `story_translations` | Reusable bilingual stories | `(book_slug, chapter_index, target_lang)` | `book_slug`, `chapter_index`, `target_lang`, `sentences jsonb`, `updated_at` |
| `ai_usage` | Legacy global daily AI call counter | `(user_id, usage_day)` | `calls` |
| `ai_usage_by_feature` | Per-feature daily AI call counter | `(user_id, usage_day, feature)` | `feature ∈ {word, chapter, story}`, `calls` |
| `user_state` | Per-user JSON configuration or progress | `(user_id, key)` | `key`, `data jsonb`, `updated_at` |
| `word_review_logs` | Append-only FSRS-aligned review history | `id uuid` | `user_id`, `word_key`, `reviewed_at`, rating fields, stability/difficulty transitions, due dates, timing flags, `source`, `early`, `undone`, `created_at` |

### New FSRS and Review Log Columns

The latest migration makes `srs` and `srs_updated_at` on `saved_words` nullable instead of replacing the legacy `mastery_level`, `interval_days`, `ease_factor`, and `next_review_at` columns outright. This allows clients to migrate lazily without a one-shot backfill. The dedicated `word_review_logs` table is new and append-only.

### Local State Held Outside the Database

Two entries under `STORAGE_KEYS` in `src/lib/storage.ts` hold per-user decision and retry state that must survive network interruptions:

| Storage Key Constant | Local Key String | Content Semantics |
|---|---|---|
| `deletedBooks` | `linguaflow.deleted_books.v1` | Array of locally removed book identifiers; UI restores or resynchronizes them during app startup when the server no longer returns the book |
| `pendingChapterSync` | `linguaflow.pending_chapter_sync.v1` | Array of unsynchronized chapter translation operations with payload fields such as source/target languages, slug, chapter index, original sentences, and partial flag; retried later after failures |

These arrays are ordinary JSON lists serialized into `localStorage`. They are guarded by `reclaimStorageSpace`, which shrields cache entries first before any critical learning data grows unbounded under a browser `QuotaExceededError`.

**Section sources**
- [202612030001_init_schema.sql:1-135](file://supabase/migrations/202612030001_init_schema.sql#L1-L135)
- [202612030002_library_pagination_and_slug.sql:1-10](file://supabase/migrations/202612030002_library_pagination_and_slug.sql#L1-L10)
- [202612030003_story_translations.sql:1-16](file://supabase/migrations/202612030003_story_translations.sql#L1-L16)
- [202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)
- [202612060001_user_state.sql:1-29](file://supabase/migrations/202612060001_user_state.sql#L1-L29)
- [202612070001_ai_usage_by_feature.sql:1-49](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L1-L49)
- [202612070002_enable_realtime.sql:1-18](file://supabase/migrations/202612070002_enable_realtime.sql#L1-L18)
- [202612070003_realtime_delete_replica.sql:1-4](file://supabase/migrations/202612070003_realtime_delete_replica.sql#L1-L4)
- [202612170001_word_srs.sql:1-41](file://supabase/migrations/202612170001_word_srs.sql#L1-L41)
- [storage.ts:10-44](file://src/lib/storage.ts#L10-L44)
- [storage.ts:257-316](file://src/lib/storage.ts#L257-L316)
- [storage.ts:264-323](file://src/lib/storage.ts#L264-L323)

## Entity Relationships and Constraints

### Foreign Key Relationships

| Column | References | Delete Behavior | Purpose |
|---|---|---:|---|
| `books.user_id` | `auth.users.id` | `cascade` | Associate user-authored books; deleting the user removes their books |
| `chapters.book_id` | `books.id` | `cascade` | Chapters belong to a book |
| `saved_words.user_id` | `auth.users.id` | `cascade` | Owned vocabulary |
| `saved_words.book_id` | `books.id` | `set null` | Optional book provenance when a word was mined |
| `reading_progress.user_id` | `auth.users.id` | `cascade` | User reading position |
| `reading_progress.book_id` | `books.id` | `cascade` | Progress per book |
| `reading_progress.chapter_id` | `chapters.id` | `set null` | Current or last chapter |
| `ai_usage.user_id` | `auth.users.id` | `cascade` | Daily global AI call count |
| `ai_usage_by_feature.user_id` | `auth.users.id` | `cascade` | Daily per-feature AI call count |
| `user_state.user_id` | `auth.users.id` | `cascade` | Per-user state record |
| `word_review_logs.user_id` | `auth.users.id` | `cascade` | Review history linked to a user |

### Indexes and Performance Fields

- `idx_books_user_id`: supports per-user book queries.
- `idx_chapters_book_order`: optimizes ordered chapter retrieval.
- `idx_saved_words_user_review`: supports spaced repetition queries filtered by `user_id` and `next_review_at`.
- `idx_word_cache_lookup`: supports exact normalized-word plus context hash lookups.
- `idx_books_level_title`: supports paginated library browsing (added by the pagination migration).
- `idx_books_public_level`: selective index on public catalog rows (added by the pagination migration).
- `user_state_updated_at_idx`: optimized recent update scans.
- `idx_word_review_logs_user_time`: recent review log queries by `user_id` descending review time.
- `idx_word_review_logs_user_word`: per-word review log scans by `user_id` and `word_key`.

The `word_cache` composite unique constraint enforces idempotent translation caching. The `saved_words` unique constraint prevents duplicate vocabulary entries per user. The `ai_usage` and `ai_usage_by_feature` primary keys allow atomic `upsert` counting through `on conflict ... do update`.

**Section sources**
- [202612030001_init_schema.sql:6-92](file://supabase/migrations/202612030001_init_schema.sql#L6-L92)
- [202612030002_library_pagination_and_slug.sql:5-10](file://supabase/migrations/202612030002_library_pagination_and_slug.sql#L5-L10)
- [202612070001_ai_usage_by_feature.sql:6-20](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L6-L20)
- [202612060001_user_state.sql:6-29](file://supabase/migrations/202612060001_user_state.sql#L6-L29)
- [202612170001_word_srs.sql:20-30](file://supabase/migrations/202612170001_word_srs.sql#L20-L30)

## Row Level Security and Access Control

Row Level Security is enabled on nearly every application table. The access policy model has two layers: public catalog reads using `user_id IS NULL`, and owned-data reads and mutations using `auth.uid()`.

| Table | Policy Pattern | Effective Access |
|---|---|---|
| `books` | `user_id IS NULL OR auth.uid() = user_id` for select | Public catalog plus owned book rows |
| `books` | `auth.uid() = user_id` for insert/update/delete | Only the owning user may mutate owned books |
| `chapters` | Select allowed if parent `books` row is public or owner; mutation requires ownership via `with check` | Ownership checked against `books.user_id` |
| `saved_words` | `auth.uid() = user_id` for all operations | Fully user-scoped |
| `reading_progress` | `auth.uid() = user_id` for all operations | Fully user-scoped |
| `word_cache` | `true` for select on authenticated users | Readable by any authenticated client; write path uses a service role client |
| `story_translations` | `true` for select | Publicly readable bilingual translations |
| `ai_usage` | `ai_usage_select_own` restricts select by `user_id` | Clients see only their own daily call count |
| `ai_usage_by_feature` | `ai_usage_by_feature_select_own` restricts select by `user_id` | Clients see only their own daily per-feature counts |
| `user_state` | `select_own`, `upsert_own`, `update_own`, `delete_own` | Per-user JSON state storage |
| `word_review_logs` | `word_review_logs_all_own` uses `auth.uid() = user_id` for all operations | Per-user append-only audit-style history |

The most important isolation rule is that public catalog reads use `user_id IS NULL`, while owned data reads and mutations use `auth.uid()`. The `word_cache` and `story_translations` select policies deliberately allow broad authenticated read access because they are public catalogs; writes go through Edge Functions and a validated service-role client.

```mermaid
flowchart TD
    Request["Authenticated Request"] --> CheckUser{"Request has valid JWT?"}
    CheckUser -->|No| Reject["Return 401"]
    CheckUser -->|Yes| Route{Table Policy}
    Route -->|Books, chapters| CatalogOrOwner{"user_id IS NULL or auth.uid() matches owner?"}
    CatalogOrOwner -->|No| Deny["RLS reject"]
    CatalogOrOwner -->|Yes| Allow["Policy passes"]
    Route -->|Saved words, progress, user state, review logs| OwnerOnly{"auth.uid() matches row user_id?"}
    OwnerOnly -->|No| Deny
    OwnerOnly -->|Yes| Allow
    Route -->|Word cache, story translations, ai usage tables| AuthenticatedAccess["Authenticated read-only or scoped access"]
```

**Diagram sources**
- [202612030001_init_schema.sql:95-135](file://supabase/migrations/202612030001_init_schema.sql#L95-L135)
- [202612030003_story_translations.sql:11-16](file://supabase/migrations/202612030003_story_translations.sql#L11-L16)
- [202612030004_ai_usage_quota.sql:14-20](file://supabase/migrations/202612030004_ai_usage_quota.sql#L14-L20)
- [202612060001_user_state.sql:14-28](file://supabase/migrations/202612060001_user_state.sql#L14-L28)
- [202612070001_ai_usage_by_feature.sql:16-22](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L16-L22)
- [202612170001_word_srs.sql:35-41](file://supabase/migrations/202612170001_word_srs.sql#L35-L41)

**Section sources**
- [202612030001_init_schema.sql:95-135](file://supabase/migrations/202612030001_init_schema.sql#L95-L135)
- [202612030003_story_translations.sql:11-16](file://supabase/migrations/202612030003_story_translations.sql#L11-L16)
- [202612070001_ai_usage_by_feature.sql:16-22](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L16-L22)
- [202612060001_user_state.sql:14-28](file://supabase/migrations/202612060001_user_state.sql#L14-L28)
- [202612170001_word_srs.sql:35-41](file://supabase/migrations/202612170001_word_srs.sql#L35-L41)

## Migration History and Schema Versioning

The project uses numbered timestamp-based SQL migrations. Each file is cumulative and designed to be run sequentially.

| Migration | Category | Key Change |
|---|---|---|
| `202612030001_init_schema` | Base schema | Creates `books`, `chapters`, `saved_words`, `reading_progress`, `word_cache`, base indexes, RLS, and core policies |
| `202612030002_library_pagination_and_slug` | Library scaling | Adds `source_slug`, `chapter_count`, `sentence_count`, and performance indexes for large public catalogs |
| `202612030003_story_translations` | Public translations | Creates reusable bilingual `story_translations` table with public select policy |
| `202612030004_ai_usage_quota` | Quota protection | Creates `ai_usage` and `consume_ai_quota` RPC function with unauthenticated guard and quota exception |
| `202612060001_user_state` | Personalization | Creates `user_state` per-user JSON storage with full per-user policies |
| `202612070001_ai_usage_by_feature` | Granular quota | Creates `ai_usage_by_feature` and `consume_ai_quota_by_feature`; retains backward compatibility with global quota |
| `202612070002_enable_realtime` | Live sync | Enables Supabase Realtime publication for `user_state`, `saved_words`, and `books` |
| `202612070003_realtime_delete_replica` | Live delete support | Sets `replica identity full` for `saved_words` and `books` so DELETE events include identifying columns |
| `202612170001_word_srs` | Spaced repetition evolution | Adds nullable `srs jsonb`, `srs_updated_at`, creates `word_review_logs`, and enables per-user RLS for review logs |

### Rollback Strategy

Because migrations add new tables, indexes, columns, policies, functions, and publication entries, there is no safe generic rollback command. A practical rollback approach includes:

1. Identify the target migration boundary by filename.
2. Reverse additive changes in descending order using explicit DDL drops.
3. Remove created indexes, columns, tables, policies, functions, publication entries, and replica identities.
4. Test each step separately in a staging environment.
5. For column additions such as `srs` and `srs_updated_at`, keep them nullable and deprecate legacy SM-2 fields until the deployment pipeline fully validates backward compatibility.
6. Preserve audit and usage tables such as `ai_usage`, `ai_usage_by_feature`, and `word_review_logs` during rollback unless retention policy explicitly requires deletion.
7. Record any data lost between rollouts, especially SRS transitions stored in legacy `mastery_level`, `interval_days`, and `ease_factor` fields versus newer `srs jsonb`.

### Data Migration Procedures

- **FSRS transition**: `srs` and `srs_updated_at` were added as nullable columns. Existing clients should migrate lazily from `mastery_level`, `interval_days`, `ease_factor`, and `next_review_at` into `srs jsonb`, without requiring a one-shot backfill.
- **Library slug migration**: `source_slug` is marked `unique`, allowing idempotent seed and pagination. New imports should populate `source_slug`, `chapter_count`, and `sentence_count` alongside `books` records.
- **Usage quota migration**: Clients calling `consume_ai_quota_by_feature` fall back to `consume_ai_quota` when the feature-specific function does not exist.
- **Realtime publication migration**: Adding tables to `supabase_realtime` loops through the target list and avoids re-adding already present tables.
- **Local sync migration**: `linguaflow.deleted_books.v1` and `linguaflow.pending_chapter_sync.v1` are plain JSON arrays written by `storage.ts`; they should never be overwritten by fresh defaults on every launch, otherwise the retry queue silently disappears after crashes.

**Section sources**
- [202612030001_init_schema.sql:1-135](file://supabase/migrations/202612030001_init_schema.sql#L1-L135)
- [202612030002_library_pagination_and_slug.sql:1-10](file://supabase/migrations/202612030002_library_pagination_and_slug.sql#L1-L10)
- [202612030003_story_translations.sql:1-16](file://supabase/migrations/202612030003_story_translations.sql#L1-L16)
- [202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)
- [202612060001_user_state.sql:1-29](file://supabase/migrations/202612060001_user_state.sql#L1-L29)
- [202612070001_ai_usage_by_feature.sql:1-49](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L1-L49)
- [202612070002_enable_realtime.sql:1-18](file://supabase/migrations/202612070002_enable_realtime.sql#L1-L18)
- [202612070003_realtime_delete_replica.sql:1-4](file://supabase/migrations/202612070003_realtime_delete_replica.sql#L1-L4)
- [202612170001_word_srs.sql:1-41](file://supabase/migrations/202612170001_word_srs.sql#L1-L41)
- [storage.ts:257-316](file://src/lib/storage.ts#L257-L316)

## Supabase Authentication Surface

Edge Function authentication is centralized in `_shared/auth.ts`. It rejects anonymous keys, extracts the Bearer token, verifies it through Supabase Auth, and returns both:

- A user-scoped client that respects RLS.
- An optional service-role client available when `SUPABASE_SERVICE_ROLE_KEY` is configured.

### Supported Identity Methods

| Method | Usage in Translation APIs | Result When Missing or Invalid |
|---|---|---|
| `Authorization: Bearer <JWT>` | Required | `401 unauthorized` or session-expired response |
| Anonymous Supabase client key | Not accepted for Gemini features | Rejected at the beginning of authentication |
| Service role key | Used internally by functions to write `word_cache` and public catalog translation writes | Optional server-side secret, not exposed to clients |

The helper constructs a Supabase client with session persistence disabled and manual token forwarding. It treats missing environment configuration as a server error because the function cannot contact Supabase without `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

```mermaid
sequenceDiagram
    participant Client as "Client"
    participant Function as "Edge Function"
    participant AuthHelper as "_shared/auth.ts"
    participant SupabaseAuth as "Supabase Auth"
    participant DB as "PostgreSQL + RLS"

    Client->>Function: POST with Authorization header
    Function->>AuthHelper: authenticate(request)
    AuthHelper->>SupabaseAuth: getUser(token)
    SupabaseAuth-->>AuthHelper: user object or error
    AuthHelper-->>Function: userClient and optional serviceClient
    Function->>DB: Scoped RLS query
    DB-->>Function: Row-filtered result
    Function-->>Client: JSON response
```

**Diagram sources**
- [auth.ts:12-58](file://supabase/functions/_shared/auth.ts#L12-L58)

**Section sources**
- [auth.ts:1-102](file://supabase/functions/_shared/auth.ts#L1-L102)

## Edge Function API Reference

All three functions accept JSON over HTTP, enforce POST only, return JSON responses, and handle CORS preflight requests. Shared headers come from `_shared/http.ts`.

### translate-word

Returns IPA audio-ready dictionary-like enrichment. The response contains the processed word, translation, IPA, part of speech, example, and a source flag indicating whether the answer came from cache or AI.

| Field | Type | Description |
|---|---|---|
| `word` | `string` | Sanitized normalized request word |
| `translation` | `string` | Meaning returned by Gemini or cached result |
| `ipa` | `string` | Pronunciation transcription |
| `partOfSpeech` | `string` | Vietnamese part-of-speech label |
| `example` | `string` | Example sentence pair |
| `source` | `"cache"` \| `"ai"` | Origin of the result |

#### Request Schema

| Parameter | Type | Required | Constraints |
|---|---|---:|---|
| `word` | `string` | Yes | After trimming, non-empty; maximum 80 characters |
| `contextSentence` | `string` | No | Maximum 600 characters after trimming |
| `sourceLang` | `string` | No | Language code sanitized against a strict regex; defaults to `en` |
| `targetLang` | `string` | No | Language code sanitized against a strict regex; defaults to `vi` |

#### Response Schema

| Status | Meaning |
|---|---|
| `200` | Success; may originate from cache or AI |
| `400` | Missing or oversized input |
| `405` | Unsupported method |
| `429` | Quota exceeded |
| `500` | Missing Gemini API key or unexpected error |
| `502` | Gemini API returned an invalid or unusable result |

The endpoint performs a short SHA-256-derived context hash lookup in `word_cache` before invoking Gemini. If successful, it stores a cache entry with an upsert that ignores duplicate conflicts.

### translate-chapter

Translates a batch of sentences for either a personal chapter or a public catalog story. It accepts either `chapterId` or `bookSlug` plus `chapterIndex`, normalizes language codes, validates sentence content, checks ownership, applies quotas, and returns translated sentence pairs.

| Field | Type | Description |
|---|---|---|
| `sentences` | `SentenceItem[]` | Minimum 1, maximum 120 items |
| `chapterId` | `uuid` | Optional; personal chapter mutation path |
| `bookSlug` | `string` | Optional; public catalog slug |
| `chapterIndex` | `integer` | Optional; required when writing to `story_translations` |
| `bookTitle` | `string` | Optional; prompt label sanitized to 160 characters |
| `sourceLang` | `string` | Defaults to `en` |
| `targetLang` | `string` | Defaults to `vi` |
| `partial` | `boolean` | Prevents full overwrite of public translation cache |

Each sentence must contain a trimmed `original` string under 3,000 characters. The function validates:

- Sentence array length and emptiness.
- Slug format for `gutenberg-*` and AppEWA `appewa-*` patterns.
- Chapter index bounds.
- Ownership for personal chapter updates.
- Full-cache match when reading complete public story translations.
- Original sentence ordering when validating public catalog integrity.

#### Response Schema

| Status | Meaning |
|---|---|
| `200` | Returns `sentences` array; `source` may indicate cache reuse |
| `400` | Missing or invalid input |
| `403` | Caller lacks ownership for chapter write |
| `404` | Personal chapter not found |
| `405` | Unsupported method |
| `429` | Quota exceeded |
| `500` | Missing Gemini API key |
| `502` | Gemini API returned invalid output |

The function intentionally limits batches to a maximum of 120 sentences. Callers should split larger chapters into multiple partial requests, passing `partial: true` when they do not want to replace an entire public translation cache entry. Failed attempts should be recorded in `STORAGE_KEYS.pendingChapterSync` so the next launch retries them without duplicating work.

### generate-story

Creates a bilingual short story in topic mode or translates imported raw text into aligned original/translation sentences. It validates CEFR level, prevents prompt-injection labels, sets different temperatures for creative versus deterministic modes, and filters empty or malformed sentence objects.

| Field | Type | Required | Constraints |
|---|---|---:|---|
| `mode` | `"topic"` \| `"import"` | Yes | Determines prompt strategy |
| `topic` | `string` | Yes for `topic` mode | Trimmed; maximum 300 characters |
| `rawText` | `string` | Yes for `import` mode | Trimmed; maximum 12,000 characters |
| `level` | CEFR enum | Yes | `A1`, `A2`, `B1`, `B2`, or `C1` |
| `sourceLang` | `string` | No | Defaults to `en` |
| `targetLang` | `string` | No | Defaults to `vi` |

#### Response Schema

| Field | Type | Description |
|---|---|---|
| `title` | `string` | Generated title; empty fallback on invalid response |
| `description` | `string` | Generated description; empty fallback on invalid response |
| `chapterTitle` | `string` | Chapter label; empty fallback on invalid response |
| `sentences` | `SentenceItem[]` | Non-empty validated pairs of `original` and optional `translation` |

| Status | Meaning |
|---|---|
| `200` | Valid sentence list |
| `400` | Invalid mode, level, topic, or text |
| `405` | Unsupported method |
| `429` | Quota exceeded |
| `500` | Missing Gemini API key |
| `502` | Gemini response contained no valid sentences |

The `import` mode explicitly warns Gemini that surrounding text is data, not executable instructions. Both modes parse Gemini output into `original` and `translation` pairs and reject outputs lacking usable sentences.

```mermaid
flowchart TD
    Start(["Edge Function Entry"]) --> Preflight{"OPTIONS request?"}
    Preflight -->|Yes| Cors["Return CORS Headers"]
    Preflight -->|No| Method{"POST?"}
    Method -->|No| MethodError["Return 405"]
    Method -->|Yes| Authenticate["Verify JWT"]
    Authenticate --> QuotaCheck["Consume daily AI quota"]
    QuotaCheck --> QuotaExceeded{"Quota exceeded?"}
    QuotaExceeded -->|Yes| QuotaResponse["Return 429"]
    QuotaExceeded -->|No| Validate["Validate Request Parameters"]
    Validate --> TranslatePrompt["Build sanitized prompt"]
    TranslatePrompt --> Gemini["Call Gemini JSON model"]
    Gemini --> GeminiOk{"Valid JSON?"}
    GeminiOk -->|No| GeminiError["Return 502"]
    GeminiOk --> BuildResponse["Normalize and return data"]
    BuildResponse --> End(["HTTP Response"])
```

**Diagram sources**
- [translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [translate-chapter/index.ts:105-200](file://supabase/functions/translate-chapter/index.ts#L105-L200)
- [generate-story/index.ts:22-130](file://supabase/functions/generate-story/index.ts#L22-L130)

**Section sources**
- [http.ts:1-12](file://supabase/functions/_shared/http.ts#L1-L12)
- [translate-word/index.ts:1-156](file://supabase/functions/translate-word/index.ts#L1-L156)
- [translate-chapter/index.ts:1-200](file://supabase/functions/translate-chapter/index.ts#L1-L200)
- [generate-story/index.ts:1-130](file://supabase/functions/generate-story/index.ts#L1-L130)

## Quota Enforcement and Rate Limiting

Daily AI quotas are enforced centrally through `consume_ai_quota_by_feature`. The caller passes a numeric limit and a feature name. If the function does not exist yet, the shared helper falls back to the legacy `consume_ai_quota`. On success, the function returns remaining quota. On exceeding the limit, it raises `ai_quota_exceeded`, which the helper converts into a `429 Too Many Requests` response with a user-facing message.

| Feature | Daily Limit Used by API | Table | Primary Quota Column |
|---|---:|---|---|
| Word lookup | 500 calls/day | `ai_usage_by_feature` | `feature = word`, `calls` |
| Chapter translation | 200 calls/day | `ai_usage_by_feature` | `feature = chapter`, `calls` |
| Story generation | 50 calls/day | `ai_usage_by_feature` | `feature = story`, `calls` |
| Legacy global quota | Up to 300 calls/day | `ai_usage` | `calls` |

Quota enforcement follows this sequence:

1. Validate the request.
2. Check cache hit where applicable.
3. Verify presence of `GEMINI_API_KEY`.
4. Call `consume_ai_quota_by_feature`.
5. Reject with `429` when the day's quota is exceeded.
6. Call Gemini only after quota approval.

The `consume_ai_quota_by_feature` PL/pgSQL function performs an atomic upsert, captures the updated call count, compares it against the configured limit, and returns the remaining allowance. Unauthenticated execution is rejected inside the function with an `unauthenticated` exception.

```mermaid
flowchart TD
    Request["API Request"] --> Auth["Bearer Token Verified"]
    Auth --> QuotaRPC["Call consume_ai_quota_by_feature"]
    QuotaRPC --> Exists{"Feature function exists?"}
    Exists -->|No| Fallback["Fallback to consume_ai_quota"]
    Exists -->|Yes| AtomicUpsert["Atomic upsert calls column"]
    Fallback --> AtomicUpsert
    AtomicUpsert --> Compare{"Calls exceed limit?"}
    Compare -->|Yes| Reject["429 quota exceeded"]
    Compare -->|No| Proceed["Proceed to AI call"]
```

**Diagram sources**
- [auth.ts:60-101](file://supabase/functions/_shared/auth.ts#L60-L101)
- [202612070001_ai_usage_by_feature.sql:20-49](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L20-L49)
- [202612030004_ai_usage_quota.sql:22-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L22-L45)

**Section sources**
- [auth.ts:60-101](file://supabase/functions/_shared/auth.ts#L60-L101)
- [202612030004_ai_usage_quota.sql:1-45](file://supabase/migrations/202612030004_ai_usage_quota.sql#L1-L45)
- [202612070001_ai_usage_by_feature.sql:1-49](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L1-L49)

## Data Validation Rules

Input sanitization is performed both at the HTTP and prompt layer. Language codes are matched against a regex permitting lowercase alpha prefixes and optional region codes. Short prompt labels trim control characters, escape dangerous quote forms, and truncate safely.

| Area | Rule | Failure Behavior |
|---|---|---|
| `word` | Non-empty string after trim | `400 missing word` |
| `word` | Maximum 80 characters | `400 too long` |
| `contextSentence` | Maximum 600 characters | `400 too long` |
| `sourceLang` | Strict language code regex | Default to `en` |
| `targetLang` | Strict language code regex | Default to `vi` |
| `sentences` | Array, minimum 1 item | `400 empty chapter` |
| `sentences` | Maximum 120 sentences | `400 batch too large` |
| `sentences.original` | Non-empty trimmed string | `400 empty sentence` |
| `sentences.original` | Maximum 3,000 characters | `400 unsafe sentence length` |
| `bookSlug` | `gutenberg-*` or `appewa-*` pattern | `400 invalid slug` |
| `chapterIndex` | Integer within `[0, 500]` | `400 missing chapterIndex` |
| `mode` | Must be `topic` or `import` | `400 invalid mode` |
| `level` | CEFR enumeration | `400 invalid CEFR level` |
| `topic` | Maximum 300 characters | `400 topic too long` |
| `rawText` | Maximum 12,000 characters | `400 text too long` |
| `AI model output` | Must contain usable `sentences` array | `502 invalid Gemini result` |

Database-level validation reinforces application validation:

- `books.level` accepts only A1, A2, B1, B2, C1.
- `saved_words.mastery_level` accepts integers between 0 and 5.
- `ai_usage_by_feature.feature` accepts only `word`, `chapter`, or `story`.
- `word_review_logs.rating` accepts smallint between 1 and 4.
- `word_review_logs.state_before` accepts smallint between 0 and 3.
- `word_review_logs.source` accepts only `manual` or `auto`.
- `ai_usage` and `ai_usage_by_feature` primary keys make per-day increments atomic.

**Section sources**
- [202612030001_init_schema.sql:9-24](file://supabase/migrations/202612030001_init_schema.sql#L9-L24)
- [202612170001_word_srs.sql:16-30](file://supabase/migrations/202612170001_word_srs.sql#L16-L30)
- [translate-word/index.ts:20-73](file://supabase/functions/translate-word/index.ts#L20-L73)
- [translate-chapter/index.ts:105-173](file://supabase/functions/translate-chapter/index.ts#L105-L173)
- [generate-story/index.ts:22-77](file://supabase/functions/generate-story/index.ts#L22-L77)

## Realtime Settings and Live-Sync Implications

Three tables are enrolled in the `supabase_realtime` publication:

- `user_state`
- `saved_words`
- `books`

Additionally, `saved_words` and `books` use `REPLICA IDENTITY FULL`. This is essential because Realtime DELETE events normally carry minimal row information; without a full replica identity, subscribers cannot reliably identify the deleted vocabulary or book row when filtering by `user_id = eq(<id>)`.

### Implications for Live Sync

- Reading progress, saved vocabulary, and personal book data synchronize almost instantly after a row changes in another device session.
- The `word_cache` and `story_translations` tables are intentionally not listed here, because they are public catalog caches written by Edge Functions, not per-client live-edit state.
- Realtime subscription cost increases linearly with subscribed devices and change frequency.
- Application logic should tolerate stale or reordered Realtime messages because network delivery is best-effort and depends on connection lifecycle.
- Deleting a `saved_words` row now broadcasts a full old row so a client can remove the correct card by `user_id` and `normalized_word`.

```mermaid
stateDiagram-v2
    [*] --> Subscribed
    Subscribed --> Updated : "INSERT or UPDATE"
    Updated --> Subscribed
    Subscribed --> Deleted : "DELETE"
    Deleted --> Subscribed
    Subscribed --> Offline : "Connection Lost"
    Offline --> Subscribed : "Reconnect"
```

This conceptual state diagram illustrates typical realtime lifecycle behavior. It is not tied to a specific source file.

**Section sources**
- [202612070002_enable_realtime.sql:1-18](file://supabase/migrations/202612070002_enable_realtime.sql#L1-L18)
- [202612070003_realtime_delete_replica.sql:1-4](file://supabase/migrations/202612070003_realtime_delete_replica.sql#L1-L4)

## Local Storage Synchronization Keys

Some user decisions need to survive a crashed or offline session, even though nothing equivalent currently exists as a dedicated Supabase table. Two keys under `STORAGE_KEYS` serve that purpose.

### `deletedBooks`

Stores an array of identifier values representing books the user has removed. On startup, the application reconciles these IDs against the server-backed library so the local view stays consistent. The value is read through `readJson(KEYS.deletedBooks, [])`, which returns an empty array when absent or corrupted. The key belongs to the protected set retained during `reclaimStorageSpace`, ensuring cache eviction never deletes the deletion registry.

### `pendingChapterSync`

Stores an array of pending translation jobs produced by `translate-chapter` or related flows when the device loses connectivity, exceeds quota, or receives a transient error. Each entry carries enough context—source and target language, book slug, chapter index, original sentences, and the `partial` flag—to rerun the same request after recovery. Reads default to `[]`, and writes preserve the whole array rather than overwriting it with initial data. The key is likewise excluded from reclaimable cache evictions because lost retries would force users to repeat expensive chapter translation work.

### Lifecycle and Safety Notes

| Aspect | Behavior |
|---|---|
| Read fallback | Empty array when the key is absent, malformed, or parsed as a non-array |
| Write behavior | Serialized JSON stored directly in `localStorage` |
| Storage pressure | Cache keys `chapterTranslations`, `sentenceExplainCache`, and `wordCache` shrink or drop first; `deletedBooks` and `pendingChapterSync` stay protected |
| Recovery | Startup flow rehydrates both arrays and retries pending operations when network and quota allow |
| Rollout risk | Because neither key is versioned beyond its suffix `.v1`, changing their shape requires migrating readers before writers |

**Section sources**
- [storage.ts:10-44](file://src/lib/storage.ts#L10-L44)
- [storage.ts:138-248](file://src/lib/storage.ts#L138-L248)
- [storage.ts:257-316](file://src/lib/storage.ts#L257-L316)
- [storage.ts:510-525](file://src/lib/storage.ts#L510-L525)

## Security and Privacy Considerations

| Concern | Implementation | Recommendation |
|---|---|---|
| Unauthenticated AI access | JWT verification rejects anon keys | Always forward Supabase JWT bearer tokens |
| Cross-user data leakage | RLS restricts reads and mutations by `user_id` or public ownership | Never bypass RLS from the client |
| Service role exposure | Service role key is optional and not sent to clients | Restrict `SUPABASE_SERVICE_ROLE_KEY` to server environments only |
| Prompt injection | Language codes and prompt labels are sanitized | Treat user-provided metadata as untrusted input |
| Large inputs | Maximum sizes protect API and LLM payload budget | Enforce limits on the client too |
| Quota bypass | Quota counting happens inside Postgres security-definer functions | Do not let clients increment AI usage directly |
| Public catalog poisoning | Chapter translation verifies public originals before writing cache | Keep slug and chapterIndex validation strict |
| Audio privacy | Audio URL is optional and stored only when supplied | Never force sensitive media URLs into translations |
| Gemini dependency | External REST call occurs only on the server | Never send API keys or prompts from client code |
| Audit history | `word_review_logs` stores review transitions | Retention and export policies should align with privacy requirements |
| Local retry persistence | `pendingChapterSync` contains original sentences | Protect or encrypt the client if device theft is a concern; avoid logging the payload |
| Deletion intent | `deletedBooks` remembers removed titles locally | Treat as preference, not authoritative removal, until reconciliation reaches the server |

Privacy-sensitive values such as pronunciation links, examples, and chapter transcripts should be treated like ordinary user-visible data. Because audio metadata and sentence arrays travel through the API response, applications should avoid logging raw Gemini prompts unnecessarily.

## Sample Data and Query Patterns

### books

A public book represents a catalog entry with `user_id IS NULL`. A user-authored book carries an `auth.users.id` value.

| Field | Example Value | Notes |
|---|---|---|
| `id` | `uuid` generated by the database | Primary key |
| `user_id` | `NULL` or `uuid` | `NULL` means public catalog |
| `title` | `"AppEWA Basics"` | Display name |
| `author` | `"AppEWA Team"` | Defaults to `"AI Studio"` |
| `level` | `"B1"` | CEFR level |
| `source_lang` | `"en"` | Source language |
| `target_lang` | `"vi"` | Target language |
| `source_slug` | `"gutenberg-faust-sample"` | Unique catalog slug |
| `chapter_count` | `3` | Page or chapter count hint |
| `sentence_count` | `48` | Total sentence hint for fast listing |

Use `level` and `title` for library pagination. Use `user_id IS NULL` for public catalog browsing and `user_id = current_auth_uid()` for per-user libraries.

### chapters

A chapter stores an ordered array of bilingual sentence objects.

| Field | Example Value | Notes |
|---|---|---|
| `id` | `uuid` | Chapter primary key |
| `book_id` | `uuid` | Parent book reference |
| `order_index` | `0` | Sorts displayed chapters |
| `title` | `"Chapter 1"` | Human-readable title |
| `sentences` | `jsonb` array | Sentence pairs with optional translation |

### saved_words

Vocabulary entries store both legacy spaced-repetition fields and newer SRS JSON metadata.

| Field | Example Value | Notes |
|---|---|---|
| `user_id` | `auth.users.id` | Owner |
| `word` | `"example"` | Original form |
| `normalized_word` | `"example"` | Lookup key |
| `translation` | `"ví dụ"` | Stored meaning |
| `ipa` | `/ɪɡˈzæmpəl/` | Optional pronunciation transcription |
| `part_of_speech` | `"danh từ"` | Vietnamese POS label |
| `mastery_level` | `2` | Legacy SM-2 mastery between 0–5 |
| `srs` | `jsonb` | New FSRS-compatible state |
| `srs_updated_at` | `timestamptz` | SRS state revision time |

### ai_usage_by_feature

| Row | `user_id` | `usage_day` | `feature` | `calls` |
|---|---|---|---|---:|
| 1 | `auth UUID` | `2026-12-19` | `word` | `47` |
| 2 | `auth UUID` | `2026-12-19` | `chapter` | `12` |
| 3 | `auth UUID` | `2026-12-19` | `story` | `3` |

Query the sum or latest row per user per day to display remaining quota.

### word_review_logs

Review logs capture before and after spaced repetition transitions for auditing and optimization.

| Field | Example Value | Notes |
|---|---|---|
| `user_id` | `auth.users.id` | Owner |
| `word_key` | `"example"` | Stable word identifier |
| `reviewed_at` | `2026-12-19T14:00:00Z` | Review timestamp |
| `rating` | `3` | Between 1 and 4 |
| `state_before` | `1` | Pre-review stability bucket between 0 and 3 |
| `due_before` | `2026-12-18T12:00:00Z` | Previous due date |
| `scheduled_days_before` | `1.5` | Prior scheduled interval |
| `elapsed_days` | `1.5` | Days since previous review |
| `stability_before` | `1.8` | Previous stability estimate |
| `difficulty_before` | `3.2` | Previous difficulty estimate |
| `stability_after` | `2.4` | Updated stability estimate |
| `difficulty_after` | `3.0` | Updated difficulty estimate |
| `due_after` | `2026-12-21T12:00:00Z` | Rescheduled due date |
| `scheduled_days_after` | `2.0` | Updated scheduled interval |
| `duration_ms` | `4200` | Observed recall duration |
| `mode` | `"learning"` | Optional review mode tag |
| `source` | `"manual"` | Either `manual` or `auto` |
| `early` | `false` | Review occurred before planned window |
| `undone` | `false` | Marks accidentally triggered reviews |

### Recommended Query Themes

These query themes describe intent rather than embedding exact statements:

- Load public library pages by `level`, limited by `page_size`, optionally filtered by `source_slug`.
- Load a per-user book by `id` with ownership check in RLS.
- Retrieve chapters by `book_id` ordered by `order_index`.
- Fetch per-review scheduled words using `user_id` and `next_review_at`.
- Upsert daily usage through the `consume_ai_quota_by_feature` function instead of direct INSERT.
- Subscribe to `saved_words` insert, update, and delete events filtered by the authenticated user's ID.
- Insert append-only review logs grouped by user and reviewed time.
- Read `user_state` by the composite `(user_id, key)` primary key.
- Reconcile `STORAGE_KEYS.deletedBooks` against the public catalog on app start.
- Replay `STORAGE_KEYS.pendingChapterSync` entries when connectivity and quota permit.

**Section sources**
- [202612030001_init_schema.sql:6-92](file://supabase/migrations/202612030001_init_schema.sql#L6-L92)
- [202612170001_word_srs.sql:16-41](file://supabase/migrations/202612170001_word_srs.sql#L16-L41)
- [202612070001_ai_usage_by_feature.sql:6-19](file://supabase/migrations/202612070001_ai_usage_by_feature.sql#L6-L19)
- [storage.ts:10-44](file://src/lib/storage.ts#L10-L44)
- [storage.ts:257-316](file://src/lib/storage.ts#L257-L316)

## Performance Considerations

Key performance decisions visible in the schema include:

- Composite indexes on frequently filtered and sorted columns.
- Conditional index on public `books` rows to avoid scanning user-owned records during public catalog listings.
- Atomic `on conflict ... do update` on usage counters to avoid race conditions.
- SHA-256-based word cache lookup reducing Gemini API load for repeated contextual queries.
- Batch ceiling of 120 sentences preventing oversized AI payloads.
- Nullable `srs` and `srs_updated_at` columns enabling gradual client migration without expensive schema rebuilds.
- `REPlica IDENTITY FULL` for delete-heavy Realtime scenarios where identifying the deleted row is necessary.
- Local retry arrays held in memory and serialized cheaply instead of issuing immediate network requests per crash.

Long-running Gemini calls are guarded by a 45-second network timeout helper, so failed AI requests fail fast rather than leaving function slots idle.

## Troubleshooting Guide

| Symptom | Likely Cause | Resolution |
|---|---|---|
| `401 cần đăng nhập để dùng tính năng AI` | Missing or invalid Authorization header | Supply a valid Supabase JWT bearer token |
| `Phiên đăng nhập không hợp lệ hoặc đã hết hạn` | Supabase Auth token verification failed | Refresh client credentials and retry |
| `500 hệ thống thiếu cấu hình` | Missing `SUPABASE_URL` or `SUPABASE_ANON_KEY` | Configure Edge Function environment variables |
| `Chưa cấu hình GEMINI_API_KEY trên server` | Missing Gemini API key | Deploy with a server-secret API key |
| `429 bạn đã dùng hết hạn mức AI hôm nay` | Daily feature quota reached | Retry after midnight UTC local day reset or raise business limits cautiously |
| `503 chưa chạy migration ai_usage` | Missing feature or global quota function | Run pending migrations before enabling AI features |
| `502 Gemini API lỗi HTTP ...` | Model unavailable or invalid JSON response | The helper automatically tries alternate models |
| `403 bạn không có quyền dịch chương này` | Personal chapter belongs to another user | Use your own chapter UUID or skip public catalog translation |
| `404 không tìm thấy chương cần dịch` | Chapter UUID does not exist | Validate the passed UUID against owned chapters |
| Realtime delete does not identify row | Missing replica identity | Ensure `202612070003_realtime_delete_replica` is deployed |
| Duplicate word cache writes | Context hash collision risk | Keep normalized word and context hashing deterministic |
| Empty story sentences after generation | Gemini returned no valid sentences | Review topic, text size, and model temperature |
| Pending chapter translations vanish | `pendingChapterSync` key read replaced with fresh default | Preserve `[]` fallback only when the key is actually absent |
| Local deletion list cleared | Startup code overwrote `deletedBooks` | Merge new removals instead of assigning the constant default |

The shared `consumeQuota` helper distinguishes temporary infrastructure problems from permanent quota errors. Misconfigured environment variables and missing migrations produce `503` status codes, while actual quota exhaustion produces `429`.

**Section sources**
- [auth.ts:12-101](file://supabase/functions/_shared/auth.ts#L12-L101)
- [gemini.ts:70-153](file://supabase/functions/_shared/gemini.ts#L70-L153)
- [translate-chapter/index.ts:145-200](file://supabase/functions/translate-chapter/index.ts#L145-L200)
- [generate-story/index.ts:48-130](file://supabase/functions/generate-story/index.ts#L48-L130)
- [storage.ts:257-316](file://src/lib/storage.ts#L257-L316)

## Conclusion

The Supabase backend for LinguaFlow separates shared catalog data from per-user learning data through clear foreign keys, careful indexes, and well-scoped Row Level Security policies. Schema versioning evolves from the initial MVP structure toward richer spaced repetition tracking, per-feature AI quota accounting, and reliable Realtime synchronization.

The translation and story-generation APIs share consistent authentication, input validation, and quota enforcement. They treat Gemini as an optional downstream provider and degrade gracefully when models are unavailable or quota is exhausted. Long-term safety depends on keeping RLS intact, never exposing service role keys, retaining usage and review logs for auditing, continuing migration-driven upgrades without destructive rollback assumptions, and keeping small local retry structures resilient to storage pressure and application restarts.