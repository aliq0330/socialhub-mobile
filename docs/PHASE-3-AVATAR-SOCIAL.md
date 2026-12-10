# Phase 3: Avatar creator, character customisation and social graph

> **2026-12-10: the 2D avatar was removed.** The 2D editor (10 screens), its SVG renderer, catalogue, saved looks, favourites and
> thumbnails were deleted from the app at the owner's request; everyone now has the 3D avatar from the creator
> (`docs/AVATAR-CREATOR.md`, `avatars.creator_config`). The database tables and columns below are **kept unchanged** (no data was
> dropped; the app no longer reads or writes the 2D columns). This page is kept as history.

Modules: `src/features/avatar`, `src/features/friends` (both depend on `account`, Phase 2, already merged).
Migration: `supabase/migrations/20260301000000_phase3_avatar_social.sql` (rollback in `supabase/rollback/`).

## Status labels

`UI_ONLY` screen exists, no data · `MOCK` in-memory demo data · `BACKEND_CONNECTED` verified against the real
Supabase project · `DEVICE_TESTED` exercised on a phone · `PRODUCTION_READY` hardened and launched.

**Nothing below is `DEVICE_TESTED` or `PRODUCTION_READY`.** Everything was verified in a browser build (react-native-web),
unit tests and live API calls. No phone was available in this session; the user tests on Expo Go.

| Feature | Status | Notes |
| --- | --- | --- |
| Avatar data model (versioned JSON, renderer-independent) | BACKEND_CONNECTED | `docs/AVATAR-DATA-MODEL.md` |
| Customisation (type, skin, body, face, hair, facial hair, proportions) | BACKEND_CONNECTED | Catalogue-driven; 2 character types |
| Wardrobe (14 categories, ~55 items), recolour, remove, swap | BACKEND_CONNECTED | Changing a top never removes the bottom; dress/suit hide, not delete |
| Favourites (items) | BACKEND_CONNECTED | `user_favorites`, optimistic UI |
| Saved looks (outfit snapshots, apply, delete, limit 30) | BACKEND_CONNECTED | |
| Avatar save / reload / unauthorised edit blocked | BACKEND_CONNECTED | RLS + client services both verified live |
| Offline local draft (per user) | MOCK-free, local only | AsyncStorage via zustand; logic unit-tested, not device-tested |
| Onboarding redirect after first sign-up (skippable) | UI verified in browser only | Once per session; never again after "Skip" |
| 2D avatar preview (SVG) | UI verified in browser only | Real, drawn from the config |
| **3D preview (Three.js / GLB)** | **NOT WORKING (placeholder)** | Adapter exists, reports unavailable with a reason |
| Animations (idle, walk, run, wave, dance, sit, stand, clap, laugh, cry, celebrate) | ids + controller only | Only `idle` is playable (2D); the rest need 3D |
| Avatar thumbnail (capture + upload) | BACKEND_CONNECTED (upload), capture unverified | Storage upload verified live; `react-native-view-shot` capture did not complete in the browser build and has not run on a phone. Failure is non-fatal |
| Asset registry + licence record | BACKEND_CONNECTED | 2 packs; the 3D pack is `planned`, licence not verified |
| User search (username / display name) | BACKEND_CONNECTED | Minimal card only; respects privacy and blocks |
| Friend requests: send / accept / reject / cancel | BACKEND_CONNECTED | One row per pair; crossing requests become friends |
| Friend list, online status, last seen | BACKEND_CONNECTED | Presence needs the friend's "show online status" setting |
| Remove friend, block, unblock | BACKEND_CONNECTED | Blocking ends friendship and requests |
| Friend profile + count + avatar on public profile | BACKEND_CONNECTED | Through the `account.publicProfile` extension point |
| Profile photo / cover upload | BACKEND_CONNECTED (policies); UI not device-tested | Unchanged from Phase 2 |
| Events and badges on profile | UI_ONLY | Reserved card, honest empty text |
| Demo mode (no backend) | MOCK | Sample people and an in-memory avatar, clearly labelled |

## Screens (12)

Avatar creator, `app/avatar/*` (shared editor state in `_layout.tsx`):

1. **Start** (`/avatar`), also the onboarding entry, with "Skip for now"
2. **Character type** (`/avatar/type`)
3. **Physical appearance** (`/avatar/body`): skin tone, body type, height / head / shoulders
4. **Hair & face** (`/avatar/face`)
5. **Wardrobe** (`/avatar/wardrobe`): category chips, favourites filter
6. **Colours & accessories** (`/avatar/colors`): hats, glasses, bags, jewellery, recolour everything worn
7. **Preview** (`/avatar/preview`): full body / portrait, honest renderer status, animation list
8. **Save** (`/avatar/save`): saves avatar + preview image, optional "save this outfit"
9. **Saved looks** (`/avatar/looks`)
10. **Edit avatar** (`/avatar/edit`): hub to every step, unsaved badge, discard

Social:

11. **Friends** (`/friends`): friends (online first), requests (received / sent), blocked
12. **Find people** (`/find-friends`)

Plus the profile-tab cards (Your avatar, Friends) and sections added to the public profile.

## Navigation and UX

Back and Next on every step, live preview on every step, loading / error / empty states everywhere, a local
draft that survives closing the app, screen-reader labels on every control (colour swatches are announced by
name and the selected one is marked with a check, not only a ring). Proportions use plus / minus buttons
instead of a drag slider so they work with VoiceOver and TalkBack.

## Supabase

Migrations: `20260101000000_create_profiles`, `20260210000000_phase2_auth_profiles`, **`20260301000000_phase3_avatar_social`** (new).

Tables (all with RLS): `avatars`, `avatar_saved_looks`, `user_favorites`, `avatar_assets`, `friendships`,
`user_blocks`, `user_presence`. Buckets: `avatars`, `profile-covers` (Phase 2), **`avatar-thumbnails`**,
**`avatar-assets`** (new; size and MIME limits, owner-only writes, assets have no client write policy at all).

`avatar_outfits` (listed as optional in the brief) was **not** created: `avatar_saved_looks` already stores outfit
snapshots, so a second table would only duplicate it.

Verification, all against code in `supabase/verification/`:

| Check | Result |
| --- | --- |
| Local Postgres, every policy / grant / function (`local_rls.py`) | 81 / 81 |
| Live API, Phase 3 (`live_p3.py`) | 58 / 58 |
| Live API, Phase 2 regression after `can_view_profile` change (`live_rls.py`) | 58 / 58 |
| App's real `Supabase*Service` classes against the live project (`live_client.py`) | 49 / 49 |

## Quality gates

| Gate | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm test` | 306 / 306 (185 earlier + 121 new: avatar logic 49, avatar services 27, draft 8, friends 37) |
| ESLint | not set up in this project (no config); not run |
| `npx expo-doctor` | 20 / 20 |
| `npx expo install --check` | dependencies up to date |
| `expo export` iOS + Android | both bundle |
| Browser smoke (react-native-web), demo mode | full avatar flow, friends, search, requests, accept, public profile: no console errors |

Requested test areas: avatar create / update / reload ✔ · outfit change ✔ · save look ✔ · profile photo upload (Phase 2 suite) ✔ ·
user search ✔ · request send / accept / reject ✔ · unfriend ✔ · block ✔ · unauthorised avatar edit ✔ · RLS ✔ ·
network errors ✔ · empty states ✔ (browser).

## Is 3D real?

**No.** See `AVATAR-ASSET-PIPELINE.md`. The renderer adapter, scene recipe and asset manifest are in place so a Three.js renderer can
be added without touching screens or stored data, but no `three` / `@react-three/fiber` is installed, no GLB model is bundled, and the
Quaternius licence has not been verified. The preview screen says so instead of pretending.

## Known gaps and bugs

- Not tested on a device (iOS or Android): gestures, keyboard behaviour, the draft store on real AsyncStorage, `react-native-view-shot`.
- Avatar thumbnail capture is unverified; if it fails the avatar still saves and the preview image keeps its previous version.
- Test uploads from the live verification run left two 70-byte PNGs in `avatar-thumbnails` (storage rows cannot be deleted by SQL). Harmless; delete from the dashboard. The script now removes its own uploads.
- The 2D art is deliberately simple (flat vector style); only 2 character types, ~55 items.
- Presence is a heartbeat every 60 s while the app is open; there is no realtime push, lists refresh on focus / pull.
- No push or in-app notification for incoming friend requests (the Requests tab shows a count).
- Email delivery limits from Phase 2 still apply to sign-ups.
- Venue Engine still uses its demo user (unchanged on purpose).
