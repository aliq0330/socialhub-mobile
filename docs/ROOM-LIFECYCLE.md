# Room lifecycle

All state lives in Postgres. The app calls RPCs; it never writes tables.

## States

`open` → `locked` (host closed the door: nobody new may join, members stay) → `closed` (terminal). Closed happens when the host closes the
room, when the last member leaves or times out, or when an event ends.

## Membership is a lease

A member is "in" the room while `left_at is null` **and** `last_seen_at` is newer than `room_stale_after()` = **75 s**.
The client sends `heartbeat_room` every ~20 s. Nothing runs on a timer in the database: stale members are swept lazily
(`_reconcile_room`) whenever someone heartbeats, lists rooms or joins. Sweeping removes timed-out members, hands the host role to a
moderator (else the longest-present member), and closes a room that became empty.

## Join (atomic)

`join_room` / `create_room` / `quick_join` run in **one transaction** under a per-user advisory lock and a row lock on the room:

1. validate everything: room exists and is not closed, not banned, not locked (host exempt), password / invite / friends rule, capacity;
2. only then leave the user's previous room (reason `moved`) and insert the new membership with a **new `session_id`**.

So a failed join (full, wrong password, banned, missing) leaves the previous room untouched, and a unique partial index guarantees one
active room per user even under races.

## Errors the app can show

`not_signed_in, not_found, room_closed, room_full, room_locked, banned, not_allowed, wrong_password, password_required, invalid_input,
forbidden, not_in_room, session_replaced, removed, moved, timed_out, muted, rate_limited, too_many_rooms, capacity_below_members,
event_full, event_not_live, too_early, too_many_events` (+ `network` on the client). Each has a safe message in `services/supabase/errors.ts`.

## What the client does in each situation

| Situation | Behaviour |
| --- | --- |
| Socket drops | `reconnecting`; exponential backoff 0.5 s → 15 s (±25 % jitter); gives up after 8 tries → `offline` with a Retry button |
| App goes to background | Channel closed, heartbeat stopped, movement stopped. Others see the player leave presence |
| App returns after < 65 s | Same session, channel reopened |
| App returns after ≥ 65 s | Re-joins through the RPC (new session and epoch), then reopens the channel. If the room closed or the user was banned meanwhile the end screen explains why |
| Same account joins from another device | New `session_id`; the first device's next heartbeat gets `session_replaced` and shows "joined from another device" |
| Kicked | Backend removes + 5-minute ban; the room is also told with a `kicked` broadcast so the target leaves at once (heartbeat is the backstop) |
| Host leaves | Role passes on at the next sweep; clients learn it from the heartbeat (`host_changed`) |
| Room closed | Heartbeat returns `room_closed`; everyone sees the end screen |
| Join fails | Error shown, nothing lost; password rooms prompt |

## Events

`start_event` (owner, up to 15 minutes early) creates the room and joins the owner; attendees use `enter_event`; `end_event` closes the room.
Event rooms inherit the event's access rules.
