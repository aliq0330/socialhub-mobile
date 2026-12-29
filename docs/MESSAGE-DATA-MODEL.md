# Message data model

Migrations: `20260601000000_chat_core.sql`, `20260602000000_communities.sql`, `20260603000000_chat_storage.sql`. Rollbacks in `supabase/rollback/`.

| Table | Purpose |
| --- | --- |
| `conversations` | `type` direct/group/channel, title, description, avatar path, `max_members`, `closed_at`, `created_by` (nullable: deleted user) |
| `conversation_members` | membership + `role` + `muted_until`; direct pairs are unique |
| `conversation_user_state` | per member: `last_delivered_seq`, `last_read_seq`, muted/pinned/archived flags, `cleared_seq`, `hidden_at`, `marked_unread` (chat cleared, deleted or marked as unread, for me only). **Pointers instead of one row per message and user**: receipts cost O(members) |
| `messages` | `id` (= client idempotency key), `seq` (server order, cursor), `type` text/image/video/audio/file/system, `content`, `reply_to`, `edited_at`, `deleted_at`, `pinned_at`, `metadata` |
| `message_attachments` | bucket, path, name, mime, size, width/height/duration; always inside the conversation's folder |
| `message_reactions` | one row per (message, user, emoji); allowed set ❤️ 😂 😮 😢 👏 👍 🔥 |
| `message_mentions` | mentioned user ids (notification only for members) |
| `chat_reports` | reporter, message, reason, status; community moderators resolve them |
| `group_invites` | **token hash only**, expiry, max uses, revoked |
| `notification_events` | durable outbox, `dedupe_key` unique per user, `read_at`, `pushed_at` (for a future sender) |
| `push_tokens` | Expo push token per user and platform; **no SELECT grant** for clients |
| `chat_limits`, `rate_events` | configurable limits and the sliding-window log |
| `chat_role_permissions` | the role matrix the SQL helpers read |

## Behaviour worth knowing
- `seq` is per conversation, strictly increasing; it is the pagination cursor (`before_seq`) and the catch-up cursor (`after_seq`).
- **System messages** have `type = 'system'`, `content = null` and `metadata.event` (`group_created`, `member_added`, `member_removed`, `member_left`,
  `member_joined`, `role_assigned`, `role_removed`, `ownership_transferred`, `title_changed`, `avatar_changed`) plus `target_id`/`role`/`title`.
  The text is built on the device from i18n, so it follows the reader's language.
- **Delete is soft**: the row stays, `deleted_at` is set, `content` and attachments are hidden from readers. Only the sender (or a moderator
  in groups/channels) can delete; in a direct chat only the sender.
- **Edit** only by the sender, text only, inside `edit_window_hours` (24).
- **Read state** is hidden when either side switches `show_read_receipts` off: `get_receipts` returns `null` for read values then (delivered stays).
- **Limits** (`chat_limits`): 10 messages / 10 s, 60 / min, 60 reactions / min, 10 groups / day, 3 communities / day, 20 attachment messages / min,
  20 reports / h, 10 pins per conversation, bytes image 15 MB, video 50 MB, audio 25 MB, file 25 MB. Changing a number is an UPDATE.
- **Error codes** (stable, mapped to translated text): `forbidden`, `not_found`, `not_member`, `blocked`, `messages_not_allowed`, `muted`, `banned`,
  `closed`, `rate_limited`, `group_full`, `community_full`, `invite_expired/revoked/used_up`, `invalid_input`, `invalid_attachment`,
  `file_too_large`, `unsupported_type`, `upload_missing`, `edit_window_closed`, `owner_must_transfer`, `too_many_pins`, `too_many_channels`, …
