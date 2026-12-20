# Shared Components Catalog

<cite>
**Referenced Files in This Document**
- [BottomNav.tsx](file://src/components/BottomNav.tsx)
- [Sidebar.tsx](file://src/components/Sidebar.tsx)
- [TopStats.tsx](file://src/components/TopStats.tsx)
- [MobileHeader.tsx](file://src/components/MobileHeader.tsx)
- [BrandLogo.tsx](file://src/components/BrandLogo.tsx)
- [BottomSheet.tsx](file://src/components/BottomSheet.tsx)
- [OnboardingModal.tsx](file://src/components/OnboardingModal.tsx)
- [WordDetailSheet.tsx](file://src/components/WordDetailSheet.tsx)
- [UpdateBanner.tsx](file://src/components/UpdateBanner.tsx)
- [ReminderBanner.tsx](file://src/components/ReminderBanner.tsx)
- [RatingPrompt.tsx](file://src/components/RatingPrompt.tsx)
- [App.tsx](file://src/App.tsx)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Accessibility, Responsive Design, and Styling](#accessibility-responsive-design-and-styling)
9. [Troubleshooting Guide](#troubleshooting-guide)
10. [Conclusion](#conclusion)

## Introduction
This catalog documents the shared presentation components located under `src/components/`. These components form the visual chrome around features such as navigation, onboarding, word lookup, update prompts, reminder banners, and internal rating flows. The guide explains appearance, behavior, user interactions, props, events, slots, customization, state, animations, responsive rules, accessibility, integration points, cross-browser compatibility, and performance considerations.

## Project Structure
The components are small React files that compose navigation chrome and overlay panels used by the application shell in `src/App.tsx`. Many components use Tailwind utility classes, Lucide icons, and lightweight local storage or library helpers for state and platform integrations.

```mermaid
graph TB
  App["Application Shell<br/>src/App.tsx"]
  NavChrome["Navigation Chrome"]
  Brand["BrandLogo<br/>src/components/BrandLogo.tsx"]
  MobileHead["MobileHeader<br/>src/components/MobileHeader.tsx"]
  TopSt["TopStats<br/>src/components/TopStats.tsx"]
  Side["Sidebar<br/>src/components/Sidebar.tsx"]
  BotNav["BottomNav<br/>src/components/BottomNav.tsx"]
  Overlays["Overlay Panels"]
  Sheet["BottomSheet<br/>src/components/BottomSheet.tsx"]
  Onb["OnboardingModal<br/>src/components/OnboardingModal.tsx"]
  WordD["WordDetailSheet<br/>src/components/WordDetailSheet.tsx"]
  UpdB["UpdateBanner<br/>src/components/UpdateBanner.tsx"]
  RemB["ReminderBanner<br/>src/components/ReminderBanner.tsx"]
  Rat["RatingPrompt<br/>src/components/RatingPrompt.tsx"]

  App --> Brand
  App --> MobileHead
  App --> TopSt
  App --> Side
  App --> BotNav
  App --> Overlays
  Brand --> Onb
  MobileHead --> Brand
  Side --> Brand
  WordD --> Sheet
  Onb --> Brand
  Overlays --> Sheet
  Overlays --> Onb
  Overlays --> WordD
  Overlays --> UpdB
  Overlays --> RemB
  Overlays --> Rat
```

**Diagram sources**
- [App.tsx:1-20](file://src/App.tsx#L1-L20)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)
- [MobileHeader.tsx:1-11](file://src/components/MobileHeader.tsx#L1-L11)
- [TopStats.tsx:1-29](file://src/components/TopStats.tsx#L1-L29)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)

**Section sources**
- [App.tsx:1-20](file://src/App.tsx#L1-L20)

## Core Components
- `BottomNav`: Mobile bottom tab bar.
- `Sidebar`: Desktop left rail with brand logo, tabs, and user panel.
- `TopStats`: Horizontal stats row with flag, XP, streak, coins.
- `MobileHeader`: Sticky mobile header composing brand and subtitle.
- `BrandLogo`: Vector logo with size variants, optional wordmark and subtitle.
- `BottomSheet`: Modal dialog primitive from the bottom.
- `OnboardingModal`: First-run level choice plus daily goal flow.
- `WordDetailSheet`: Contextual detail panel wrapping a `BottomSheet`.
- `UpdateBanner`: Update availability banner with in-app APK download states.
- `ReminderBanner`: Daily study reminder prompt banner.
- `RatingPrompt`: Five-star internal rating prompt.

These components are composition primitives; they rarely contain complex domain logic and mostly coordinate props, local state, and UI transitions.

**Section sources**
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [TopStats.tsx:1-29](file://src/components/TopStats.tsx#L1-L29)
- [MobileHeader.tsx:1-11](file://src/components/MobileHeader.tsx#L1-L11)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)

## Architecture Overview
The application shell composes navigation chrome and overlays. `App.tsx` imports and mounts the components. `BottomNav` is shown only on narrow screens; `Sidebar` is hidden below `lg`. `TopStats` appears beneath the mobile header, while overlays like `OnboardingModal`, `WordDetailSheet`, `UpdateBanner`, `ReminderBanner`, and `RatingPrompt` render above app content.

```mermaid
sequenceDiagram
  participant Shell as "App.tsx"
  participant Chrome as "Navigation Chrome"
  participant Sheets as "Overlay Primitives"
  Shell->>Chrome: Mount Sidebar or BottomNav
  Shell->>Shell: Show TopStats and MobileHeader
  Shell->>Sheets: Render contextual sheets when needed
  Sheets-->>Shell: Close via onClose, Escape key, or back handling
```

**Diagram sources**
- [App.tsx:1-20](file://src/App.tsx#L1-L20)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [MobileHeader.tsx:1-11](file://src/components/MobileHeader.tsx#L1-L11)
- [TopStats.tsx:1-29](file://src/components/TopStats.tsx#L1-L29)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)

## Detailed Component Analysis

### BottomNav
Visual appearance: fixed bottom row on small screens, five evenly spaced icon tabs with rounded active highlights and subtle blur backdrop.

Behavior and interaction:
- Displays tabs derived from `NAV_ITEMS`.
- Each tab renders an icon and label. Active tab uses strong brand color and slightly thicker stroke.
- Clicking a tab calls `onSelectTab(tabId)`.

Props and attributes:
- `activeTab`: currently selected tab identifier.
- `onSelectTab`: receives tab identifier on selection.

Events:
- No direct DOM events emitted beyond `onClick` handled internally to call `onSelectTab`.

Customization:
- Width limited with a centered container. Tabs use equal flex distribution.
- Colors come from icon colors and active text color utility.

Responsive design:
- Hidden on desktop using Tailwind breakpoint utilities.

Accessibility:
- Uses `nav` and `aria-label` for semantic landmark.
- Tab buttons are keyboard-focusable and focusable via default browser behavior.

Animations:
- Hover transitions via utility classes; no explicit CSS animation.

Integration:
- Exports `AppTab` type reused by `App.tsx` and other navigation areas.

```mermaid
flowchart TD
  Start(["Mount BottomNav"]) --> MapTabs["Map NAV_ITEMS<br/>compute active tab"]
  MapTabs --> RenderButtons["Render icon + label per tab"]
  RenderButtons --> UserClick{"User clicks tab?"}
  UserClick -->|Yes| CallBack["Call onSelectTab(id)"]
  UserClick -->|No| Idle["Remain visible until next action"]
```

**Diagram sources**
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)

**Section sources**
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)

### Sidebar
Visual appearance: left rail visible on large screens, brand logo at top, vertically stacked navigation items, and a user card at the bottom showing streak, coin count, XP, and saved words.

Behavior and interaction:
- Renders each nav item from `NAV_ITEMS`.
- Active tab gets highlighted background and darker text.
- Each click dispatches `onSelectTab(id)`.

Props and attributes:
- `activeTab`: current tab ID.
- `stats`: user statistics object for streak and coins display.
- `wordCount`: number of saved words.
- `name` and `emoji`: profile identity used in the footer card.
- `onSelectTab`: selects a new tab.

Events:
- Internal click handlers dispatch `onSelectTab`.

Customization:
- Each nav item has distinct icon background class and white icon color.
- Footer card shows combined stats from `stats` and computed word count.

Responsive design:
- Fixed vertical sidebar hidden below desktop width; replaced by `BottomNav` on mobile layouts.

Accessibility:
- Uses `aside` and `nav` landmarks with `aria-label`.

Animations:
- Hover and active transitions using utility classes.

Integration:
- Imports `BrandLogo` and exports `AppTab` type used by navigation shell.

```mermaid
classDiagram
  class Sidebar {
    +activeTab
    +stats
    +wordCount
    +name
    +emoji
    +onSelectTab()
  }
  class BrandLogo {
    +size
    +showWordmark
    +subtitle
    +className
  }
  Sidebar --> BrandLogo : "renders logo"
```

**Diagram sources**
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

**Section sources**
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

### TopStats
Visual appearance: compact horizontal stats row showing a learning language flag circle, XP with lightning icon, streak with flame icon, and coins with coins icon.

Behavior and interaction:
- Pure presentational component.
- Displays read-only values from `stats`.

Props and attributes:
- `stats`: contains `xp`, `streak`, `coins`.

Customization:
- Colors are applied per stat (violet for XP, orange for streak, amber for coins).

Responsive design:
- Centered in a row suitable for top-of-content bars.

Accessibility:
- Presents informational values; icons act as decorative cues alongside numeric values.

**Section sources**
- [TopStats.tsx:1-29](file://src/components/TopStats.tsx#L1-L29)

### MobileHeader
Visual appearance: sticky mobile header with logo on the left and subtitle text aligned right.

Behavior and interaction:
- Composes `BrandLogo` with a short brand line.
- Sticky position allows the header to remain visible while scrolling.

Props and attributes:
- None required.

Customization:
- Uses `BrandLogo` with small size. Subtitle can be styled directly by the surrounding header element.

Responsive design:
- Visible on mobile and hidden on larger screens where `Sidebar` provides branding.

Accessibility:
- Uses semantic `header` element.

**Section sources**
- [MobileHeader.tsx:1-11](file://src/components/MobileHeader.tsx#L1-L11)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

### BrandLogo
Visual appearance: gradient-filled rounded square icon with overlapping wave-like shapes and optional wordmark “LinguaFlow”. Supports three sizes.

Behavior and interaction:
- Renders an inline SVG with gradient and glow definitions.
- Optionally shows brand wordmark and subtitle.

Props and attributes:
- `size`: `"sm" | "md" | "lg"` adjusts icon, title, and gap sizes.
- `showWordmark`: whether to show the wordmark block.
- `subtitle`: secondary brand line rendered below the title.
- `className`: additional root styles.

Accessibility:
- Icon SVG sets `aria-hidden="true"` since meaning is provided by adjacent text when wordmark is enabled.

Customization:
- Size scaling is controlled by `SIZE_STYLES`; external `className` allows overrides.

Integration:
- Used by `MobileHeader`, `Sidebar`, and `OnboardingModal`.

```mermaid
flowchart TD
  Init(["Initialize BrandLogo"]) --> ComputeId["Generate stable IDs for gradients"]
  ComputeId --> BuildSvg["Build SVG with gradients, rect, paths"]
  BuildSvg --> MaybeWordmark{"showWordmark?"}
  MaybeWordmark -->|Yes| RenderText["Render title + optional subtitle"]
  MaybeWordmark -->|No| End(["Return SVG container"])
  RenderText --> End
```

**Diagram sources**
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

**Section sources**
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

### BottomSheet
Visual appearance: full-screen dimmed backdrop with a rounded top drawer containing content. Optional small drag handle at the top inside the panel.

Behavior and interaction:
- Acts as a dialog primitive.
- Closes by clicking outside the content area, pressing `Escape`, or through an explicit `onClose` prop.
- Respects safe-area inset for mobile bottom gestures by padding the bottom.

Props and attributes:
- `label`: accessibility label for the dialog.
- `onClose`: handler invoked on close.
- `zIndexClass`: overlay z-index (default `z-50`).
- `centerOnDesktop`: centers content on wide screens and rounds corners.
- `panelClassName`: content panel styling override.
- `showHandle`: shows a small handle indicator.
- `children`: panel content.

Accessibility:
- Dialog role with `aria-modal="true"` and `aria-label`.
- Backdrop button provides clear affordance to dismiss.

Animations:
- No explicit animation implementation; relies on parent containers for entrance/exit effects.

Integration:
- Reused by `WordDetailSheet` and other contextual panels.

**Section sources**
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)

### OnboardingModal
Visual appearance: full-width modal anchored at the bottom on mobile and centered on wider screens. Contains two steps: CEFR level selection and daily goal selection. Integrates `BrandLogo` and an embedded placement test.

Behavior and interaction:
- Step 0: choose CEFR level; option to open the placement test which updates level.
- Step 1: select daily minute goal.
- Finish saves the choice with timestamp and invokes `onComplete(choice)`.
- Persistence helpers allow later load/update through localStorage.

Props and attributes:
- `onComplete`: callback invoked with `OnboardingChoice`.

State:
- Local step, selected level, chosen goal, and nested placement modal visibility.

Persistence:
- Writes and reads persisted choice and completion date. Includes defensive parsing for stored JSON.

Customization:
- Level options and goals are arrays defined in the file; styles use brand colors and rings to indicate selection.

Accessibility:
- Buttons carry meaningful labels and visible titles/descriptions.

Responsive design:
- Bottom-sheet-like layout on mobile; centers on desktop.

Integration:
- Uses `BrandLogo` and can embed `PlacementTestModal` for self-assessment.

```mermaid
stateDiagram-v2
  [*] --> LevelStep
  LevelStep --> GoalStep : "Continue"
  LevelStep --> LevelStep : "Open Placement Test"
  GoalStep --> LevelStep : "Back"
  GoalStep --> Completed : "Start Learning"
  Completed --> [*]
```

**Diagram sources**
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)

**Section sources**
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)

### WordDetailSheet
Visual appearance: context panel wrapped in `BottomSheet` showing word, IPA pronunciation, part of speech, mastered badge, translation, frequency, example sentence, related forms, SRS metrics, and actions.

Behavior and interaction:
- Loads frequency data and builds word family; computes mastery and due information.
- Actions include speak pronunciation, toggle mastery, delete, and close.

Props and attributes:
- `word`: saved word including SRS metadata.
- `onSpeak(text)`: play pronunciation.
- `onToggleMastered()`: marks or unmarks as mastered.
- `onDelete()`: removes the word.
- `onClose()`: closes the sheet.

Customization:
- Frequency band and rank formatting adapt to Vietnamese locale.
- Status cards for interval, difficulty, and review due date.

Accessibility:
- Speak and close actions have appropriate ARIA labels. Mastered status is presented alongside visible badge.

Integration:
- Built on top of `BottomSheet` for consistent overlay behavior and safe-area support.

**Section sources**
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)

### UpdateBanner
Visual appearance: gradient banner with rocket icon and dynamic messages describing update availability, download progress, installation prompts, permissions, and failures.

Behavior and interaction:
- Checks for update on mount and tracks download/install lifecycle through module-scoped shared state so long-running operations survive component unmounts.
- States: idle, downloading, installing, permission required, failed.
- Provides start, retry, install-open, and dismiss actions depending on current state.

Props and attributes:
- None; the banner owns its own state and integrates with update libraries.

Accessibility:
- Descriptive status text and action labels are provided via inline content and accessible button semantics.

Responsive design:
- Constrained width and padded layout within app content.

Cross-platform:
- Falls back to opening an external download if in-app updater is not available.

Integration:
- Communicates with update libraries for checking, listening to progress, and installing APK.

```mermaid
flowchart TD
  Enter(["UpdateBanner mounted"]) --> Check["Check for update"]
  Check --> HasUpdate{"Update exists?"}
  HasUpdate -->|No| Hide["Render nothing"]
  HasUpdate -->|Yes| ShowBanner["Render initial banner"]
  ShowBanner --> UserAction{"User action"}
  UserAction -->|Start Download| StartDownload["Start in-app download or fallback"]
  UserAction -->|Dismiss| Dismiss["Dismiss and forget version"]
  StartDownload --> Progress["Emit download progress"]
  Progress --> Install["Mark installing or permission"]
  Install --> Retry{"Retry install?"}
  Retry -->|Yes| Install
  Retry -->|No| Failed["Show failure"]
```

**Diagram sources**
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)

**Section sources**
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)

### ReminderBanner
Visual appearance: amber-toned notification banner with bell icon, headline, explanation, primary and secondary actions, and a close button.

Behavior and interaction:
- Computes whether to show based on reminder settings and today’s minutes studied.
- Primary action dismisses the day’s reminder and navigates to study.
- Secondary action dismisses without navigating.

Props and attributes:
- `settings`: reminder configuration.
- `todayMinutes`: minutes studied today.
- `onDismiss(day)`: stores dismissal for current day.
- `onStudy()`: navigates to study session.

Customization:
- All messages and styles are local to this banner.

Responsive design:
- Constrained width and inline flex layout.

Accessibility:
- Close button has explicit `aria-label`.

Integration:
- Consumed by app shell after deciding daily reminder should appear.

**Section sources**
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)

### RatingPrompt
Visual appearance: compact modal prompting a one-time rating after a minimum usage threshold, presenting five star buttons and a thank-you confirmation.

Behavior and interaction:
- Opens once per device after accumulated minutes meet threshold.
- Selecting a star records value and briefly shows thanks before closing.
- Dismissing without rating stores a nullified record so it does not reopen.

Props and attributes:
- `totalMinutes`: accumulated session or total minutes.

State and persistence:
- Reads/writes rating record with stars and dismissal timestamp.
- Closes automatically after thanks timeout and clears timer on cleanup.

Responsiveness:
- Bottom-aligned on mobile, centered on larger viewports.

Accessibility:
- Star buttons have labels like “X sao”; close button labeled appropriately.

Integration:
- Can integrate with native back handler to close during navigation.

**Section sources**
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)

## Dependency Analysis
Components depend on theme utilities, icons, and lightweight libraries for state and platform behavior:

- `Sidebar` depends on `BrandLogo`.
- `BottomNav` depends on shared `NAV_ITEMS` and re-exports `AppTab`.
- `WordDetailSheet` depends on `BottomSheet`.
- `OnboardingModal` and `RatingPrompt` use persistent storage and helper utilities.
- `UpdateBanner` coordinates with update-related libraries.
- `ReminderBanner` decides visibility from reminder settings.
- Application shell mounts all relevant components.

```mermaid
graph LR
  App["App.tsx"] --> Sidebar
  App --> BottomNav
  App --> TopStats
  App --> MobileHeader
  App --> OnboardingModal
  App --> RatingPrompt
  App --> ReminderBanner
  App --> UpdateBanner

  Sidebar --> BrandLogo
  BottomNav --> Sidebar
  WordDetailSheet --> BottomSheet
  OnboardingModal --> BrandLogo
```

**Diagram sources**
- [App.tsx:1-20](file://src/App.tsx#L1-L20)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)

**Section sources**
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [BottomSheet.tsx:1-68](file://src/components/BottomSheet.tsx#L1-L68)
- [BrandLogo.tsx:1-118](file://src/components/BrandLogo.tsx#L1-L118)
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)
- [App.tsx:1-20](file://src/App.tsx#L1-L20)

## Performance Considerations
- Keep overlays minimal: `BottomSheet` children should avoid heavy rendering until opened.
- Defer non-critical work: `WordDetailSheet` loads frequency data asynchronously and avoids unnecessary computations when frequency data is absent.
- Avoid frequent re-renders in `UpdateBanner`: it uses module-level listeners and increments a small tick counter instead of re-fetching update checks.
- Use static assets: `BrandLogo` renders inline SVG; keep wordmark optional to reduce DOM depth.
- Prefer memoization in consumers: wrap feature views with `useMemo` or `React.memo` where these components are passed as props.
- Respect safe-area insets in sheets and banners to avoid layout thrash near gesture bars.

[No sources needed since this section provides general guidance]

## Accessibility, Responsive Design, and Styling
- Semantic landmarks: `nav`, `aside`, `header`, and `role="dialog"` with `aria-modal` for overlays improve screen-reader context.
- Focus management: interactive controls are native HTML buttons, receiving natural focus order. Keyboard escape closes dialogs implemented by `BottomSheet`.
- Labels: icons are decorative, while actionable elements have explicit labels for clarity.
- Responsive breakpoints:
  - `BottomNav` hides at desktop widths.
  - `Sidebar` hides below desktop widths.
  - `MobileHeader` hides at desktop widths.
  - Overlays anchor bottom on mobile and center on larger screens where applicable.
- Safe area insets: `BottomSheet` applies bottom padding using environment safe-area variables for Android gesture bars.
- Theming and style tokens:
  - Most components use Tailwind classes for colors, spacing, and typography.
  - `BrandLogo` supports a `size` scale and optional wordmark; pass `className` for custom overrides.
  - Banner gradients rely on theme color tokens for brand consistency.
- Animations:
  - Simple hover and transition utilities are used throughout.
  - Explicit entrance/exit motion is left to the host application if needed.

[No sources needed since this section summarizes general guidelines across components]

## Troubleshooting Guide
- Bottom nav inactive state:
  - Ensure `activeTab` matches a known `AppTab` and `onSelectTab` updates the same state consumed by the shell.
  - Verify navigation items define `id`, `label`, and icon consistently.
- Sidebar tab highlight not updating:
  - Confirm `activeTab` prop is correctly passed and react to `onSelectTab`.
  - Check that each `NavItem` has a unique id.
- Onboarding never appearing:
  - Verify persistence helpers return null on missing or malformed records and that the caller triggers the modal when needed.
- Word details missing frequency info:
  - Frequency data may not be ready; verify asynchronous data loading before computing families or ranks.
- Update banner stuck in downloading:
  - Ensure update event listener is cleaned up on unmount and retries occur from failed or permission states.
- Reminder banner appears unexpectedly:
  - Validate reminder settings and today’s minutes; the banner is intentionally conditional.
- Rating prompt reopening:
  - Saving `dismissedAt` prevents repeated asks unless the app resets storage. Ensure total minutes meet threshold only once.

**Section sources**
- [BottomNav.tsx:1-39](file://src/components/BottomNav.tsx#L1-L39)
- [Sidebar.tsx:1-114](file://src/components/Sidebar.tsx#L1-L114)
- [OnboardingModal.tsx:1-158](file://src/components/OnboardingModal.tsx#L1-L158)
- [WordDetailSheet.tsx:1-157](file://src/components/WordDetailSheet.tsx#L1-L157)
- [UpdateBanner.tsx:1-200](file://src/components/UpdateBanner.tsx#L1-L200)
- [ReminderBanner.tsx:1-60](file://src/components/ReminderBanner.tsx#L1-L60)
- [RatingPrompt.tsx:1-118](file://src/components/RatingPrompt.tsx#L1-L118)

## Conclusion
These shared components provide a cohesive, accessible, and responsive UI foundation. Navigation chrome adapts to device size, overlays follow consistent dialog patterns, and banners manage real-world workflows like updates, reminders, and ratings. By composing them through clear props, events, and localized styling, the rest of the app gains consistent behavior, predictable responsiveness, and scalable theming.

[No sources needed since this section summarizes without analyzing specific files]