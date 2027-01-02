# Analytics specification (Phase 10)

Product analytics that answer "which features are used and how well does the app run", without collecting who someone is or what
they say. Code: `src/core/analytics` (client), `src/services/telemetry.ts` (transport), `supabase/migrations/20261220000000_release_phase10.sql`
(`analytics_schema`, `analytics_events`, `analytics_ingest`, `analytics_forget`, `admin_analytics_summary`).

## Principles
1. **No account id.** Events carry a random install id made by the app (`socialhub.analytics.install.v1` in AsyncStorage). The table has
   no user column (a verification check asserts it). The server needs a signed-in session to accept a batch (for rate limiting) but does
   not store who sent it.
2. **No content.** No message, post, name, username, e-mail, room/person/conversation id. Screens are recorded as route **patterns**
   (`/chat/[id]`, never the id).
3. **Allowlist, enforced twice.** The app sends only events and properties in `EVENT_SCHEMA` (`schema.ts`); the database accepts only
   those in `analytics_schema` and drops everything else. A test keeps the two lists identical. A value must be a number, a boolean, or a
   token of at most 60 characters from `[A-Za-z0-9_./:[]-]` (so free text with spaces cannot pass); numbers are rounded to 2 decimals.
4. **Opt-out.** Settings → Usage data → "Share anonymous usage data" (on by default). Switching it off empties the queue, asks the server
   to delete every event of this install id (`analytics_forget`) and creates a new install id, so switching it on again cannot be linked
   to the earlier data.
5. **Retention.** 180 days (`release_retention_purge()`, service role; schedule it, see `docs/PRODUCTION_DEPLOYMENT.md`).
6. **Staff see aggregates only.** `admin_analytics_summary(days)` (platform admins): event counts, distinct installs, platforms. No
   install ids, no single events.

## Events
| Event | Properties | Sent when |
| --- | --- | --- |
| `app_open` | `cold` | start-up (`true`) and every return to the foreground (`false`) |
| `screen_view` | `screen` (route pattern) | the route changes (`useScreenTracking` in `app/_layout.tsx`) |
| `offline` | `duration_s` | the connection returns after being offline |
| `quality_change` | `from`, `to`, `auto` | Automatic 3D quality changes level |
| `perf_sample` | `area`, `fps`, `ms`, `stops`, `load`, `chip`, `phone`, `level`, `auto`, `want`, `eased` | every 3D view (games, their waiting rooms and fitting rooms as `<game>:lobby` / `<game>:shop`, venue rooms, map, homes): after a minute, then every five, and the rest on leaving when it was over 20 s. `ms` = the longest picture, `stops` = pictures of 100 ms and more a minute, `load` = opening time (ms), `chip` = the short name of the graphics chip, `eased` = steps taken down. Summary for admins: `admin_perf_summary(days)` |
| `account_delete` | `outcome` | the delete-account request finished (`ok` or an error code) |
| `sign_in`, `sign_up`, `room_join`, `room_leave`, `message_send`, `friend_request`, `event_rsvp`, `game_start`, `game_finish`, `store_purchase`, `report_submit` | see `schema.ts` | **declared, not yet sent**: the schema accepts them; wiring each call site is follow-up work |

Adding an event: add it to `EVENT_SCHEMA` and to the `analytics_schema` insert of a NEW migration (never edit an applied one), then call
`track('name', { ... })`. Typed: a property not declared for that event does not compile.

## Pipeline
`track()` → sanitise → bounded queue (200 events, oldest dropped first) → batch of up to 50 → `analytics_ingest` RPC.
Flush when 20 are waiting, when the oldest has waited 30 s (checked every 10 s), or when the app goes to the background.
A failed send keeps the batch for the next flush. Signed out or no backend: events wait on the device (bounded) and are never sent
anywhere else. Server limits: 50 events per call, `analytics_batch` 120 calls per user per hour (`chat_limits`), timestamps within
the last 7 days.

## Error reports (same pipeline idea)
`reportError()` (existing seam, scrubs tokens, keys, e-mail addresses, URL secrets; de-duplicates; 20 per minute) → `startTelemetry()`
installs a sink that batches to `report_client_errors`. The database scrubs again (`_scrub`), keeps name, message (500), stack (4000),
source, tags, platform, version, environment, and whether the sender was signed in, **not** who. Signed-out reports are accepted so start-up
crashes arrive, capped at 20 per install and 2,000 in total per hour. Retention 90 days. Staff read grouped errors with
`admin_client_errors(days, lim)` (admins). Native crashes (outside JavaScript) are not captured: that needs a native SDK in a
development build (`docs/KNOWN_LIMITATIONS.md`).

**The app closed by itself** (`src/core/diagnostics/lastRun.ts`, `watchRun` in `bootStore.ts`): while the app is in front it notes on the phone,
every 10 s and at each change, where it is (page, 3D view, quality, frame rate, memory warnings, the second of the first one, the pages they came on, and the memory JavaScript holds). If the next start finds that the last run ended
in front, it reports `ClosedByItself` (or `LastRunError` with a fatal error that could not be sent in time), source `last-run`, the facts as tags.
It tells where, not why. A reload of the app while in front looks the same and is reported as well.

## Store privacy answers this supports
"Data not linked to you": product interaction, performance data, crash data. "Data linked to you": account (e-mail, username, profile)
and user content (messages, photos) as before; see `docs/RELEASE_CHECKLIST.md`. Tracking (ATT): **no**, nothing is shared with other
companies or used across apps. The owner must confirm these answers before submitting; this document is not legal advice.
