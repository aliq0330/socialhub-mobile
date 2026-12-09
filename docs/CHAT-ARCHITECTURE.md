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

## Client map
`src/features/chat`: `domain/`, `services/{chatService,supabase/*,mock/*}`, `hooks/` (`chatQueries`, `useChatRoom`, `useMediaPicker`, `useVoiceRecorder`,
`useAttachmentUrls`), `components/`, `screens/` (Messages, Chat, ChatSearch, NewChat, NewGroup, GroupInfo, JoinGroup, ChatNotifications).
`src/features/communities`: `domain/mappers`, `services/*`, `hooks/communityQueries`, `components/`, `screens/` (Communities, Community, CommunityCreate, Channel,
CommunityMembers, CommunityManage, JoinCommunity). Routes: `app/chat/*`, `app/community/*`.

## Not here
Push sending, voice/video calls, voice channels, end-to-end encryption (messages are protected by RLS and TLS, not E2EE), message forwarding of media.
