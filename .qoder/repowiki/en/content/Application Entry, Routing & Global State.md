# Application Entry, Routing & Global State

<cite>
**Referenced Files in This Document**   
- [index.html](file://index.html)
- [main.tsx](file://main.tsx)
- [App.tsx](file://src/App.tsx)
- [storage.ts](file://src/lib/storage.ts)
- [Sidebar.tsx](file://src/components/Sidebar.tsx)
- [BottomNav.tsx](file://src/components/BottomNav.tsx)
- [TopStats.tsx](file://src/components/TopStats.tsx)
- [MobileHeader.tsx](file://src/components/MobileHeader.tsx)
- [BrandLogo.tsx](file://src/components/BrandLogo.tsx)
- [OnboardingModal.tsx](file://src/components/OnboardingModal.tsx)
- [RatingPrompt.tsx](file://src/components/RatingPrompt.tsx)
- [UpdateBanner.tsx](file://src/components/UpdateBanner.tsx)
- [ReminderBanner.tsx](file://src/components/ReminderBanner.tsx)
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
This document explains how LinguaFlow starts up, renders its navigation chrome, switches between feature views, and owns global state across tabs and persistence layers. The chain is `index.html` → `main.tsx` → `src/App.tsx`, after which App composes the sidebar/bottom navigation, top statistics header, banner overlays, onboarding modal, rating prompt, update banner, reminder banner, and the active feature view based on a single tab selector.

## Project Structure
The boot path is minimal and intentionally declarative:

| Layer | Responsibility | Entry Point |
|---|---|---|
| HTML shell | Page metadata, manifest, icons, and the `<div id="root">` container | [index.html](file://index.html) |
| React root | Creates the React 18 root and mounts `App` inside `StrictMode` | [main.tsx](file://main.tsx) |
| Shell app | Owns routes, global state, cross-tab sync, banners, cloud sync, Android back stack, and reader/drawer depth | [App.tsx](file://src/App.tsx) |
| Navigation chrome | Sidebar for large screens, BottomNav for phones, TopStats, MobileHeader, BrandLogo | [Sidebar.tsx](file://src/components/Sidebar.tsx), [BottomNav.tsx](file://src/components/BottomNav.tsx), [TopStats.tsx](file://src/components/TopStats.tsx), [MobileHeader.tsx](file://src/components/MobileHeader.tsx), [BrandLogo.tsx](file://src/components/BrandLogo.tsx) |
| Local storage | Typed key map, safe read/write, quota reclamation, per-entity loaders and validators | [storage.ts](file://src/lib/storage.ts) |
| Feature panels | Course, library, games, tutor, profile, reader | Under `src/features/*` |

```mermaid
flowchart TD
    Html["index.html"] --> Main["main.tsx"]
    Main --> Root["ReactDOM.createRoot(#root)"]
    Root --> App["App.tsx"]
    App --> Chrome["Navigation chrome<br/>Sidebar, BottomNav, MobileHeader, TopStats, BrandLogo"]
    App --> Routes["Tab routing<br/>course · library · games · tutor · profile"]
    App --> Banners["Banner orchestration"]
    App --> Reader["Reader / Book detail depth"]
    Routes --> Features["Feature views under src/features/*"]
    App --> Storage["localStorage via storage.ts keys"]
    App --> Cloud["Supabase via cloudSync / supabase"]
```

**Diagram sources**
- [index.html:1-22](file://index.html#L1-L22)
- [main.tsx:1-15](file://main.tsx#L1-L15)
- [App.tsx:1000-1100](file://src/App.tsx#L1000-L1100)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)
- [storage.ts:12-43](file://src/lib/storage.ts#L12-L43)

**Section sources**
- [index.html:1-22](file://index.html#L1-L22)
- [main.tsx:1-15](file://main.tsx#L1-L15)

## Core Components
- **HTML shell** provides the entry element `#root`, language and theme color metadata, and loads `/src/main.tsx` as an ES module.
- **React bootstrap** reads `#root`, throws if missing, and renders `App` inside `StrictMode`.
- **App** is the application shell and state owner. It declares every persistent domain as React state, mirrors values in refs to avoid stale closures, persists frequently used domains synchronously, listens for `localStorage` events across tabs, subscribes to Supabase auth and user-state tables, manages route depth, applies view transitions, and decides which overlay banner to show.

The five top-level tabs are defined once and shared by both navigation chrome components:

| Tab value | Label | Icon role |
|---|---|---|
| `course` | Hãy học | Course/lesson training hub |
| `library` | Hãy đọc | Reading catalog, personal books, dictionary |
| `games` | Hãy chơi | Training modes, chat hub, shop |
| `tutor` | Gia sư AI | AI writing assistant and review flows |
| `profile` | Hồ sơ của tôi | Stats, achievements, ranks, settings, vocabulary, dictionary learning |

Rendering contract:
- Desktop (`lg:`) renders a fixed left `Sidebar` plus a right content area.
- Phones render a sticky `MobileHeader`, the `TopStats` row, the selected feature panel, and a fixed `BottomNav` at the bottom.
- Active tab determines which `*View` component is rendered.

State ownership summary:

| Domain | State | Primary persistence key | Sync target |
|---|---|---|---|
| Onboarding choice | `onboarding`, `showOnboarding` | `LINGUAFLOW.ONBOARDING.v1` | None directly; consumed by daily goal and features |
| Identity | `identity` | `LINGUAFLOW.IDENTITY.v1` | Backup/import |
| Settings | `settings` | `LINGUAFLOW.SETTINGS.v1` | Backup/import |
| Reminders | `reminder` | `LINGUAFLOW.REMINDER.v1` | Android native reminder scheduler |
| User stats | `stats` | `LINGUAFLOW.STATS.v1` | `user_state.userStats` |
| Course progress | `courseProgress` | `LINGUAFLOW.COURSE.v1` | `user_state.courseProgress` |
| Shop inventory | `inventory` | `LINGUAFLOW.SHOP.v1` | `user_state.shopInventory` |
| Saved words | `savedWords` | `LINGUAFLOW.SAVED_WORDS.v1` | Words table + `upsertCloudWord` |
| Word states | `wordStates` | `LINGUAFLOW.WORD_STATES.v1` | `user_state.wordStates` |
| Reading progress | `progressMap` | `LINGUAFLOW.READING_PROGRESS.v1` | `user_state.readingProgress` |
| Favorites | `favorites` | `LINGUAFLOW.FAVORITES.v1` | `user_state.favorites` |
| Custom books | `customBooks` | `LINGUAFLOW.CUSTOM_BOOKS.v1` | Books table |
| Rating prompt | internal `open` with persisted `dismissedAt` | `LINGUAFLOW.RATING.v1` | None |
| Update banner | module-scoped state | `LINGUAFLOW.UPDATE_DISMISSED.v1` | None |

Key behavior notes:
- Initializers load from `storage.ts` where appropriate, such as custom books, saved words, word states, reading progress, settings, onboarding, identity, and reminder.
- Stats initially respect `onboarding.dailyGoalMinutes`; subsequent settings apply FSRS weights through `setActiveFsrsWeights`.
- A first `useEffect` writes normalized `stats`, `courseProgress`, and `inventory` immediately so later effects start from clean memory state.
- A second `useEffect` watches ten `localStorage` keys plus visibility changes and reloads all synced domains into React state whenever another tab or background process modifies them.

**Section sources**
- [Sidebar.tsx:8-44](file://src/components/Sidebar.tsx#L8-L44)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [TopStats.tsx:1-29](file://src/components/TopStats.tsx#L1-L29)
- [MobileHeader.tsx:1-11](file://src/components/MobileHeader.tsx#L1-L11)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)
- [App.tsx:440-620](file://src/App.tsx#L440-L620)

## Architecture Overview
The entrypoint chain and runtime responsibilities can be represented as follows.

```mermaid
sequenceDiagram
    participant Browser as "Browser"
    participant Html as "index.html"
    participant Main as "main.tsx"
    participant App as "App.tsx"
    participant Storage as "storage.ts"
    participant Chrome as "Chrome components"
    participant Feature as "Feature view"

    Browser->>Html: Load page
    Html->>Main: Import /src/main.tsx
    Main->>App: Render <App />
    App->>Storage: Initialize persisted domains
    App->>Storage: Listen to storage event keys
    App->>Chrome: Render Sidebar or BottomNav and TopStats
    Chrome->>App: onSelectTab(tab)
    App->>App: navigateWithTransition("fade")
    App->>Feature: Render matching feature View
    Feature-->>App: Save words / progress / stats
    App->>Storage: writeJson(LINGUAFLOW.*.v1)
    App->>Supabase: Optional upsertUserState / cloud word ops
```

**Diagram sources**
- [index.html:17-22](file://index.html#L17-L22)
- [main.tsx:1-15](file://main.tsx#L1-L15)
- [App.tsx:480-620](file://src/App.tsx#L480-L620)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)
- [storage.ts:12-43](file://src/lib/storage.ts#L12-L43)

## Detailed Component Analysis

### Entry chain
`index.html` registers the brand title, viewport, icon resources, and a single `<div id="root">`. Its closing script tag imports `main.tsx` as a module. `main.tsx` locates the root element, validates it, and renders `App` inside React Strict mode. Any DOM setup required before rendering should live above this boundary or inside App initialization.

```mermaid
flowchart LR
    I["index.html root div"] --> M["createRoot(root).render(App)"]
    M --> S["StrictMode provider"]
    S --> A["App initial state"]
```

**Diagram sources**
- [index.html:17-22](file://index.html#L17-L22)
- [main.tsx:1-15](file://main.tsx#L1-L15)

**Section sources**
- [index.html:1-22](file://index.html#L1-L22)
- [main.tsx:1-15](file://main.tsx#L1-L15)

### Routing shell and responsive navigation
`App` owns a single `activeTab` string. Tab selection normalizes repeated clicks, resets deep sub-screens like `trainingMode` and `profileScreen`, and animates the switch through `navigateWithTransition` using a fade direction when changing tabs. Deep navigations such as opening a book detail or starting the reader use forward/back slide semantics when View Transitions are supported and motion reduction is disabled.

The five tabs drive feature rendering through explicit equality checks rather than a dynamic router object. Each tab's JSX is guarded and receives props derived from App-owned state:

| Tab | Props flowing from App | Depth control |
|---|---|---|
| `course` | Progress, voice/language settings, saved words, lesson completion handler | Back to hub on second click |
| `library` | Display books, variants, catalog loading/error, favorites, user level | Opens detail then reader |
| `games` | Saved words, voice settings, inventory, review/reward handlers | Back to hub on second click |
| `tutor` | API key, level, voice settings, XP multiplier, focus words | No nested routing |
| `profile` | Stats snapshot, identity, email | Nested `ProfileScreen` routes backed by `profileScreen` |

Sidebar and BottomNav share the same `AppTab` type and `NAV_ITEMS` array, guaranteeing that both chrome surfaces always describe the same five entries.

```mermaid
stateDiagram-v2
    [*] --> Course : "initial tab"
    Course --> Library : "tab = library"
    Library --> Games : "tab = games"
    Games --> Tutor : "tab = tutor"
    Tutor --> Profile : "tab = profile"
    Profile --> Course : "tab = course"
    Library --> Detail : "select book"
    Detail --> Reader : "start reading"
    Reader --> Detail : "back"
    Detail --> Library : "back"
```

**Diagram sources**
- [App.tsx:560-620](file://src/App.tsx#L560-L620)
- [App.tsx:1600-1665](file://src/App.tsx#L1600-L1665)
- [App.tsx:1980-2157](file://src/App.tsx#L1980-L2157)
- [Sidebar.tsx:8-44](file://src/components/Sidebar.tsx#L8-L44)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)

**Section sources**
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [App.tsx:560-620](file://src/App.tsx#L560-L620)
- [App.tsx:1590-1680](file://src/App.tsx#L1590-L1680)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)

### Global state merge lifecycle
Global state follows a consistent pattern:

1. Read defaults or previously written JSON during initializer.
2. Store in React state and mirror in a ref for closure-safe access.
3. Call a corresponding `save*` function from setter helpers or feature callbacks.
4. If a Supabase session is available, call an asynchronous cloud write wrapped in `syncCloudWrite`.
5. Observe other tabs through a `storage` event listener keyed on explicitly registered `localStorage` keys.
6. Reload those domains back into React state on storage event or document visibility change.

```mermaid
flowchart TD
    Change["Feature callback<br/>updateSavedWords / handleSaveProgress / ..."] --> Memory["React state + ref mirror"]
    Memory --> Local["writeJson(storage.ts)<br/>LINGUAFLOW.*.v1"]
    Memory --> Remote["syncCloudWrite<br/>upsertUserState / upsertCloudWord / ..."]
    Local --> Event["localStorage storage event"]
    Remote --> Event
    Event --> Reloader["reload() reads current localStorage"]
    Reloader --> State["Set all watched React states"]
```

**Diagram sources**
- [App.tsx:480-620](file://src/App.tsx#L480-L620)
- [App.tsx:1135-1240](file://src/App.tsx#L1135-L1240)
- [storage.ts:12-43](file://src/lib/storage.ts#L12-L43)
- [storage.ts:446-501](file://src/lib/storage.ts#L446-L501)

Persistence is split carefully:
- Frequently updated domains are saved synchronously on each change to survive crashes and prevent lost XP, coins, streaks, or progress.
- Cloud writes are fire-and-forget with `catch` logging. They are retried implicitly by reloading the relevant domain when login or network state changes.
- Login triggers a full two-way merge per domain: words, review logs, word states, custom books, reading progress, course progress, stats, favorites, and shop inventory.

Cross-tab synchronization is gated by a set of exact keys: `stats`, `course`, `shop`, `favorites`, `customBooks`, `savedWords`, `wordStates`, `progress`, `settings`, and `identity`. Changes outside these keys do not trigger a reload, keeping multi-tab updates predictable.

**Section sources**
- [App.tsx:440-620](file://src/App.tsx#L440-L620)
- [App.tsx:1135-1240](file://src/App.tsx#L1135-L1240)
- [storage.ts:446-501](file://src/lib/storage.ts#L446-L501)

### Banner and modal composition
The shell composes several independent overlays without creating a separate state machine. Their activation rules are local to each component.

| Overlay | Activation rule | Lifetime and side effects |
|---|---|---|
| `OnboardingModal` | `!hasCompletedOnboarding()` during initialization; dismissed when user chooses level and daily goal | Persists `{ level, dailyGoalMinutes, doneAt }`; resets stats daily goal |
| `RatingPrompt` | Total minutes reach the 30-minute threshold and no rating record exists | Stores one attempt locally; hides after submit or dismiss |
| `UpdateBanner` | Module scope discovers an available desktop/web update | Starts download listener when mounted; tracks idle, downloading, installing, permission, and failed states |
| `ReminderBanner` | `shouldRemind(settings, todayMinutes)` returns true and `todayMinutes === 0` | Marks the day as dismissed and offers a “study now” action |

Banners appear alongside the feature view unless the application has entered reader or detail depth, in which case the reader takes over the entire viewport.

```mermaid
flowchart TD
    Start([Mount App]) --> OB{"Has completed onboarding?"}
    OB -- No --> ShowOB["Show OnboardingModal"]
    OB -- Yes --> Ready["Render chrome and features"]
    Ready --> RP{"Study minutes ≥ 30 and no rating record?"}
    RP -- Yes --> Rating["Show RatingPrompt"]
    RP -- No --> NextCheck["Continue"]
    Ready --> UT{"Update available?"}
    UT -- Yes --> Update["Show UpdateBanner"]
    UT -- No --> ReminderCheck["Check reminders"]
    Ready --> RM{"Should remind and zero minutes?"}
    RM -- Yes --> Reminder["Show ReminderBanner"]
    RM -- No --> Idle["Idle until next event"]
```

**Diagram sources**
- [App.tsx:440-490](file://src/App.tsx#L440-L490)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)
- [OnboardingModal.tsx:1-40](file://src/components/OnboardingModal.tsx#L1-L40)
- [RatingPrompt.tsx:1-40](file://src/components/RatingPrompt.tsx#L1-L40)
- [UpdateBanner.tsx:1-40](file://src/components/UpdateBanner.tsx#L1-L40)
- [ReminderBanner.tsx:1-25](file://src/components/ReminderBanner.tsx#L1-L25)

**Section sources**
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)

### Route guard ordering and depth priority
Depth guards have strict precedence:

1. Active reader view wins unconditionally.
2. Open detail book view wins next.
3. Otherwise, render chrome and the currently selected tab.

When a reader ends, the clock stops, reading time may be recorded as activity, the active book is cleared, and the transition direction becomes “back”. When detail ends, pending chapter loaders and tokens are invalidated before clearing the detail book. Android’s hardware back button respects the following order: back-stack actions first, then onboarding, reader, detail, training sub-mode, profile sub-screen, tab reset to `course`, and finally exit on desktop-capable platforms.

```mermaid
flowchart TD
    Input(["Back navigation"]) --> BackStack{"Registerer handles it?"}
    BackStack -- Yes --> Done([Exit early])
    BackStack -- No --> Onboarding{"Onboarding open?"}
    Onboarding -- Yes --> Stay([Stay])
    Onboarding -- No --> Reader{"Active reader?"}
    Reader -- Yes --> CloseReader([Close reader])
    Reader -- No --> Detail{"Detail book?"}
    Detail -- Yes --> CloseDetail([Close detail])
    Detail -- No --> GameSub{"Games sub-mode?"}
    GameSub -- Yes --> ResetGame([Reset to hub])
    GameSub -- No --> ProfileSub{"Profile sub-screen?"}
    ProfileSub -- Yes --> ResetProfile([Reset to hub])
    ProfileSub -- No --> TabReset{"Not already course?"}
    TabReset -- Yes --> GoCourse([Go to course])
    TabReset -- No --> ExitApp([Exit app])
```

**Diagram sources**
- [App.tsx:1665-1710](file://src/App.tsx#L1665-L1710)
- [App.tsx:1700-1780](file://src/App.tsx#L1700-L1780)

**Section sources**
- [App.tsx:1590-1710](file://src/App.tsx#L1590-L1710)

### Practical extension guide

#### Adding a new route/tab
Follow the five-step integration so chrome, mobile bar, and state remain coherent.

1. Extend the route union with the new tab identifier in `Sidebar.tsx`’s `AppTab` definition.
2. Add a new entry to `NAV_ITEMS` in the same file, giving a stable ID, localized label, icon reference, and EWA-style icon colors.
3. Declare a new piece of tab-specific state or reuse existing App state, and add a route branch in the final `return` block of `src/App.tsx`.
4. Import the new feature view and pass only the data it needs. Avoid mutating unrelated global state from the feature.
5. Add the new tab to any manual route guards where needed, including Android back navigation and re-click-to-hub behavior.
6. If the tab introduces new data, add its `localStorage` key to the reload listener and create typed loader/writer pairs under `src/lib/storage.ts`.

#### Registering a new global state
Use the established writer pattern and keep persistence decisions near the mutation site.

1. Choose a name and append an entry to `STORAGE_KEYS` in `storage.ts` with the `linguaflow.<domain>.v1` suffix.
2. Create `loadDomain` and `saveDomain` helper functions that validate and normalize incoming data.
3. Declare a React state variable initialized from `loadDomain`.
4. Mirror the value in a ref if async callbacks need the latest value.
5. Provide a setter helper that writes both React state and `saveDomain`, and optionally dispatches `syncCloudWrite`.
6. Add the storage key to the `stateKeys` set inside the `storage` event listener.
7. If the domain participates in login-time merging, add the fetch/merge/save block inside the main sync effect.

**Section sources**
- [Sidebar.tsx:8-44](file://src/components/Sidebar.tsx#L8-L44)
- [storage.ts:12-43](file://src/lib/storage.ts#L12-L43)
- [storage.ts:446-501](file://src/lib/storage.ts#L446-L501)
- [App.tsx:480-620](file://src/App.tsx#L480-L620)
- [App.tsx:1980-2157](file://src/App.tsx#L1980-L2157)

## Dependency Analysis
The following diagram shows how App coordinates navigation, persistence, and cloud synchronization.

```mermaid
graph TB
    App["App.tsx"] --> Sidebar["Sidebar.tsx"]
    App --> BottomNav["BottomNav.tsx"]
    App --> TopStats["TopStats.tsx"]
    App --> MobileHeader["MobileHeader.tsx"]
    App --> BrandLogo["BrandLogo.tsx"]
    App --> Onboarding["OnboardingModal.tsx"]
    App --> Rating["RatingPrompt.tsx"]
    App --> Update["UpdateBanner.tsx"]
    App --> Reminder["ReminderBanner.tsx"]
    App --> Storage["storage.ts"]
    App --> Cloud["cloudSync and supabase modules"]
    App --> Readers["Reader and Book detail views"]
    App --> Features["Features: course/library/games/tutor/profile"]
```

**Diagram sources**
- [App.tsx:1-90](file://src/App.tsx#L1-L90)
- [App.tsx:1950-2157](file://src/App.tsx#L1950-L2157)

## Performance Considerations
- Use the existing `useMemo` patterns for display-only maps such as `displayBookByAnyId`, `variantsByDisplayId`, `favoriteDisplayIds`, and `displayProgressMap`.
- Prefer the ref-mirror pattern for values accessed by timeouts, event listeners, and async callbacks instead of capturing stale state.
- Persist high-frequency domains synchronously because they include coins, XP, streak, reading progress, course steps, words, word states, favorites, and inventory.
- Keep cloud writes fire-and-forget; batch or coalesce only when adding new endpoints that support it.
- Avoid expanding the `stateKeys` set unnecessarily; every added key causes a full reload of ten domains on each cross-tab `localStorage` write.
- Respect reduced-motion queries when applying View Transitions; fall back to instant updates rather than blocking UI.
- Clamp numeric settings and validate persisted entities to prevent malformed `localStorage` from producing NaN values or invalid themes.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

| Symptom | Likely cause | Resolution |
|---|---|---|
| Two tabs show different XP, coin, or progress values after one makes a change | Cross-tab reload is not listening to the affected storage key | Add the correct `STORAGE_KEYS.*.v1` value to the `stateKeys` set in the storage-event listener. |
| State appears empty on restart | Missing or renamed initial loader in `useState(() => loadXxx())` | Ensure every persisted domain has a validated `load*` call in `storage.ts` and a matching initializer. |
| Opening a route does nothing | Feature JSX uses a literal tab check but forgot the new identifier | Add the new tab check in `App.tsx`’s feature rendering block. |
| Android back press exits unexpectedly | Back-handler ordering changed or was added below deeper guards | Place the deepest navigation check first: back stack, onboarding, reader, detail, game mode, profile screen, then default tab. |
| Banner never reappears after relaunch | Persistence key mutated without updating `hasCompletedOnboarding`, `loadRating`, or `dismissUpdate` logic | Update the getter/setter pair to match the stored schema. |
| Cloud write silently fails | Async error caught inside `syncCloudWrite` and logged only | Check console output and allow the next online/auth/visibility event to retry automatically. |
| Reading progress lost after reopening a book variant | Variant selection ignores the highest progress among family variants | Keep the auto-pick logic that compares `progressRef.current` across `variantsByDisplayId`. |

**Section sources**
- [App.tsx:480-620](file://src/App.tsx#L480-L620)
- [App.tsx:1590-1710](file://src/App.tsx#L1590-L1710)
- [OnboardingModal.tsx:1-40](file://src/components/OnboardingModal.tsx#L1-L40)
- [RatingPrompt.tsx:1-40](file://src/components/RatingPrompt.tsx#L1-L40)
- [storage.ts:446-501](file://src/lib/storage.ts#L446-L501)

## Conclusion
The application entry point is intentionally thin; all coordination lives in `App.tsx`. It owns tab routing, depth-based reader/detail overrides, responsive navigation chrome, banner composition, cross-tab local storage observation, and per-domain sync to Supabase. New routes must register in the shared tab declaration, the feature renderer, and any guards. New global state must provide a validator, a `storage.ts` key, a React initializer, optional ref mirroring, persistence in every setter, and subscription in both the storage event listener and the login sync pipeline. Following these conventions prevents inconsistent tabs, missing initializers, and incorrect route-guard behavior.