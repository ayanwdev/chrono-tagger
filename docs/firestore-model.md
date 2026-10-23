## Firestore DB Model

```
users/{uid}                              // profile + settings
  name: string (1-32)
  timezone: string                       // IANA, e.g. "Asia/Dhaka"
  weekStart: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun"   // default "mon"
  createdAt: serverTimestamp

users/{uid}/categories/{id} [implemented]
  name: string (1-32)
  color: hex color
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null

users/{uid}/tags/{id}
  name: string (1-32)
  nameLower: string                      // name.toLowerCase(), for uniqueness lookups
  categoryId?: string                    // single category
  color?: string                         // "#RRGGBB"
  billable: boolean
  billingRate?: number                   // minor units/hour, only if billable
  lastUsedAt: timestamp | null
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null

users/{uid}/books/{id}
  name: string (1-64)
  authors: string[]                      // max 10, each 1-64
  color?: string                         // "#RRGGBB"
  lastUsedAt: timestamp | null
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null

users/{uid}/projects/{id}
  name: string (1-64)
  estimateSec?: number                   // integer seconds
  spentSec: number                       // cache, counted sessions only
  deadline: date                         // until 23:59 that day
  complete: boolean
  color?: string                         // "#RRGGBB"
  lastUsedAt: timestamp | null
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null

users/{uid}/goals/{id}
  period: "daily" | "weekly" | "monthly"
  targetSec: number
  tagIds?: string[]                      // max 2
  categoryIds?: string[]                 // max 2
  bookIds?: string[]                     // max 2
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null
  // no `spent`: computed from counted sessions in the current period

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

**Rules of use**

- Elapsed time is `now - startedAt - sum(pauses)`, never incremented.
- Stopping the timer is one batched write: create the session, delete `activeTimer`, and, only if `counted`, `increment(durationSec)` on the project.
- Sessions under 60s are always stored but excluded from statistics, goal progress and `spentSec`. This applies to manually added sessions too.
- Editing or deleting a session recomputes `counted` and applies or reverses the `spentSec` increment as needed, including when it crosses the 60s threshold.
- Goal progress is the sum of `durationSec` over `counted` sessions in the period, with day and week boundaries derived from `users/{uid}.timezone` and `weekStart`, filtered by tag, category or book.
- Queries filter `deletedAt == null`. A scheduled function can purge old soft-deleted docs.

**Composite indexes (sessions)**

- `counted` + `deletedAt` + `startedAt` desc
- `counted` + `tagIds` (array-contains) + `startedAt` desc
- `counted` + `categoryIds` (array-contains) + `startedAt` desc
- `counted` + `bookIds` (array-contains) + `startedAt` desc
- `counted` + `projectId` + `startedAt` desc

Firestore allows only one `array-contains` per query, so a goal with multiple filter types needs a query per type, merged on the client (or a Cloud Function).

**Security Rules should enforce**

- `request.auth.uid == uid`
- String lengths, number types and enum values
- Max 2 tags, 2 categories and 4 books on sessions and `activeTimer`; max 2 per filter on goals
- `projectId` is a string, not a list
- `endedAt >= startedAt`, `pausedSec` is an int >= 0 and `pauses` has at most 200 entries
- `durationSec + pausedSec` is within 2 seconds of the `endedAt - startedAt` span
- `counted == (durationSec >= 60)`
- `modifiedAt == request.time`
