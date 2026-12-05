# Keyboard Shortcuts

This document lists every keyboard shortcut in the app, the stable registry id
that owns it, the scope where it applies, and where its hint is rendered.

`lib/keybinds/registry.ts` is the code source of truth. Every id below must
exist there, and every registry entry must be documented here; the
`lib/keybinds/docs.test.ts` guard fails when the two drift.

## How shortcuts are implemented

- `lib/keybinds/registry.ts` declares every binding with a stable
  `area.action` id, its keys, scope (`global`, `page` or `dialog`) and flags
  (`allowInInput`, `repeat`, `displayOnly`, `suspendInDialog`).
- `components/keybinds/provider.tsx` owns one `keydown` listener on `document`.
  Registrations live in refs, so adding or removing a binding never re-renders
  the tree.
- `components/keybinds/use-keybind.ts` registers a handler for an id in the
  nearest scope and formats hints with `useKeybindHint`.
- `components/keybinds/scope.tsx` pushes a dialog scope onto a stack while a
  dialog is mounted. The topmost dialog scope is active; page bindings are
  suspended while it is open, and global bindings fire unless they set
  `suspendInDialog`.
- `components/shortcut.tsx` renders `[KEY]` hints from the registry and hides
  them below `md` (small/touch screens).

Firing rules (`lib/keybinds/match.ts`):

- Ignore IME composition (`isComposing` / keyCode 229), key repeats unless the
  binding sets `repeat`, and events already `defaultPrevented`.
- Match ctrl, meta, alt and shift exactly. Printable keys match on `event.key`,
  so `/`, `?`, digits and letters follow the keyboard layout. `?` and
  `shift+/` describe the same binding.
- While focus is in an `input`, `textarea`, `select` or contenteditable, bare
  keys are ignored and bindings without `allowInInput` do not fire.
  `ctrl+a`, `ctrl+c`, `ctrl+v`, `ctrl+x` and `ctrl+z` are never hijacked inside
  inputs.
- A binding that fires calls `preventDefault`, so `ctrl+r` does not reload the
  page. Combos the app claims are also cancelled when the handler is suppressed
  (inside an input, or while a dialog is open), except the editing combos
  `ctrl+a`, `ctrl+c`, `ctrl+v`, `ctrl+x` and `ctrl+z` inside inputs. Only
  bindings registered by the current page or dialog count, so shortcuts from
  other pages do not hijack the browser. Bare keys are never cancelled while
  typing.
- `displayOnly` bindings render a hint but never register a handler; Headless UI
  or a field-local handler owns the key.

`lib/keybinds/conflicts.ts` rejects two bindings with the same normalized keys
in the same scope and context, and a global binding that shares keys with any
other binding. Page bindings are grouped by `context`, so different pages can
reuse `1`/`2`.

Raw key handling remains only in field-local interactions: the search inputs
(clear on `Escape`), the panel search (clear or close on `Escape`), the book
authors input (`Enter` / `Backspace`), and the color picker's propagation guard.
The guard test allowlists those files.

## Global

| Keys | Action                  | ID                    | Scope  | Hint                              |
| ---- | ----------------------- | --------------------- | ------ | --------------------------------- |
| `D`  | Toggle dark/light theme | `global.theme-toggle` | global | `[D]` in `components/nav/bar.tsx` |

The theme hotkey is registered through the manager
(`components/keybinds/theme-hotkey.tsx`). It is not suppressed while a dialog is
open.

## Timer home (`app/page.tsx`)

| Keys       | Action                     | ID             | Scope | Hint                               |
| ---------- | -------------------------- | -------------- | ----- | ---------------------------------- |
| `CTRL+A`   | Open the selection panel   | `timer.add`    | page  | `[CTRL+A]` on ADD                  |
| `CTRL+SPC` | Start / pause / resume     | `timer.toggle` | page  | `[CTRL+SPC]` on START/PAUSE/RESUME |
| `CTRL+R`   | Reset and save the session | `timer.reset`  | page  | `[CTRL+R]` on RESET                |

The bindings are registered at page level, so `CTRL+A` keeps working when the
ADD button is replaced by the selection summary. They are suspended while the
panel or save-confirmation dialog is open. `CTRL+R` is disabled while the timer
is idle; both timer keys are disabled while the timer is busy or loading.

The save-session confirmation `Modal` closes with `Escape` (Headless UI
`Dialog`), unless a save is busy.

## Timer selection panel (`components/panel.tsx`)

The panel is a dialog scope, so page bindings are suspended while it is open.

| Keys | Action                       | ID                   | Scope  | Hint                          |
| ---- | ---------------------------- | -------------------- | ------ | ----------------------------- |
| `1`  | Tags tab                     | `panel.tab-tags`     | dialog | `[1]` on the tab              |
| `2`  | Books tab                    | `panel.tab-books`    | dialog | `[2]` on the tab              |
| `3`  | Projects tab                 | `panel.tab-projects` | dialog | `[3]` on the tab              |
| `/`  | Focus the panel search input | `panel.search`       | dialog | `[/]` beside the search field |

Field-local behavior:

| Keys                            | Action                                                     |
| ------------------------------- | ---------------------------------------------------------- |
| `Escape` in the search input    | Clear the search if it has text, otherwise close the panel |
| `Escape` elsewhere in the panel | Close the panel (Headless UI `Dialog`)                     |

`Escape` in the search input calls `stopPropagation()`, so the dialog does not
also close on the same press.

## Content pages (shared behavior)

| Keys                                    | Action                      | ID               | Scope | Registered in                           |
| --------------------------------------- | --------------------------- | ---------------- | ----- | --------------------------------------- |
| `/`                                     | Focus the page search input | `content.search` | page  | `components/content/content-search.tsx` |
| `N`                                     | Open the "new" form         | `content.new`    | page  | Each page (see below)                   |
| `Escape` in the search input, with text | Clear the search            | — (field-local)  | —     | `components/content/content-search.tsx` |

`content.search` is registered by `ContentSearch` and gated by each page
(usually `enabled: !dialogOpen`, and on tabbed pages by the active tab).
`content.new` is registered by the page, not by the button, so it survives the
button swapping.

### Stats (`app/stats/page.tsx`)

| Keys | Action           | ID                    | Scope | Notes               |
| ---- | ---------------- | --------------------- | ----- | ------------------- |
| `1`  | DASHBOARD tab    | `stats.tab-dashboard` | page  | Page-level          |
| `2`  | LOG tab          | `stats.tab-log`       | page  | Page-level          |
| `N`  | New session      | `content.new`         | page  | Only on the LOG tab |
| `/`  | Focus LOG search | `content.search`      | page  | LOG tab only        |

Hints: `[1]`/`[2]` via `Shortcut`; `[N]` on the NEW button; `[/]` in the search
field. Page bindings are suspended while the session form or delete
confirmation is open.

### Tags (`app/tags/page.tsx`)

| Keys | Action                                                      | ID                    | Scope | Notes              |
| ---- | ----------------------------------------------------------- | --------------------- | ----- | ------------------ |
| `1`  | TAGS tab                                                    | `tags.tab-tags`       | page  |                    |
| `2`  | CATEGORIES tab                                              | `tags.tab-categories` | page  |                    |
| `N`  | New tag on the TAGS tab, new category on the CATEGORIES tab | `content.new`         | page  | Context-aware      |
| `/`  | Focus the active tab's search                               | `content.search`      | page  | One search per tab |

Hints: `[1]`/`[2]` via `Shortcut`; `[N]` on the NEW button.

### Books (`app/books/page.tsx`)

| Keys | Action   | ID            | Scope |
| ---- | -------- | ------------- | ----- |
| `N`  | New book | `content.new` | page  |

### Projects (`app/projects/page.tsx`)

| Keys | Action                  | ID                          | Scope | Hint                    |
| ---- | ----------------------- | --------------------------- | ----- | ----------------------- |
| `1`  | Status filter ACTIVE    | `projects.filter-active`    | page  | `[1]` in STATUS menu    |
| `2`  | Status filter OVERDUE   | `projects.filter-overdue`   | page  | `[2]` in STATUS menu    |
| `3`  | Status filter COMPLETED | `projects.filter-completed` | page  | `[3]` in STATUS menu    |
| `4`  | Status filter ALL       | `projects.filter-all`       | page  | `[4]` in STATUS menu    |
| `N`  | New project             | `content.new`               | page  | `[N]` on the NEW button |

### Goals (`app/goals/page.tsx`)

| Keys | Action   | ID            | Scope |
| ---- | -------- | ------------- | ----- |
| `N`  | New goal | `content.new` | page  |

No digit shortcuts; the period filter is dropdown-only.

## Dialogs and forms

### `ContentForm` (`components/content/content-form/content-form.tsx`)

| Keys         | Action                 | ID                 | Scope  | Hint                        |
| ------------ | ---------------------- | ------------------ | ------ | --------------------------- |
| `CTRL+ENTER` | Submit / save the form | `dialog.save`      | dialog | `[CTRL+ENTER]` on SAVE      |
| `META+ENTER` | Submit / save the form | `dialog.save-meta` | dialog | Not shown (same SAVE hint)  |
| `Escape`     | Close the dialog       | `dialog.close`     | dialog | `[ESC]` on CLOSE and CANCEL |

`Escape` is provided by the Headless UI `Dialog` inside `Modal`
(`components/ui.tsx`); `dialog.close` is `displayOnly`, so it only renders the
hint. `CTRL+ENTER`/`META+ENTER` set `allowInInput`, so they also submit from the
multiline NOTE textarea.

### `ConfirmDialog` (`app/tags/_components/ConfirmDialog.tsx`)

| Keys     | Action                                                 | ID             | Scope  | Hint                                                    |
| -------- | ------------------------------------------------------ | -------------- | ------ | ------------------------------------------------------- |
| `Escape` | Cancel and close (ignored while the action is pending) | `dialog.close` | dialog | The header button reads `ESC`; the footer shows `[ESC]` |

### `AuthorsInput` (`app/books/_components/AuthorsInput.tsx`)

| Keys                                 | Action                                              | ID               | Scope  | Hint                      |
| ------------------------------------ | --------------------------------------------------- | ---------------- | ------ | ------------------------- |
| `Enter` in an author field           | Add a new author row (when not at the 10-row limit) | `authors.add`    | dialog | `[ENTER]` on "add author" |
| `Backspace` in an empty author field | Remove that empty row (when more than one row)      | `authors.remove` | dialog | None                      |

Both ids are `displayOnly`; the field-local `onKeyDown` handler owns the key.
`Enter` is ignored when Ctrl or Meta is held, so `CTRL+ENTER` still submits the
book form.

## Headless UI behavior (library-provided)

These keys come from Headless UI components rather than the registry.

### Tabs (`TabGroup`)

- `ArrowLeft` / `ArrowRight` (horizontal) or `ArrowUp` / `ArrowDown` (vertical)
  move between tabs.
- `Home` / `PageUp` go to the first tab; `End` / `PageDown` go to the last.
- `Enter` / `Space` activate the focused tab.

Applies to the stats tabs, tags tabs, and timer panel tabs.

### Menus and dropdowns (`components/dropdown.tsx`)

- `Enter`, `Space`, `ArrowDown`, `ArrowUp` open the menu.
- Arrows and `Home`/`End` move between items.
- `Enter` / `Space` activate the focused item.
- `Escape` closes the menu.

Used by the nav, user menu, content filters/sorts, manage menus, and form
selects. A menu item can carry a `keybind` id to show its hint; the project
STATUS options use this for `1`–`4`.

### `MultiSelect` (`components/dropdown.tsx`)

- `Enter` / `Space` toggles the focused option.
- Arrows and `Home`/`End` move between options.
- `Escape` closes the listbox.

Used by the session form for PROJECTS, BOOKS, and TAGS.

### Switch / RadioGroup segmented control

- `Space` / `Enter` toggles a `Switch`.
- Arrow keys move within a `RadioGroup`.

### Dialogs (`Modal`)

- `Escape` calls `onClose`.
- Focus is trapped and restored by Headless UI.

### Date inputs

`ContentFormDatePicker` uses a native `<input type="date">`; keyboard behavior is
whatever the browser provides for date inputs.

## File index

| File                                                      | Role                                                    |
| --------------------------------------------------------- | ------------------------------------------------------- |
| `lib/keybinds/parse.ts`                                   | Parse and normalize key strings                         |
| `lib/keybinds/match.ts`                                   | `matchesEvent` and `shouldFire`                         |
| `lib/keybinds/format.ts`                                  | `formatKeys` hint formatting                            |
| `lib/keybinds/registry.ts`                                | Typed registry of every binding                         |
| `lib/keybinds/conflicts.ts`                               | Static conflict detection                               |
| `components/keybinds/provider.tsx`                        | Single `keydown` listener and registration maps         |
| `components/keybinds/scope.tsx`                           | Dialog scope stack                                      |
| `components/keybinds/use-keybind.ts`                      | `useKeybind` and `useKeybindHint`                       |
| `components/keybinds/theme-hotkey.tsx`                    | Global theme hotkey registration                        |
| `components/shortcut.tsx`                                 | `Shortcut` hint component                               |
| `components/nav/bar.tsx`                                  | `[D]` hint                                              |
| `components/timer/button.tsx`                             | Timer shortcut hints and click actions                  |
| `app/page.tsx`                                            | Timer `CTRL+A` / `CTRL+SPC` / `CTRL+R` bindings         |
| `components/panel.tsx`                                    | Panel tabs `1`/`2`/`3`, `/`, field-local `Escape`       |
| `components/content/content-search.tsx`                   | `/` focus, field-local `Escape` clear                   |
| `components/content/content-new-button.tsx`               | `[N]` hint                                              |
| `components/content/content-form/content-form.tsx`        | `CTRL+ENTER` / `META+ENTER` submit                      |
| `components/content/content-form/content-form-footer.tsx` | `[ESC]` / `[CTRL+ENTER]` hints                          |
| `components/ui.tsx`                                       | `Modal` close hint and dialog scope                     |
| `app/tags/_components/ConfirmDialog.tsx`                  | `[ESC]` hint and pending-safe close                     |
| `app/books/_components/AuthorsInput.tsx`                  | `Enter` add / empty `Backspace` remove                  |
| `app/stats/page.tsx`                                      | `1`/`2` tabs, `N` new session                           |
| `app/tags/page.tsx`                                       | `1`/`2` tabs, `N` context-aware                         |
| `app/books/page.tsx`                                      | `N`                                                     |
| `app/projects/page.tsx`                                   | `N`, status `1`-`4`                                     |
| `app/goals/page.tsx`                                      | `N`                                                     |
| `components/dropdown.tsx`                                 | Headless UI menu/listbox behavior, item `keybind` hints |

## Known gaps and inconsistencies

- The theme `D` hotkey is not suppressed while a dialog is open (it does not set
  `suspendInDialog`).
- `/` and `N` are per page; there is no global shortcut for navigation between
  pages.
- The `Escape`-to-clear behavior in the search inputs is field-local, not a
  registry binding.
- No remapping UI exists yet; ids are permanent so it can be added later.
- Browser-reserved combos (`ctrl+w`, `ctrl+t`, `ctrl+n`, `ctrl+shift+n`,
  `ctrl+tab`, `f5`) are not registered; none are listed above. `ctrl+r` is
  claimed by `timer.reset` and its default reload is cancelled on the timer
  page.
