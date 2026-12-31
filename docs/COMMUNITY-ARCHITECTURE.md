# Community architecture

Migration `20260602000000_communities.sql`. Client: `src/features/communities`.

## Model
`communities` (name, unique slug, category, visibility `public|private|invite_only`, rules, `discoverable`, `member_count`, `closed_at`),
`community_members` (role owner/admin/moderator/member, status active/banned, `muted_until`), `community_join_requests`, `community_channels`
(+ one `conversations` row each), `channel_members` (for `invited` channels), `community_invites` (hash only), `community_user_invites`.

## Visibility
| | public | private | invite-only |
| --- | --- | --- | --- |
| Appears in Discover | yes, if `discoverable` | no | no |
| Join | directly | request → admin decides | invite link or direct invitation |
| Non-member sees | full card, rules, channels they may open | **minimal card** (`full:false`): name, category, member count | minimal card |

## Roles and permissions
Central matrix (`chat_role_permissions`, mirrored in `chat/domain/permissions.ts`, parity tested):
- owner: everything incl. delete community, transfer ownership, assign roles
- admin: settings, members, channels, invites, requests, moderation, reports, announcements
- moderator: members (kick/ban/mute), requests, moderation, reports, announcements, pins
- member: none
Acting on someone needs a **strictly higher rank**; only the owner creates admins; the owner cannot leave without transferring.

## Channels
Types `text`, `announcement`, `voice`, `event`, `media`. Access `everyone`, `roles` (list), `admins`, `invited`. `who_can_post` is `everyone`, `moderators` or `admins`
; posting into an `announcement` channel needs the `post_announcements` permission (owner, admin, moderator). The server filters `list_channels` so hidden channels are not even listed; `send_message` re-checks channel posting rights.
Who may write is chosen on the manage page, on a channel's own sheet (2026-12-31); an `announcement` channel shows its fixed rule instead, a voice channel nothing.
A new channel starts with `everyone`.
Announcements fan out a notification to members (capped at 1000). **Voice channels are rows only**: no audio, the screen explains it.
**Events/Venue integration contract:** `community_channels.event_id` is nullable and unused; an event channel is a normal conversation. Linking real
events and Virtual Venue rooms to channels is future work.

## Moderation
Report → `chat_reports` → `list_community_reports` / `resolve_chat_report` (moderators and above). Kick, ban (blocks re-join and posting), unban, mute (timed).
Close community (owner). Every action re-checks rank on the server.

## Client screens
Discover / Mine / Invites tabs with search, category, sort; detail (join, request, cancel, leave, channel list, rules, hidden state); create;
channel (shared `ChatRoomView`, read-only reason when `canPost` is false); members (role, mute, kick, ban); manage (settings, channels, requests,
invite links with Share, reports, close); invite-link screen.

Members (with a search by the server), discovery, requests, invites and reports come in pages, the two numbers of the manage page from `community_waiting`
(`docs/DATA-USE.md`). A channel knows the first 50 members and everybody who wrote one of the loaded messages (`chat/domain/people.ts`): these can be mentioned.
