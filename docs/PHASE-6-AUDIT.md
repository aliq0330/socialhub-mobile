# Phase 6.0: repository audit (events, voice, video, notifications)

Date: 2026-12-10. Written before any Phase 6 code. Status words follow RULES.md (UI_ONLY, MOCK, BACKEND_CONNECTED,
REALTIME_CONNECTED, DEVICE_TESTED, PRODUCTION_READY). Nothing below was run on a phone.

## 1. What already exists (verified in the repository)

| Area | What is there | Status |
| --- | --- | --- |
| Expo / RN | `expo ~58.1.2`, `react-native 0.88.1` (CLAUDE.md: `expo-doctor` reports 0.88.1 vs 0.88.2, pre-existing), `expo-audio ~58.0.12` | confirmed in `package.json` |
| **Events (real, Phase 4)** | Tables `world_events`, `world_event_participants`; functions `create_event`, `rsvp_event`, `invite_to_event`, `start_event`, `enter_event`, `end_event`, `list_events`, helper `can_see_event`; RLS on both tables; the owner starts the event and a `virtual_rooms` row is created and linked (`room_id`); capacity is checked under a row lock in `rsvp_event`. App screens: `/world/events`, `/world/events/new`, `/world/event/[id]` (`src/features/world`, `supabaseEvents.ts`) | BACKEND_CONNECTED (local SQL + live checks in Phase 4; never on a phone) |
| **Events module (`src/features/events`)** | `/events` screen with five hard-coded events from `eventsService.ts` | **MOCK** (and a second, parallel event UI to the real one) |
| Venues / rooms | Virtual Venue Engine (pure, mock-backed) and the real rooms (`virtual_rooms`, `room_participants`, `room_moderators`, `room_bans`, `room_invites`), Presence, Broadcast movement (Phase 4) | REALTIME_CONNECTED in a Node harness with 3 users |
| Communities / chat | `communities`, `community_members`, `is_community_member`, `can_view_community`, messages, conversations (Phase 5) | BACKEND_CONNECTED |
| Notifications | `notification_events` outbox (user, type, params, `dedupe_key` unique), `push_tokens`, `messages.ts` (type + params, text built on the device), types `event_invite_received`, `event_starting_soon` already declared; the `notifications` module itself is a scaffold (`status: planned`) | outbox: BACKEND_CONNECTED; push sender: **not built**; module UI: UI_ONLY/none |
| Voice | `voice` module lists mock rooms; `src/features/world/engine/media.ts` is a port (`RoomMediaService`) with only `unavailableMedia` | MOCK / architecture only |
| Video | `video` module is an empty scaffold (`.gitkeep`) | not started |
| Edge Functions | **none**: there is no `supabase/functions/` folder and no deploy path for functions in `.github/workflows/deploy.yml` (it applies migrations and publishes EAS Update) | missing |
| Scheduler | none (no `pg_cron` use, no scheduled workflow for reminders) | missing |
| Media packages | no WebRTC / LiveKit / camera / `expo-notifications` / `expo-calendar` in `package.json` | missing |

## 2. Decisions

1. **One events backend.** Phase 6 extends `world_events` / `world_event_participants` in place (new migration) instead of creating the
   `events`, `event_participants`, `event_invitations`, `event_waitlist` tables the prompt suggests. A second table set would duplicate the
   Phase 4 rooms, invites and RLS, and leave two event systems. Mapping of the prompt's fields:
   `owner_id`, `title`, `description`, `venue_id`, `starts_at`, `ends_at`, `max_participants`, `status`, `room_id` already exist;
   added: `category`, `timezone`, `community_id`, `rules`, `tags`, `cover_image`, `updated_at`, access `community`, statuses
   `draft / preparing / paused / ending`; participants gain `role`, `invited_by`, `updated_at` and statuses
   `requested / waitlisted / removed / blocked / left`. The waitlist is the `waitlisted` status ordered by `created_at` (promotion in SQL).
2. **The `events` module becomes the real one** (backend-connected). The old `/world/events` screens keep working (they call functions whose
   signatures stay valid) and remain the in-world entry; unifying the two UIs is a later clean-up.
3. **All state changes are SECURITY DEFINER functions** with row locks (capacity, waitlist promotion, lifecycle), as in Phases 4 and 5.
   Lifecycle transitions are checked in one SQL table, not on the client.
4. **Real voice/video cannot be finished in this session** (see section 4). It is *not* faked: no call screen reports "connected", no
   token is minted without a provider, the demo provider is labelled and never used when a backend is configured.

## 3. Gaps and risks

| # | Gap / risk | Consequence |
| --- | --- | --- |
| 1 | No provider account or credentials (LiveKit or other) exist; credentials must never be pasted into chat or the repo | cannot create rooms, mint tokens or test audio/video |
| 2 | No Edge Function folder, no deploy workflow step, no secrets store wired | token endpoints cannot be deployed yet; needs `supabase functions deploy` in `deploy.yml` plus provider secrets set by the owner |
| 3 | WebRTC / LiveKit need native code: **not available in Expo Go**; needs a development build (EAS build, Apple/Google developer setup) | the owner's Expo Go workflow cannot test calls |
| 4 | Real audio/video needs two physical devices (iOS and Android), Bluetooth, background and network-switch tests | `DEVICE_TESTED` is impossible from this environment |
| 5 | Push notifications need `expo-notifications` and a development build (not in Expo Go since SDK 53) and a server-side sender | the outbox rows are created, nothing is pushed |
| 6 | Scheduled reminders (1 h / 15 min) need a scheduler; none is configured | a SQL function can create the reminders, something must call it every minute |
| 7 | Live-stage roles are mostly database + Realtime work (doable), but without media the "stage" carries no sound | stage roles can be built and tested as data, voice on top of them waits on 1-4 |
| 8 | Cover images need a storage bucket and an upload flow (Phase 5 storage exists for chat only) | `cover_image` is stored as a validated https URL / storage path text; upload UI is later |
| 9 | The 3D rooms are already near the mobile budget (docs/MOBILE-3D-PERFORMANCE.md); proximity voice adds load | measure on a phone before adding more |

## 4. Voice / video provider: technical decision and cost

Requirements: group voice up to a few hundred listeners, few speakers, 1:1 and small-group video, token minted server-side after a
membership check, works on iOS and Android, no secrets in the app.

| Option | Fit | Notes |
| --- | --- | --- |
| **LiveKit Cloud** (SFU, managed) | best fit | React Native SDK + Expo config plugin, server SDK for tokens in an Edge Function, publish/subscribe permissions per token (audience cannot publish), adaptive subscription. Needs a development build. Pricing is usage based with a free tier; **exact current limits and prices: Doğrulanması gerekiyor** (check livekit.io/pricing before committing) |
| Self-hosted LiveKit | same SDK, needs a server with public UDP ports and TURN | Supabase free plan cannot host it; ongoing ops cost; not recommended for the first release |
| Supabase Realtime alone | not suitable | Broadcast carries small messages, not media; fine for stage state, hand-raise, roles |
| Raw WebRTC mesh (`react-native-webrtc`) | only 1:1 | mesh does not scale past ~4-6 peers; needs own signalling and TURN |
| Other SFU services (Agora, Daily, 100ms...) | possible | similar integration cost; no reason to prefer them over LiveKit here |

**Recommendation:** LiveKit Cloud behind a `VoiceVideoProvider` interface (so it can be swapped), tokens minted by a Supabase Edge
Function that checks `world_event_participants` / room membership and sets publish rights from the event role, Supabase Realtime for
stage state. Needed from the owner before this can start: a LiveKit project (API key/secret entered through the secure credential
form on the environment, never in chat), approval to add a development build, and two physical devices for testing.

## 5. Work order (controlled; each step tested and reported)

| Step | Content | In this PR |
| --- | --- | --- |
| 6.0 | this audit | yes |
| 6.1 | events migration (extend `world_events`), functions, RLS, rollback, local verification | yes |
| 6.2 | pure event engine (validation, lifecycle, time zones), real `events` module UI: discover, detail, create, manage, simple calendar | yes (calendar: agenda by day/week/month) |
| 6.3 | live stage: roles in `world_event_participants`, status changes | roles and lifecycle only; hand-raise/stage requests **not built** |
| 6.4 / 6.5 | provider interface, call and connection state machines, demo provider labelled, unavailable provider | groundwork only (pure, tested); **no real audio/video** |
| 6.6 | reminders SQL function + notification types; push sender | reminders function only if time allows; **push not built** |
| 6.7 | venue/messaging integration, device tests | **not done** |

The prompt's acceptance criteria 10-13, 15, 17 (partly), 18 are therefore **not met by this PR**; the completion report says so.
