# Fomantic-UI Migration & Large-Screen Responsive Layout Guide

This document records the architectural decisions, LESS build configuration,
technical pitfalls, and responsive layout design from migrating `mira-ui` off
`@irohalab/semantic-ui` (`2.4.1`) onto `fomantic-ui-less` (`2.9.4`) with custom
`widescreen` and `ultrawide` breakpoints.

---

## 1. Why `fomantic-ui-less` Instead of `@irohalab/semantic-ui` or `fomantic-ui-css`

1. **Native offline fonts (no wrapper package needed)**:
   - `@irohalab/semantic-ui` existed primarily to strip Google Fonts `@import`
     calls from `semantic-ui-css@2.4.1` and bundle local Lato font files.
   - Fomantic-UI `2.9+` sets `@importGoogleFonts: false` and `@importFonts: true`
     by default, shipping local `LatoLatin-*.woff2`, `Lato-*.woff2`, and
     FontAwesome `5.15.4` icon `.woff2` files with `font-display: swap`.
2. **`less@4.x` compatibility**:
   - Legacy `semantic-ui-less@2.4.1` fails under `less@4.x` due to strict
     parenthesis division rules. Fomantic-UI `2.9.4` compiles natively with
     Angular's built-in `less@4.x` pipeline.
3. **High-DPI fractional scaling fix (`.98px`)**:
   - Windows `125%` / `150%` / `175%` scaling produces fractional CSS viewport
     widths (e.g. `1199.33px`), falling into a `1px` dead zone between
     `max-width: 1199px` and `min-width: 1200px` in Semantic UI `2.4.1`.
   - Fomantic-UI defines upper bounds as `(@breakpoint - 0.02px)` (`1199.98px`).
4. **Native `.inverted` dark mode across components**:
   - Adds native `.inverted` support to `card`, `modal`, `dropdown`, `popup`,
     `table`, `form`, `comments`, and `placeholder`.
5. **Why `fomantic-ui-css` must NOT be used directly**:
   - Prebuilt `fomantic-ui-css/semantic.min.css` is **`1.72 MB` minified**
     (`2.03 MB` raw)—nearly `3×` larger than `@irohalab/semantic-ui` (`615 KB`),
     which immediately exceeds Angular's `2mb` initial bundle error budget.
   - Angular's esbuild builder does **not** automatically tree-shake unused CSS
     selectors from global stylesheets, so trimming must happen at **LESS
     compile time** via `fomantic-ui-less`.

---

## 2. `@irohalab/deneb-ui` Compatibility

`@irohalab/deneb-ui` (`6.x`) requires **zero code changes** when the host app
migrates to Fomantic-UI:

- Published `@irohalab/deneb-ui` has no runtime or peer dependency on
  `@irohalab/semantic-ui`.
- Six modules (`UIDialog`, `UIInfiniteList`, `UITimeLineMeter`, `UIScrollbar`,
  `UIPopover`, `UIToggle` / `UIResponsiveImage`) use self-contained CSS (`html`
  root font size remains `14px`, and custom webkit scrollbar width remains
  `10px`).
- Only three modules rely on global Semantic classes, and all three match
  Fomantic-UI `2.9.4` identically:
  - `UIDropdown`: `.ui.dropdown` (`active visible`) + `.menu` (`transition visible` / `hidden`)
  - `UIPagination`: `.ui.pagination.menu` (`inverted`), `a.item.active/disabled`, `angle left/right icon`
  - `UIToast`: `.ui.black.message` *(uses `collections/message`, **not** Fomantic's `modules/toast`)*

> **Trimming rule for `Deneb-UI` consumers**: Always keep `dropdown`,
> `transition`, `menu`, `icon`, and `message` (with `black` enabled) imported in
> your custom `semantic.less`. Fomantic's `definitions/modules/toast` can be
> excluded.

---

## 3. Angular (`@angular/build:application`) Setup & Gotchas

### Directory Structure

See [`../src/semantic/`](../src/semantic):

```text
src/semantic/
  _resolve/depth/.gitkeep            # Anchor for ../../theme.config resolution (keep .gitkeep for git!)
  theme.config                       # Component theme map + @themesFolder / @siteFolder
  semantic.less                      # Imports only the Fomantic modules used by the app
  site/
    globals/
      site.variables                 # Imports variation.variables, fixes @fontPath, sets breakpoints
      variation.variables            # Disables unused Cartesian color/style variations
    elements/
      container.variables            # Widescreen & ultrawide container width variables
      container.overrides            # Widescreen & ultrawide container media queries + .narrow.container
    collections/
      grid.overrides                 # Widescreen & ultrawide column counts, widths, and visibility
    views/
      card.overrides                 # Opt-in widescreen-* and ultrawide-* card column counts
    modules/
      modal.overrides                # Ultrawide modal widths
      rating.overrides               # Legacy .ui.star.rating compatibility (if needed)
```

### Gotcha 1: Resolving `../../theme.config` Without Webpack Aliases

Every definition file in `node_modules/fomantic-ui-less/definitions/<type>s/*.less`
starts with:

```less
@import (multiple) "../../theme.config";
```

Because `@angular/build:application` uses esbuild + `less.render()` (not
Webpack `resolve.alias`), configure `stylePreprocessorOptions.includePaths` in
[`../angular.json`](../angular.json) (on both `build` and `test` targets):

```json
"stylePreprocessorOptions": {
  "includePaths": [
    "src/semantic/_resolve/depth",
    "src/semantic",
    "node_modules/fomantic-ui-less"
  ]
}
```

- When `node_modules/fomantic-ui-less/theme.config` does not exist, Less resolves
  `../../theme.config` against `src/semantic/_resolve/depth` ->
  `src/semantic/theme.config`.
- Commit `.gitkeep` inside `src/semantic/_resolve/depth/` so fresh `git clone`
  environments retain the directory.

### Gotcha 2: Fixing Double `themes/themes/` Font Paths

`fomantic-ui-less` flattens `src/` compared to the upstream `Fomantic-UI` repo,
causing default `@fontPath` (`../../themes/default/assets/fonts`) to resolve to
`node_modules/fomantic-ui-less/themes/themes/...` and fail Angular asset
bundling. Override `@fontPath`, `@imagePath`, and `@supportIE` in
[`../src/semantic/site/globals/site.variables`](../src/semantic/site/globals/site.variables):

```less
@import "variation.variables";

@supportIE: false; /* Emits pure .woff2 without duplicate legacy .woff URLs */
@imagePath: "../../../themes/default/assets/images";
@fontPath: "../../../themes/default/assets/fonts";
```

### Gotcha 3: `variation.variables` Is Ignored Unless Explicitly Imported

Fomantic's `theme.less` loads `themes/default/globals/site.variables` (which
imports the default `variation.variables`) and then loads
`site/globals/site.variables`—it does **not** automatically load
`site/globals/variation.variables`.

- You **must** place `@import "variation.variables";` at the top of
  `src/semantic/site/globals/site.variables` for variation trimming to take
  effect.
- Disabling unused 15-color Cartesian matrices (`@variationTableColors: false`,
  `@variationCardColors: false`, `@variationInputColors: false`,
  `@variationCheckboxColors: false`, `@variationGridColors: false`,
  `@variationLoaderColors: false`, `@variationButtonSocial: false`,
  `@variationButtonTertiary: false`, `@variationButtonAnimated: false`) cuts
  **~220 KB** of minified CSS (`621 KB` raw / `71 KB` gzipped in `mira-ui`).

### Gotcha 4: Higher `.ui.container` Specificity & Legacy `2.4` Differences

1. **`.ui.ui.ui.container:not(.fluid)` specificity `(0,5,0)`**:
   - Semantic UI `2.4.1` used `.ui.container` `(0,2,0)`, so component classes
     like `.user-center-container { width: 700px }` overrode it.
   - Fomantic-UI uses `.ui.ui.ui.container:not(.fluid)` `(0,5,0)`, which beats a
     single component class's `width: 700px`!
   - **Fix**: Always pair custom narrow widths with **`max-width`** (e.g.
     `max-width: 700px`), or add `.ui.narrow.container` (`max-width: 1127px`),
     since `max-width` clamps `width` regardless of `width` selector specificity.
2. **`.ui.star.rating` + bare `<i class="icon">`**:
   - Fomantic-UI generalized ratings to `.ui.yellow.rating` + `<i class="star icon">`.
   - When keeping `.ui.star.rating` compatibility via
     [`../src/semantic/site/modules/rating.overrides`](../src/semantic/site/modules/rating.overrides),
     note that keys in Fomantic's `@colors` map are prefixed with `@`
     (`@colors[@yellow][light]`, **not** `@colors[yellow][light]`).

---

## 4. Large-Screen Breakpoint & Container Architecture

### Why Stock Breakpoints Fall Short on Modern High-DPI Screens

- Stock Semantic/Fomantic stops `.ui.container` growth at `1200px` (`1127px`
  width), wasting `~580px` on `1920px` viewports and `~1,220px` on `2560px`
  viewports.
- Fomantic's built-in `.ui.wide.container` (`1352.4px` starting at `1200px`)
  overflows `1366–1536px` laptops when a left sidebar (`180–210px`) is pinned
  open, while still leaving `~1,000px` unused on `2560px` displays.
- **Ubuntu 4K @ 200% Dock Trap**: A `3840 × 2160` display at `200%` scale has a
  `1920px` logical screen width, **but** Ubuntu's left GNOME dock (`~48–64px`)
  reduces a maximized browser window to **`~1856–1872px`**, which misses a
  strict `min-width: 1920px` query. Starting `widescreen` at **`1800px`**
  reliably matches Ubuntu 4K @ 200% and 1080p @ 100% desktops while leaving all
  `<= 1728px` laptops untouched.

### Adopted 6-Tier Breakpoint Table

| Tier | Viewport Range | `.ui.container` Width | Target Environment |
| --- | --- | --- | --- |
| `mobile` | `<= 767.98px` | `auto` (`1em` margins) | Phones |
| `tablet` | `768px – 991.98px` | `723px` | Tablets |
| `computer` | `992px – 1199.98px` | `933px` | Small screens |
| `largeMonitor` | `1200px – 1799.98px` | `1127px` | 13"–16" laptops (classic layout preserved) |
| **`widescreenMonitor`** | **`1800px – 2399.98px`** | **`1440px`** | **Ubuntu 4K @ 200% (`~1850–1920px`) & 1080p @ 100%** |
| **`ultrawideMonitor`** | **`>= 2400px`** | **`1860px`** | **Windows 4K @ 150% (`2560px`), 1440p @ 100%, 4K @ 100–125%** |

---

## 5. Key Layout Refactor Patterns & Takeaways

### 1. Cap Cover / Poster Column Widths on Detail Pages
Percentage-based poster columns (`width: 30%` / `25%`) look proportional inside
an `1127px` container (`~280–338px`), **but balloon to `465–558px` wide
(`~650–785px` tall)** inside an `1860px` container.
- **Pattern**: At `>= 1800px`, cap poster columns to a fixed track
  (`240–320px`, e.g. `flex: 0 0 300px` or `grid-template-columns: 300px minmax(0, 1fr)`)
  so all extra horizontal width flows into metadata, tabs, character grids, and
  episode lists.

### 2. Scale Card Grid Columns Up (Opt-In Modifiers, Keep Base Font Size)
Simply widening `.ui.five.doubling.cards` from `1127px` to `1860px` makes each
cover card `1.65×` wider and taller rather than showing more items.
- **Pattern**: Use opt-in modifiers (`.widescreen-six`, `.ultrawide-eight`,
  `.widescreen-eight`, `.ultrawide-ten` in
  [`../src/semantic/site/views/card.overrides`](../src/semantic/site/views/card.overrides))
  to keep individual poster cards around `~210–225px` wide across all tiers.
- **Important**: Stock Fomantic `.ui.eight.cards > .card` hardcodes
  `font-size: 11px` (assuming an `1127px` container). Override `font-size: @medium`
  in `widescreen-*` / `ultrawide-*` card rules so titles stay readable at `14px`.

### 3. Reclaim Vertical Space Inside Fixed-Height Virtual Rows
The [Bangumi card](../src/app/home/bangumi-card/bangumi-card.less) groups the
title, optional original title, synopsis and broadcast metadata beside the
cover. Below `768px`, the titles and metadata span the full width above and
below the cover and synopsis. Only show a count when the card receives regular
episodes (`type === 0`); list responses can omit episodes entirely.

Keep the same `16rem` height for loaded and placeholder cards: the timeline and
infinite list both use
[`CARD_HEIGHT_REM`](../src/app/home/bangumi-card/bangumi-card.component.ts)
to position rows.

### 4. CSS Grid Without DOM Re-Parenting for Stateful Media Views
In [`../src/app/home/play-episode/play-episode.html`](../src/app/home/play-episode/play-episode.html),
`VideoPlayerService` attaches a singleton `<video-player>` into a static
`#videoPlayerContainer`. Duplicating containers behind `@if` across breakpoints
would detach the player on resize.
- **Pattern**: Keep a single flat DOM order (`#videoPlayerContainer`,
  `.play-main-content`, `aside.episode-sidebar-panel`, `.comment-section`) inside
  one wrapper:
  - `< 1800px` or `.theater-mode`: `display: block` renders classic top-to-bottom
    flow with an edge-to-edge top player bar.
  - `>= 1800px` default: `display: grid; grid-template-columns: minmax(0, 1fr) 360px`
    (`420px` at `>= 2400px`) places the sticky scrollable episode list beside the
    player with zero DOM re-parenting.
- Observe `#videoPlayerContainer` with `ResizeObserver` filtering strictly on
  **width** changes (`Math.round(entry.contentRect.width) !== lastWidth`, plus
  `min-width: 0; overflow: hidden` on the grid item) so shrinking from Theater
  Mode back to Two-Column Mode never props open the `1fr` track or triggers a
  height-resize loop.
- Avoid importing parent components at runtime inside standalone child control
  buttons (pass state via `@Input()` / `@Output()` or an `InjectionToken`) to
  prevent Angular `NG0919` ESM circular-dependency errors in tests and builds.
