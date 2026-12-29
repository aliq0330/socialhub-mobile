# Realtime sync

> **2026-12-23:** the 3D rooms now use the Cloudflare room relay by default (`docs/ROOMS-SERVER.md`). Sender, receiver, smoothing and packet format below are unchanged; the
> "Channel" section describes the Supabase transport, which is kept as the way back.
>
> **2026-12-28:** four packets a second while walking (was 12.5), one per 10 s while standing, drawn 320 ms in the past (120-700 ms, fitted to the line). A walk to a tapped place is sent once as a route. Spectators send no movement and get at most two a second.

## Channel

One **private** Supabase channel per room: topic `room:<uuid>`. Config: `private: true`, `broadcast: { self: false, ack: false }`,
`presence: { key: <user id> }`. Access is decided by RLS on `realtime.messages` (`public.can_use_room_channel(topic)`): members only.
The client requests `eventsPerSecond: 40` (`src/services/supabase/client.ts`); the library default of 10 would throttle movement.

| Event | Kind | Payload | Rate |
| --- | --- | --- | --- |
| `move` | Broadcast | `{v,u,e,s,x,z,r,m,k?}` ≈ 60–80 bytes | ≤ 4 per second while moving, 1 per 10 s while idle |
| `emote` | Broadcast | `{v,u,e,s,a}` | rare; sender cooldown + token bucket |
| `ctl` | Broadcast | `kicked`, `room_closed`, `message_removed` | rare |
| presence | Presence | `{e,t}` | on join/leave |
| chat | Postgres Changes on `room_messages` | row | human speed |

**Movement never touches Postgres.** Postgres Changes is used only for low-frequency chat.

## Sender (`engine/sync.ts`)

Fixed interval (default 250 ms, configurable, floor 33 ms), change detection (position > 2 cm, rotation, movement state, seat),
keep-alive every 10 s, immediate send on sit/stand/emote. Numbers are quantised to 2 decimals. `seq` increases per packet; `epoch` is the
join time, so a rejoin always outranks the old session.

Coming to rest (stopping, sitting down) is said once more half a second later (`REST_AGAIN_MS`): when the last packets of a walk are lost, others would see the walker a metre off until the next keep-alive.

## Receiver

Drops: malformed, own echo, not in presence ("ghost"), older epoch, repeated/older `seq`, non-finite numbers, out of bounds,
teleport (> 6 m), faster than 6.7 m/s + 1.2 m slack. Emotes: unknown ids, stale sequence, and > 4 burst / 1 per 1.5 s per sender.
Emote ids with `kind: 'reaction'` (`eSmile` ... `eThanks`, the Emoji page of the emote wheel) travel in the same packet; they put a picture above the
head for 3 s and leave the body animation alone. An app without these ids ignores them.

## Smoothing (`engine/interpolation.ts`)

Remote players are drawn 320 ms in the past (`ROOM_INTERPOLATION`; the games use 100 ms) between the two surrounding snapshots; after the newest snapshot they extrapolate for at most
200 ms **only while moving** (a regression test covers the overshoot this once caused); gaps over 4 m snap; angles take the short way round.

## Packet maths (use for planning, not as measurements)

Numbers of the former 12.5 Hz; at 4 Hz about a third of them. `N` players all moving at `H` Hz: sends/s = `N·H`; deliveries/s = `N·H·(N-1)`.

| N | sends/s at 12.5 Hz | deliveries/s | outbound bytes/s per client (~70 B) |
| --- | --- | --- | --- |
| 10 | 125 | 1 125 | ~0.9 kB |
| 25 | 312 | 7 500 | ~2.2 kB (inbound ~21 kB/s) |
| 50 | 625 | 30 625 | ~4.4 kB (inbound ~43 kB/s) |

The loopback test confirms the sender emits ≤ 13.5 packets/s/client; it says nothing about what Supabase accepts.

## Capacity and cost risks (unverified — read before promising anything)

* Supabase Realtime has **per-project quotas** (concurrent connections, messages per second, channel joins per second, payload size)
  that depend on the plan. They were **not measured** here and should be read from the dashboard/docs for the plan in use. At the
  table above, a 50-player room is ~600 inbound messages/s and ~30 000 deliveries/s; that may exceed small-plan limits.
  **The 25 and 50 player targets are unproven.** Start with ~10 per room and measure.
* Every client calls `heartbeat_room` every ~20 s: 50 clients ≈ 2.5 RPC/s, cheap, but it also triggers `_reconcile_room`.
* `list_rooms` sweeps stale members before listing; at scale this is write amplification on a read path.
* Presence cost grows with N² on joins/leaves.
* Mobile data/battery: continuous 12 Hz sends keep the radio awake. A lower rate when alone in a room or when still is already in place
  (1 Hz idle); adaptive rates by room size are a sensible next step (`MoveSender.setIntervalMs`).

## Known sync gaps

No client-side prediction/reconciliation (the local player is authoritative for itself, so none is needed); no server-side movement
validation; position is shared in 2D only (no height); a player who is forced to the same seat by two clients at once is resolved by
"first packet wins" on each client and can briefly disagree.
