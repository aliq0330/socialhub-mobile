# Performance report (Phase 10, 2026-12-18)

Every number below was measured in this session, in a cloud Linux container (no phone, no simulator). There are **no device
benchmarks** in this repository and none are invented here: frame rates, start-up time and memory on a real iPhone or Android phone
are still unknown (see "Not measured").

## 1. Measured: JavaScript bundle (what Expo Go / EAS Update downloads)
`npx expo export --platform <p> --output-dir <outside the repo>`, Hermes bytecode (`entry-*.hbc`):

| Build | iOS bundle | Android bundle | Modules (iOS) |
| --- | --- | --- | --- |
| `main` (`0c4fa85`) | 9,622,552 B | 9,613,532 B | 2,788 |
| + Phase 9 (`phase-9-trust-safety-moderation`) | 9,813,384 B (+190,832, +2.0 %) | not measured | 2,820 |
| + Phase 10 (this branch) | 9,877,960 B (+64,576, +0.7 %) | 9,868,227 B | 2,855 |

The Phase 9 growth is the moderation module (17 screens). Phase 10 adds the network, analytics, telemetry and quality code and one screen.
The web export splits per route (`__common` 5.1 MB, `entry` 1.1 MB). CI now prints the bundle sizes on every pull request (`ci.yml`,
job `export`), so growth is visible in review.

## 2. What changed for performance

### Network and caching (`src/core/network`, `src/services/queryClient.ts`)
- **Retries.** Before: every failed query was retried once immediately, including refusals (`forbidden`, `rate_limited`, validation errors),
  which cost a request each and, for rate limits, made the limit worse. Now only transient failures are retried (no network, timeout, 5xx,
  408), up to 3 times with exponential backoff and jitter (1 s, 2 s, 4 s, capped at 15 s). Writes are never retried automatically: a
  timeout may already have reached the server.
- **Offline.** A connection monitor (pure state machine, `connectivity.ts`) takes request outcomes, the browser's online/offline events and
  app-foreground events. After two network failures in a row it marks the app offline; TanStack Query's `onlineManager` follows it, so
  queries **pause** instead of failing and **refetch on reconnect** (`refetchOnReconnect: true`). While offline it probes
  `/auth/v1/health` with backoff (2 s → 30 s); coming to the foreground probes at once. A notice shows at the top of every screen.
- Cache times are unchanged (`staleTime` 60 s, `gcTime` 5 min): there is no measurement that justifies different values.

### 3D quality profiles (`src/features/world/rendering/three/quality.ts`)
The renderer's real knobs are now a profile (**since 2027-01-02 no level has a frame cap and automatic starts by the phone's class: `docs/MOBILE-3D-PERFORMANCE.md`**; the table is history):

| Profile | Frame cap | Full-detail avatars | Full-detail range | Seat targets |
| --- | --- | --- | --- | --- |
| LOW | 25 fps (40 ms) | 3 | 9 m | 12 m |
| MEDIUM (= the app before this phase) | 30 fps (33 ms) | 8 | 14 m | 22 m |
| HIGH | 60 fps (16 ms) | 12 | 18 m | 26 m |

Settings → 3D graphics: Automatic (default), Low, Medium, High. **Automatic** starts at LOW in venue rooms (since 2026-12-29; it was MEDIUM), steps down after 4 one-second windows
below 80 % of the target frame rate, waits 5 windows after any change, and steps back up only after 30 smooth windows, never above
MEDIUM on its own. MEDIUM is exactly the old fixed behaviour (a test pins this), so phones that ran well before see no change.
The render resolution is not part of the profile: expo-gl draws at the drawing-buffer size and the renderer already uses pixel ratio 1.

### Lists
Audit result: the two unbounded, fast-growing lists (a chat conversation, the room chat) already use `FlatList`
(`chat/components/ChatRoomView.tsx`, `shared/venue/ChatPanel.tsx`), and horizontal rails use `HorizontalList`. The other 70-odd
screens render server-capped lists (at most 50-100 rows per request, "load more" cursors for reports, wallet history, admin lists).
Converting those to virtualised lists without a device profile showing a problem would be a rewrite with risk and no measured gain, so
it was **not** done (rule: no unnecessary rewrites).

Since 2026-12-25 every growing list has pages and "load more" (friends, members, events and the chat list had none): `docs/DATA-USE.md`.

### Database (`supabase/migrations/20261220000000_release_phase10.sql`)
A query over `pg_constraint` on the local database with every migration up to Phase 9 found **77 single-column foreign keys without an
index**. 26 indexes were added (77 → 51, measured again after the migration) for the ones that are walked often or in bulk: the person
columns that an account deletion cascades through (memberships, reactions, mentions, room bans/invites/messages, results), the cascades
from messages, notifications, game rooms and reports, and the Phase 9 history. The remaining 51 point at small catalogue tables
(`economy_scopes`, `game_items`, `achievements`, `missions`) or are "who did it" columns (`added_by`, `invited_by`, `decided_by`, ...)
that are only nulled when a staff member's account is deleted; an index on each would cost every insert for a rare scan.

### Realtime
No change. Movement is already Broadcast at ~12.5 Hz with validation on receive, presence for "who is here", Postgres for membership
(`docs/REALTIME-SYNC.md`). No measurement in this session points at a realtime bottleneck.

### Start-up
No change to the start-up path beyond three idempotent `start*()` calls (telemetry, analytics, network monitor), which only register
listeners and a 10-second timer. Start-up is traced by the existing boot trail (`src/core/diagnostics/bootStore.ts`).

## 3. How performance is now observed on real phones
- `perf_sample` analytics event: once a minute in a 3D room (after the first minute), the measured fps and JavaScript draw time.
- `quality_change`: every automatic step with the levels before and after.
- `offline`: how long the app was offline when it comes back.
- The room's performance overlay (existing) still shows fps, worst frame, draw time, triangles and model load times.
These arrive in `analytics_events` once Phase 10 is live and people use the app; `admin_analytics_summary` aggregates them.

## 4. Not measured (needs a phone)
Start-up time, frame rate per profile, memory, battery, GPU temperature, bundle download time over mobile data, how often Automatic
steps down on real devices. Status of the 3D profiles: `CODE_COMPLETE`, unit-tested, **not `DEVICE_TESTED`**.
