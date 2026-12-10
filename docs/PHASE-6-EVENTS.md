# Phase 6: events (this PR) and what is NOT done

Read together with `docs/PHASE-6-AUDIT.md` (the audit, decisions and the provider comparison). This file says exactly what the first Phase 6 PR
contains and how far each part is proven. **Phase 6 is not complete**: real voice, video, push and device tests are open.

## Status labels (honest)

| Part | Label | Proof / limit |
| --- | --- | --- |
| Events database: migration `20260801000000_events_phase6.sql` (extends `world_events`; no second events table set), rollback, functions | `BACKEND_CONNECTED` after the Deploy applies it; until then local only | `supabase/verification/local_events.py`: **143/143** on a throwaway local Postgres 16 (access rules, capacity + waitlist, requests, invitations, roles, removal/blocks, edit rules, lifecycle, discovery, participant lists, reminders, rollback and re-apply). It found and fixed a real bug (a missing `coalesce` let non-staff edit events). **Never run by real users, never on a phone.** |
| Events module UI (discover with tabs/category/search, list and agenda calendar day/week/month, detail, create/edit, people, host controls) | `BACKEND_CONNECTED` in code; the UI was looked at in a headless browser against an in-memory stand-in for the service (removed again) | Not run against the real backend, not on a phone. Without a backend the screens say so and show **no made-up events** |
| Pure event engine (validation, lifecycle table, main-button rule, patch, calendar, time zones) | tested | 26 unit tests; mirrors the SQL rules, the database stays the authority |
| New notification types (`event_request_received/accepted`, `event_invite_accepted`, `event_updated`, `event_cancelled`, `event_waitlist_promoted`) | rows are written to the outbox; the in-app list renders them in tr/en | **No push is sent** (no sender exists) |
| Reminders: SQL function `create_event_reminders()` (60 and 15 minute rows, deduplicated) | function only | **Nothing calls it**: there is no scheduler yet, so no reminder is ever created in production |
| Roles (`audience/speaker/dj/moderator/co_host`), removal, blocking, lifecycle (`draft → scheduled → preparing → live ⇄ paused → ending → ended`, `cancelled`) | `BACKEND_CONNECTED` (see row 1) | Roles are stored and enforced for management only; they do not yet gate any media |
| Voice/video groundwork in `src/features/voice` (`public.ts`): who may listen/publish, token request rules, connection state machine, call state machine, provider port, unavailable provider | `UI_ONLY` / pure logic | 19 unit tests. **No audio or video exists.** The only provider is `unavailable`; the event screen says voice and video are not available |

## Not done in this PR (and why)

- **Real voice and video (6.4, 6.5):** needs a provider account (LiveKit Cloud is the recommendation, cost "Doğrulanması gerekiyor"), its credentials entered through the
  secure form (never in chat or the repository), a deployed token function, `livekit-client` + `@livekit/react-native` + WebRTC in a **development build** (not Expo Go),
  and at least two physical devices. None of that exists, so nothing was faked.
- **Edge Functions:** there is no `supabase/functions` folder and nothing deployed. The token function is specified (`engine/grants.ts`: the request carries only the event
  id; identity, role and room name come from the database) but not written.
- **Push notifications and the reminder scheduler (6.6):** need `expo-notifications`, a development build and a scheduler (pg_cron / Edge cron). Not built.
- **Stage mechanics (6.3):** hand raising, stage invitations, speaker queues, host-mute: not built. Only roles and lifecycle exist.
- **Calendar export, cover upload, recurring events, ticketing/payments:** not built (the cover URL field exists in the database and the engine but has no form field).
- **Venue / messaging integration (6.7), performance and load tests, device tests (iOS and Android):** not done.
- The old world-module event service (`WorldEventsService`, `supabaseEvents.ts`) is no longer used by any screen; it stays until a cleanup. `/world/events*` routes redirect to `/events*`.

## Deploying

The Deploy workflow applies the migration to the (only, production) database after the merge. The app keeps working before that: the new screens call
`discover_events` and friends, so until the migration is in production the events list shows an error and nothing else breaks (the Phase 4 functions are
unchanged until then). After applying, run `local_events.py`'s read-only parts against production only if the owner asks; it must never be run against production as written (it creates users).

## What the owner can test on a phone (after EAS Update)

Open Events: create an event, publish it, join with a second account, check the waitlist (limit 2), ask-to-join mode, invite a friend, remove and block a person,
end the event. Look at the Agenda view. Report anything that looks or behaves wrong; none of this has been seen on a phone.
