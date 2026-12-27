# Chat architecture

## One core, three surfaces
Direct chats, group chats and community channels are **the same thing on the server**: a row in `conversations` (`type` = `direct`, `group`, `channel`)
with messages in `messages`. A community channel owns a conversation row (`community_channels.conversation_id`). Because of that, reactions,
attachments, search, pins, receipts, reports and Realtime are written once and shared; there is no second chat system.

```
app/ (one-line routes)  ->  src/features/chat/screens  ->  hooks (TanStack Query, useChatRoom)
                                                    ->  services  ->  Supabase RPC / Storage / Realtime
src/features/communities/screens/ChannelScreen  ->  ChatRoomView  (from '@/features/chat/public')
```

## Rules the code follows
- **Writes only through SECURITY DEFINER functions** (`set search_path = ''`, `auth.uid()`, stable error codes). Clients have SELECT on a few tables.
- **Modules** talk through `index.ts` / `public.ts`. `chat/public.ts` exports `ChatRoomView`, `can`, `assignableRoles`, `outranks`, `chatServices`.
  `communities` imports only that. The profile page gets its "Send a message" button through the existing `PUBLIC_PROFILE_EXTENSION` extension
  point, so `friends`/`account` never import `chat`.
- **Services** return `ServiceResult` (`ok`/`fail`) with stable codes. `services/index.ts` picks the real services when Supabase is configured and
  otherwise a mock labelled DEMO that returns `not_configured` for anything needing a server. Error text comes from `src/shared/utils/messagingErrors.ts`
  (code → `messages.errors.*` i18n key); raw database text never reaches the UI.
- **Pure logic** (`domain/`) uses relative `.ts` imports and has unit tests: role matrix mirror (a test parses the SQL `MATRIX-BEGIN/END` block and fails
  if the TypeScript copy drifts), list merge, reactions, mentions, typing, validation.
- **Optimistic send:** the client generates `messages.id` (= idempotency key). The row appears as `sending`, the server answers with the same id and the
  strict order `seq`; a retry with the same id returns the same message (live-verified: no duplicate).
- **Status** `sending → sent → delivered → read` is derived from pointers (see data model); `failed` is local and offers retry unless the failure is permanent.
- **Catch-up:** Broadcast is not stored. After connecting or returning from background the client calls `list_messages(after_seq)`.

- **The chat list** comes 30 at a time (`conversation_page`; search and filters are the server's). A hint changes only the row it names
  (`hooks/conversationSync.ts`, `conversation_changes`), a "read" hint asks for that person's pointers only (`get_receipts_of`), and a channel asks for none
  (`docs/DATA-USE.md`).

## Stickers and reactions
Catpa has twenty-four stickers (`tools/mascot/`); the first fifteen are the reactions too (`domain/stickers.ts`, SQL `_reaction_allowed`, a parity test). A sticker is sent with `send_message` as text: the
content is its emoji, `meta.sticker` its id. `StickerView` steps through a sheet of 16 pictures (`assets/art/stickers/<id>.webp` for messages, `<id>-s.webp`
for the bar, the picker and the chips); the sheets are drawn by `docs/design/renkli-mockup/stickers.py`.
A long press measures the bubble and opens `ContextMenu` with `ReactionBar` over it; a double tap gives ❤️; heart and reply stand beside each message.

## Notifications
Stored in `notification_events`, shown in the bell. Nothing leaves the app: there is still no push (see below).

Migration `20270122000000_message_notifications.sql`: a reaction to my message (`message_reaction`, one per message and person), an answer to my message in a
group or channel (`message_reply`), reading a conversation reads its notifications, and `community_id` / `channel_id` in the params of channel notifications (a
tap opens the channel).

Migration `20270123000000_inbox.sql`:
- The hint `notification_created` `{id, type}` on `inbox:<user>` for everything `conversation_updated` does not already announce, also when a group message turns
  into a mention or an answer. `InboxRuntime` (mounted once, over the whole app) is its only subscriber: it keeps lists, bell and badges fresh and shows the banner.
- One gate for every writer: the before-insert trigger `_notification_gate` asks the person's switches (`_notification_kind` maps a type to its switch; moderation
  decisions are always delivered) and records who did it in `params.user_id`. A new notification type only needs a line in `_notification_kind` and a sentence in
  `messages.notifications.*`.
- `notification_inbox(before_at, lim)` is the bell list (pages of 30, with the person's picture; no direct/group messages, nobody blocked), `inbox_counts()` the three
  badges, `hide_notifications(ids)` removes rows from the list (the row stays, so the same event is not announced twice).
- `list_conversations` names the last writer of a group.
- The app works against a database without this migration: the services fall back to `list_notifications` (error code `missing`).

## Attachments: what + opens
`AttachPanel` stands in the place of the keyboard: photos, camera, file, voice, and under them the newest photos of the phone (`services/photoLibrary.ts` over
expo-media-library, `hooks/usePhotoLibrary.ts`). Permission is asked only by its own button, never on opening. Up to ten photos are chosen in order and sent one
message each (`useChatRoom.sendAll`: all shown at once, sent one after another). HEIC becomes JPEG and the longer side at most 2560 (`openPhoto`). No grid on the
web and in Expo Go on Android (its permission call throws): the panel then has the four buttons only, the first opens the system's picker.

## Info page and the look of a chat
Migration `20270127000000_chat_together.sql`. A tap on the name at the top of a chat opens `/chat/info/[id]` (`ChatInfoScreen`): `DirectInfoScreen` for two people
(customise, profile, mute, options with pin, archive, block and report; counts, the games both finished, friends since), `GroupInfoScreen` for a group.
- `conversation_overview(cid)`: numbers; the friendship and games part only for two people who did not block each other.
- `list_shared(cid, kind, before_seq, lim)`: `media`, `links` or `files`, newest first, 30 a page (`SharedContent`). Links are found in the text
  (`domain/shared.ts`), room invitations are left out. `ChatPhotoScreen` shows photos and videos.
- `set_chat_look(cid, look)`: my own ground and pattern, "<ground>.<pattern>" in `conversation_user_state.look`. **Personal**: nobody else sees it. The names live in
  `domain/chatLook.ts` (letters only, at most 16); the colours in `colors.chatGrounds`, and `ChatGroundProvider` gives bubbles, message box and header the
  colours of the ground (contrast tested). `domain/wallpaper.ts` scatters the app's own line icons over a repeating tile and writes them as one path (`ChatWall`).
  A new pattern is a list of twelve icon names, a name in both languages, nothing on the server.

## Client map
`src/features/chat`: `domain/`, `services/{chatService,supabase/*,mock/*}`, `hooks/` (`chatQueries`, `useChatRoom`, `useMediaPicker`, `useVoiceRecorder`,
`usePhotoLibrary`, `useAttachmentUrls`), `components/`, `screens/` (Messages, Chat, ChatInfo, DirectInfo, GroupInfo, ChatSearch, NewChat, NewGroup, JoinGroup, ChatNotifications, ChatPhoto). `components/InboxRuntime` is mounted over the whole app (docs/REALTIME-MESSAGING.md).
`src/features/communities`: `domain/mappers`, `services/*`, `hooks/communityQueries`, `components/`, `screens/` (Communities, Community, CommunityCreate, Channel,
CommunityMembers, CommunityManage, JoinCommunity). Routes: `app/chat/*`, `app/community/*`.

## Not here
Push sending, voice/video calls, voice channels, end-to-end encryption (messages are protected by RLS and TLS, not E2EE), message forwarding of media.
