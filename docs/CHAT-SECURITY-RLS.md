# Chat security and RLS

Threat model: a signed-in user with the public (publishable) key, their own JWT, and a modified client. Nothing the client sends is trusted.

## Layers
1. **RLS on every new table.** Verified: `select count(*) from pg_tables where rowsecurity = false and tablename in (...)` returns 0 on the live project.
2. **No direct writes.** `messages`, members, reactions, state, invites, communities: clients only have SELECT (and column-level INSERT/UPDATE on
   `user_privacy_settings.show_read_receipts`). Live-verified: direct INSERT/UPDATE on `messages`, `conversation_members`, `community_members`,
   `community_channels` are denied, even for members and authors.
3. **SECURITY DEFINER functions** with `set search_path = ''`, `auth.uid()` as the only identity, role + rank checks, input validation, rate limits.
4. **Policy-facing helpers keep EXECUTE for `authenticated`** (`can_read_conversation`, `can_post_conversation`, `can_use_chat_topic`, `try_uuid`,
   `can_view_community`, `is_community_member`, `can_access_channel`, storage helpers). Every internal helper (`_can_*`, `_emit`, …) is revoked.
5. **Storage:** private buckets; object path `<conversation id>/<uploader uid>/<uuid>.<ext>`; policies check membership and the uploader folder;
   `send_message` re-checks that the object exists, its MIME, size and path. Signed URLs only for people who may read.
6. **Realtime:** `realtime.messages` policies call `can_use_chat_topic(topic)`; `inbox:<uid>` is receive-only for its owner.
7. **Tokens:** invites are 24 random bytes; only the SHA-256 hash is stored; the token is returned once and never listed.
8. **Privacy:** `allow_messages` (everyone/friends/nobody) gates starting DMs; blocks stop sending both ways and end the friendship; read receipts can be hidden both ways.

## What the live test proved (4 users, real project, 147 checks)
Outsider cannot list, read, post, report, move pointers, open details, sign URLs, or subscribe; members cannot rewrite/insert messages directly;
a plain member cannot add people, assign roles, rename, create channels or post to announcements; an admin cannot make admins or demote the owner;
a moderator cannot kick the owner; a muted or banned or removed user cannot post; blocked pairs cannot send; invite tokens (unknown, spent) are refused;
an image bucket is private (public URL refused) and the signed URL serves the exact bytes only to members; uploads into someone else's folder or by an
outsider are refused; emoji outside the set, empty and over-long messages are refused; a burst hits `rate_limited`; push tokens are unreadable by others;
a non-member gets only the minimal card of a private community.

## Known gaps
- Through the relay a removed member is disconnected at once (`docs/ROOMS-SERVER.md`). On the stand-in (Supabase Realtime): open subscription of a removed member continues until reconnect (measured). Mitigation planned: clients drop the channel on the `membership` event;
  a hostile client can ignore it.
- Typing payloads can name another user (cosmetic).
- Rate limits are per user, not per IP; account creation limits are Supabase Auth's.
- No malware scanning of files; MIME is checked by declared type and extension list, not by content sniffing.
- Messages are not end-to-end encrypted.
- The Supabase personal access token used for the by-hand migration and live tests must be revoked by the owner.
