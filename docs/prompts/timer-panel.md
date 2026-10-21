---
target: components/panel.tsx
depends-on:
  - lib/managers/tag.ts
  - lib/managers/category.ts
  - lib/managers/book.ts
  - lib/managers/project.ts
  - the existing KbdShortcuts component
---

# Panel (ADD modal for the timer)

Create `components/panel.tsx`: the modal opened by the timer's ADD button, where the user picks tags, books and a project. It loads its data through the managers and owns search and the selection limits. It does **not** start timers or write sessions (the timer manager does not exist yet). Selection is controlled by the parent.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read the `KbdShortcuts` component and one existing page that uses it. Learn its API, how it renders shortcut hints, and how it handles typing in inputs and open dialogs.
3. Read the exported types and error classes of the four managers. Check how existing pages get `uid` and `timezone` (`useAuth()` or the profile state) and how they format last-used times. Reuse those helpers.

## Stack

- TypeScript, React, Tailwind, `@headlessui/react` (v2). No other UI libraries and no new dependencies. Use inline SVG for the tick mark.
- `"use client"`. Keep everything in `components/panel.tsx` (internal components `PanelRow`, `usePanelData`) unless it passes about 400 lines. If it does, extract siblings named `components/panel-*.tsx`.
- Do not edit any other file and do not wire it into the timer page.

## Props and types

```ts
export const PANEL_LIMITS = { tags: 2, books: 4, projects: 1 } as const; // TODO: move to the timer manager

export type PanelSelection = {
  tagIds: string[];
  bookIds: string[];
  projectIds: string[];
};

export type PanelProps = {
  open: boolean;
  onClose: () => void;
  value: PanelSelection; // controlled by the parent
  onChange: (next: PanelSelection) => void;
};
export function Panel(props: PanelProps) {
  /* ... */
}
```

- Get `uid` and `timezone` inside the panel from the same auth/profile state the pages use. Create the managers with `useMemo`. Never call a manager without `uid`.
- `projectIds` is an array so all three tabs share one code path (limit 1). The parent will map `projectIds[0]` to the timer's `projectId`.

## Design language (CHR-TAG)

- Terminal-style monospace, all-caps labels, flat rectangles, no rounded corners, no shadows. Use the project's existing theme tokens, including the dark/light toggle.
- Figma reference colors: panel zinc-800 `#27272A`, inverted block slate-100 `#F1F5F9` with zinc-800 text, muted zinc-500 `#71717B`. Map them to existing tokens first. Fall back to the raw Tailwind colors only if no token matches.
- 12px for tabs and hints, 14px for row text. Use the project's mono font.
- The Figma export is a visual spec only. Do not copy its inline styles or absolute positioning.

## Layout and stability

- headlessui `Dialog` + `Transition` with a dimmed backdrop.
- **The panel must never move or resize when the tab changes.**
  - Anchor it to the top (`items-start` plus a fixed top offset such as `pt-[8dvh]`), never vertically centered.
  - Use a fixed height, `w-full max-w-xl h-[min(36rem,85dvh)]`. The tab bar stays fixed and the body is `flex-1 min-h-0 overflow-y-auto` with `[scrollbar-gutter:stable]`.
  - Loading, empty, error and no-results states render inside the body and must not change the panel's size or position.
- Tab bar (35px high): headlessui `TabGroup`, `TabList`, `Tab`, `TabPanels`, `TabPanel`, controlled with `selectedIndex`.
  - Tabs: **TAGS**, **BOOKS**, **PROJECTS**. The selected tab is an inverted block.
  - Search bar at the right side of the tab bar from `md:` up. On mobile it sits on its own full-width row under the tabs, and that row is present on every tab.

## Keybinds

- Register everything through the existing `KbdShortcuts` component. Never hardcode key listeners or hint text. Render hints with the component's own API. If it cannot do something needed here, report it instead of working around it.
- `1`, `2`, `3` switch to TAGS, BOOKS, PROJECTS. `/` focuses the search input.
- Register the shortcuts only while `open` is true. Make sure they work while this dialog has focus. Make sure page-level shortcuts (such as `N`) do not fire while the panel is open.
- Typing in the search input must never trigger `1`/`2`/`3` or `/`.
- Initial focus when the dialog opens goes to the selected tab, not the search input.
- `ESC` in the search input clears it if it has text. Otherwise it closes the dialog.

## Search

- A text input with placeholder `SEARCH` and the `/` hint.
- It filters **only the items of the active tab**. Case-insensitive, unicode-aware substring match (`toLocaleLowerCase`) on the name plus that tab's secondary text (category name for tags, authors for books, nothing extra for projects). A trimmed empty query shows everything.
- Filter client-side from the loaded list. Do not call the managers' search per keystroke.
- The query resets when the user switches tabs.
- Selection state is never affected by search: a hidden selected item stays selected and still counts toward the limit.
- No matches: `NO MATCHES FOR "<query>"` inside the body.

## Rows

Each row is a headlessui `Field` containing a `Checkbox`, and the whole row is clickable and toggles it. Space toggles it from the keyboard. Row layout is left group + right group:

- **TAGS:** left = checkbox, color box (tag color), name, category label in muted brackets (`[MATHS]`), nothing if the tag has no category or the category is deleted. Right = last used.
- **BOOKS:** left = checkbox, color box (book color), name, authors in muted text joined with `, `, nothing if none. Right = last used.
- **PROJECTS:** left = checkbox, color box (project color), name. Projects have no authors field, so that slot is empty. Right = last used.

Details:

- **Checkbox:** 20px, flat, square. Unchecked: 1px muted border, empty. Checked: slate-100 fill with a dark tick (this is the Figma look).
- **Color box:** 12px flat square in the item's color. If the item has no color, render an empty outlined square so rows stay aligned.
- **Name and secondary text** share one line, both `min-w-0` + `truncate`, with the full text in a `title` attribute. The name wins over the secondary text when space runs out.
- **Last used:** muted, in the user's timezone: today shows the time (`10:45 AM`), yesterday shows `YESTERDAY`, older shows `OCT 12` (add the year if it is not the current year), never shows `NEVER`. Prefix with `LAST USED`. Reuse the existing formatter if there is one.
- **A selected row's background never changes.** The ticked checkbox is the only selected indicator. Hover and focus use a 1px outline only (muted on hover, light on focus-visible), never a filled block, because the inverted block already means "active" in this design.
- **Disabled rows:** lower text opacity and `cursor-not-allowed`, no background change.

## Selection and limits

- Limits come from `PANEL_LIMITS`: 2 tags, 4 books, 1 project. They are per tab, based on `value`.
- When a tab is at its limit, every **unchecked** row in that tab is disabled (pass `disabled` to the `Field`/`Checkbox`). Checked rows stay enabled so they can be unticked. Unticking re-enables the rest.
- Only count ids that exist in the loaded list, so a soft-deleted item left in `value` can never block the tab.
- Call `onChange` with a new `PanelSelection` object. Never mutate `value`.

## Data

- When `open` becomes true, fetch all four lists in parallel and cache them in state while the panel stays mounted:
  - `listTags({ sortBy: "lastUsed" })`, `listBooks({ sortBy: "lastUsed" })`, `listProjects({ status: "active", sortBy: "lastUsed" })` (completed projects are not offered), and `listCategories()` (only to turn `categoryId` into a name).
- Rows are in last-used order, never-used items last, as the managers return them.
- Ignore results from an older request if a newer one has started, so a close-and-reopen never shows stale data.
- Loading: `LOADING...` text, no spinners.
- Errors: catch `TagError`, `BookError`, `ProjectError`. Show a banner inside the affected tab's body with `RETRY`. One failing list must not break the other tabs.
- Empty lists: `NO TAGS YET.`, `NO BOOKS YET.`, `NO ACTIVE PROJECTS.`

## Responsive (mobile first)

- Design for 375px first. On mobile the panel is nearly full width with a small margin, keeping the fixed height and top anchor.
- Tab labels never wrap (`whitespace-nowrap`). Search is full width on its own row.
- Rows are at least 44px tall. On mobile a row is two lines: line 1 = checkbox, color box, name. Line 2 (indented under the name) = secondary text on the left, last used on the right. From `md:` it is a single line.
- Hints are hidden on touch devices by whatever mechanism `KbdShortcuts` already uses. Do not duplicate that logic.
- Inputs use at least 16px font size so iOS Safari does not zoom. No horizontal scrolling at any width from 320px up.

## Accessibility

- The dialog traps focus and closes on ESC or a backdrop click. Return focus to the ADD button on close.
- Tabs are keyboard navigable (headlessui default). Every interactive element has a visible focus style.
- Each checkbox has an accessible label (the item name). Announce "limit reached" in an `aria-live` region when a tab hits its maximum.
- Do not rely on color alone: the tick marks selection, and disabled rows are also marked with `aria-disabled`.

## Verification

1. Run the project's typecheck, lint and build.
2. With a temporary test page (delete it afterward), check at 375px and 1280px:
   - The panel's top and height are identical on TAGS, BOOKS and PROJECTS, and during loading, empty, error and no-results states.
   - Ticking 2 tags disables the other tags, and unticking one re-enables them. Same for 4 books and 1 project.
   - A selected row's background does not change.
   - `1`/`2`/`3` and `/` work, and typing those characters in the search input does not trigger them.
   - Searching on one tab does not affect the others, and selected items survive a search.

## Output

Report the file(s) you created, the tokens you mapped the Figma colors to, how you integrated `KbdShortcuts`, and anything you could not do as specified.
