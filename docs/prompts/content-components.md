---
target:
  - components/content/content-header.tsx
  - components/content/content-new-button.tsx
  - components/content/content-count.tsx
  - components/content/content-search.tsx
  - components/content/content-filter.tsx
  - components/content/content-sort.tsx
  - components/content/content-row.tsx
  - components/content/content-manage-button.tsx
  - components/content/content-list.tsx
  - components/content/content-badge.tsx
refactors:
  - app/tags/ (TAGS and CATEGORIES tabs)
  - app/books/
  - app/projects/
---

# Content components refactor

The `/tags` (two tabs), `/books` and `/projects` pages share the same structure: a toolbar above a bordered list of rows. Break them into shared components in `components/content/` and rebuild the three pages on top of them. This is a refactor with a few UI changes, listed below. It changes no data logic.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read the three pages and everything in their `_components/` folders (list, row, form, dialog, progress bar, deadline label, color picker, confirm dialog, duration input, data hooks).
3. Read `components/dropdown.tsx`, `components/icons/down`, `components/shortcut`, and the `KbdShortcuts` component. `shortcut` shows hints. `KbdShortcuts` registers keybinds. If `shortcut` does both, use only that. Learn each API before writing anything.
4. Read the shared last-used formatter (the one that produces `NEVER` and `10H AGO`).
5. List what you will move, merge and delete before changing anything.

## Rules

1. Every dropdown uses `components/dropdown.tsx`. Do not write new dropdown logic. If it lacks something you need (custom trigger, action-menu mode, option shortcuts, anchoring, a selected marker), extend that file minimally and report the change.
2. Buttons use the headlessui `Button`. Inputs use headlessui `Input` inside `Field` / `Label` (the label can be `sr-only`).
3. Always prefer headlessui components over native elements (`Menu`, `Listbox`, `Field`, `Label`, `Input`, `Button`, `Dialog`, `Tab`). Plain `div`, `ul` and `li` are fine for layout.
4. Dropdown triggers show `components/icons/down`. If `dropdown.tsx` already renders it, do not add a second one.
5. Show every keyboard shortcut with `components/shortcut`. Never hardcode hint text like `[N]` or `[/]`. Register keys through `KbdShortcuts`. Never write raw `keydown` listeners.
6. **Active items in dropdowns never change background.** This covers both the hover/keyboard-highlighted item (headlessui `data-active`) and the selected value.
   - The highlighted item uses a 1px outline.
   - The selected item uses a check mark (reuse an icon from `components/icons/` if one exists, otherwise inline SVG).
7. Design language stays as is: terminal-style monospace, all caps, flat rectangles with no rounded corners or shadows, bracketed muted shortcut hints, theme tokens including dark/light. No new colors beyond the user-chosen item colors.
8. Files are kebab-case, and components are named exports. Do not edit the managers, `components/dropdown.tsx` (other than rule 1), or the top nav.

## About the reference image

The colored boxes and labels (yellow, cyan, magenta, green, blue, red) are annotations that name the components. They are not design. Ignore the tinted fills behind them. The red region (separate EDIT / DELETE / DONE columns) is being replaced by one `ContentManageButton`.

## Components (`components/content/`)

### `content-new-button.tsx`: `ContentNewButton`

`{ label?: string; shortcut?: string; onClick: () => void; disabled?: boolean }`. Renders `NEW` plus the shortcut hint (default `N`) as a headlessui `Button`, dark gray flat fill. The label comes from the caller if the page needs different wording.

### `content-count.tsx`: `ContentCount`

`{ shown: number; total: number; singular: string; plural: string }`. Renders `9 TAGS`, `1 BOOK`, `4 PROJECTS`. When `shown !== total` (search or filter active) it renders `3 OF 12 TAGS`. Muted, no wrapping.

### `content-search.tsx`: `ContentSearch`

`{ value: string; onChange: (v: string) => void; placeholder?: string }`.

- headlessui `Input` in a `Field` with an `sr-only` `Label`. Placeholder `SEARCH`. The `/` hint comes from `Shortcut`, placed separately from the placeholder so the placeholder never truncates.
- `/` focuses the input (registered via `KbdShortcuts`, ignored while typing in any input). `ESC` inside the input clears it if it has text.
- Show a `CLEAR` action when it has text.
- Pass the raw value up. The page debounces if needed and filters client-side. Only the active tab's instance may register `/`.

### `content-filter.tsx`: `ContentFilter`

`{ label?: string; options: { value: string; label: string; shortcut?: string }[]; value: string; onChange: (v: string) => void }`.

- Uses `dropdown.tsx`. Trigger shows the muted `label` (e.g. `STATUS`), the current option's label, its shortcut hint (if any) via `Shortcut`, and the down icon.
- Options that carry a `shortcut` show it via `Shortcut` and register it via `KbdShortcuts` while mounted, so it works with the dropdown closed.
- Selected option: check mark. Highlighted option: 1px outline. No background changes (rule 6).

### `content-sort.tsx`: `ContentSort`

Same props and behavior as `ContentFilter` (`label` defaults to `SORT`), with its own export. It is a thin wrapper over the same underlying dropdown pattern, with no duplicated logic. It replaces the inline NAME / LAST USED toggles. The page passes the options, so the projects page can add or remove its COMPLETED option dynamically.

### `content-manage-button.tsx`: `ContentManageButton`

`{ items: { label: string; onSelect: () => void; disabled?: boolean }[]; disabled?: boolean; ariaLabel?: string }`.

- One headlessui `Button` trigger labeled `MANAGE` with the down icon, opening an action menu (headlessui `Menu` via `dropdown.tsx`). Anchor the menu to the trigger's bottom end so it never overflows the viewport.
- Item order is whatever the page passes. Pages pass: **Edit**, **Delete**, then the page-specific action (**Mark Done** / **Reopen**, projects only).
- Selecting an item closes the menu, then runs `onSelect`. Edit opens the page's edit dialog, and Delete opens the page's existing confirm dialog. Mark Done and Reopen act directly, with no confirmation, as before. DELETE has no special color.
- Focus returns to the trigger when the menu or any dialog opened from it closes.

### `content-row.tsx`: `ContentRow`

```ts
type ContentRowProps = {
  color?: string; // swatch; empty outlined square when missing, so rows stay aligned
  title: string;
  subtitle?: ReactNode; // tags: [category] + billable badge; books: authors; projects: deadline label + date
  details?: ReactNode; // projects: progress bar and text, full width under the title block
  trailing?: ReactNode; // last-used text (NEVER, 10H AGO); categories: tag count
  muted?: boolean; // completed projects: quieter text
  onOpen?: () => void; // clicking the row opens edit
  manage: ContentManageButtonProps;
};
```

- The row container is a `div`/`li`. The main clickable area is a headlessui `Button` that calls `onOpen`. `ContentManageButton` is a **sibling** of that button, never nested inside it, because nested buttons are invalid. The trigger must not also fire `onOpen`.
- Desktop: one row of fixed-width cells so the right edge lines up on every row and every page. Order: swatch | title block (flex-1, `min-w-0`, title truncates, subtitle on a second muted line) | trailing (fixed width, right-aligned, no wrapping) | manage button (fixed width). Put widths on the cells themselves, as shared constants. Rows with no `trailing` still render the empty cell.
- `details` renders under the title block, spanning the full width of that block.
- Mobile (below `md`): line 1 = swatch, title (truncate), manage button. Line 2 (indented under the title) = subtitle on the left, trailing on the right. `details` goes below. Tap targets are at least 44px.
- Full titles go in a `title` attribute when truncated.

### `content-badge.tsx`: `ContentBadge` (small addition)

`{ children; variant?: "outline" | "inverted" }`. Outline for `BILLABLE 90.00/H`, inverted for `OVERDUE 4D`, `LATE`, `OVER`. Status is always text, never color alone.

### `content-list.tsx`: `ContentList` (small addition)

`{ state: "loading" | "error" | "empty" | "no-matches" | "ready"; query?: string; onRetry?: () => void; onClearSearch?: () => void; emptyMessage: string; children }`.

- The bordered list container. Renders the existing messages: `LOADING...`, the error banner with `RETRY`, the page's empty message, and `NO MATCHES FOR "<query>"` with `CLEAR SEARCH`.
- Move the states exactly as the pages have them today. Do not change copy except where a message mentions the old layout.

### `content-header.tsx`: `ContentHeader`

```ts
type ContentHeaderProps = {
  onNew: () => void;
  newLabel?: string;
  count: ContentCountProps;
  search: ContentSearchProps;
  filter?: ContentFilterProps; // omitted on pages with no filter
  sort?: ContentSortProps; // omitted when there is nothing to sort
};
```

- Composes the other components. Optional pieces are simply not rendered. Layout on desktop (`md:` and up), one row inside the list card's top border: `ContentNewButton`, then `ContentCount` **immediately to its right**, then `ContentSearch` taking the remaining space (`flex-1`, `min-w-0`), then `ContentFilter`, then `ContentSort` at the right.
- Mobile: row 1 = `ContentNewButton` + `ContentCount`. Row 2 = `ContentSearch`, full width. Row 3 = filter and sort side by side, equal width (a 2-column grid; a single control takes the full row).
- Labels never wrap (`whitespace-nowrap`). Every control is at least 44px tall on mobile. Hints are hidden on touch devices by whatever mechanism `Shortcut` already uses. Do not duplicate that logic.

## Page wiring

| Page / tab              | New      | Count        | Search matches      | Filter                                                          | Sort options                                                      | Row subtitle                  | Row details / trailing                 | Manage items                     |
| ----------------------- | -------- | ------------ | ------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------- | -------------------------------------- | -------------------------------- |
| `/tags`, TAGS tab       | tag      | `TAGS`       | name, category name | category (ALL, UNCATEGORIZED, each category)                    | NAME, LAST USED                                                   | `[CATEGORY]` + billable badge | trailing: last used                    | Edit, Delete                     |
| `/tags`, CATEGORIES tab | category | `CATEGORIES` | name                | none                                                            | none                                                              | none                          | trailing: tag count                    | Edit, Delete                     |
| `/books`                | book     | `BOOKS`      | name, authors       | none                                                            | NAME, LAST USED                                                   | authors                       | trailing: last used                    | Edit, Delete                     |
| `/projects`             | project  | `PROJECTS`   | name                | STATUS: ACTIVE `[1]`, OVERDUE `[2]`, COMPLETED `[3]`, ALL `[4]` | DEADLINE, NAME, LAST USED (+ COMPLETED while status is COMPLETED) | deadline label + date         | details: progress; trailing: last used | Edit, Delete, Mark Done / Reopen |

- **Search is client-side everywhere:** case-insensitive, unicode-aware substring match (`toLocaleLowerCase`) over the columns above, on the already-loaded list. Each tab keeps its own query. On `/books`, stop passing `search` to `listBooks`.
- Keep every existing behavior: the `N` shortcut, the `1`/`2` tab keys on `/tags`, the status keys `1`-`4` on `/projects`, last-used formatting, color swatches, sort fallbacks (e.g. COMPLETED sort falls back to DEADLINE when the status changes), refetch after writes, error handling, and stale-response guards.
- Edit and Delete open the pages' existing form and confirm dialogs. Do not rewrite those dialogs. Done and Reopen call the same manager functions as before.
- Page-specific pieces (`ProgressBar`, `DeadlineLabel`, forms, `DurationInput`) stay in their page's `_components/`. Anything imported by more than one page moves to `components/` (kebab-case), not `components/content/`.

## Cleanup

- Delete the page-local list, row, toolbar, sort toggle, count and action-button components that the new ones replace. Remove unused imports and dead code.
- Do not leave both versions around. Where an existing variant in `app/*/_components/` is better than what you would write, move it into `components/content/` and generalize it.

## Responsive

- Mobile first. Design for 375px, then scale up at `md`. No horizontal scroll from 320px up.
- Text in flex children uses `min-w-0` + `truncate`.
- No control label wraps. Dropdown panels are at least as wide as their trigger and never wider than the viewport.

## Verification

1. Run typecheck, lint and build, and fix everything you introduced.
2. At 375px and 1280px, compare each page to the reference image and to the current behavior:
   - `ContentCount` sits immediately right of `NEW`, and search is on every page and on both `/tags` tabs.
   - Filter and sort are dropdowns, and the selected option shows a check mark with no background change.
   - One `MANAGE` dropdown per row replaces EDIT / DELETE / DONE. Edit and Delete open the dialogs, and Mark Done / Reopen work on `/projects`.
   - The last-used and manage columns line up on every row.
   - Clicking the row still opens edit, and `MANAGE` does not also open it.
3. Check the keyboard: `N`, `/`, the `1`-`2` tab keys, the `1`-`4` status keys, `ESC` to clear search, and arrow keys, Enter and ESC in every dropdown. Focus returns to the trigger after each dropdown or dialog closes.
4. Confirm only the active tab's search registers `/`.

## Output

Report the files you created, moved, extended and deleted, any change you had to make to `components/dropdown.tsx`, how `Shortcut` and `KbdShortcuts` split responsibilities, and anything you could not do as specified.
