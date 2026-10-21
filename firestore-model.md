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

users/{uid}/sessions/{id}
  startedAt, endedAt: timestamp          // UTC
  durationSec: number                    // endedAt - startedAt
  counted: boolean                       // durationSec >= 60, set on write
  tagIds: string[]                       // max 2
  categoryIds: string[]                  // snapshot from tags, max 2
  bookIds: string[]                      // max 4
  projectId?: string                     // max 1
  billingRateSnapshot?: number           // rate at time of session
  note?: string
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null

users/{uid}/state/activeTimer            // exists only while a timer is running
  startedAt: timestamp
  tagIds: string[]                       // max 2
  bookIds: string[]                      // max 4
  projectId?: string                     // max 1
  pausedAt?: timestamp
  pausedTotalSec: number
```

**Rules of use**

- Elapsed time is `now - startedAt - pausedTotalSec`, never incremented.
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
- `endedAt >= startedAt` and `durationSec == endedAt - startedAt`
- `counted == (durationSec >= 60)`
- `modifiedAt == request.time`
