## Approach

LinguaFlow uses **Tailwind CSS v4** as the sole styling mechanism for its React SPA, compiled by Vite through `@tailwindcss/vite`. Styles live in a single stylesheet (`src/index.css`) and utility classes are applied directly on JSX via `className`. Icons come from the **Lucide React** package, which is chunked separately at build time.

There is no SCSS, styled-components, Emotion, CSS-in-JS, or component library — just plain CSS plus Tailwind utilities.

## Key Files and Packages

- `vite.config.ts` — registers `react()` and `tailwindcss()` plugins; Tailwind is imported there. It also configures manual Rollup chunks so `lucide-react` bundles into an `icons` chunk and `src/features/training/` / `src/features/reader/` get their own chunks.
- `package.json` — declares `tailwindcss ^4.1.13`, `@tailwindcss/vite ^4.1.13`, and `lucide-react ^0.544.0` as runtime dependencies.
- `src/index.css` — the only global stylesheet: it `@import "tailwindcss"`, declares theme tokens under `@theme`, sets base styles, reader progress bars, safe-area paddings, and View Transitions keyframes.
- `src/lib/designTokens.ts` — JS-side design constants only (no CSS): the reader font-size and audio-speed presets consumed by components that change reading settings.
- Icon usage across features (e.g. `LibraryView`, `TrainingView`, `SettingsView`, `TutorView`, `ProfileView`) imports named icons from `lucide-react` rather than inline SVGs.

## Architecture and Conventions

### Theme tokens
All brand colors and fonts are declared once in `@theme` inside `src/index.css`:

- Colors: `--color-brand`, `--color-brand-strong`, `--color-brand-soft`, `--color-accent`, `--color-accent-soft`, `--color-ink-2`, `--color-ink-3`, `--color-line`.
- Font: `--font-sans: "SF Pro Rounded", system-ui, sans-serif` with a comment noting it follows EWA's approach (no embedded webfont).
- `body` defaults under `@layer base`: background `#f8fafb`, text color `#000000`, `font-family: var(--font-sans)`.

These CSS variables are referenced in component stylesheets (for example `var(--color-brand)`, `var(--color-line)`) so changing a token propagates everywhere.

### Typography conventions
Reader content uses a serif stack defined by the `.font-reader` class:
`Charter, Cambria, "Times New Roman", Georgia, serif`, with a comment explaining why `Georgia` is last (pre-digital glyphs split Vietnamese accents on Windows Chrome).
Reader font sizes and audio speeds are not arbitrary numbers — they come from `READER_FONT_SIZES = [12,14,16,18,20,22,24,26]` and `READER_AUDIO_SPEEDS = [0.5..1.5]` in `src/lib/designTokens.ts`.

### Motion
The stylesheet gates all navigation transitions behind `@media (prefers-reduced-motion: no-preference)`. Animations use the View Transitions API (`nav-in-right`, `nav-out-left`, `nav-in-left`, `nav-out-right`, `nav-fade-in`, `nav-fade-out`), driven by `html[data-nav="forward|back|fade"]` attributes toggled at runtime. This is the documented EWA-style page transition approach.

### Mobile-specific primitives
`safe-top` / `safe-bottom` classes wrap content with `env(safe-area-inset-*)` for iPhone-notch safety. Reader progress track/fill (`reader-progress-track`, `reader-progress-fill`) and a custom `<input type="range">` slider (`reader-progress-slider`) override native appearance to match the EWA look and keep a 32px touch target on mobile.

### Iconography
Icons are supplied exclusively through `lucide-react` — components import named symbols rather than hard-coded SVG paths. The `icons` manual chunk in `vite.config.ts` groups them so unused icon trees don't bloat main bundles.

### No CSS modules / no per-component style files
Component files under `src/components/` and `src/features/*/` contain JSX-only code; layout, spacing, color, and typography are expressed as Tailwind utility strings on elements. No `.module.css` or `styled.*` files exist alongside components.

## Constraints Observed

- All UI styling flows through Tailwind utilities and the shared `@theme` tokens in `src/index.css`; adding a new palette requires updating the `@theme` block rather than introducing ad-hoc globals.
- Color literals other than `#000000` / `#f8fafb` should reference the CSS variables defined in `@theme` (as seen in `--color-brand`, `--color-line`, `--color-accent` usages in reader CSS).
- Reader typography must be set via the `.font-reader` class using the documented serif stack.
- Reader font sizes and playback speeds must be chosen from the `READER_FONT_SIZES` / `READER_AUDIO_SPEEDS` arrays exported from `src/lib/designTokens.ts`, not arbitrary values.
- Navigation transitions must use the View Transitions animations keyed by `data-nav` attributes so they respect `prefers-reduced-motion`.
- Safe-area inset padding on iOS is applied through the existing `.safe-top` / `.safe-bottom` helpers rather than manual `env(...)` calls scattered elsewhere.