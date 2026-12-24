# Realtime messaging

Postgres is the source of truth. Realtime only says "something changed"; anything missed is fetched again.
Since 2026-12-24 the app listens to these topics through the relay on Cloudflare, with Supabase Realtime as the stand-in: `docs/ROOMS-SERVER.md`, "Canlı haberler".

| Channel | Direction | Events |
| --- | --- | --- |
| `chat:<conversation uuid>` (private Broadcast) | database triggers → members; typing member → members | `message_created`, `message_updated`, `reaction` `{message_id,user_id,emoji,added}`, `receipt` `{user_id}`, `membership`, `typing` |
| `inbox:<user uuid>` (private Broadcast) | database only → the user | `conversation_updated` (list order, unread, badge), `notification_created` (`{id, type}`: a new row in the bell list; direct and group messages are left out, the first event already announces them) |

Authorisation: `realtime.messages` policies call `can_use_chat_topic(topic)`. Typing is sent by clients (4 s lifetime on the receiver, re-sent every 2.5 s while typing), never stored.
Presence is not used for chat; "online" comes from the friends presence service.

## Client behaviour (`useChatRoom`, `InboxRuntime`)
- Optimistic send; the server echoes the same `id`. A live `message_created` for an id already shown is merged, not duplicated.
- Reactions and receipts arrive as deltas/pings: the client applies `applyReactionDelta` and reloads receipts instead of trusting a pointer in the event.
- **Media messages:** the server emits `message_created` for the text row and `message_updated` after the attachments exist, so receivers get the complete message.
- **Reconnect / foreground:** `list_messages(after_seq = highest known)`, oldest first, merged by `seq`. No double subscription; the channel is removed on unmount.
- Connection banner for `connecting/reconnecting`, typing line, read marking only while the screen is focused and the app is active.

## Live results (real project, sandbox network)
Private subscription: members B and C connected; the outsider D never reached `connected`. `message_created`, reaction (emoji + user + added), typing on/off and
receipt events arrived at the right members; D received nothing; catch-up with `after_seq` returned exactly the missed messages in order; pagination cursors
(`limit`, `before_seq`) worked. Latency about 0.6–1.2 s end to end **in this sandbox, which adds the agent proxy**: not a real-world figure.
Limits: 4 users, one machine, no phone, no background/foreground test on a device, no load test.

## Operations notes
Realtime quotas of the free plan (concurrent connections, messages/s) were not measured. Typing and `inbox` events are small. If volume grows, move typing to
throttled presence or raise `eventsPerSecond` consciously.

## The open app (`InboxRuntime`)
Mounted once in `app/_layout.tsx` for a signed-in person, so badges and lists are fresh on every screen, not only on Messages. Events are a hint: they are
coalesced (400 ms), then `inbox_counts()` and the open lists are asked again; the same happens after a reconnect and when the app comes back to the front.
A banner is shown for the newest message or notification unless its screen is open, the chat is muted, the switch in Settings is off, or the person is in a
full-screen place (`isQuietPlace`: 3D rooms, games, editors; the badges still count). The rules are pure functions in `domain/inbox.ts` with tests.
**Not built:** notifications on a phone whose app is closed. `push_tokens` and the switches exist, the sender (an Edge Function calling Expo's push service) and
a development build do not; Expo Go cannot receive remote push.
