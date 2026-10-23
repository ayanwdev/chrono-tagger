---
target:
  - app/stats/page.tsx
  - app/stats/_components/stats-dashboard.tsx
  - app/stats/_components/charts/activity-chart.tsx
  - app/stats/_components/charts/distribution-chart.tsx
  - app/stats/_components/use-stats-data.ts
depends-on:
  - lib/managers/session.ts
  - lib/managers/{tag,book,project,category}.ts
  - recharts (new dependency)
---

# Stats Dashboard with Recharts

Upgrade the `/stats` page from a simple session log to a full analytics dashboard using `recharts`. The dashboard aggregates time from `counted` sessions over the last 30 days. It maintains the CHR-TAG design language: terminal aesthetic, flat surfaces, square corners, and no decorative gradients.

## Before coding

1. Read the existing `Session` model and `listSessionsInRange` from `lib/managers/session.ts`.
2. Note the CHR-TAG theme tokens from `style-guide.md`[cite: 3]. Recharts defaults to rounded, white, shadowed tooltips that will severely clash with the app. You must override them.

## 1. Data Hook Update (`use-stats-data.ts`)

Instead of just paginating, fetch the last 30 days of data for the dashboard aggregates.

- Add a new exported hook: `useDashboardData(uid, timezone)`.
- **Fetch:** Compute `startDate` (30 days ago at 00:00 in the user's timezone). Use `sessionManager.listSessionsInRange({ from: startDate, countedOnly: true }, { maxDocs: 5000 })`.
- **Lookups:** Fetch tags, categories, books, and projects in parallel to resolve names and colors.
- **Aggregations (Client-side):**
  1. `totalDurationSec`: Sum of all fetched session durations.
  2. `dailyActivity`: Array of `{ date: 'YYYY-MM-DD', durationSec: number }` for the Bar Chart, padded with 0s for days with no activity.
  3. `categoryDistribution`: Array of `{ name: string, durationSec: number, color: string }` for the Pie Chart. (Map `categoryIds` to their names/colors. Group untagged/uncategorized time into `{ name: 'UNCATEGORIZED', color: '#71717B' }`).
  4. `projectDistribution`: Same structure as above, but for `projectIds`.

## 2. Recharts Theming Rules (Crucial)

Recharts must be stripped of its default styling to fit the terminal-style UI.

- **Fonts:** Pass `style={{ fontFamily: 'inherit' }}` or `style={{ fontSize: 12 }}` to axes and tooltips so they use DM Mono[cite: 3].
- **Tooltips:** Use the `<Tooltip />` component but completely override its wrapper: `contentStyle={{ backgroundColor: 'var(--background)', borderColor: 'var(--foreground)', borderRadius: 0, padding: '8px', color: 'var(--foreground)', textTransform: 'uppercase' }}`. No shadows.
- **Axes:** Remove axis lines if they look cluttered (`axisLine={false}`), keep tick marks minimal, and format tick values to uppercase (`12H`, `OCT 12`).
- **Responsive:** Always wrap charts in `<ResponsiveContainer width="100%" height="100%">`.

## 3. Charts (`app/stats/_components/charts/`)

### `activity-chart.tsx`

A `<BarChart>` showing the last 30 days of activity.

- **X-Axis:** `dataKey="date"`, formatted to short dates (`OCT 12`). Show fewer ticks on mobile.
- **Y-Axis:** Duration, formatted to hours (`1H`, `2H`).
- **Bars:** `<Bar dataKey="durationSec" fill="var(--foreground)" radius={0} />`. No rounded corners.

### `distribution-chart.tsx`

A `<PieChart>` (specifically a donut) showing time spent per category or project.

- **Donut:** `<Pie dataKey="durationSec" innerRadius="60%" outerRadius="80%" paddingAngle={2} stroke="none">`.
- **Cells:** Map through the data and render a `<Cell key={name} fill={color} />` using the user's stored hex colors.
- **Tooltip:** Show `[CATEGORY NAME] 12H 30M`.
- **Legend:** Build a custom HTML legend below the chart. Flat color square (12px), name, and percentage of total.

## 4. Page Layout (`app/stats/page.tsx` & `stats-dashboard.tsx`)

- **Tabs:** Use headlessui to toggle between `DASHBOARD` and `LOG`. The `LOG` tab holds the existing paged session list.
- **Dashboard Layout:**
  - **Top Row (Summary Cards):** 3-4 flat rectangular boxes (`border border-foreground/20`[cite: 3]). Show `TOTAL TIME (30D)`, `DAILY AVERAGE`, and `TOP PROJECT`. Large, bold mono numbers.
  - **Middle Row:** The Activity Bar Chart. Height ~300px. Title `ACTIVITY (LAST 30 DAYS)`.
  - **Bottom Row:** Two columns on desktop (grid), stacked on mobile. Left: Category Distribution Donut. Right: Project Distribution Donut. Height ~250px each.

## 5. Responsive & Accessibility

- Ensure charts do not cause horizontal scrolling on mobile (375px).
- `ResponsiveContainer` requires a parent element with a fixed height (e.g., `h-[300px]`).
- For screen readers, provide a visually hidden `<table>` or summary `<div>` containing the raw aggregated data behind the charts. SVG charts are notoriously difficult to make accessible.

## Output

Report the files you created or modified, the exact Recharts style overrides you applied to match the CHR-TAG design language, and any performance concerns with the client-side aggregation.
