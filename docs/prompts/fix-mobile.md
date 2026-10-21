# Task: fix mobile layout on /books, /projects and /tags

Fix responsive issues in the existing pages. This is a UI-only change. Do not touch `lib/managers/*`, `lib/auth.ts` or any data logic.

## Before changing anything

1. Read `AGENTS.md` / `CLAUDE.md` if present, and follow the project conventions.
2. Read `app/books/`, `app/projects/` and `app/tags/` (pages and `_components/`), plus any shared components they use (`ColorPicker`, `ConfirmDialog`, buttons, inputs, nav).
3. List the problems you find per file before editing, then fix them.

## Context

The app is CHR-TAG: terminal-style monospace UI, near-black background, all-caps labels, flat rectangular elements with no rounded corners or shadows, and bracketed shortcut hints like `NEW [N]`. Keep that design language exactly. This task changes layout only, not the look.

## Observed problems (375px wide viewport)

- **Rows:** name, last-used and 2-3 action buttons share one line. Project names truncate to `UG2300…`, and the long date wraps (`December 02, 2026`).
- **Books toolbar:** the search placeholder is cut off at `SEARCH TITLE OR AUTHOR [/`. `NEW` sits beside a stacked block of controls.
- **Projects toolbar:** the `LAST USED` sort label wraps onto two lines. The status filter, `NEW` and the sort control are scattered across rows.
- **Shortcut hints:** `[N]`, `[/]`, `[CTRL+ENTER]` and `[ESC]` take up space on touch devices where they are useless.
- **Copy:** `1 BOOKS` is not pluralized correctly (also check `1 PROJECTS` and tags).

## Required fixes

**Approach:** mobile first. Base classes target 375px, and `md:` (768px) restores the current desktop layout. The desktop appearance must not change.

**Rows (books, projects, tags, categories)**

- Stack on mobile:
  - Line 1: swatch, name (`min-w-0 flex-1 truncate`, full text in a `title` attribute), last-used time.
  - Line 2: meta (authors, deadline, progress, category, billing).
  - Line 3: action buttons.
- Action buttons are equal width on mobile (`flex-1`), at least 44px tall (`min-h-11`), and return to compact auto-width at `md:`.
- Meta text must not wrap mid-label. Use `whitespace-nowrap` for labels like `DUE IN 42D`, and show the date on the same line as `YYYY-MM-DD` (not a long month format).
- Progress bars span the full row width on mobile.

**Toolbars**

- Stack vertically on mobile in this order: search (if any), filters and sort, `NEW` button.
- `NEW` is full width on mobile.
- Sort controls: use a grid (`grid grid-cols-N`) or a `Listbox` so no label ever wraps. Add `whitespace-nowrap` to every option.
- Filters (status, category) are full-width `Listbox` buttons on mobile.
- Search input is full width. The `[/]` hint is not part of the placeholder. Render it separately in a `hidden md:inline` element, and keep the placeholder short (`SEARCH`).
- Counts are pluralized correctly (`1 BOOK`, `2 BOOKS`, `1 PROJECT`, `1 TAG`).

**Shortcut hints**

- Hide every bracketed hint on touch devices: `hidden md:inline`, or the `[@media(hover:none)]:hidden` variant if the project already uses it. The shortcuts themselves keep working.
- Do not let a hidden hint leave behind extra gap or padding.

**Dialogs (all forms and confirms)**

- Full width on mobile with a small margin, `max-h-[100dvh]` with internal scrolling, and the button footer pinned to the bottom of the dialog.
- Inputs are at least 44px tall. Font size is at least 16px on inputs so iOS Safari does not zoom on focus.
- Author rows (books), the color picker and the duration input must fit at 375px with no horizontal overflow.

**Page shell**

- Page padding is `px-3 md:px-6`. The list border runs edge to edge on mobile.
- No horizontal scrolling at any width from 320px up.

**General rules**

- Every text-bearing flex child gets `min-w-0`, because truncation does not work in flex without it.
- Do not use fixed pixel widths on text containers. Prefer `w-full`, `flex-1` and `max-w-*`.
- Reuse existing Tailwind tokens and components. Do not add dependencies or new colors.
- Extract a shared component (for example `ListRow`, `Toolbar` or `ShortcutHint`) only if the same pattern repeats in three or more places. Otherwise edit in place.

## Verification

1. Run the project's typecheck, lint and build, and fix anything you introduced.
2. Check each page at 320px, 375px, 768px and 1280px (use the dev server and a browser, or Playwright if it is already set up). Confirm:
   - No horizontal scroll.
   - No wrapped control labels.
   - No truncated text without a `title` attribute.
   - Desktop (`md:` and up) looks the same as before.
3. Do not add tests unless the project already has UI tests for these pages.

## Output

When finished, report:

- The files you changed, and one line per file on what changed.
- Any issue you found but deliberately did not fix.
- Anything that needs a decision (for example, `Listbox` vs grid for sort controls).
