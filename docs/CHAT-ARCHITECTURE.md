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

## Sharing into a chat
`ShareSheet` (exported from `chat/public`) takes a `ChatShare` (post, event or game result), the sentence for chats without the card, a preview and what other apps get.
- Who can be chosen (`shareTargets`): my chats as the list has them, then friends without a chat (opened with `startDirect` on sending); blocked people and channels are left out. Five at most, because a card and a note each are ten messages and `chat_limits.message_burst` is ten in ten seconds.
- Sent with the ordinary `send_message`: first the card message, then the note. Message ids are kept per person while the sheet is open, so trying again makes no second message; who was reached is let go and only the others stay chosen.
- Drawn through the extension point `chat.shareCard` by `social`, `events` and `games`. If that module is off, the text stays. Lists, replies, search and notifications name the share (`useMessageWords`) instead of showing the link.
- A game result is what the sender's app wrote into the link, not a proof: nothing is counted from it.

## What a list says about the last message (2026-12-29)
- **Links into the app are never written out.** `src/shared/utils/appLinks.ts` finds them (the app's scheme, Expo Go, the web site; also cut off at 80 characters) and `useAppLinkWords` names them: room invite, post, event, game, profile, group invite, community, or "Catpa link". Used by lists, replies, search, banners and notifications (`useMessageWords`), message bubbles, posts and comments (`RichText`), and the chat of the 3D rooms. In a bubble or a post a tap opens the place inside the app (`AppLinkText`). Other web addresses stay as they are.
- A room invite is sent as `socialhub://world/join/<id>?v=<venue>` (`roomInviteLink`), which fits into 80 characters.
- **A deleted last message** is `last_message_type = 'deleted'` (trigger `messages_last_deleted`, also for messages the staff or a deleted account takes away): the list says "This message was deleted". Test: `local_chat_deleted.py`.

## Cards made in the chat (2026-12-29)
The attachment panel also sends a **place** (the phone's position once, or nothing without permission), a **person** (a friend's profile) and a **poll**. `domain/attached.ts` reads and writes them.
- A place and a person are ordinary messages with `metadata`; the words in `content` are what an older app shows. A place opens the phone's map, a person their profile.
- A poll lives in `polls` / `poll_votes` (migration `20270304000000_chat_polls.sql`): made by `create_poll`, voted by `vote_poll`, ended by `close_poll`. Only members see it; votes are anonymous, even its maker gets only sums (`poll_state`).
- Check: `supabase/verification/local_chat_polls.py` (40 checks). An event is sent through the `ShareSheet` like before.

## Buttons and cards of other modules (2026-12-29)
Beside the message box stand the buttons of `CHAT_PANEL_EXTENSION` (games, gifts); each opens its panel in the place of the keyboard (`PanelHost`: as high as its content, at most 62 % of the
window, lower beside the keyboard). Its messages are drawn by `CHAT_ATTACHED_CARD_EXTENSION`; the metadata carries only a version, the card asks the server. The camera stands in the + panel
only, the microphone inside the field. In channels and the demo chat there are no such buttons and the camera is back in its place. `docs/CHAT-GAMES.md`.

## Info page and the look of a chat
Migration `20270127000000_chat_together.sql`. A tap on the name at the top of a chat opens `/chat/info/[id]` (`ChatInfoScreen`): `DirectInfoScreen` for two people
(customise, profile, mute, options with pin, archive, block and report; counts, the games both finished, friends since), `GroupInfoScreen` for a group.
- `conversation_overview(cid)`: numbers; the friendship and games part only for two people who did not block each other.
- `list_shared(cid, kind, before_seq, lim)`: `media`, `links` or `files`, newest first, 30 a page (`SharedContent`). Links are found in the text
  (`domain/shared.ts`), room invitations are left out. A tap opens the file screen (below).
- `set_chat_look(cid, look)`: my own ground and pattern, "<ground>.<pattern>" in `conversation_user_state.look`. **Personal**: nobody else sees it. The names live in
  `domain/chatLook.ts` (letters only, at most 16); the colours in `colors.chatGrounds`, and `ChatGroundProvider` gives bubbles, message box and header the
  colours of the ground (contrast tested). `domain/wallpaper.ts` scatters the app's own line icons over a repeating tile and writes them as one path (`ChatWall`).
  A new pattern is a list of twelve icon names, a name in both languages, nothing on the server.

## Clearing, deleting and marking as unread
Migration `20270305000000_chat_clear.sql` (2026-12-29). All three are **personal**: they are fields of `conversation_user_state`, no message is deleted and the other members see
no change.
- `clear_conversation(cid, remove)`: `cleared_seq` moves to the newest message. Everything that reads messages (`list_messages`, `search_messages`, `list_shared`, `list_media`,
  `list_pinned_messages`, `conversation_overview`) starts behind it, and the row in the list shows no old text. With `remove` the chat also gets `hidden_at` and is in none of my lists
  until a message newer than `cleared_seq` is written; it then returns with the new messages only. The read pointer does not move, so nobody is told that I read what I threw away.
  A new function that reads messages must respect `cleared_seq` too.
- `mark_conversation_unread(cid)`: `marked_unread`, a dot without a number (`isUnread`), counted in the badge. `mark_read` takes it off, also when nothing new came.
- In the app: a long press on a row opens `ConversationMenu` (read/unread, mute, pin, archive, block for a person, clear, delete; block, clear and delete ask first). A row pulled to
  the right shows read/unread and pin, to the left more (the same menu) and archive: `SwipeRow` in `src/shared/components`, one row open at a time.

## The file screen
`/chat/file?chat=&seq=` (`ChatFileScreen`), black, over the whole screen, for every file of a chat; opened by a tap on a photo, video or document in the chat and by every
row of "shared content". A storage address is never opened in a browser by a tap (RULES.md I.15).
- Under the file: the heart and **+** (all reactions), the reactions given, reply, copy (what is written, else the picture; no pictures in a browser) and report, or
  delete when it is mine. On top who sent it and when, and share/save. In a closed or blocked chat only copy, report/delete and share remain.
- `domain/files.ts` says how a kind is shown: `photo`, `video`, `audio` (`SoundStage`: line to drag, ten seconds back or on, 1x/1.5x/2x), `page` (PDF, Word, Excel, PowerPoint, RTF:
  drawn by the iPhone itself in a web view with scripts off; a browser draws PDF only; Android cannot, there the file opens in another app), `text` (TXT, CSV: written
  out by the app, the first 200 KB), `other` (ZIP: name, size, share).
- `useVoicePlayer` plays sounds here and in the bubbles: one at a time, also with the phone on silent, through `core/audio/mode.ts`.
- The screen reads its message by its `seq` (`useChatMessage`, `list_messages`, so the server decides who may see it). `domain/roomLink.ts` carries what is done there to the open
  room (reaction, deletion, "reply") and the room writes what it hears into the same query.
- **Kinds and sizes** (`domain/validation.ts` = SQL `_mime_ok` = the buckets, `20270213000000_chat_file_kinds.sql`, a test compares them): photo JPEG, PNG, WebP 15 MB (HEIC is turned into JPEG);
  video MP4, MOV 50 MB; sound M4A, AAC, MP3, WAV 25 MB; file PDF, Word, Excel, PowerPoint, TXT, CSV, RTF, ZIP 25 MB. Ten photos or videos at once, one file.

## Client map
`src/features/chat`: `domain/`, `services/{chatService,supabase/*,mock/*}`, `hooks/` (`chatQueries`, `useChatRoom`, `useMediaPicker`, `useVoiceRecorder`,
`usePhotoLibrary`, `useAttachmentUrls`), `components/`, `screens/` (Messages, Chat, ChatInfo, DirectInfo, GroupInfo, ChatSearch, NewChat, NewGroup, JoinGroup, ChatNotifications, ChatFile). `components/InboxRuntime` is mounted over the whole app (docs/REALTIME-MESSAGING.md).
`src/features/communities`: `domain/mappers`, `services/*`, `hooks/communityQueries`, `components/`, `screens/` (Communities, Community, CommunityCreate, Channel,
CommunityMembers, CommunityManage, JoinCommunity). Routes: `app/chat/*`, `app/community/*`.

## Not here
Voice/video calls, voice channels, end-to-end encryption (messages are protected by RLS and TLS, not E2EE), message forwarding of media.
