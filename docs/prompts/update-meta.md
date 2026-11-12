---
target:
  - components/timer-provider.tsx (new)
  - components/timer-title.tsx (new)
  - lib/timer-title.ts (new)
  - lib/hooks/use-timer.ts (small change)
  - app/layout.tsx (mount provider and title component)
  - app/page.tsx (read the shared timer)
depends-on:
  - lib/managers/timer.ts (getElapsedSec, ActiveTimer)
  - lib/format.ts (formatClock)
---

# Browser tab title follows the timer

Make the browser tab title reflect the timer on **every page**:

| Timer state               | Title                                                        |
| ------------------------- | ------------------------------------------------------------ |
| stopped (idle or loading) | `ChronoTagger`                                               |
| running                   | PLAY symbol + space + `hh:mm:ss`, updating as the timer runs |
| paused                    | PAUSE symbol + space + `hh:mm:ss`, frozen at the paused time |

## Rule: no literal emojis in the source

Do not put literal emojis anywhere in the code, comments or tests. Use escape codes:

```ts
export const PLAY = "\u25B6\uFE0F"; // black right-pointing triangle + emoji presentation selector
export const PAUSE = "\u23F8\uFE0F"; // double vertical bar + emoji presentation selector
```

The title is `PLAY` or `PAUSE`, one normal space, then the clock. Build expected strings in tests from these constants as well.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `app/layout.tsx` (provider tree and any existing `metadata`), the timer page (`app/page.tsx`), `lib/hooks/use-timer.ts`, `lib/managers/timer.ts` (`getElapsedSec`, `ActiveTimer`), and `lib/format.ts` (`formatClock`). If `components/goal-progress-provider.tsx` exists, copy its provider pattern.
3. Check every page and layout for its own `metadata` / `generateMetadata`. Only the root layout should define a title. If others do, report them: this feature overrides them while the timer is running or paused, and writes `ChronoTagger` when stopped.
4. Check `next.config` and any middleware or headers for a Content-Security-Policy with `worker-src`. If blob workers are blocked, use the fallback in step 3.
5. List what you will change before changing it.

## Step 1: share one timer instance app-wide

A page-level `useTimer()` stops when the user leaves that page, so the title would freeze on navigation. Move the single instance into a provider.

- Create `components/timer-provider.tsx` (`"use client"`). `TimerProvider` calls `useTimer()` exactly once and shares the result through context. Export `useTimerContext()` with the same return shape as `useTimer()`. It throws a clear error when used outside the provider.
- Mount `TimerProvider` in `app/layout.tsx` inside the auth/profile provider (next to the goal provider, if there is one), together with `<TimerTitle />`. The hook already stays in `loading` until `uid` exists, and it must not subscribe on login or register routes.
- Change the timer page to read `useTimerContext()` instead of calling `useTimer()`. Its behavior must stay identical (clock, buttons, status line, selection summary). The idle selection now also survives navigation.
- Add `activeTimer: ActiveTimer | null` to the object `useTimer()` returns. Change nothing else about the hook, and update its "one instance at page level" comment to say the provider owns the single instance.

## Step 2: pure helper (`lib/timer-title.ts`)

No React and no DOM.

```ts
export const APP_TITLE = "ChronoTagger";
export const PLAY = "\u25B6\uFE0F";
export const PAUSE = "\u23F8\uFE0F";

export function getTimerTitle(
  status: "loading" | "idle" | "running" | "paused",
  elapsedSec: number,
): string;
```

- `loading` and `idle`: `APP_TITLE`.
- `running`: `PLAY + " " + formatClock(elapsedSec)`.
- `paused`: `PAUSE + " " + formatClock(elapsedSec)`.
- Reuse `formatClock` from `lib/format.ts` (`hh:mm:ss`, hours at least two digits, no cap). Never use the `--:--:--` loading display in the title.

## Step 3: the component (`components/timer-title.tsx`)

`"use client"`, renders `null`.

- Read `status` and `activeTimer` from `useTimerContext()`. Compute elapsed time with `getElapsedSec(activeTimer, Date.now())` from the timer manager. Do **not** reuse the hook's per-second React state, so the title never causes a re-render.
- Write the title imperatively with `document.title = getTimerTitle(...)`, and only assign when the string actually changed.
- Effect keyed on `status` and `activeTimer`:
  - `idle` or `loading`: set the title to `APP_TITLE` once.
  - `paused`: set the frozen title once.
  - `running`: set it now, then tick every 250ms (the same cadence as the hook).

**Background tabs.** Browsers throttle timers in hidden tabs (about once per second, and about once per minute after the tab has been hidden for 5 minutes), so a plain `setInterval` would let the title go stale.

- While running, drive the ticks from a tiny Web Worker created from a Blob URL (no extra files) that posts a message every 250ms.
- Terminate the worker and revoke the URL on cleanup (status change or unmount).
- If creating the worker throws (CSP or unsupported), fall back to `setInterval(250)` and carry on.

**Navigation.** Next's metadata handling can overwrite `document.title` on client navigation.

- While the status is `running` or `paused`, keep a `MutationObserver` on `document.head` (`childList`, `subtree`, `characterData`) that re-applies the desired title whenever something else changes it.
- Compare against the desired string first so it never loops on its own writes.
- Disconnect it when idle and on unmount.

**SSR.** Touch `document` only inside effects. Keep `metadata = { title: APP_TITLE }` (or the existing equivalent) in the root layout, so the initial HTML title is correct.

## Edge cases

- **Reload while running or paused:** the title is `ChronoTagger` until the snapshot arrives, then switches. No flash of `--:--:--`.
- **Reset (stop) or discard:** the title returns to `ChronoTagger` as soon as the doc disappears.
- **Two tabs open:** both show the same title, since they share the Firestore doc.
- **Very long sessions:** more than 99 hours shows a three-digit hour count. This is fine.

## Tests

If the project has a test runner, unit-test `getTimerTitle`:

- `loading` and `idle` return `ChronoTagger`.
- `running` at 3725s returns `PLAY + " 01:02:05"`.
- `paused` at 59s returns `PAUSE + " 00:00:59"`.
- `running` at 360000s returns `PLAY + " 100:00:00"`.

## Verification

1. Run typecheck, lint and build. Grep the changed files to confirm there is no literal emoji.
2. Start the timer: the tab title ticks every second.
3. Switch to another browser tab for a couple of minutes: the title keeps updating.
4. Navigate to `/tags` and `/goals`: the title keeps updating.
5. Pause: the title freezes with the pause symbol. Resume: it ticks again.
6. Reset: the title returns to `ChronoTagger`. Reload while running: it recovers.
7. The timer page behaves exactly as before (clock, buttons, status line, selection summary).

## Output

Report the files you created or changed, whether the worker or the fallback is in use, any pages that define their own title, and anything you could not do as specified.
