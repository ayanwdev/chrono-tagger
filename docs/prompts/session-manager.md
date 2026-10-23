---
target:
  - lib/managers/session.ts (new)
  - lib/session-utils.ts (extend)
  - lib/managers/timer.ts (2 projects, reuse the session manager)
  - lib/hooks/use-timer.ts
  - components/panel.tsx
  - app/page.tsx (summary label, status line)
  - firestore.rules
  - firestore.indexes.json
depends-on:
  - lib/ids.ts
  - lib/managers/{tag,book,project}.ts (read only)
---

# Session manager, 2-project timer and Firestore rules

Three linked changes, done in this order:

1. A **session manager** (`lib/managers/session.ts`) that owns every write to `users/{uid}/sessions`.
2. The **timer allows up to 2 projects**. Update the timer code, and make `timer.stop()` reuse the session manager's write logic instead of duplicating it.
3. **Update `firestore.rules` and `firestore.indexes.json`, test them, and deploy them.**

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `lib/managers/timer.ts`, `lib/session-utils.ts`, `lib/hooks/use-timer.ts`, `lib/hooks/use-selection-names.ts`, `components/panel.tsx`, the timer page (`app/page.tsx`), and the tag, book and project managers for style, error classes and types.
3. Read `firestore.rules`, `firestore.indexes.json` and `firebase.json`. Check whether a rules test setup (`@firebase/rules-unit-testing`, an emulator config) already exists.
4. List what you will change before changing it.

## Final models

```txt
users/{uid}/state/activeTimer            // exists only while a timer is running or paused
  startedAt: timestamp                   // client time (Timestamp.now())
  tagIds: string[]                       // max 2
  bookIds: string[]                      // max 4
  projectIds: string[]                   // CHANGED: was projectId. max 2, [] when none
  pausedAt?: timestamp                   // present only while paused (the open pause)
  pauses: { start: timestamp, end: timestamp }[]   // CLOSED pauses only, max 200, [] at start

users/{uid}/sessions/{id}                // id from newId("session")
  startedAt, endedAt: timestamp          // UTC
  pauses: { start: timestamp, end: timestamp }[]   // normalized, sorted, non-overlapping, inside [startedAt, endedAt], [] if none
  pausedSec: number                      // derived: floor(sum of pauses in ms / 1000)
  durationSec: number                    // floor((endedAt - startedAt - pausedMs) / 1000), 1..86400
  counted: boolean                       // durationSec >= 60, set on write
  tagIds: string[]                       // max 2
  categoryIds: string[]                  // snapshot of the tags' categoryId, deduped, max 2
  bookIds: string[]                      // max 4
  projectIds: string[]                   // CHANGED: was projectId. max 2, [] when none
  billingRateSnapshot?: number
  note?: string                          // trimmed, 1..500 chars, omitted when empty
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null
```

- Any sessions or `activeTimer` docs created during development use the old `projectId` shape. Delete them (emulator reset or the console). Do **not** write migration or backward-compatibility code.
- A session with 2 projects adds its full duration to **each** project's `spentSec`, so project totals can add up to more than real time. This is intended.
- Wall-clock span (`endedAt - startedAt`) must be at most 24 hours (`MAX_SESSION_SEC = 86400`).

## Conventions

- TypeScript, Firebase v9 modular SDK. Import `db` from `@/lib/firebase`, `newId` / `isId` from `@/lib/ids`.
- Match the style and error pattern of the existing managers. Prefer `writeBatch` over transactions (transactions fail offline). Do the `getDoc` reads first, then one batch.
- Never write `undefined`. Omit optional fields, or use `deleteField()` when clearing them on update.
- Do not modify the tag, book, project or category managers.

## 1. Pure helpers (`lib/session-utils.ts`)

Keep the existing helpers (`isCounted`, `normalizePauses`, `computeSessionTimes`, `snapshotCategoryIds`, `pickBillingRate`, `MAX_PAUSES`) and add:

- `SELECTION_LIMITS = { tags: 2, books: 4, projects: 2 } as const`, the single source of truth. `TIMER_LIMITS` and the panel's limits will alias it.
- `MAX_SESSION_SEC = 86_400`, `MAX_NOTE_LENGTH = 500`, `FUTURE_SKEW_MS = 300_000`.
- `contributionSec(s: { counted: boolean; durationSec: number }): number`: `durationSec` if counted, else 0.
- `diffProjectContributions(before: Map<string, number>, after: Map<string, number>): Map<string, number>`: for every project id in either map, `after - before`, keeping only non-zero deltas. A missing id counts as 0.
- `checkSessionTimes({ startedAt, endedAt, now })`: returns `{ ok: true } | { ok: false; field: "startedAt" | "endedAt"; message: string }`. Rules: both valid dates, `endedAt > startedAt`, `endedAt <= now + FUTURE_SKEW_MS`, `endedAt - startedAt <= MAX_SESSION_SEC * 1000`.

## 2. Session manager (`lib/managers/session.ts`)

Types:

```ts
export type Session = {
  id: string;
  startedAt: Date;
  endedAt: Date;
  pauses: Pause[];
  pausedSec: number;
  durationSec: number;
  counted: boolean;
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
  projectIds: string[];
  billingRateSnapshot?: number;
  note?: string;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};
export type SessionInput = {
  startedAt: Date;
  endedAt: Date;
  pauses?: Pause[];
  tagIds?: string[];
  bookIds?: string[];
  projectIds?: string[];
  note?: string;
};
export type SessionPatch = Partial<Omit<SessionInput, "note">> & {
  note?: string | null;
}; // note: null clears it
export type SessionFilters = {
  from?: Date;
  to?: Date;
  countedOnly?: boolean;
  tagId?: string;
  bookId?: string;
  projectId?: string;
  categoryId?: string;
};
export type Cursor = unknown; // opaque: the last DocumentSnapshot
export class SessionError extends Error {
  code: SessionErrorCode;
  field?:
    | "startedAt"
    | "endedAt"
    | "pauses"
    | "tagIds"
    | "bookIds"
    | "projectIds"
    | "note";
}
// codes: validation, not-found, item-not-found, already-deleted, not-deleted, permission-denied, network, unknown
```

Export `createSessionManager(uid: string)`. Throw `SessionError("validation")` if `uid` is empty. Map Firestore errors to `permission-denied`, `network` or `unknown`. Convert Timestamps to Dates in one `toSession(doc)` converter, and use it everywhere.

**Selection validation** (shared by create and update):

- Limits from `SELECTION_LIMITS`, no duplicate ids, and ids must pass `isId` for their type (`TAG_`, `BOOK_`, `PRJ_`). Throw `validation` with the matching `field`.
- Existence: every id being **newly added** must exist and not be soft-deleted, otherwise `item-not-found` with the field. Ids a session already had are never re-checked, so history survives deleted items.

**Functions:**

- `prepareSessionCreate(input, opts?: { lenient?: boolean }): Promise<{ session: Session; apply(batch: WriteBatch): void }>`: the one place that builds the write set for a new session. Steps:
  1. `checkSessionTimes` with `now = new Date()`. Throw `validation` on failure.
  2. `normalizePauses`, then `computeSessionTimes`. Reject more than `MAX_PAUSES` pauses. Reject `durationSec === 0` (field `endedAt`).
  3. Validate the selection. In `lenient` mode (used by the timer) skip the existence check and simply skip any doc that does not exist. Soft-deleted items are still used.
  4. Read the selected tags, books and projects with `getDoc` in parallel. From the tags build `categoryIds` (`snapshotCategoryIds`) and `billingRateSnapshot` (`pickBillingRate`, omitted when none).
  5. Note: trim, reject over `MAX_NOTE_LENGTH`, omit when empty.
  6. `id = newId("session")`, `counted = isCounted(durationSec)`.
  7. `apply(batch)` does: `batch.set` the session (`createdAt` and `modifiedAt` are `serverTimestamp()`, `deletedAt: null`); for each existing tag, book and project, set `lastUsedAt = endedAt` **only if** `endedAt` is later than its current `lastUsedAt` (so a backdated session never moves it backwards); for each existing project, if `counted`, `spentSec: increment(durationSec)`.
  8. The returned `session` uses client dates for `createdAt` / `modifiedAt` (approximate).
- `createSession(input): Promise<Session>`: `prepareSessionCreate` (strict), one batch, commit.
- `getSession(id, opts?: { includeDeleted?: boolean }): Promise<Session | null>`: null if missing, or if soft-deleted unless `includeDeleted`.
- `updateSession(id, patch): Promise<Session>`:
  1. Read the session. Throw `not-found` if missing or soft-deleted. If the patch changes nothing, return it without writing.
  2. Merge the patch. If the times or pauses changed, re-run the create validation, re-normalize the pauses (clamp them to the new range), and recompute `pausedSec`, `durationSec` and `counted`. If only the selection or note changed, keep the stored derived fields.
  3. If `tagIds` changed, re-read the tags and re-snapshot `categoryIds` and `billingRateSnapshot` (`deleteField()` it if it no longer applies). Otherwise keep both as stored.
  4. Project totals: build `before` (stored projects mapped to `contributionSec(stored)`) and `after` (new projects mapped to `contributionSec(new)`), then apply `increment(delta)` for each entry of `diffProjectContributions`. This handles changed times, a count flip across 60 seconds, and projects added or removed.
  5. For items newly added, set `lastUsedAt` with the same "only if later" rule. Existing items are untouched.
  6. Set `modifiedAt: serverTimestamp()`. One batch. Return the updated session.
- `deleteSession(id): Promise<void>`: soft delete. Throw `not-found` if missing and `already-deleted` if already deleted. One batch: set `deletedAt` and `modifiedAt`, and `increment(-contributionSec)` on each existing project.
- `restoreSession(id): Promise<Session>`: throw `not-found` if missing and `not-deleted` if not deleted. One batch: `deletedAt: null`, `modifiedAt`, and `increment(+contributionSec)` on each existing project.
- `listSessions({ limit = 30, cursor, ...filters }): Promise<{ sessions: Session[]; nextCursor: Cursor | null }>`:
  - Always `deletedAt == null`, `orderBy("startedAt", "desc")`, `limit`, and `startAfter(cursor)` when given.
  - `from` (inclusive) and `to` (exclusive) are range filters on `startedAt`. `countedOnly` adds `counted == true`.
  - At most **one** of `tagId`, `bookId`, `projectId`, `categoryId` (Firestore allows a single `array-contains` per query). More than one throws `validation`.
  - `nextCursor` is null when fewer than `limit` docs came back.
- `listSessionsInRange(filters, { maxDocs = 2000 }): Promise<{ sessions: Session[]; truncated: boolean }>`: pages through `listSessions` until done or `maxDocs`. For stats and goals later.

Document known limitations in a comment: `lastUsedAt` is never rolled back when a session is edited or deleted, `spentSec` is a cache updated client-side, and two devices writing at the same instant can race.

## 3. Timer: 2 projects

- `TIMER_LIMITS = SELECTION_LIMITS`. The panel's limits alias it, so the PROJECTS tab now allows 2.
- `activeTimer` stores `projectIds: string[]`. `start` and `updateSelection` write it (always an array). Remove the old `projectId` handling and its `deleteField()`. `TimerSelection.projectIds` allows 2 and has no "at most 1" comment.
- Refactor `stop()`: after reading the activeTimer doc and computing `endedAt`, the pauses and the 0-second discard (which stays as is), call `sessionManager.prepareSessionCreate(input, { lenient: true })`. Then build **its own** `writeBatch`, call `apply(batch)`, add the `activeTimer` delete, and commit. Remove the duplicated session, `lastUsedAt` and `spentSec` code from `timer.ts`.
- 24-hour cap: if the span from `startedAt` to `endedAt` exceeds `MAX_SESSION_SEC`, clamp `endedAt` to `startedAt + MAX_SESSION_SEC` (the normalization drops pauses beyond it) and return `truncated: true`. Add `truncated: boolean` to `StopResult`. This stops a forgotten timer from becoming unsavable.
- Timer page: the selection summary label becomes `[projects: …]`, plural, always. If `lastResult.truncated`, the post-reset status line reads `SAVED 24H 00M (CAPPED AT 24H)`.
- `useSelectionNames` already returns arrays, so it only needs to handle 2 projects.
- Update any text in the panel or hook that assumes a single project.

## 4. Firestore rules (`firestore.rules`)

Modify the existing file. Keep its style, helper functions and every rule outside the collections below. If it does not exist, stop and report. The sketch below shows intent. Adapt it, and the tests decide correctness.

```txt
function isOwner(uid) { return request.auth != null && request.auth.uid == uid; }

// No loops in rules: check each possible index, since the lists are tiny.
function idsOk(l, prefix, max) {
  return l is list && l.size() <= max && l.toSet().size() == l.size()
    && (l.size() < 1 || l[0].matches('^' + prefix + '_[A-Za-z0-9]{20}$'))
    && (l.size() < 2 || l[1].matches('^' + prefix + '_[A-Za-z0-9]{20}$'))
    && (l.size() < 3 || l[2].matches('^' + prefix + '_[A-Za-z0-9]{20}$'))
    && (l.size() < 4 || l[3].matches('^' + prefix + '_[A-Za-z0-9]{20}$'));
}

function validSession(d) {
  return d.keys().hasOnly(['startedAt','endedAt','pauses','pausedSec','durationSec','counted','tagIds','categoryIds','bookIds','projectIds','billingRateSnapshot','note','createdAt','modifiedAt','deletedAt'])
    && d.keys().hasAll(['startedAt','endedAt','pauses','pausedSec','durationSec','counted','tagIds','categoryIds','bookIds','projectIds','createdAt','modifiedAt','deletedAt'])
    && d.startedAt is timestamp && d.endedAt is timestamp && d.endedAt > d.startedAt
    && d.endedAt <= request.time + duration.value(5, 'm')
    && (d.endedAt.toMillis() - d.startedAt.toMillis()) <= 86400000
    && d.durationSec is int && d.durationSec >= 1 && d.durationSec <= 86400
    && d.pausedSec is int && d.pausedSec >= 0
    && math.abs((d.endedAt.toMillis() - d.startedAt.toMillis()) / 1000 - (d.durationSec + d.pausedSec)) <= 2
    && d.counted == (d.durationSec >= 60)
    && d.pauses is list && d.pauses.size() <= 200
    && idsOk(d.tagIds, 'TAG', 2) && idsOk(d.categoryIds, 'CAT', 2)
    && idsOk(d.bookIds, 'BOOK', 4) && idsOk(d.projectIds, 'PRJ', 2)
    && (!('billingRateSnapshot' in d) || (d.billingRateSnapshot is number && d.billingRateSnapshot >= 0))
    && (!('note' in d) || (d.note is string && d.note.size() >= 1 && d.note.size() <= 500))
    && d.modifiedAt == request.time
    && (d.deletedAt == null || d.deletedAt is timestamp);
}
```

**Sessions** (`users/{uid}/sessions/{id}`):

- `read`: owner.
- `create`: owner, `validSession`, `createdAt == request.time`, `deletedAt == null`.
- `update`: owner, `validSession`, and `createdAt` unchanged. Soft delete and restore are updates.
- `delete`: `false` (soft delete only).

**`state/activeTimer`:** owner only for read, create, update and delete. Required keys `startedAt`, `tagIds`, `bookIds`, `projectIds`, `pauses`. Optional key `pausedAt` (a timestamp). Use `idsOk` with limits 2, 4 and 2, `pauses` a list of at most 200, and `hasOnly` for the key list so the old `projectId` is rejected.

**Counter writes from session batches** on `tags`, `books` and `projects`: the owner may update a doc when `request.resource.data.diff(resource.data).affectedKeys().hasOnly(['lastUsedAt'])` (tags and books) or `hasOnly(['lastUsedAt','spentSec'])` (projects), with:

- `lastUsedAt` a timestamp no later than `request.time + 5 minutes`.
- `spentSec` an int, never negative, and `math.abs(new - old) <= 86400` per write. The old "non-negative delta only" rule must go, because deleting or editing a session now decrements it.

Keep these as an additional allowed path beside the existing rules for full edits through the managers, so both still pass.

## 5. Indexes (`firestore.indexes.json`)

Keep every existing index and add these for `sessions` (collection scope). Skip any that already exist:

1. `deletedAt` ASC, `startedAt` DESC
2. `counted` ASC, `deletedAt` ASC, `startedAt` DESC
3. For each field in `tagIds`, `categoryIds`, `bookIds`, `projectIds`:
   - (`field` ARRAY_CONTAINS, `deletedAt` ASC, `startedAt` DESC)
   - (`field` ARRAY_CONTAINS, `counted` ASC, `deletedAt` ASC, `startedAt` DESC)

That is 10 indexes in total.

## 6. Tests and deployment

1. Unit-test the pure helpers (`diffProjectContributions`, `checkSessionTimes`, the existing pause helpers) if the project has a test runner.
2. Test the rules in the emulator (`@firebase/rules-unit-testing`, run with `firebase emulators:exec`). Add the dev dependency and a test file only if none exists. Cover:
   - Allowed: a valid session; 2 projects; a soft delete and restore; a counter-only update to a tag and a project; a negative `spentSec` delta.
   - Denied: another user's data; 3 tags, 5 books or 3 projects; a wrong id prefix; duplicate ids; `counted` not matching `durationSec`; a duration mismatch above 2 seconds; `endedAt` in the future; a span over 24 hours; the old `projectId` field; a hard delete; `spentSec` going negative or jumping more than 86,400.
3. Run the manager flows against the emulator: create, update (change times, change projects, flip across 60 seconds), delete, restore, and the list filters. Check that each project's `spentSec` ends up correct after every step.
4. Typecheck, lint and build.
5. **Deploy:** print `firebase use` (the active project) and the diff of `firestore.rules` and `firestore.indexes.json`, then run `firebase deploy --only firestore:rules,firestore:indexes`. If the CLI is missing, not logged in, or lacks permission, do not work around it: stop and report the exact command. Index builds can take several minutes, so report their status and do not wait on them.

## Output

Report the files you created or changed, the deployment result (project id, rules and indexes status), the test results, whether any existing rules had to be restructured, and anything you could not do as specified.
