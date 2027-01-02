# The profile page and two avatars on it

## The page (own and other people's)
From top to bottom: the wall with the first name written large, the 3D avatar, the profile photo with its frame in the middle, the name, the bio, badges, a strip
of three numbers, buttons (the owner's choice "3" of 2026-12-28). Parts: `ProfileHero`, `ProfileHead`, `StatStrip` in `src/shared/components/`.
- **The wall** is the photo itself, strongly blurred, under a violet veil, so every profile has its own colours. Without a photo it is the theme's wall. What stands
  in the hero may paint it (`useHeroWall`).
- On my own page the button on the photo opens the profile form, where a photo is chosen.
- Other modules add badges through the slot `profileBadges` (my page) and the area `badge` of `PUBLIC_PROFILE_EXTENSION` (other people's).

## Standing together
Two people can stand side by side on **both** their profiles. One asks, the other answers.
- **Who:** two friends who are engaged, married, or share at least 200 bond points ("Can Dost", `docs/GAMES-TOGETHER.md`). The number is `_wedding_need()`, the same as for a ring.
- **One at a time.** Who already stands with somebody has to end that first. One open question per person; ten a day.
- **How they stand** follows what the two are today and is not stored: friends shoulder to shoulder (violet wall), engaged turned to each other with a kiss blown now and
  then (pink), married side by side (gold). `src/features/avatar/pair/engine/pair.ts` (`standsOf`).
- **Clothes:** what each of them wears at the moment (the owner's decision).
- **Ends** at once when either wants it (the other is not told), with the friendship (so also with a block), with the engagement or marriage, with the account.
- **Who sees it:** a viewer who may not see one of the two sees the other one alone. A partner without a 3D avatar: the owner stands alone, the badge stays.

## Code
- Database: `supabase/migrations/20270228000000_profile_pairs.sql`: `profile_pair_asks`, `profile_pairs` (closed to clients), functions `pair_home`, `pair_of`, `pair_may`,
  `pair_friends`, `pair_ask`, `pair_answer`, `pair_end`; notifications `pair_ask`, `pair_accepted` (they open the Profile tab).
  Check: `supabase/verification/local_profile_pairs.py` (47 checks, rollback included).
- App: `src/features/avatar/pair/`. A server without the functions (demo mode, an older database): nothing about pairs is shown.
- Drawing: `CreatorViewport` takes one or two figures in one scene. While a sheet shows the two, the page behind draws nobody (`useRestHero`). A weak phone, or one that saves
  power, draws two at 24 pictures a second at most.

## Not there yet
Holding hands, an arm around the shoulder: the owner's motion repository has no such movements. Since the same day the weddings have movements for two from another source
(kiss, handshake, salsa, walking arm in arm: `docs/ANIMATIONS.md`); the profile does not use them yet. Two avatars were never measured on a phone.

## Somebody else's page that is for friends only

A new account shows its page to friends only. Whoever is not one (from the search, a request, a copied profile link) used to get a lock and no way on.
Now the page shows what the search shows of this person anyway: name, picture, friends in common, the buttons (message, add friend, accept) and the block button
behind "more", with the line "only friends can see this profile". `ProfileService.card` asks `search_users` for exactly this name, so the same rules hold:
a private profile, a blocked pair and somebody who must not be found still look like a page that does not exist. When the request is accepted the page opens by itself on the phone that accepted, on the other one the next time it is opened.
Tried by `tools/live/social.mjs` (part `friends`).
