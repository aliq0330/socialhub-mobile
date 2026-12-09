# Phase 5 — Chat, direct messages, group chats and communities

Status of this phase, exactly what was proven and what was not. Details: [CHAT-ARCHITECTURE](CHAT-ARCHITECTURE.md),
[MESSAGE-DATA-MODEL](MESSAGE-DATA-MODEL.md), [COMMUNITY-ARCHITECTURE](COMMUNITY-ARCHITECTURE.md),
[CHAT-SECURITY-RLS](CHAT-SECURITY-RLS.md), [REALTIME-MESSAGING](REALTIME-MESSAGING.md).

## What exists

| Area | What it does | Backend | Proven |
| --- | --- | --- | --- |
| Direct messages | One canonical conversation per pair, no self-chat, block and `allow_messages` rules, text, image, video, audio, file, system messages, edit, soft delete, reply, 7 reactions, pin, search, statuses | `20260601000000_chat_core.sql` | 376 local SQL checks + 147 live checks |
| Group chats | Roles owner/admin/moderator/member, add/remove/leave, ownership transfer, title/description/avatar, invite links (hash only), mute, capacity 50 (cap 100), system messages | same | local + live |
| Media | 4 private chat buckets + group avatars + community media, MIME/size checks, signed URLs | `20260603000000_chat_storage.sql` | local + live (image only) |
| Communities | public / private / invite-only, discovery, join requests, invitations, bans, roles, reports, ownership transfer, close | `20260602000000_communities.sql` | local + live |
| Channels | text, announcement, voice (**infrastructure only**), event, media; access `everyone/roles/admins/invited`; each channel owns a conversation | same | local + live (text, announcement, admins-only, voice create) |
| Receipts | Sent / Delivered / Read pointers, privacy switch `show_read_receipts` | chat core | local + live |
| Realtime | Private Broadcast `chat:<id>` (message, reaction, receipt, membership, typing) and `inbox:<uid>`; catch-up by `after_seq` | chat core + `realtime.messages` policies | live, 3 connections |
| Notifications | Durable outbox + in-app inbox + push-token table | chat core | local + live (inbox); **push delivery not built** |
| Client | Messages tab extended (not duplicated), chat screens, 7 community screens, profile "Send a message" via the profile extension point, Turkish + English | — | `tsc`, 561 unit tests |

## How it reaches the app
Nothing is automatic. The three migrations were applied by hand to the one production project (additive, idempotent, each with a rollback in
`supabase/rollback/`). They are not in Supabase's migration history (same as Phase 4). After the PR is merged, `deploy.yml` would try to push them
again: they are idempotent, so that is safe.

## Honest limits
- **No physical device was used.** Nothing here is `DEVICE_TESTED`. Voice recording (`expo-audio`), video playback (`expo-video`), the document
  picker and the clipboard are installed and wired but were never run in Expo Go.
- **Push notifications are not delivered.** Rows are written to `notification_events`; no Edge Function reads them and there is no
  `expo-notifications` registration. The in-app inbox is the only delivery.
- Live tests used **four** independent throwaway users on **one machine**. No room with more members, no multi-device, no load test.
- Realtime latency numbers from the sandbox include the agent proxy and are not real latencies.
- **Residual risk:** a member who is removed while a Broadcast subscription is open keeps receiving that conversation's events until that socket
  re-joins (measured live: true). New subscriptions are refused at once. Messages and history stay protected by RLS/RPC.
- Video limit is 50 MB, not 100 MB: the Supabase free plan caps any upload at 50 MB (`max_bytes_video`).
- Forwarding media is not supported. Announcement fan-out to members is capped at 1000 notifications. The community cap of 5000 is a setting, not a
  load-tested number.
- Typing events are sent by clients, so a member could name another member in the payload; it is cosmetic and the client ignores its own id.
- Voice channels only exist as rows and a note on screen. Phase 4 room chat (`room_messages`) was left untouched.
- Missing UI (services exist): transfer community ownership, reorder/edit channels, invite a user directly, community avatar/cover upload,
  links to channels from events and Virtual Venue screens.

## Status labels
UI_ONLY: voice channel screen. MOCK: demo conversations and demo communities (labelled DEMO, refuse everything that needs a server).
BACKEND_CONNECTED: everything else listed above. REALTIME_CONNECTED: message, reaction, receipt, typing, inbox. MULTI_USER_TESTED: 4 users, one machine.
DEVICE_TESTED: nothing. PRODUCTION_READY: no.
