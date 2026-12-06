---
target:
  - lib/hooks/use-streak.ts (expose days and weekStart)
  - components/streak-provider.tsx (pass them through the context)
  - app/stats/page.tsx (create if missing)
  - app/stats/_components/streak-heatmap.tsx (new)
depends-on:
  - lib/managers/streak.ts, lib/streak-utils.ts, lib/day-utils.ts (already implemented)
  - the existing theme tokens and shared components
---

# 365-day streak heatmap (stats page)

Add a GitHub-style 365-day heatmap of the `users/{uid}/days` collection to the stats page. It shows, for each day in the last 365 days, how much counted time was logged and whether the day met the streak minimum, with rest days marked distinctly. It reads data that the streak context already keeps live.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `lib/hooks/use-streak.ts`, `components/streak-provider.tsx`, `lib/streak-utils.ts`, `lib/day-utils.ts`, `lib/managers/streak.ts`. Note the shape of `DayTotals`, `STREAK_DEFAULTS`, `STREAK_LIMITS`, `isDayMet`, `weekdayOfKey` and `addDaysToKey`.
3. Read `app/stats/page.tsx` if it exists (else create it), and one existing page under `app/` for the layout and header pattern, plus `components/daily-goal.tsx`, `components/panel.tsx` and one dialog (`app/goals/_components/streak-settings-dialog.tsx`) for the design language.
4. Confirm whether offline persistence is enabled in `lib/firebase.ts` and report it.
5. List the files you will change before changing them.

## Stack

- TypeScript, React, Tailwind, `@headlessui/react` (v2). No other UI libraries, no new dependencies, no chart library (the heatmap is a CSS grid of `<button>`s, not a canvas or SVG chart).
- No Firestore access from the stats page itself: all data comes through `useStreakContext()`. If you find yourself importing `db` or `getFirestore` here, stop and report.
- Do not modify the streak manager, `use-streak.ts` beyond the two additions below, `day-utils.ts` or `streak-utils.ts`.

## 1. Extend the streak context (minimal)

In `lib/hooks/use-streak.ts`:

- Include the already-subscribed `days: DayTotals` map in the hook's return value.
- Include the user's `weekStart: WeekStart` from the same profile read the hook already uses for `timezone`.
- The `StreakProvider` and `useStreakContext()` must pass both through unchanged.

Do not change anything else in the hook. Do not add new subscriptions. Do not change the 400-day `lookbackDays` range. This is only an exposure change.

## 2. The heatmap component

Create `app/stats/_components/streak-heatmap.tsx`, exported as `StreakHeatmap`. It receives no props and reads from `useStreakContext()`.

### Grid math (implement exactly)

- `todayKey` = today's local key (`zonedDayKey(now, timezone)`).
- The **visible window** is `[todayKey - 364, todayKey]` (365 days).
- The **grid start** is the `weekStart` day on or before `todayKey - 364`: `gridStart = shiftBackToWeekday(todayKey - 364, weekStart)` using `weekdayOfKey` and `addDaysToKey` from the existing helpers. A small internal helper is fine.
- The grid is `weeks` columns × 7 rows, where `weeks = ceil(daysBetween(gridStart, todayKey) + 1) / 7)`. Typically 53.
- Column `c`, row `r` maps to `key = gridStart + (c * 7 + r)`.
- A key **> `todayKey`** (future days in the current week) is rendered as an invisible, non-interactive cell so the grid keeps its shape. Do not render a tooltip or count it in any summary.
- Rows are ordered from the `weekStart` day: row 0 = `weekStart`, row 6 = the day before it. Compute `weekdayIndexOf(key, weekStart)` from `weekdayOfKey` and `weekStart`.

### Cell intensity (per-day, not global)

For each cell with `key <= todayKey`, compute:

```
const required = day?.requiredSec ?? settings.minSec;
const ratio = day ? day.totalSec / required : 0;
```

- `ratio === 0` → **L0** (empty)
- `ratio < 0.25` → **L1**
- `ratio < 0.5` → **L2**
- `ratio < 0.75` → **L3**
- `ratio >= 1` → **L4** (met; `isDayMet(day, settings.minSec)` is true, but use this ratio form so the snapshot rule is honored)

Map L0–L4 to the project's theme tokens as five steps of increasing brightness against the near-black background. A reasonable default is `bg-zinc-900` (L0 is actually a 1px `border-zinc-800` with transparent fill), then `bg-zinc-800 / 700 / 600 / 400` for L1–L4. Map the L4 color to the theme's emphasis/accent token if one exists (the same token the daily footer uses for a met goal). The five steps must remain distinguishable in both themes.

### Rest days

A cell is a rest day when `settings.restWeekdays` includes `weekdayOfKey(key)`. Rest days are **calendar-determined, retroactive** (a missed rest day never broke the streak in the past), so this uses the current setting.

- **Missed rest day** (not L4): render a `·` centered in the cell in `text-zinc-600`, with the L0 border style. It reads as "neutral", not as "empty". Do not use a dashed border, because it reads as "disabled".
- **Met rest day** (L4): render exactly like any other met day. No `·`, no extra marker. The point of a rest day is that it _can't_ break the streak, not that it must be called out.

### Labels

- **Row labels** on the left, muted, in the user's `weekStart` order. Show three or four labels depending on `weekStart`: for `"mon"` → `MON / WED / FRI` at rows 0, 2, 4; for other `weekStart` values, pick three evenly spaced rows. Use the existing `WeekStart` codes uppercased.
- **Month labels** across the top: one per column, but only the column where the month changes (the first full week of each month), rendered as `JAN`, `FEB`, …. Skip a label if the previous column has the same month. Use `addDaysToKey` and a small internal formatter; do not use `Intl.DateTimeFormat` with `{ month: "short" }` because that respects locale and you want the design language's all-caps three-letter labels.
- **Legend** below the grid, right-aligned, muted: `LESS [][][][][] MORE` where each `[]` is a cell swatch in L0–L4, plus one rest-day swatch showing the `·` marker. This is one `aria-hidden` group.

### Hover, focus and interaction

- Each cell is a `<button type="button">`, 12px square (`size-3`), no rounded corners (`rounded-none`), with an `aria-label` of the form `2026-12-06: 2h 30m, 4 sessions, met` (or `not met`, `rest day`, `no sessions`). This is the tooltip's text too, so no custom tooltip is strictly required.
- **Custom tooltip** (optional, but preferred for the design language): a headlessui `Popover` anchored to the cell, or a positioned `<div>` shown on hover/focus, styled like the rest of the panel: flat, monospace, near-black background, 1px light border, no rounding, no shadow. Content: the date on line 1 (`2026-12-06`), the time and sessions on line 2 (`2H 30M · 4 SESSIONS`), and a badge on line 3 (`MET` / `NOT MET` / `REST DAY`). If the cell is a rest day that was met, show `MET · REST`. Do not show a tooltip for future cells.
- **Click**: no-op by default. Add a `// TODO(extension): navigate to /sessions?date=YYYY-MM-DD` comment. Do not invent a route that does not exist.
- **Keyboard**: cells are Tab-reachable in column-major order (so the sequence follows the calendar). Do not add arrow-key navigation; it fights the page's other shortcuts and the grid is still fully traversable with Tab.

### Summary row (above the grid)

One muted line, with `whitespace-nowrap`:

```
365 DAYS · {metCount} MET · {restMissedCount} REST · {partialCount} PARTIAL
```

- `metCount` = days in the visible window where `isDayMet` is true, using the per-day snapshot.
- `restMissedCount` = rest days that were not met.
- `partialCount` = days with `0 < totalSec < required`.
- Future cells never count. Days with no `days` doc count as missed (not met, not partial, not rest-missed unless their weekday is a rest day).
- If `streak.capped` from the context is true, append `· 400+` on the end, since the visible window shows only 365 of them.

## 3. Page layout

`app/stats/page.tsx` (create if missing):

- `"use client"`. Wrap in the existing page shell and header pattern (mono font, near-black, all-caps labels, 1px muted borders).
- A page header `STATS`, muted subtitle `LAST 365 DAYS`, then the heatmap card.
- The heatmap card: flat rectangle, 1px muted border, `rounded-none`, with the summary row, then the grid with month labels on top and day labels on the left, then the legend.
- The page currently only shows this heatmap. Leave room for future sections (a second card would go below; do not add one now).

## 4. States

- **Loading** (`status === "loading"`): the card renders with a `LOADING...` line inside it, and the grid space is reserved (set a fixed height equal to 7 rows + month label row + legend) so the page does not jump when the data arrives.
- **Error** (`status === "error"`): render `COULD NOT LOAD STREAK DATA.` with a `RETRY` button wired to `retry()` from the context. No grid.
- **Empty (no day docs at all across 365 days)**: still render the grid (all L0), with a single muted line under it: `NO SESSIONS IN THE LAST 365 DAYS. START THE TIMER TO FILL THIS IN.` — do not replace the grid with an empty state, since it shows the streak calendar of the _current_ day and is still informative (all rest days, etc.).
- **No rest days and no days met for a long stretch**: the grid still renders; the summary reflects it. No special state.

## 5. Responsive (mobile first)

- 53 × (12px + 2px gap) ≈ 750px wide. On viewports narrower than that, the grid **scrolls horizontally**, not shrinks. Wrap the grid in `overflow-x-auto` with `scrollbar-width: thin`, and keep the row labels and month labels sticky (`sticky left-0` for row labels, `sticky top-0` for month labels inside a relative container).
- The summary row and legend stack vertically on mobile.
- The legend swatches are at least 44px apart for tap targets (they are not interactive, but spacing avoids accidental cell taps next to them).
- Cells shrink to 10px (`size-2.5`) below `md:` to fit more weeks before scrolling becomes necessary. Do not shrink below 10px.
- Hints and shortcut strings: not applicable here — no shortcuts on this page.
- No horizontal scrolling of the page itself at 320px up. Only the grid scrolls.

## 6. Accessibility

- The grid has `role="grid"` with `aria-label="365 day streak heatmap"`. Each column is `role="row"`? **No** — the visual grid is columns of weeks, but the DOM order should read as rows of a calendar. Use `role="grid"` with rows = weeks, cells = days (each column is a row in the DOM). This makes the reading order and the visual order match. Do not use `role="row"`/`role="gridcell"` if the DOM is column-major.
- Each cell has its `aria-label` as described above. The visual grid layout (columns = weeks) is achieved with CSS `grid-template-columns: repeat(weeks, 1fr)` and `grid-auto-flow: column`, not with a DOM structure that reverses the logical order.
- Every interactive element has a visible focus style (1px light outline or inverted block). Cells use the light 1px outline, same as the rest of the app.
- The legend is `aria-hidden="true"` since it duplicates information already present in the cell labels.
- Contrast of each intensity level must be readable on both themes. If a level falls below WCAG AA against its neighbors, raise it one step.

## 7. Verification

1. Run the project's typecheck, lint and build.
2. With the emulator and a seeded user (10–15 sessions across several days, including one rest day met and one rest day missed, one partial day, and a long empty stretch), open `/stats` at 375px and 1280px and confirm:
   - The grid is 53 columns on both sizes.
   - The first column starts on the user's `weekStart` day.
   - The last column ends on `today`, and future cells in that column are invisible.
   - A missed rest day shows `·` and reads as neutral, not empty.
   - A met rest day looks like any other met day.
   - A day logged against a 1h `requiredSec` with 1h 30m total shows L4 even if the current `minSec` is 3h.
   - The summary numbers add up: `metCount + restMissedCount + partialCount + emptyCount = 365` (empty = no days doc, not rest).
   - Tooltips appear on hover and on keyboard focus, and show `MET` / `NOT MET` / `REST DAY`.
   - On mobile the grid scrolls horizontally and row labels stay visible.
3. Test the page with the network offline after one load, to confirm the cached `days` render (offline persistence must be enabled; if it is not, say so and stop).
4. Do not add tests unless the project already has UI tests for `app/stats` or `app/goals`.

## 8. Output

Report the files you created and changed, the theme tokens you mapped L0–L4 to in each theme, whether offline persistence is enabled, and anything you could not do as specified. If `useStreak`'s existing 400-day subscription does not actually expose the `days` map (only derived values), stop and report what it exposes — do not work around it by subscribing separately.
