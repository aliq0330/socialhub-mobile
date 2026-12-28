# Posts (social module)

Posts, photos/videos, comments, replies, likes, hashtags, community posts and reporting. Client: `src/features/social/`. Database:
`supabase/migrations/20261223000000_social_posts.sql` (rollback: `supabase/rollback/20261223000000_social_posts.down.sql`,
verification: `supabase/verification/local_social_posts.py`).

## What a user can do
- **Write** (`/compose`, reached from the Create tab and the compose prompt on Home): text up to 2000 characters, up to 4 photos **or** one video (never mixed),
  from the library or the camera. Visibility: **Public**, **Friends** (default) or **Community** (only communities the user is a member of).
  Leaving the screen with an unsent draft asks for confirmation.
- **Feed** (Home): scope chips All / Friends / Public / Communities, cursor pagination (`feed_page`), pull to refresh.
- **Like** with the heart button or by **double-tapping the post** (heart burst animation; a double tap only ever likes, it never un-likes). Optimistic, rolled back on error.
- **Post page** (`/post/<id>`): full text, media, comments sorted Most popular / Newest / Oldest, **replies** (one level; a reply to a reply stays in the same thread and
  shows "Reply to <name>"), **comment likes**, edit/delete own comments, post author may delete comments under the post, deleted comments with replies stay as a
  "This comment was deleted" placeholder.
- **Hashtags and mentions** are parsed identically on the client (`domain/text.ts`) and in SQL (parity vectors in both test suites). `#tag` opens `/tag/<tag>`,
  `@name` opens the profile. **Trending tags** (`trending_tags`: public posts of the last 7 days) replace the old demo topics on Explore.
- **One look:** a post is drawn by the same card in every list (Home, profiles, communities, tags), through `PostList` (RULES.md C.14).
- **Profiles:** own profile shows the user's posts; a public profile shows that person's posts the viewer may see.
- **Community:** each community page has a "Posts" entry (`/community/<id>/posts`).
- **Report** post or comment (`submit_report`, kinds `post` and `comment`); moderators/admins can **remove** a post or comment from the report screen with a reason
  (`admin_remove_post` / `admin_remove_comment`); the author gets a `content_removed` notification.
- **Community staff** (moderator and above) see "Remove as moderator" on posts and comments of lower-ranked members (flag `can_moderate`, decided in SQL by migration `20261224000000_post_staff_flag.sql` with the same rule as `delete_post`/`delete_comment`).
- **Photo viewer** (`/post/<id>/media?index=`): on the post page a tap on a photo opens it full screen; swipe between photos, pinch to zoom (iOS).
- **Notifications** (written by the SQL functions, shown in the existing notification box): `post_like`, `post_comment`, `comment_reply`, `comment_like`, `post_mention`, `content_removed`.

## Security model
- RLS on every new table; clients **read** through RPCs and `SELECT` policies that mirror visibility, they never write tables directly.
- Visibility is decided in SQL (`_post_visible`): public = everyone signed in; friends = author or accepted friend; community = active member. Blocks (both directions) hide posts, comments and likes.
- Likes/comments counters are derived, not client-supplied. Rate limits through `_check_rate`. Errors are stable codes (`empty_post`, `too_many_files`, `invalid_file`, `rate_limited`, …) mapped to translated messages.
- Files: private buckets `post-images` (10 MB, jpeg/png/webp) and `post-videos` (50 MB, mp4/quicktime), path `<post id>/<user id>/<uuid>.<ext>`, viewed with signed URLs; `create_post` checks that every listed file exists in the uploader's folder.
- Account deletion removes the user's posts, comments, likes and files (`account_delete_begin`, edge function `account-delete` BUCKETS).

## Client structure
`types/` · `domain/` (pure: text parsing, validation, mappers, cache helpers, double-tap classifier) · `services/` (`PostsService`, Supabase implementation,
`unavailablePostsService` = answers `not_configured` when Supabase is not configured: **there is no mock post data**) · `hooks/` (TanStack Query, optimistic updates) ·
`components/` · `screens/`. Public surface: `index.ts` (module with Home/profile sections) and `public.ts` (`TrendingTags`, `useTrendingTags`, `normalizeTag`).

## Pictures
Shrunk before upload, with a small copy for the lists, kept on the phone: `docs/DATA-USE.md` §3.

## Status and limits (honest)
See `PROJECT_PROGRESS.md` section 10bt for the status labels and test results. Known limits are in `docs/KNOWN_LIMITATIONS.md`.
