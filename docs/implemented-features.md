# Chrono Tagger: Implemented Features

## What the app is

Chrono Tagger is a personal, timer-first time-tracking web app. A user starts a
timer, chooses what they are working on with tags, books, and projects, and the
app records the elapsed time as a session. Sessions feed into daily, weekly, and
monthly goals, project progress, and a statistics dashboard.

The app is built as a client-side Next.js App Router application with Firebase
Authentication and Cloud Firestore. All data is stored per user under
`users/{uid}/...`, and every page is protected by an authentication guard except
the public auth, password-reset, and terms pages.

The product is deliberately terminal-inspired: monospace type, uppercase
labels, square corners, 1px borders, high-contrast inverted selections, compact
desktop layouts, and larger touch targets on mobile. Dark mode is the default,
with a light alternative.

## Platform and architecture

- Next.js App Router with React client components.
- Firebase Web SDK for authentication and Firestore.
- Tailwind CSS v4 with `next-themes`, Headless UI, and Recharts.
- Per-user Firestore collections:
  - `users/{uid}` — profile and timezone settings.
  - `users/{uid}/categories/{id}` — categories.
  - `users/{uid}/tags/{id}` — tags.
  - `users/{uid}/books/{id}` — books.
  - `users/{uid}/projects/{id}` — projects.
  - `users/{uid}/goals/{id}` — primary and custom goals.
  - `users/{uid}/sessions/{id}` — completed time sessions.
  - `users/{uid}/state/activeTimer` — the currently running or paused timer.
- All list queries exclude soft-deleted documents. Records are deleted by
  setting `deletedAt`; there is no hard-delete UI.
- Firestore Security Rules enforce owner-only access, exact document field sets,
  field types, length limits, ID prefixes on session/goal item references,
  selection limits, and derived session fields.
- Composite indexes support the list and session queries used by the app.

## Authentication and account

### Registration

The register form creates a Firebase email/password account and a matching
Firestore profile document in one flow. It collects:

- Name, 1–32 characters.
- Email.
- Password, 8–128 characters, with confirmation.
- IANA timezone, defaulted to the browser's timezone and selectable from a
  sorted list of supported timezones.
- Start of week (Monday by default, any day selectable).
- Required acceptance of the terms and conditions.

Validation happens client-side and again in Firestore rules. If profile
creation fails after the auth account is created, the app attempts to delete the
new auth user or signs it out so an account cannot be left without a profile.
Firebase auth errors are mapped to readable messages, including duplicate email,
invalid credentials, weak password, disabled account, rate limiting, and network
errors.

### Login

Email/password login is implemented with a pending state and typed error
messages. Successful login redirects to the timer. Invalid credential errors use
one generic message so the UI does not reveal whether an email exists.

### Route protection and redirects

Public routes are `/auth`, `/forgot`, and `/terms`. Every other route requires a
signed-in user.

- Unauthenticated visitors are redirected to `/auth`.
- Authenticated visitors on `/auth` are redirected to `/`.
- While authentication is being resolved or a redirect is pending, the app
  shows a full-screen "checking auth" state instead of flashing protected
  content.
- The daily-goal footer is hidden when there is no authenticated user.

### Sign out

The user menu provides sign out. It calls Firebase sign out and the auth
listener clears the session.

### Forgot password

`/forgot` is an implemented form page, but it is currently a UI stub: submitting
shows "reset link sent to ..." without calling Firebase's password reset API.

### Profile

`/profile` reads the user's profile document and displays:

- Name.
- Email.
- Timezone.
- Start of week.
- Member-since date.
- Email verification state.

It is read-only. There is no profile editing UI yet.

### Terms

`/terms` is a static terms and conditions page with sections for acceptance,
accounts, use of the service, content ownership, termination, changes, and
contact.

## Application shell

### Navigation

- Fixed top navigation with links to Timer, Tags, Books, Projects, Goals, and
  Stats when signed in.
- The active route is highlighted.
- On mobile, the link row collapses into a dropdown showing the current section.
- The brand block is always visible.
- Signed-out visitors see an Auth link instead of the user menu.

### Theme

- Dark theme by default.
- Theme switcher in the navigation toggles dark and light.
- Pressing `D` toggles the theme unless the user is typing in an input or another
  modifier key is held.
- The navigation bar and daily-goal footer intentionally remain dark in both
  themes.

### User menu

The signed-in user menu contains:

- View profile (`/profile`, implemented).
- Edit account (link only; the page is not implemented).
- Get premium (link only; the page is not implemented).
- Sign out.

### Responsive behavior

- Desktop navigation is a horizontal bar; mobile navigation uses a dropdown.
- List rows become stacked layouts on small screens.
- Touch targets are at least 44px on mobile where practical.
- The daily-goal footer reflows from three columns to a stacked layout.
- The timer-selection panel becomes full-width on mobile.

### Global shortcuts

- `D` — toggle theme.
- Content pages: `/` — focus search, `N` — create a new item.
- Dialog forms: `Ctrl/Cmd+Enter` — save, `Esc` — close.
- Timer: `Ctrl+A` — open the selection panel, `Ctrl+Space` — start/pause/resume,
  `Ctrl+S` — reset/save.
- Tags page: `1` — tags tab, `2` — categories tab.
- Projects page: `1` — active, `2` — overdue, `3` — completed, `4` — all.
- Timer selection panel: `1`/`2`/`3` — change tab, `/` — focus search.
- Stats tabs display `[1]` and `[2]` hints, but they are not currently wired to
  keyboard shortcuts.

## Timer

### Timer display and persistence

- Displays a large `HH:MM:SS` elapsed clock.
- The active timer is stored in Firestore, so it survives reloads, navigation,
  and other devices signed into the same account.
- Only one timer can exist per user at a time.
- The elapsed time is always derived from `startedAt`, the current time, and
  recorded pauses; it is not incremented by a counter.
- The clock updates every 250ms while running and refreshes when the tab becomes
  visible again.

### Start, pause, resume, and reset

- Start requires the current selection to reference existing, non-deleted tags,
  books, and projects.
- Pause closes the running interval and stores the open pause time.
- Resume appends the completed pause to the pause list and clears the open pause.
- Up to 200 pauses are allowed per timer. Reaching the limit shows "pause limit
  reached; reset to save".
- Reset while running or paused stops the timer and saves the session.
- If the elapsed time is under one minute, reset opens a dialog offering cancel,
  discard, or save. Saving stores the session but it is not counted.
- Discard deletes the active timer without creating a session.
- After saving, a temporary status message reports the saved duration, whether
  it was counted, or that it was capped at 24 hours. The message clears after
  five seconds.
- Timer errors are shown with a dismiss action.

### Selection limits

A timer can include:

- Up to 2 tags.
- Up to 4 books.
- Up to 2 projects.

Selections can be changed while the timer is running. The update is persisted to
the active timer and validated against existing items.

### Add-to-timer panel

- Opens from the Add button or an existing selection summary.
- Tabs for Tags, Books, and Projects.
- Search filters tags by name or category, books by name or author, and projects
  by name.
- Already-selected items are listed first.
- Rows show color swatches, secondary information (category or authors), and
  last-used information.
- Selecting an item toggles it; limits disable further selection for that type.
- The selected items are summarized on the timer screen as `[tags: ...]`,
  `[books: ...]`, and `[projects: ...]`.
- The panel restores focus when it closes and announces when a selection limit is
  reached.

## Sessions and time accounting

A session is created when the timer is stopped/saved.

- Sessions store start and end times, closed pauses, paused seconds, duration,
  counted status, tag IDs, book IDs, project IDs, category snapshot, billing-rate
  snapshot, optional note, and timestamps.
- Pauses are clamped to the session range, sorted, merged when overlapping, and
  summarized into `pausedSec`.
- Duration is `endedAt - startedAt - paused time`, floored to whole seconds.
- Sessions longer than 24 hours are truncated at 24 hours when stopped.
- Sessions under 60 seconds are stored but marked `counted: false`.
- Sessions of 60 seconds or more are marked `counted: true`.
- Only counted sessions contribute to goals, project spent time, and statistics.
- Tag categories are snapshotted onto the session, so later category changes do
  not rewrite history.
- The highest billable rate among selected billable tags is snapshotted onto the
  session. There is no billing report UI yet.
- Starting a session updates `lastUsedAt` on every selected tag, book, and
  project.
- Counted session duration is added to `spentSec` on every selected project.
- Soft-deleting a session subtracts its counted duration from its projects;
  restoring adds it back.
- Editing a session recomputes duration/counted status and reconciles project
  time when times, projects, or selection change.
- Session APIs support create, read, update, soft delete, restore, filtering,
  pagination, date ranges, and live subscription. The current UI only exposes
  timer-created sessions and read-only viewing in the Stats log; manual session
  editing, deletion, restoration, and note entry are not surfaced yet.

## Tags and categories

The Tags page has two tabs: Tags and Categories.

### Tags

Each tag has:

- Name, 1–32 characters, unique among active tags ignoring case.
- Optional category.
- Optional color.
- Billable switch.
- Optional hourly billing rate when billable.

Features:

- Create and edit tags in a modal.
- Delete a tag with a confirmation dialog.
- List tags with color swatch, category name, billable rate badge, and last-used
  time.
- Search by tag name or category name.
- Filter by all categories, uncategorized, or one category.
- Sort by name or last used.
- Counts show how many tags are visible versus total.
- The form can jump to category creation when no categories exist.
- Billing rates are entered as major units (for example `12.50`) and stored as
  integer minor units per hour.
- Non-billable tags cannot have a rate; billable tags require one.
- Deleting a tag is soft and does not rewrite past sessions.

### Categories

Each category has:

- Name, 1–32 characters, unique among active categories ignoring case.
- Required color.

Features:

- Create and edit categories in a modal.
- Delete a category with confirmation.
- List categories with color, tag count, and row actions.
- Search categories by name.
- Deleting a category does not modify tags. Tags pointing at the deleted
  category appear as uncategorized because category lookups exclude deleted
  categories.
- Category colors are used in tag rows and statistics.

### Shared list behavior

- Clicking a row or pressing Enter on the row opens its edit form.
- The Manage menu provides Edit and Delete, plus Complete/Reopen for projects.
- Destructive actions always use a confirmation dialog and show errors inline.

## Books

Each book has:

- Name, 1–64 characters.
- One to ten authors, each 1–64 characters.
- Optional color.
- Automatic last-used timestamp.

Features:

- Create and edit books in a modal.
- Add, remove, and reorder author rows by insertion/removal within the form.
- Duplicate author names are merged case-insensitively on save; the UI warns
  that they will be merged.
- Press Enter in an author field to add another row; Backspace in an empty row
  removes it.
- Delete a book with confirmation. Past sessions that used the book are kept.
- Search by book name or author.
- Sort by name or last used.
- List rows show title, authors, color, and last used.
- `N` opens the new-book form.

## Projects

Each project has:

- Name, 1–64 characters.
- Optional estimate as a duration.
- Accumulated spent time.
- Deadline stored as `YYYY-MM-DD`.
- Completion state and completion timestamp.
- Optional color.
- Automatic last-used timestamp.

### Project list

- Status filters: Active, Overdue, Completed, All.
- Sort options: Deadline, Name, Last Used, and Completed.
- Completed sorting is only available in the Completed view.
- Search by project name.
- Counts show visible versus total projects.
- Empty states are specific to the selected status.
- `N` opens the new-project form and `1`–`4` switch status.

### Project progress

- If an estimate exists, the row shows a progress bar, spent/estimate, percent,
  and remaining time.
- Over-budget projects show an "over" badge and the amount over the estimate.
- If no estimate exists, the row only shows time spent.
- Spent time comes from counted sessions and is maintained automatically.

### Deadlines and completion

- Deadlines are timezone-aware and displayed relative to today: due today, due
  in N days, overdue N days, done date, or the raw deadline.
- Overdue projects get an inverted badge.
- Completing a project records `completedAt`; reopening clears it.
- Projects completed after their deadline show a "late" badge.
- Completed rows are muted.
- A project can be marked done or reopened from its Manage menu.
- Project form deadline cannot be moved into the past. Existing overdue projects
  can still be edited without changing the deadline.
- The deadline picker uses a native date input behind a styled display.
- The edit form also shows time spent and last used.

### Project form and estimates

- Estimate accepts durations such as `2h30m`, `90m`, `1.5h`, or `2:30`, up to
  10,000 hours.
- The form previews the parsed duration and reports invalid input.
- Creating a project requires a deadline; it defaults to today in the user's
  timezone.
- Editing supports changing or clearing the estimate and color.
- Delete is soft and keeps logged time and past sessions. Deleted projects no
  longer appear in lists or the timer picker.

### Project time integration

- Counted sessions add their duration to every selected project.
- `lastUsedAt` updates whenever a project is used in a counted or uncounted
  session, and when a session is edited to add it.
- Project time is reconciled when sessions are edited, deleted, or restored.

## Goals and the daily goal

### Goal model

There are two kinds of goals:

- A primary goal (stored at the fixed document ID `primary`). It always measures
  all tracked time and cannot have tag, category, or book filters.
- Custom goals with a period of daily, weekly, or monthly. Each must use at least
  one tag, category, or book filter.

Goals have:

- Optional name, up to 32 characters. If omitted, the UI generates a label from
  the filters, period, and target.
- Target duration.
- Up to 2 tag filters, 2 category filters, and 2 book filters.
- Optional streak target days on the primary goal only.

Limits:

- Targets are at least 1 minute.
- Primary/daily targets max 24 hours.
- Weekly targets max 7 days.
- Monthly targets max 31 days.
- Up to 20 custom goals.
- Duplicate custom goals (same period and same filter sets) are rejected.
- A primary goal must have empty filters; a custom goal must have at least one
  filter.

### Goal matching

- A session matches a custom goal when, for every populated filter type, it
  contains at least one of that type's selected IDs.
- Tag and category matching uses the session's tag/category snapshots.
- Book matching uses the session's book IDs.
- Only counted sessions are included.
- Sessions are assigned to a period by their start time.
- Day boundaries use the user's timezone.
- Weekly boundaries use the user's chosen start of week.
- Monthly boundaries are calendar months in the user's timezone.

### Goals page

- Lists the primary goal first, then custom goals.
- Shows goal label, period badge, filter description, progress bar, spent versus
  target, percent, and remaining time.
- Search matches goal label, period, and filter item names.
- Period filter: All, Primary, Daily, Weekly, Monthly.
- Sort by Period, Progress, or Name.
- Shows visible versus total goal counts.
- Create, edit, and delete goals in modals.
- Delete is soft and does not affect sessions.
- `N` creates a new goal.
- The form prevents creating a second primary goal and prevents changing a
  primary goal into a filtered goal.
- The form previews the auto-generated label when no name is entered.
- Goal progress updates live from Firestore subscriptions.

### Primary daily goal footer

- Fixed footer on authenticated app routes.
- Shows the primary goal label, percent, spent time, target time, and a progress
  bar.
- Shows "SET ONE" with a link to `/goals` when no primary goal exists.
- Shows loading and unavailable states.
- Progress is derived from today's counted sessions in the user's timezone.
- The footer recomputes at the next local midnight and when sessions change.
- The displayed streak text is still a placeholder (`STREAK 7d (GOAL 30d)`).
  Streak calculation exists in the data layer, but live streak data is not wired
  into the footer.

## Statistics

The Stats page has two tabs: Dashboard and Log.

### Dashboard

The dashboard covers the last 30 calendar days in the user's timezone, using
counted sessions only.

It shows:

- Total tracked time in the window.
- Daily average (total time divided by 30 days).
- Counted session count.
- Top project by time, excluding unassigned time.
- A 30-day activity bar chart.
- A category distribution chart.
- A project distribution chart.

Additional behavior:

- Sessions are bucketed by start date in the user's timezone.
- Category distribution uses the session's category snapshot. Missing categories
  fall back to `UNCATEGORIZED`.
- Project distribution uses current project names. Missing projects fall back to
  `UNASSIGNED`.
- A session with multiple categories or projects contributes its full duration
  to each distinct category/project bucket, so distribution totals can exceed
  the dashboard's total time.
- Distribution colors come from the category or project; fallbacks use a default
  gray.
- If more than 5,000 counted sessions exist in the window, the dashboard reports
  that it is showing the first 5,000.
- Charts include screen-reader descriptions and hidden data tables.

### Session log

- Lists sessions newest first, 20 at a time.
- Loads more on demand.
- Shows date/time, selected project/tag/book names, duration, and a "not
  counted" badge for sessions under one minute.
- Falls back to IDs when a referenced item has been deleted.
- Shows empty, loading, and error states with retry.
- Read-only; there is no edit or delete action here yet.

## Shared UI and interaction patterns

- Reusable content header with new button, visible/total count, debounced search,
  optional filter, and optional sort.
- Search is debounced by 250ms.
- Search can be cleared with the Clear button, the `Esc` key, or `/` focuses it.
- Each list has distinct loading, error, empty, and no-match states.
- Error banners offer retry when possible.
- Forms show field-level errors and a banner for non-field errors.
- Edit forms disable Save until something changes.
- Create/edit dialogs use the shared modal, close on Escape, and support
  `Ctrl/Cmd+Enter` to save.
- Color pickers offer nine presets plus a manual `#RRGGBB` field; category color
  is required, other colors are optional.
- Lists use color swatches, square borders, inverted selection states, and
  keyboard-accessible rows.
- Accessibility includes labels for icon-only controls, live regions for status
  announcements, progressbar ARIA attributes, focus restoration in the timer
  panel, and screen-reader tables for charts.

## Data validation and security

Implemented Firestore rules enforce:

- Only the signed-in owner can read or write their own data.
- Hard deletes are denied; deletes are soft via `deletedAt`.
- Exact allowed field sets on every document.
- Name, author, note, timezone, week-start, color, deadline, and ID-prefix
  validation.
- Selection limits: 2 tags, 4 books, 2 projects on timers/sessions; 2 per filter
  on goals.
- Session time consistency: end after start, no future end beyond a small skew,
  maximum 24-hour span, pause count limit, and `counted` derived from duration.
- Goal constraints: primary-only filters and streak field, custom-goal filters,
  period-specific target limits.
- Project `spentSec` can only be adjusted within the allowed session-related
  delta.
- Active timer can only be deleted by its owner and has a restricted field set.

The data layer maps Firebase errors to typed `*Error` classes with optional field
targets, validates inputs before writing, normalizes colors to uppercase
`#RRGGBB`, creates IDs with typed prefixes (`CAT_`, `TAG_`, `BOOK_`, `PRJ_`,
`GOAL_`, `SES_`), and returns `Date` objects for timestamp fields.

## Testing and development commands

- `bun run dev` — start the Next.js development server.
- `bun run lint` — run Prettier and ESLint.
- `bunx tsc --noEmit` — type-check.
- `bun test lib` — unit tests for formatting, goals, and session utilities.
- `bun run test:rules` — Firestore rules tests for goals and sessions using the
  emulator.
- `bun run test:manager` — manager tests for goals and sessions using the
  emulator.
- `bunx next build` — production build verification.

There is no automated component or end-to-end UI test suite yet.

## Known gaps and placeholders

These are not implemented, or are only partially implemented, despite appearing
in the UI:

- Forgot password does not send a reset email.
- `/account`, `/premium`, and billing/premium features do not exist; their menu
  links lead nowhere.
- Profile is read-only.
- Session notes, manual session creation/editing/deletion, and session restore
  have manager support but no UI.
- Billing rates are captured per tag and snapshotted per session, but there are
  no billing reports, invoices, or earnings views.
- The footer streak is a placeholder even though streak calculation and a
  lookback query exist.
- There is no form control for setting a primary goal's streak target.
- Stats has no date-range picker, filters, export, or drill-down.
- Stats tab hints `[1]` and `[2]` are not connected to shortcuts.
- No data import/export, account deletion, notification system, offline mode, or
  scheduled purge of old soft-deleted documents is implemented.
- The UI is English-only.
