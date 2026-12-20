# Research Notes & Product Roadmap

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [docs/oss-research/README.md](file://docs/oss-research/README.md)
- [docs/oss-research-v2/README.md](file://docs/oss-research-v2/README.md)
- [docs/appewa-ui-spec.md](file://docs/appewa-ui-spec.md)
- [docs/appewa-analysis.md](file://docs/appewa-analysis.md)
- [docs/ewa-parity.md](file://docs/ewa-parity.md)
- [docs/features.md](file://docs/features.md)
- [docs/shadowing-recording-research.md](file://docs/shadowing-recording-research.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [How Evidence Is Collected](#how-evidence-is-collected)
3. [Ecosystem Landscape](#ecosystem-landscape)
4. [Deep Learning Findings — Version 0.36.0](#deep-learning-findings--version-0360)
5. [Feature Parity With the Reference App](#feature-parity-with-the-reference-app)
6. [Research-to-Roadmap Flow](#research-to-roadmap-flow)
7. [Planned Releases — Version 0.37.0](#planned-releases--version-0370)
8. [Shadowing Recording Research](#shadowing-recording-research)
9. [Design Specification Against the Reference App](#design-specification-against-the-reference-app)
10. [Implementation Status Summary](#implementation-status-summary)
11. [Risks, Constraints & Next Steps](#risks-constraints--next-steps)
12. [Conclusion](#conclusion)

## Introduction

This document aggregates LinguaFlow’s OSS research notes, product design comparison, feature history, and forward-looking roadmap into one reference. It is organized by research theme rather than by publication date, because each theme answers the same practical question: *which research finding drove which implemented or planned feature?*

LinguaFlow is a bilingual reader with spaced repetition, practice games, lessons, a writing tutor, and a local-first study graph. The reference application it mirrors closely is **Appewa (EWA)**, whose web bundle, network traffic, course layout, game library, dialogue sets, and glossary were captured before most research was written. Three layers of documentation support every decision:

- **EWA baseline:** `appewa-analysis.md` inspects the published bundle and live requests; `appewa-ui-spec.md` measures typography, spacing, and component sizes directly from the logged-in interface.
- **OSS research round 1:** `docs/oss-research/README.md` catalogs roughly 68 referenced repositories, analyzes ~25 at code level, and produces six focused reports.
- **OSS research round 2:** `docs/oss-research-v2/README.md` re-baselines v0.36.0, validates what was implemented, introduces new repositories, and defines the v0.37.0 P0–P2 roadmap.
- **Product control:** `docs/ewa-parity.md`, `docs/features.md`, and the Design Decisions section of `README.md` record what exists today, how it differs from EWA by choice, and how research becomes shipping work.

The central conclusion is consistent across both research rounds. LinguaFlow already covers more surface area than any single OSS project it was compared against—bilingual books, dual-mode audio, offline dictionary lookup, courses, games, flashcards, and mobile packaging—but its core weakness has remained **the depth of individual language skills**: word states beyond “saved”, variant lemma lookups, sentence-level output feedback, per-character spelling feedback, and a scheduler strong enough to turn those signals into a plan. Round 1 prioritized those gaps; round 2 closed several while identifying Tutor ↔ SRS integration, personal retention modeling, data durability, content import, and placement diagnostics as the next highest-value work.

[No sources needed since this section summarizes the purpose of the aggregated notes without analyzing specific files.]

## How Evidence Is Collected

### CDP Network Pass Through 16 Screens

The deepest technical evidence in `appewa-analysis.md` comes from running the real Appewa web app, opening its library and reader, and driving its 16 navigable screens with CDP `Network` capture. For each screen, the pass records:

- Request paths and versioned hosts.
- Session header format (`X-Session-Id`, platform identifiers, timezone, language).
- Library catalogue response shape.
- Two-step book content retrieval (`/books/{id}?variant=reader` returning metadata plus a remote ZIP bundle of JSON sentence slices).
- Sentence model fields: indexed token list, character anchors (`textStart` / `textEnd`), translation, IPA, audio URL, examples, playmap ranges, and Markdown-based heading markers.
- Event-log synchronization for progress between client and server.
- Course roadmap structure: sections, units, lessons, exercise payloads grouped by type and layout family.

That single network pass allowed the author to distinguish genuinely observed behavior from assumptions about a React Native Web bundle. It also established why certain EWA behaviors should not be copied exactly: the entire book is stored as a continuous sentence line, chapter markers exist only as inline headings rather than separate chapters, audio is a single file keyed by playmap, and interactive exercises are carried inside `result.exercises[]`. Replicating the UI layer was therefore more important than replicating its internal indexing.

### Matching API Traffic to Bundle Clients

Rather than guessing from DOM class names, the researcher extracted path fragments from `_expo/static/js/web/__common-*.js`, matched them to route patterns, opened representative routes in the browser, and enabled CDP Network tracking while navigating 16 EWA screens. Each request was then classified as either an observed live request or a speculative one. This produced the parity matrix used throughout `docs/ewa-parity.md`: where EWA and LinguaFlow agree, where they overlap partially, where a feature is absent, and where a gap reflects an intentional cost or infrastructure trade-off.

### Read-Only Research Method

Both research reports emphasize methodological boundaries. Evidence is collected from GitHub code, commit-linked source snapshots, repository READMEs, architecture descriptions, migration schemas, package manifests, and public network traffic. The first round explicitly does not run benchmarks or modify the target applications; star counts, licenses, and recent commits are timestamps taken on the survey date and are not treated as quality guarantees. Performance claims remain unverified unless a note states otherwise, and the v0.37.0 report repeats this discipline even after nine of eleven round-1 actions were coded into v0.36.0.

```mermaid
flowchart TD
    Start(["Research Baseline"]) --> Bundle["Analyze published EWA web bundle"]
    Bundle --> Routes["Extract routes and client modules"]
    Routes --> Auth["Log in and enable CDP network recording"]
    Auth --> Navigate["Navigate 16 EWA screens deliberately"]
    Navigate --> Match["Match requests to extracted clients"]
    Match --> Model["Document API envelope, catalogue, book, sentence, exercise, sync shapes"]
    Model --> Compare["Compare to existing LinguaFlow modules"]
    Compare --> Decision{"Implemented, planned, or intentionally omitted?"}
    Decision -->|Implemented| Feature["Link to src, scripts, tests, and changelog"]
    Decision -->|Planned| Roadmap["Record scope, risk, and dependency"]
    Decision -->|Omitted| Rationale["Document host, cost, or UX reason"]
```

**Diagram sources**
- [docs/appewa-analysis.md:21-52](file://docs/appewa-analysis.md#L21-L52)
- [docs/appewa-analysis.md:79-104](file://docs/appewa-analysis.md#L79-L104)
- [docs/ewa-parity.md:1-14](file://docs/ewa-parity.md#L1-L14)

**Section sources**
- [docs/appewa-analysis.md:7-20](file://docs/appewa-analysis.md#L7-L20)
- [docs/appewa-analysis.md:53-78](file://docs/appewa-analysis.md#L53-L78)
- [docs/appewa-analysis.md:201-226](file://docs/appewa-analysis.md#L201-L226)

## Ecosystem Landscape

Round 1 organizes competitors and helpers into three groups rather than a flat ranking.

### Bilingual Reading Projects Closest to LinguaFlow

The strongest comparisons come from apps that store texts, let learners mark unknown words, compute coverage, and optionally push results outward. Lute exposes term status values and multi-word Aho–Corasick lookup; Lector implements seven known-word states, a “mark remaining” operation with Undo, cloze-to-known transitions, LCS-based dictation, offline queues, and last-writer-wins sync; LinguaCafe runs Python spaCy lemmatization with day-weighted SRS scheduling; Readest provides inline CEFR-aligned WordLens lookups, candidate generation including lemma and normalization, occurrences merging, and per-user vocab states; LingKuma colors unknown words by CSS Custom Highlight, groups unknown words inside a sentence, and uses WebDAV; everyone-can-use-english stores lookup history and context; HugoFara’s learning-with-texts formalizes the coverage formula used elsewhere. Fushi and koodo-reader contribute media-first and multi-source dictionary concepts, while Ovid preserves HTML structure and XPath alignment.

For LinguaFlow, these projects prove three things. First, a static catalogue plus lazy-loaded book JSON is a viable alternative to an always-on course backend. Second, a small set of clearly labeled statuses—unknown, saving, reviewed, mastered, ignored—communicates more value than exact terminology. Third, coverage calculations must be grounded in real tokens and lemmas rather than raw string match counts.

### Listening, Speaking, Mining, and Tutor Projects

Echo Loop presents a structured four-stage loop: intensive listening, followed-by shadowing, blind repeat, and free retelling—with staggered review intervals and a rubric-driven retell stage. asbplayer and Yomitan show browser-assisted mining workflows and deinflection strategies that do not require a server. earthworm types whole sentences, scores each word, allows a “Fix mode” retry cycle, and surfaces suggestions after repeated mistakes. qwerty-learner offers immediate per-character comparison, persistent letter-mistake records, error books, and drill-friendly display modes. designfuchen/word-atlas pairs FSRS-6 scheduling, time-and-hint-aware ratings, retry windows, LCS diffs, UK/US normalization, and CSV export.

Tutor research converges around contracts rather than prompts. dialekt enforces register and CEFR classification; sprigo validates input/output with JSON schema and adds add/update/forget memory; LexiLingo adopts answer-first behavior and allows at most one error per turn; nihongo-dojo layers fact memory with compaction. Speech assessment remains expensive: OpenPronounce hosts Wav2Vec2 checkpoints larger than 1 GB per model, while pronunciada delivers a ~52 MB WASM option across ten languages. Shadowing-only tools such as TideSparrow/shadowing-english record PCM, bound recordings, compare waveforms, and delete temporary assets. EchoTalk, DashPlayer, Mimora, everyone-can-use-english, and shadowing-english separately solve stream reuse, MIME selection, silence limits, take replacement, and micro-error isolation—issues LinguaFlow’s recorder research later consolidated.

### Libraries and Data Used Directly

Two research findings depend on third-party libraries rather than custom implementations:

- `open-spaced-repetition/ts-fsrs` supplies versions 3 through 7 of the FSRS algorithm; version 5.4.2 bundles ~6.7 KB gzipped, depends on nothing at runtime, and can be selected independently of other packages.
- `st3v3nmw/obsidian-spaced-repetition` demonstrates converting SM-2 cards into FSRS shape, providing a migration pattern rather than a storage format.

Behavioral baselines still come from mature implementations: Anki and Anki-Android define expectations for rating labels, undo behavior, steps, fuzz, daily caps, and user feedback; Free Spaced Repetition Scheduler supplies theoretical definitions.

Round 1’s final recommendation is explicit about what *not* to build immediately. Browser extensions, local LLMs, offline speech-to-text, phoneme-scoring models, coin streak leaderboards, and self-hosted stacks modeled on LinguaCafe or Lector were rejected because they raise server, privacy, bundle size, or complexity costs far above the marginal benefit relative to LinguaFlow’s current strengths.

```mermaid
graph TB
    subgraph "Reference App"
        EWA["Appewa Web + Mobile"]
        EWA_API["EWA API + CDN"]
    end

    subgraph "OSS Reading Layer"
        Lute["Lute"]
        Lector["Lector"]
        Readest["Readest"]
        LingKuma["LingKuma"]
    end

    subgraph "Skill Layer"
        EchoLoop["Echo Loop"]
        Earthworm["Earthworm"]
        WordAtlas["Word Atlas"]
        Qwerty["QWERTY Learner"]
    end

    subgraph "Scheduler"
        TsFsrs["ts-fsrs"]
        AnkiBase["Anki Behavior"]
    end

    subgraph "LinguaFlow Implementation"
        Catalog["Static Catalog"]
        Reader["Reader"]
        SRS["FSRS Engine"]
        Practice["Practice Features"]
    end

    EWA --> EWA_API
    EWA_API --> Catalog
    EWA_API --> Reader
    Lute --> Reader
    Lector --> Reader
    Readest --> Reader
    LingKuma --> Reader
    EchoLoop --> Practice
    Earthworm --> Practice
    WordAtlas --> SRS
    Qwerty --> Practice
    TsFsrs --> SRS
    AnkiBase --> SRS
```

**Diagram sources**
- [docs/oss-research/README.md:108-245](file://docs/oss-research/README.md#L108-L245)
- [docs/appewa-analysis.md:21-52](file://docs/appewa-analysis.md#L21-L52)

**Section sources**
- [docs/oss-research/README.md:1-30](file://docs/oss-research/README.md#L1-L30)
- [docs/oss-research/README.md:108-245](file://docs/oss-research/README.md#L108-L245)

## Deep Learning Findings — Version 0.36.0

Version 0.36.0 is described as a read-only evaluation of the baseline before round 2 added further planning. Nine of eleven round-1 proposals had code present at the time of review, but only their presence—not production correctness—was confirmed by source inspection. The remaining gaps shaped the v0.37.0 proposal.

### Word States and Coverage

The reader previously highlighted saved words without distinguishing “known,” “ignored,” or partial knowledge, and without reporting what percentage of a book was actually covered. Round 1 proposed borrowing Lute and Lector status buckets and adding a “mark remaining as known” action with Undo. By v0.36.0, the intended outcome is visible: touched words acquire save and ignore flags, known words stop being highlighted while active words stay underlined, the outline shows known-percentage information, marking unknown words can be undone, and lookup attempts lemma hints when exact keys fail.

Coverage itself depends on accurate lemmas. The EWA dataset normalizes plural and verb forms into base lemmas within `Sentence.words`; coverage measured from that normalized token list reaches roughly 94.31% of tokens, raising dictionary coverage from 83.9% to about 94.8%. Offline wordfreq top-50k assets together with precomputed book statistics enable a “just right” suggestion band of 95–98%, which matches many corpus-derived recommendations in the OSS reading literature.

Because coverage and word-state logic sit next to each other, a bug in one immediately affects the other. Lemma lookup should preserve exact-match priority, and `isSaved` should compare normalized forms consistently. Storage migration is required whenever key shape changes.

### Dictation as Sentence Output Training

Dictation addresses the gap between recognition and production. Existing games cover isolated vocabulary, but sentence-level output requires capturing typed text, comparing it to the target at word granularity, highlighting errors without overwhelming the learner, and allowing targeted retries.

The chosen flow accepts five sentences, hides text, permits up to three listens, supports 0.75×, 1×, and 1.25× speed, computes per-word LCS-style matching, and—below a 75% threshold—enters Fix mode where only wrong words must be retyped. End-of-session results write missed words into the vocabulary notebook, turning passive recognition into actionable recall.

The design avoids full grammar scoring because reliable off-device grammar correction is costly, whereas per-word matching and selective retry are observable, debuggable, and cheap to test.

### FSRS-6 Transition

The original SM-2 simplification used two buttons and did not record reviews; mastery level 3 words were excluded from due-word computation permanently. That made newly learned words eligible once, then removed them from scheduling entirely—a serious learning regression.

Replacing it with `ts-fsrs@5.4.2` introduces four rated buttons, a local review log capped at 5,000 entries, migration from SM-2 card state, a Supabase mirror table for review logs, and synchronization of SRS update timestamps. Retention curves changed meaningfully: short example chains move from approximately 3 → 8 → 22 days stopping afterward toward 3 → 14 → 57 → 180 days while continuing review.

Migration safety is critical. Any change to master thresholds, interval calculations, or duplicate-card detection needs unit tests alongside schema migration validation. The long-term risk is data drift: logs older than the limit cannot reconstruct future parameters, so early migration timing matters.

### Shadowing Reports

Shadowing previously returned only basic score and word match. The v0.36.0 report proposes aligning recognized words to target lemmas and publishing four metrics: word match completeness, pronunciation standardness, fluency, and pace, plus weak words and spoken speed. The limitation is stated carefully: these are estimates derived from recognized speech tokens, not phoneme-level pronunciation scores. Calling the feature a pronunciation grade before phonetic modeling would mislead users.

The implementation path keeps speech-as-a-service outside the scoring function and treats recognition output as input to a metric calculator. Test files exist for both the recorder and listening practice pipeline, so the metrics layer can be unit-tested without a microphone.

### Tutor Contract and Spell Feedback

The initial tutor prompt asked Gemini for a score, feedback text, and improved form. The v0.36.0 improvement replaces an open prompt shape with a validated contract: invariant CEFR and register, at most one primary correction per turn, corrected/original/explanation/type fields, optional note, structural validation, clamping of arrays, and one retry attempt when required fields are missing.

Spell feedback similarly moves from an equal-check after pressing Enter to per-character comparison with answer difference highlighting and accepted British/American variants. This reduces false negatives for common dialect differences while preserving strict equality for the target answer.

### Frequency, Difficulty, and Word Families

Frequency and difficulty are separated deliberately. Word frequency answers “how commonly is this word used?”; difficulty answers “how hard is this text for a given learner?” They can correlate, but coverage, lexical diversity, Flesch–Kincaid readability, and known-token overlap provide distinct signals.

Precomputing book-level tokens, unique types, Flesch–Kincaid score, Flesch Reading Ease, and known-token coverage for 1,985 books enables shelf sorting. Combined with Zipf-ranked word probability, it supports a Just-Right filter in the library and a difficulty chip in book detail views. Word-family data sits beside frequency rather than replacing it: knowing that a studied word has 12 close neighbors is useful for review selection, but those neighbors must not be confused with the target item.

### Anki Export

Exporting from vocabulary to Anki avoids server dependencies by producing tab-separated files. The proposed workflow lets users inspect and edit mined words, preview meanings, contexts, and tags, generate a six-column TSV with a supported separator line and tags in column 6, copy instead of download, and prevent duplicates using a locally persisted `mined` marker.

Later expansion into AnkiConnect may add audio clips and conflict resolution, but the baseline is intentionally minimal: vocabulary list to TSV with human review before import.

```mermaid
flowchart TD
    Input["Dictation Input"] --> Hidden["Target Text Hidden"]
    Hidden --> Listen["Listen Up To 3 Times"]
    Listen --> Type["Type Response"]
    Type --> Match["Per-Word LCS Match"]
    Match --> Score{"Above 75%?"}
    Score -->|Yes| Review["Show Corrections"]
    Score -->|No| Fix["Fix Mode: Wrong Words Only"]
    Fix --> Recheck["Retype Selected Words"]
    Recheck --> Match
    Review --> Save{"New Missed Words?"}
    Recheck --> Save
    Save -->|Yes| AddVocab["Add to Vocabulary Notebook"]
    Save -->|No| Done(["End Session"])
    AddVocab --> Done
```

**Diagram sources**
- [docs/oss-research/README.md:31-56](file://docs/oss-research/README.md#L31-L56)

**Section sources**
- [docs/oss-research/README.md:31-56](file://docs/oss-research/README.md#L31-L56)
- [docs/oss-research/README.md:69-100](file://docs/oss-research/README.md#L69-L100)

## Feature Parity With the Reference App

Parity is tracked per screen or functional group. Symbols indicate whether LinguaFlow fully implements an EWA capability, partially implements it, lacks it, or omits it intentionally.

### Fully Implemented

Many learning and tracking surfaces are present and usable:

- Course roadmap covering 19 sections and 1,608 lessons.
- Interactive lesson rendering for eight supported exercise kinds.
- Mistake review with up to 20 sentences drawn from the six most recent incomplete lessons.
- Lesson refresh keeping the best achieved score.
- Library browsing with 1,985 books, shelves, favorites, and Continue Reading.
- Bilingual reader with per-sentence audio, offline dictionary lookup, and tap-to-look-up.
- Full game collection: Memento, Word Race, Duelling, Snake, Spin It, Word Corn, Pairfect.
- Wordcraft syllable assembly.
- 105 personality dialogues totaling 653 turns.
- AI tutor with six Vietnamese-localized scenarios and 34 EWA topics.
- Vocabulary notebook with filtering, SRS review, and detail view.
- EWA-style vocabulary training mixing four question styles.
- Theme-based word sets from Memento.
- CEFR-distributed dictionary learning decks.
- Dictionary with IPA, part-of-speech meanings, definitions, examples, images, and pronunciation.
- Coin shop, daily challenge, achievements, ranks, and statistics.
- Course progress synchronization through `user_state` with read-write replication.
- Profile and settings including account controls, voice, interface, proficiency, nickname, avatar, and learning reminder.
- In-app evaluation prompt after thirty minutes of use.

### Partially Implemented

Three areas need extension:

- **Interactive lessons** expose eight kinds through UI, leaving roughly 374 exercises classified as `judgeFromPassage` or `writeStudiedFromText` without rendering code.
- **Onboarding** asks for proficiency and goals, while EWA additionally captures native and target languages.
- **Rating endpoint** integrates an in-app prompt; payment-related endpoints exist in EWA but are not mirrored.

### Intentionally Omitted

Several EWA features require paid infrastructure, social networking, or backend capabilities beyond LinguaFlow’s scope:

- Subscription pricing and upsell flows.
- Friends, global leaderboards, and real-time multiplayer dueling.
- OS-level push notifications, replaced by an in-app reminder banner.
- Choosing additional native or target languages while the current catalog targets English and Vietnamese.

The overall conclusion for parity is that LinguaFlow reproduces the majority of *learnable* EWA content and interaction types while deferring revenue, social, and system notification features. The remaining content gaps are narrow: mostly unsupported exercise kinds and a source-data subset that lacked prompts.

```mermaid
stateDiagram-v2
    [*] --> Identified
    Identified --> Partial : "Matches surface but not payload"
    Identified --> Complete : "UI + data + sync present"
    Identified --> IntentionallyOmitted : "Paid, social, or realtime backend required"
    Partial --> Complete : "Implement missing kind or field"
    Complete --> Complete : "Ship and verify"
    IntentionallyOmitted --> Planned : "Cost/benefit reassessed"
    Planned --> Complete : "Backends become available"
```

**Diagram sources**
- [docs/ewa-parity.md:1-53](file://docs/ewa-parity.md#L1-L53)

**Section sources**
- [docs/ewa-parity.md:1-32](file://docs/ewa-parity.md#L1-L32)
- [docs/ewa-parity.md:33-53](file://docs/ewa-parity.md#L33-L53)

## Research-to-Roadmap Flow

The mapping from research finding to development work is clearer when grouped by skill domain.

| Research theme | Finding | Action Taken in v0.36.0 | Planned or Pending |
|---|---|---|---|
| Word states | Exact string matching misses variants and hides coverage | Added lemma hints, visibility flags, outline percentage, mark-remaining, and Undo | Ensure lemma lookup preserves exact-match priority and migrated state keys |
| Reading difficulty | Single CEFR band ignores actual vocabulary exposure | Added Zipf frequency assets, book stats, i+1 95–98% range, and Just-Right filter | Combine placement results with word coverage for personalization |
| Sentence output | Games lack productive practice | Added five-sentence dictation with retry, Fix mode, and missed-word logging | Extend confidence intervals and track sentence-level recurrence |
| SRS stability | Permanent exclusion of mastered words breaks schedules | Introduced FSRS-6, four buttons, review log, migration, and sync timestamp | Forecast load, undo recent rating, optimize parameters, keep Nível C deferred |
| Shadowing | Basic score obscured fluency and pacing | Defined four reported metrics and weak-word chips | Keep estimate disclaimer; postpone waveform/pitch/scoring models |
| Writing tutor | Unstructured prompt risked unstable response shape | Adopted CEFR/register contract, one primary correction, validation, and retry | Enrich correction explanations and integrate with spelling feedback |
| Spelling | Enter-only check missed partial errors | Implemented per-character feedback, diff output, and UK/US acceptance | Preserve correct-answer semantics; treat variation as acceptable, not wrong |
| External study | No direct Anki path existed | Added vocabulary preview, six-column TSV export, copy option, and mined deduplication | AnkiConnect audio clip and preflight are later stages |
| Progress measurement | Onboarding was self-chosen | Designed adaptive placement test starting at A2 with skill profile | Implement A1–B2 bank and deterministic transition rules |
| Durability | Local storage grew without backup | Quota getter exists; full backup module was pending | Export JSON, preview count, roll back on write error, handle online overwrite |
| Content import | Only paste text worked | Built Import Workbench accepting TXT, MD, EPUB text, and SRT/VTT | Validate length limits, preserve subtitle timings, render review queue |
| Personal scheduling | Schedule existed per card only | Started review log accumulation | Generate seven-day forecast and optimize weights after sufficient data |
| Story-driven review | Stories existed but did not select words systematically | Prepared AI prompt slot and word-family chip | Constrain story vocabulary to high-priority scheduled words |

This table shows the deliberate separation between **evidence** and **decision**. Evidence includes bundle behavior, OSS code patterns, and measured design values. Decision includes which problems are worth solving now, which can wait, and which should never be built for LinguaFlow.

```mermaid
flowchart LR
    Evidence["OSS Code<br/>Bundle Inspection<br/>Live Requests"] --> Analysis["Gap Map"]
    Analysis --> Priority{"Learning impact?<br/>Risk low?<br/>No server needed?"}
    Priority -->|Yes| Backlog["v0.36.0 / v0.37.0 backlog"]
    Priority -->|No| Later["Deferred or rejected"]
    Backlog --> Prototype["Source change + tests"]
    Prototype --> Verify["Catalog verify<br/>unit tests<br/>parity matrix"]
    Verify --> Release["Change log entry"]
```

**Diagram sources**
- [docs/oss-research/README.md:31-100](file://docs/oss-research/README.md#L31-L100)
- [docs/oss-research-v2/README.md:13-32](file://docs/oss-research-v2/README.md#L13-L32)

[No additional section sources beyond the referenced research documents above.]

## Planned Releases — Version 0.37.0

The v0.37.0 proposal separates urgent, medium, and longer-term work so that shipping value remains visible even if later phases are delayed.

### P0 — Tutor ↔ SRS Integration

Connecting AI conversation to spaced repetition is the highest-value task because it turns a natural interaction into retention evidence without adding media or model content. The plan is narrow:

1. Select up to four due words for the day.
2. Include them in the tutor prompt without forcing unnatural phrasing.
3. Accept a usage claim only when the student’s response contains the target word form and a verifiable substring from the source sentence.
4. Exclude words borrowed directly from the prompt or sample text.
5. Require explicit confirmation before recording a Good rating.
6. Distinguish assisted versus independent use where possible.
7. Keep pace metadata separate from proficiency calibration.

Validation is essential because a loose rule could incorrectly credit guessed or prompted words. Mural’s approach of requiring both the word form and a quote span checked against the source transcript is a useful constraint rather than a claim that conversation alone measures forgetting probability.

### P0 — Backup, Restore, and Quota Visibility

Twenty-three local storage keys exist with no export and no import screen. Guest accounts switching devices lose progress, and localStorage quota failures are currently logged without surfacing a recovery path. The plan creates:

- A settings page for exporting all study data to JSON.
- Exclusion of API secrets and database credentials.
- Preview of item counts before import.
- Rollback when a write fails during restore.
- Forced local sign-out when logged in to prevent cloud overwrites.
- A persistent banner pointing users from storage alerts to Settings.

Existing synchronous retry logic for online and foreground sync is reused rather than inventing an outbound queue per operation. The hardest part is idempotent merge strategy: imported records must not double-count reviews, conflicts must be resolved predictably, and corrupted data must degrade gracefully.

### P1 — Adaptive Placement Test

Current onboarding accepts self-selected A1–B2. A wrong choice propagates to the library, course, tutor, quiz, and difficulty suggestions. The recommended prototype:

- 48 questions split A1–B2.
- 15-question batches starting at A2.
- +1 level after two consecutive correct answers.
- −1 level after two consecutive incorrect answers.
- A “Don’t know” button counted as incorrect.
- Early termination when the required number of items is reached.
- Deterministic scoring and a three-skill profile.
- Entry points from both Onboarding and Settings.

FreeLingo’s state machine is deterministic and cheap, but it is not item-response theory. It also requires a reviewed question bank, so the testing phase should begin with fixed questions rather than generated ones. EchoType illustrates proportional distribution around the estimated level; its full batch is too heavy for onboarding but useful for planning question density.

### P1 — Standalone Harper Pack

Spelling and grammar feedback should be instantaneous and offline rather than consuming Gemini quotas. Harper’s Rust-to-WASM implementation provides lint, suggestion application, ignore-list updates, word import, and dialect selection. Its bundle weighs approximately 19.67 MB uncompressed and 8.08 MB compressed at npm 3.2.0.

Important constraints are listed explicitly:

- Offer “Quick Check with Harper” inside Tutor.
- Load the WASM module only when requested.
- Cache in CacheStorage.
- Allow download and removal from Settings.
- Keep it offline-capable when loaded.
- Do **not** bundle the WASM inside the background APK.
- Treat Harper as mechanical feedback complementing AI explanation, not replacing it.

Memory profiling and worker lifetime management will require careful testing because large compiled loaders can stall UI thread initialization.

### P1 — Import Workbench

Users currently paste raw text into story creation. The workbench introduces:

- Source acceptance for TXT and Markdown.
- EPUB extraction limited to text nodes.
- SRT and VTT ingestion up to 10 MB and 4,000 subtitles.
- Validation of title, level, chapter, and sentence counts.
- Preview editing before publishing.
- Preservation of subtitle timestamps.
- No network upload of user files.
- Clear error state for malformed input.

EchoType’s pipeline view—source, processing, review, publish—is useful for user mental model, but LinguaFlow can start with a simpler wizard. Media parsing must be robust: mixed encodings, overlapping timestamps, and nested tags are the common failure cases.

### P2 — Personalized FSRS and Review Forecast

Review logs contain thousands of rows but are not yet turned into a learning plan. Phase two should prioritize prediction before optimization:

- Show a seven-day forecast of due cards.
- Surface recurring difficult words.
- Allow undo of the most recent rating by marking the log entry undone.
- Track leech progression.
- Optimize 21 FSRS-6 weights when ≥400 reviews, ≥40 words, and ≥30 days are recorded.
- Provide a reset to default weights.
- Defer the Level C “light day / spread” optimization.

Forecasting is easier to validate than parameter search because predicted volume can be compared against actual completions. Optimization should run off-thread and preserve the previous successful parameter set so users can revert without data loss.

### P2 — Story-Based Vocabulary Review and Word Families

Stories already exist in the “Create Story” flow. The plan extends that flow to accept up to eight currently due vocabulary words and inject them naturally into an AI-generated story with translations attached. Alongside it, the vocabulary detail sheet will show a Related Words chip derived from frequency and lexical relations.

Data licensing must be verified before bundling any graph asset. WordLink’s ~326k edges demonstrate the power of linking siblings during review, but sibling recall alone should not replace targeted due-word scheduling.

```mermaid
sequenceDiagram
    participant Student as "Student"
    participant Tutor as "Tutor View"
    participant Prompt as "AI Prompt Builder"
    participant Due as "SRS Query"
    participant Model as "Gemini"
    participant Proof as "Evidence Validator"
    participant Schedule as "FSRS Writer"

    Student->>Tutor: "Open topic session"
    Tutor->>Due: "Request up to four due words"
    Due-->>Tutor: "Target vocabulary list"
    Tutor->>Prompt: "Build prompt with CEFR, register, constraints"
    Prompt-->>Student: "Display topic task"
    Student->>Model: "Send English response"
    Model-->>Tutor: "Score, feedback, improved text"
    Tutor->>Proof: "Validate target word and source substring"
    Proof-->>Tutor: "Confirmed or rejected evidence"
    Student->>Tutor: "Confirm usage record"
    Tutor->>Schedule: "Record Good when justified"
    Schedule-->>Student: "Next review updated"
```

**Diagram sources**
- [docs/oss-research-v2/README.md:13-32](file://docs/oss-research-v2/README.md#L13-L32)

**Section sources**
- [docs/oss-research-v2/README.md:13-32](file://docs/oss-research-v2/README.md#L13-L32)
- [docs/oss-research-v2/README.md:87-138](file://docs/oss-research-v2/README.md#L87-L138)

## Shadowing Recording Research

Recording during shadowing was researched before implementation to avoid blocking the learning flow. The documented options include EchoTalk’s stream reuse, DashPlayer’s MIME negotiation and take cleanup, shadowing-english’s PCM recording and waveform comparison, everyone-can-use-english’s per-sentence pause/resume/cancel behavior, and Mimora’s silent-stop and RAM-only latest-take policy.

The implementation selects a conservative configuration:

- Recording is opt-in and disabled by default.
- `recordingEnabled` lives inside practice configuration and applies only to Shadowing.
- Microphone permission is requested once before practice begins, not during countdown.
- Refusal or absence of a device continues the session with an explanatory HUD message.
- One media stream survives across practice gaps.
- Track cleanup occurs on pause, finish, and unmount.
- Automatic recording starts when the shadowing gap begins and stops at timeout or user navigation.
- `MediaRecorder.start(250)` is used with Opus preferred.
- `pause` and `resume` follow user control.
- Takes shorter than about 400 ms or empty blobs are treated as no voice.
- Only the latest take remains in memory.
- Object URLs are revoked when a newer take arrives, when the recording is deleted, when the session ends, or when the component unmounts.
- Playback temporarily stops audio, TTS, and the countdown without playing over the original sentence.
- Deletion removes the take.
- Previous sentences label their recordings clearly.
- No waveform, pitch curve, or AI pronunciation grading is included.
- Screen Wake Lock keeps Android awake during automatic countdown.

This design favors reliability over post-processing. Waveform and phoneme analysis are correctly postponed until instrumentation and audio-library dependencies are justified.

```mermaid
flowchart TD
    Start(["Start Shadowing"]) --> Check["Check recording setting"]
    Check -->|Disabled| Play["Play Example Audio"]
    Check -->|Enabled| Permission["Request getUserMedia"]
    Permission --> Granted{"Microphone granted?"}
    Granted -->|No| Inform["HUD shows reason; continue"]
    Granted -->|Yes| Stream["Open single media stream"]
    Inform --> Gap["Wait for gap"]
    Stream --> Gap
    Gap --> Record["Start recording for gap"]
    Record --> User{"User pauses or finishes?"}
    User -->|Pause| Paused["Pause recorder"]
    Paused --> Resume["Resume or continue"]
    Resume --> Record
    User -->|Finish| Validate{"Take valid?"}
    Validate -->|Empty or too short| Ignore["Treat as no recording"]
    Validate -->|Valid| Store["Replace latest take in RAM"]
    Store --> Enable["Show listen button"]
    Ignore --> Continue(["Continue practice"])
    Enable --> Playback["Temporarily stop audio, TTS, countdown"]
    Playback --> UserAction{"Keep, delete, or continue?"}
    UserAction -->|Delete| Revoke["Revoke URL and clear take"]
    UserAction -->|Continue| Continue
    Revoke --> Continue
```

**Diagram sources**
- [docs/shadowing-recording-research.md:15-32](file://docs/shadowing-recording-research.md#L15-L32)

**Section sources**
- [docs/shadowing-recording-research.md:1-32](file://docs/shadowing-recording-research.md#L1-L32)

## Design Specification Against the Reference App

The UI spec documents measured values rather than assumed styling. Font stacks fall back to system fonts rather than loading webfonts, which keeps startup predictable across macOS, iOS, Windows, and Linux. Body, headline, subheadline, footnote, caption, and title scales provide a consistent hierarchy. Reader columns, gutter padding, sentence-to-sentence spacing, line height for 20 px text, and border radii are measured from the live DOM.

Book detail, reader toolbar, progress bar diameter, chapter heading, translation bubble, and vocabulary bottom sheet dimensions establish precise visual anchors. The translator bubble color, anchor icon color, inactive text gray, brand blue, and muted lines can be reused from tokens.

LinguaFlow’s deliberate differences are modest and justified by platform reality. EWA streams HLS audio, so its player controls differ from a system TTS stack. LinguaFlow adds playback controls, speed pill, sentence navigation, and a combined voice/display panel rather than replicating EWA’s separate “Aa” popup. Sidebar and shelving layout for Library remain unfinished because matching that navigation precisely was deferred until content and routing decisions stabilize.

The UI specification is especially valuable as a regression guard. Adding a new shade, rounding radius, or font size often looks minor but can break perceived parity. Measured specifications keep design discussions objective.

[No sources needed since this section summarizes documented measurements without quoting new code.]

## Implementation Status Summary

The table below consolidates the two research rounds and the feature/history record. “Implemented” means source code was confirmed present by the survey; “planned” means scope was defined without confirmed shipping.

| Area | Status | Notes |
|---|---|---|
| Word states and coverage | Implemented in v0.36.0 | Needs exact-match preservation, lemma normalization guards, and verified storage migration |
| Dictation | Implemented in v0.36.0 | Sentence-level output with LCS and Fix mode; extend review recurrence tracking |
| FSRS-6 | Implemented in v0.36.0 | Forecast, undo, optimizer, and leech belong to v0.37.0; Level C delayed |
| Shadowing report | Planned structure in v0.36.0 | Keep estimate labeling; defer waveform and phoneme scoring |
| Tutor contract | Implemented in v0.36.0 | Tighter validation needed; evidence connection belongs to v0.37.0 |
| Spell feedback | Implemented in v0.36.0 | Maintain distinction between accepted variant and incorrect answer |
| Frequency & difficulty | Implemented in v0.36.0 | Combine with placement for personalized guidance |
| Anki export | Implemented in v0.36.0 | TSV + preview with human review; AnkiConnect audio clip is later |
| Backup & restore | Planned in v0.37.0 | JSON export, preview, rollback, and quota banner |
| Adaptive placement | Planned in v0.37.0 | Start deterministic; validate question bank before generating items |
| Harper offline pack | Planned in v0.37.0 | Lazy WASM load, cache, download/remove settings; do not bundle in APK |
| Import Workbench | Planned in v0.37.0 | Support TXT, MD, EPUB text, SRT, VTT; validate and preview |
| Story review & word families | Planned in v0.37.0 | Constrain to high-priority words; verify linked-data license |
| EWA parity | Mostly complete | Missing exercise kinds and source prompt data remain |
| Shadowing recording | Implemented in earlier version | Conservative defaults; proof-of-record without ML scoring |

[No sources needed since this table aggregates previously cited findings rather than analyzing new files.]

## Risks, Constraints & Next Steps

### Data Risk

The clearest risk is durable data loss for guest users or anyone clearing site data. Twenty-three storage keys have no backup. The v0.37.0 backup proposal mitigates this, but it does not automatically create backups; users must choose Export. Rollback safety during Import must be tested with corrupt JSON, conflicting keys, mixed versions, incomplete writes, and simultaneous sync writes.

### SRS Risk

FSRS migration changes interval mathematics for every card. If the new scheduler rejects or reshapes logs differently, future forecasts can appear misleading until enough new reviews accumulate. Parameter optimization should run only after the optimizer itself is proven safe, and defaults must be restoredable. Undo of a past rating cannot reconstruct lost data once the log window closes.

### Legal Constraint

All EWA books, audio, dictionary entries, images, and lesson content are acknowledged as licensed material belonging to Appewa and its suppliers. The repository notes that redistribution requires separate permission, and local backups should be kept off public Git storage. Any OSS research citing external repository commits must preserve SHA pins and license metadata, since stars and hosting links change over time.

### Scope Creep Risk

Research finds nearly everything desirable in OSS. The strongest defense is the stated rejection list: no browser extension shim, no local LLM, no offline ASR/TTS, no phoneme model, no leaderboard inflation, and no self-hosted monolith unless a concrete cost–benefit case appears. The v0.37.0 roadmap reinforces this by ordering P0 work before P2 optimization and by explicitly deferring Level C scheduling tuning.

### Verification Requirements

Every planned feature should be verified through its own mechanism:

- Word state migration with exact vs. lemma lookup and Undo.
- Dictation with edge cases: punctuation, identical words, partial overlaps, empty input, very short takes.
- FSRS migration with legacy logs, null dates, zero reviews, duplicate cards, and exceeded log limits.
- Tutor evidence validator with quoted-but-not-target words, prompted words, near quotes, multiple target forms, and missing spans.
- Planner preview and optimizer reset with partial success and invalid weight sets.
- Backup/restore collision and rollback scenarios.
- Import parsing for malformed EPUB, overlapping subtitles, encoding issues, and oversized files.
- Placement determinism across identical inputs and undefined edge inputs.

[No sources needed since this section describes general engineering safeguards.]

## Conclusion

These notes form a single decision chain.

1. **Inspect the real reference app** rather than assuming behavior from class names. The CDP pass through 16 screens and API-client matching produced the strongest parity evidence.
2. **Compare breadth with OSS**, but judge depth by learning outcomes. EWA-like breadth already exists in LinguaFlow; the true gaps are in word-state depth, sentence output, spelling precision, and retention modeling.
3. **Separate evidence from implementation.** OSS code suggests patterns; it does not prove suitability for a local-first, offline-leaning, mobile-compatible app.
4. **Order roadmaps by learning value and risk.** Connecting conversation to SRS and restoring user data deliver immediate, measurable benefit before optimizing schedule parameters or generating stories.
5. **Preserve conservative defaults.** Recording stays disabled until opted in; phoneme scoring stays postponed; Harper loads on demand; Anki export requires human review.
6. **Keep parity as a guide, not a requirement.** EWA features tied to paid services, friend networks, or server-heavy analytics are intentionally omitted.

The result is a research-backed trajectory: LinguaFlow moves from mirroring EWA’s learnable content toward becoming a more durable, personal, and trainable bilingual study environment. Version 0.36.0 rebuilt the deep-learning foundation. Version 0.37.0 connects that foundation to conversation, scheduling, data safety, content import, placement, and review-focused stories. Once P0 and P1 are stable, the team is positioned to measure whether those connections produce fewer forgotten words and fewer overwhelming review days.

[No sources needed since this section summarizes the accumulated findings.]