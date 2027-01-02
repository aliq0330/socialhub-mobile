# Demo content ("Örnek içerik")

Made-up accounts and content that make the app look lived in, loaded and removed by an admin. Migration `20261226000000_demo_content.sql`.

## Where it is in the app
Settings → **Yönetim paneli** (only staff see the row) → **Örnek içerik** (`/admin/demo`, admins only):
- **Örnek içeriği kaldır** deletes all of it at once. What real people wrote under demo posts or in demo communities goes with it; real accounts are not touched.
- **Tarihleri yenileyerek baştan yükle** removes and loads it again, so posts are "hours old" and events are in the coming weeks again.
- **Örnek içeriği yükle** brings it back after a removal.

## What is loaded
16 accounts with an avatar and a portrait, 40 posts, 83 comments, likes, 5 communities with channel messages, 8 events in the coming weeks, friendships among the demo accounts.

## Rules it keeps
- **It says what it is** (RULES.md C.4): profiles, posts, comments and search show "Örnek hesap"; communities and events show "Örnek".
- **Nobody can sign in as one:** the accounts have no e-mail, password or identity. They take no friend requests or messages and are never shown as online.
- **Real people hear nothing from it:** loading makes no notification for a real account.
- **Open venues only (2027-01-02):** events move to an open venue that fits, posts lose a venue that was taken away (`_demo_venue`, migration `20270331000000_demo_open_venues.sql`, checked by `supabase/verification/local_demo_open_venues.mjs`).
- **Fixed ids:** everything hangs on ids that start with `de300000-0000-4000-8000-` (`_is_demo` in SQL, `isDemoId` in `src/core/demo`). Removal deletes by that prefix, never by name.
- **Admins only, checked in SQL:** `admin_demo_status`, `admin_demo_load`, `admin_demo_remove` go through `_staff_gate('admin')`; load and remove are written to the audit log.
- The migration also makes the owner's account (`aliq03`) the first admin (RULES.md N.1, asked for by the owner). A database without that account gets neither the role nor the content.

## Portraits
`assets/demo/01.webp` … `16.webp` are drawn from the app's own avatars by `node tools/demo/portraits.mjs`, which reads the avatar settings from the migration. Run it again after changing one.

## Known limits
- Posts have no photos: files in the private buckets cannot be made by SQL.
- Demo hosts never start their events, so a demo event passes without a live room. Reload to move the dates.
- User totals in the admin panel include the demo accounts.
- A file a real person shared in a demo community stays in storage, unreachable, after removal.

## Checks
`supabase/verification/local_demo_content.py` (local Postgres 16), `src/core/demo/__tests__/demo.test.ts`, `src/features/avatar/creator3d/__tests__/demoAvatars.test.ts`.
