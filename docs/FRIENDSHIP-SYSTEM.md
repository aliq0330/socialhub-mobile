# Friendship system

Everything that changes a relationship goes through a **database function**. Clients cannot write the `friendships`,
`user_blocks` or `user_presence` tables directly (no INSERT / UPDATE / DELETE policy exists), so a modified app cannot forge a friendship.

## Tables

- `friendships`: **one row per pair**. `requester_id`, `addressee_id`, `status` (`pending | accepted | declined`), and generated `user_low` / `user_high` with a unique index, so A→B and B→A can never both exist. A CHECK forbids self-friendship.
- `user_blocks`: `blocker_id`, `blocked_id`. Only the blocker can read their rows. The blocked person cannot tell.
- `user_presence`: `last_seen_at`. Visible only to accepted friends, and only if the user turned on `show_online_status`.

## Functions (SECURITY DEFINER, `search_path = ''`, executable by signed-in users only)

| Function | Behaviour |
| --- | --- |
| `send_friend_request(target)` | Rejects self, existing friends, duplicates, blocked either way, targets who disabled requests, more than the pending limit. If the other person had already asked you, the two requests cross and you become friends |
| `respond_friend_request(request_id, accept)` | Only the addressee. Anyone else gets `not_found` |
| `cancel_friend_request(request_id)` | Only the requester, only while pending |
| `remove_friend(user)` | Deletes the accepted row |
| `block_user / unblock_user` | Blocking deletes any friendship or request between the two |
| `list_friends`, `list_friend_requests(direction)`, `list_blocked_users` | Cards only |
| `search_users(term, max)` | Prefix match on username / display name, case-insensitive, `%` and `_` treated literally, hides blocked and private profiles, returns username + display name + photo + relation only |
| `get_relationship(user)`, `friend_count(user)` | `friend_count` is `null` when you may not view that profile |
| `touch_presence()` | Records "I am active" |

Errors are stable codes in the exception message (`self_request`, `already_friends`, `already_requested`, `not_allowed`, `not_found`, `too_many_requests`, `not_signed_in`).
`not_allowed` is intentionally vague so the app cannot reveal that someone blocked you or switched requests off.

## Profile visibility (`can_view_profile`)

Self always; blocks hide both ways; `public` to anyone signed in; `friends` to accepted friends; `private` to the owner only. Search shows a minimal card even for
`friends` profiles (so people can be found and asked), never for `private` ones. The avatar and friend count follow the same rule.

## Client

`friends/services/socialServices.ts` defines the interfaces; `supabase/` implements them with RPC calls; `mock/mockSocialGraph.ts` applies the same rules in memory
for demo mode (labelled, with fictional people). `services/index.ts` is the one place that picks between them.
Hooks (`hooks/friendQueries.ts`) use TanStack Query; every mutation invalidates the friends cache, search is debounced (350 ms, min. 2 characters),
and a presence heartbeat runs every 60 s while the app is in the foreground.

Other modules extend someone's profile page through the `account.publicProfile` extension point (friends adds count + actions, avatar adds the preview), so `account` never imports them.

Lists come in pages, numbers and single people from their own functions (`friends_page`, `friends_summary`, `friends_among`, `friend_requests_page`,
`blocked_users_page`; migration `20270203000000_lighter_lists.sql`, `docs/DATA-USE.md`). Hooks: `useFriends(search)`, `useFriendsSummary()`, `useFriendsAmong(ids)`,
`useRequestsFrom(ids)`. There is no hook that reads every friend.

## Verification

Local Postgres 81/81, live API 58/58, the app's own service classes live 49/49 (see `supabase/verification/README.md`). Unit tests: `friends.test.ts` (37).
