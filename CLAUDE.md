# Catpa (until 2026-12-27: SocialHub): notes for Claude Code sessions

The app's visible name is **Catpa**. Technical names keep `socialhub` (repository, slug, scheme, bundle id, workers, database ids): changing them breaks sign-in, links and updates (RULES.md C.11).

Short, general guide. The detailed permanent rules are in **`RULES.md`**; the project's state and history are in **`PROJECT_PROGRESS.md`**.
Never write a token, password, `service_role` key or `.env` file into the repository or into this file.

## Mandatory first step (owner's rule)
Her yeni görevden önce CLAUDE.md, RULES.md ve PROJECT_PROGRESS.md dosyalarını oku. Göreve başlamadan önce mevcut proje durumunu ve açık işleri kontrol et. Her görev sonunda PROJECT_PROGRESS.md dosyasını gerçek sonuçlara göre güncelle.

The three files live in the repository root, are committed, and are read **together**. Workflow of every task: `RULES.md` section G.
Reply to the owner in Turkish.

## Purpose and stack
Social virtual-venue app: profiles, avatars, friends, a realtime multiplayer 3D/2D world, events. The owner works only from an iPhone and tests in
**Expo Go** through **EAS Update**. Stack: Expo SDK 58 / React Native 0.88 / React 19 / TypeScript (strict) / Expo Router / Supabase / TanStack Query / zustand /
Three.js + expo-gl. Tests: `node --test`.

## Repository structure and modules
`app/` Expo Router routes (one-line re-exports only) · `src/core/` shell, theme, config, modules, **i18n** · `src/features/<module>/` the modules (account, avatar,
friends, world, places, venues, chat, communities, discovery, events, games, moderation, notifications, rewards, social, video, voice) · `src/shared/` shared UI ·
`supabase/` migrations, rollback, verification · `docs/` phase and architecture docs · `tools/` scripts · `assets/`.
Code sets the phone's audio mode only through `src/core/audio/mode.ts` (it protects a running conversation).
Every module can be switched off for everybody and names the modules it uses in its manifest (RULES.md A.14); every game is a part of the games module with its own switch (open, staff only, closed). Admins do it in the staff panel, Özellikler (`/admin/features`, `/admin/games`: `docs/INFRASTRUCTURE-SEAMS.md` §1).
Modules talk through their public entry points only (`index.ts` or `public.ts`); `npm test` fails on any import into another module's internals (`src/core/__tests__/moduleBoundaries.test.ts`). Details: `ARCHITECTURE.md`, `MODULES.md`, `DEVELOPMENT.md`.

## Standards (short; the full list is in RULES.md)
- **Expo Router:** `app/` files are one-line re-exports; titles come from `t()`; logic lives in `src/features/<module>`.
- **TypeScript:** strict, `npx tsc --noEmit` clean, no `any` shortcuts to silence errors. Pure engines use relative `.ts` imports, no enums or parameter properties.
- **Supabase / auth / RLS:** RLS on every `public` table; authorisation in SQL, not only the client; column grants on `user_settings`; never guess ids, keys or schema.
- **Avatar and 3D assets:** the app has exactly two avatars, the Meshy man and woman in `assets/avatars/` (RULES.md section M, `docs/AVATAR-CREATOR.md`); no other character model (Catpa the cat, the mascot, is only pictures, made by `tools/mascot/`: RULES.md M.7); every movement comes from the owner's motion repository through `tools/animations/` (`docs/ANIMATIONS.md`). The only clothes are the registered garments in `assets/avatars/clothes/`, one per slot (top, bottom, shoes, hair), skinned to the body's skeleton; everybody's round picture is their own avatar, laid from flat layers (`assets/avatars/portraits/`, a new top/hair/face needs `tools/avatars/pictures/portraits.mjs`: `docs/AVATAR-CREATOR.md`); new garments come from the owner's private garment studio page and `npm run studio:import` (`docs/GARMENT-STUDIO.md`), or, for free CC0 / CC BY pieces the owner asks for, from `tools/free-clothes/` (RULES.md M.5). Costumes (`engine/costumes.ts`) are one-tap lists of those garments; helmets and hats sit in the hair slot, one-piece garments are tops that `covers` other slots (change slots only through `putOn`). The only accessory is the owner's wings (`assets/avatars/wings/`, `tools/avatars/build_wings.py`, hung on the Spine2 bone; RULES.md M.5, `docs/AVATAR-CREATOR.md`). Body and height are fixed; only the face changes: a face model per body (the original or one of four, `creator3d/engine/faceModels.ts`), each a whole seamless head in `assets/avatars/heads/` on the body `assets/avatars/bodies/` (`tools/avatars/heads/`), and its settings (eyes, brows, mouth, face shape, eye/brow/lip colour: `creator3d/engine/face.ts`). New garments are polished last (`tools/avatars/polish/`); capes are moving cloth (`creator3d/engine/cape.ts`); look rules: RULES.md M.5a, 5b. Modern clothes and strand hair: `tools/avatars/{modern,hair}/`; hands, fingers, arms, neck: `tools/avatars/body/`; skin tones and hair colours: `engine/{skin,hairColor}.ts`; shelves of the creator: `engine/wardrobe.ts`. Only a plain outfit travels in the app, the other garments come from the file server (`docs/ONLINE-FILES.md`). Assets need a recorded licence (`assets/avatars/THIRD_PARTY.md`).
- **Venues (five listed; nine others were taken away on 2026-12-29):** café, arcade, night club, cinema, wedding hall (the ready-made `home` venue only carries visits to people's own homes, `isVenueListed`); rooms are opened and run by people (up to eight talking seats, spectators, two helpers: `engine/seats.ts`, `components/useRoomTalk.tsx`); the café is the finished example (a barista who greets, makes and brings orders, music, light of the hour by day, at sunset and in the evening, a camera that finds room at every chair: `docs/PLACES.md` §10), the night club the second (bartender, DJ, doorman, a light show on the beat: §11), people at work in the arcade, the cinema and the wedding hall: §12; what one does in them is `src/features/places/` (tables, DJ desk, films, YouTube in private cinemas, weddings, the boutique): `docs/PLACES.md`, RULES.md section Q.
- **3D venues:** all are real CC0/CC BY models with baked light: `tools/venues/` (Blender scenes, bake, build) -> `assets/venues/` -> `rendering/three/venue/`; never edit the generated files; rules RULES.md K, guide `docs/VENUE-SCENES.md`, names `ASSET_CREDITS.md`.
- **Venue Engine:** pure, deterministic, mock-backed engine under `src/features/venues/engine`; venue types are data translated by id.
- **Realtime:** Postgres for rooms/membership; movement/emotes (4 Hz, a tapped walk once, spectators silent; validate on receive) and "who is here" go through the room relay on Cloudflare (`server/rooms/`, deployed by `deploy.yml` when its code changed: `docs/ROOMS-SERVER.md`; it also carries race ghosts, the live drawing and the database's hints for chat, inbox, games and venue chat (`createLive`, Supabase Realtime as stand-in), `src/core/relay/`; `EXPO_PUBLIC_MOVEMENT_PROVIDER=supabase` goes back to Broadcast + Presence, `docs/REALTIME-SYNC.md`).
- **i18n (Phase 5):** Turkish (default), English, Spanish, Brazilian Portuguese, French, Russian, Arabic, Hindi, Indonesian, Vietnamese, Thai. No hard-coded UI text: every string is a key in all eleven folders of `src/core/i18n/locales/{en,tr,es,pt,fr,ru,ar,hi,id,vi,th}/` (word games: Turkish and English words only, others get the English ones); run `npm run i18n:check`. Everything new is translated into all eleven in the same PR, and every new screen is also looked at in Arabic, right to left (RULES.md A.9). Arabic pages run right to left, matches, 3D and maps do not (`src/core/theme/ReadingSide.tsx`): in a row use `marginStart`/`end`, not left/right; a typeface without a language's letters is left out by `fontLanguages.ts` (docs §10).
  Language order: explicit user choice > device language > Turkish. Dates, numbers and plurals go through `src/core/i18n`. See `docs/I18N-ARCHITECTURE.md` and `docs/TRANSLATION-GLOSSARY.md`.
- **UI/UX:** styles via `useStyles(createStyles)`, no raw hex in screens; layouts must survive long English text and Turkish characters. One design system (`docs/design/DESIGN_SYSTEM.md`, RULES.md C.10): shared components only, menus/pickers in `Sheet`/`ActionMenu`, switches `Toggle`, no raw `Switch`/`Modal`.
- **Look at the screens:** `tools/live/screens.mjs` pictures every page and match on this machine in both themes, any phone size, larger text, and lists cut words and small buttons. Newcomers see the first-steps card on Home (`src/core/firstSteps/`, one step per module).
- **Messaging (Phase 5 chat):** one message core for DMs, groups and community channels; clients only read tables and call SECURITY DEFINER functions; realtime topics are private and
  only a hint (catch up with `after_seq`); files in private buckets with signed URLs; multi-user claims need real independent users (`supabase/verification/live_chat.py`). Rules: RULES.md section I; docs: `docs/CHAT-ARCHITECTURE.md`, `docs/CHAT-SECURITY-RLS.md`.
- **Sharing:** posts, events and game results are sent into chats through the one `ShareSheet` (`chat/public`) and shown as cards (`chat.shareCard`): RULES.md I.16, `docs/CHAT-ARCHITECTURE.md`.
- **Data use:** growing lists come in pages (`usePaged` + `LoadMore`, `src/shared/paging/`), hints and timers fetch only what changed, photos are shrunk before upload and shown with `Photo` (`docs/DATA-USE.md`, RULES.md D.5).
- **Performance:** mobile first; 3D budget in `docs/MOBILE-3D-PERFORMANCE.md`; nearest-N avatars at full detail. Map and homes choose their level (low/medium/high/automatic) through `src/core/gl/pacer.ts` (RULES.md J.16), venue rooms through `createPilot` (`quality.ts`, one more level "very low" for old phones, RULES.md K.9); `tools/perf/run.cjs` measures both without a phone.
- **Tests:** `npm test` green; every migration has a rollback and a verification script; no skipped or deleted tests to get green.
- **Git / PR:** branch + PR, never merge without the owner's explicit approval; attribution lines from the session instructions.
- **Forbidden:** secrets in the repo or chat, merging unapproved PRs, claiming `DEVICE_TESTED` without a phone, guessing Supabase info, hard-coded UI strings,
  new untranslated screens, editing production data to "make a test pass", disabling a test or check to get green.
- **Docs move with the code (owner's rule, 2026-12-28):** every new or changed feature updates the documents that describe it in the same PR (RULES.md G.6).
- **End-of-task report (Turkish):** what changed, test results as run, status labels per feature, what was NOT verified, open work, PR link.
  Then ask whether a new permanent rule is needed (RULES.md section G).

## Public project facts (safe to keep here)
- Supabase project ref `utidpxgtiqmxdxtbkojc`, URL `https://utidpxgtiqmxdxtbkojc.supabase.co`, region eu-central-1 (Frankfurt; moved from ap-southeast-1 on 2026-12-13), **free plan**.
- The publishable key (`sb_publishable_...`) is public by design and already appears in `supabase/verification/*`. The app reads
  `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`; for EAS they live in the EAS `preview` environment.
- GitHub: `aliq0330/socialhub-mobile`. Expo owner `social-hub-aliq`, EAS project `33d02c5d-04f4-41ae-8c85-60df758b6688`, update channel/branch `preview`.
- The Frankfurt project is production. The old Singapore project `pdpbrxwvgbejshnalryq` is kept only as a test/load-test project (never the app's target; Free plan pauses when idle).

## Commands
```bash
npm ci                    # install
npx tsc --noEmit          # typecheck (must be clean)
npm test                  # node --test "src/**/*.test.ts" (includes the translation checks)
npm run i18n:check        # translation + hard-coded-text checks only
npm run lint              # ESLint (0 errors required; warnings are the React Compiler backlog)
node tools/check-migrations.mjs  # migration names, rollbacks, RLS, no secrets
node tools/packs.mjs      # after adding or changing a file of a venue, a garment, a home, Racing, Körebe, Gemideki Hain Dev Top, Yakan Top, Hırsız Polis or Balon Savaşı, or a store photograph (npm install runs it; docs/VENUE-SCENES.md)
node tools/perf/games.cjs <web build> <games|all> auto,low  # weight of the 3D games against tools/perf/games.json (docs/GAME-PERFORMANCE.md)
npm run studio:check      # garment studio typecheck + tests (studio:build, studio:import: docs/GARMENT-STUDIO.md)
npx expo install <pkg>    # install native-capable packages (never plain npm install)
```
`npx expo-doctor` reports `react-native 0.88.1 vs 0.88.2`: pre-existing, not caused by feature work.

## How things reach Supabase, GitHub and the phone (three separate paths)
| What | How | Automatic? |
| --- | --- | --- |
| Code to GitHub | `git push` of a branch + PR | no |
| Database (SQL in `supabase/migrations/`) | `supabase db push` via `.github/workflows/deploy.yml` after a merge to `main` | yes, once the one-time setup in `docs/DEPLOYMENT.md` is done. Until then: apply by hand (see below) |
| App bundle to Expo Go | `eas update` to branch `preview`, same workflow | yes, after the same setup |
| Web site (GitHub Pages) | `.github/workflows/web.yml` exports the web build to the `gh-pages` branch after a merge to `main` (`docs/WEB.md`) | yes; Pages must be set once to "Deploy from a branch: gh-pages" |

Manual fallbacks (needs the credentials on the environment, never in the repo):
- SQL: `POST https://api.supabase.com/v1/projects/utidpxgtiqmxdxtbkojc/database/query` with `Authorization: Bearer $SBT`
  (the token is injected by the proxy: call with `SBT=proxy-injected`). Migrations applied this way are NOT recorded in Supabase's migration history.
- App: `EXPO_TOKEN=dummy npx eas-cli update --branch preview --environment preview --message "..." --non-interactive`, then
  `git checkout package.json package-lock.json` (eas-cli re-adds `expo-updates` to them). Never run `expo export` into the filesystem root; use `--output-dir` outside the repo.

## Phases
1, 1.1 shell + venue engine (mock), 2 accounts/profiles, 3 avatar + friends, 4 realtime world, 5 Turkish/English localization (all merged); 5-chat realtime messaging, groups and communities (`docs/PHASE-5-CHAT-COMMUNITIES.md`; merged).
9 trust & safety and moderation (`docs/PHASE-9-TRUST-SAFETY.md`, rules RULES.md section N; merged). 10 performance, analytics, release (`docs/PHASE-10-PERFORMANCE-RELEASE.md`; merged). SocialHub Racing (multiplayer racing, other players as ghosts, six circuits in six worlds: `docs/RACING-GAME.md` §15) has computer rivals alone, three ways to steer and own music (§16) and is done phase by phase; resume it from `docs/HANDOFF-RACING.md`.
Rüzgâr Kuryeleri (game id `subway`: a flying board, five worlds, three levels, five couriers, obstacles drawn from a seed; alone or as a race judged by replaying the tape): `docs/SUBWAY-GAME.md`; after a change of its `engine/` run `npm run subway:verifier`.
Arcade games (Battleship, Ludo 3D, Name City Animal, Chess 3D, Backgammon 3D, Pişti, Batak, Vampir Köylü, Çiz ve Tahmin Et, and with 3D physics Bilardo, Mini Golf, Basket Atışı, Bowling; the colour card game Renk Fırtınası and the word game in teams Yasak Kelime; the property game Şehrin Sahibi on a 3D board of Türkiye (`docs/ESTATE.md`); the board games Dama, Dörtle, Mangala and Domino on round tables in real rooms (`docs/BOARD-GAMES.md`); the 3D card games King, 51 and Blöf (`games/kit/cards3d/`, `docs/CARD-GAMES.md`); and in real time on the arena server Hava Hokeyi, Kafa Topu and, for groups, Körebe (up to seven), Gemideki Hain (find the traitor on a 3D ship, up to eight), Ejderha Geçidi (glass bridge in a volcano, a dragon, up to eight), Hangisi Sahte? (`hideseek`: hide as furniture in an old school at night, seen from behind the shoulder, 4 against 4), Dev Top (`giantball`: four against four with a giant ball and hooks in a neon street, up to eight) Yakan Top (dodgeball, four against four) Balon Savaşı (`balloons`: three balloons are flight, a balloon gun, pushes and rescues on a rope, four against four; five ways to play and four arenas, each arena a pack of its own) and Hırsız Polis (`copsrobbers`: cops and robbers in an old Istanbul neighbourhood with hours and weathers, four against four, the sides change at half-time): `docs/ARENA.md`, `docs/KOREBE.md`, `docs/STARSHIP.md`, `docs/DRAGON.md`, `docs/HIDE-SEEK.md`, `docs/GIANTBALL.md`, `docs/DODGEBALL.md`, `docs/COPS-ROBBERS.md`, `docs/BALLOONS.md`): rules in one TypeScript engine per game judged by the Edge Function `game-referee` (`docs/GAME-REFEREE.md`, after a change `npm run referee:build`), shared settings/sound/3D stage in `games/kit/` (`docs/GAME-KIT.md`), RULES.md J.13.
3D games on old phones (phone class from the chip, quality Auto to Very low, resolution, simple materials, joined meshes): `docs/GAME-PERFORMANCE.md`; a new 3D game uses it.
Every game has its own store, missions and reward road (about 740 goods, looks only; fitting room, daily deal, set price, photographs from the games' scenes by `tools/store-pictures/`; `games/shop/`, palettes `games/<id>/skins.ts`): `docs/GAME-STORE.md`, RULES.md L.9.
Played together and the bond between two friends (points and levels from finished matches, counted by the server, nothing stored; page `/games/together/[userId]`): `games/engine/bond.ts`, `docs/GAMES-TOGETHER.md`.
Games and gifts in a chat (two pictures of our own beside the message box: a cat pad and a present; sixteen games over the chat on three shelves (alone in one's own time, by turns within 24 hours, live), a card with the result, the rounds once more; three of them, Basket Atışı, Mini Golf and Hava Hokeyi, only there; İsim Şehir and Çiz ve Tahmin Et with rules of their own there, `games/chatEngines.ts`; questions and dictionaries: `tools/games/{trivia,words}/`; other modules add buttons and cards through `chat/messageCards.ts`): `src/features/games/chat/`, `src/features/rewards/chat/`, `docs/CHAT-GAMES.md`, RULES.md J.22; tried on this machine by `tools/live/chat-games.mjs`.
Over every match: scoreboard in the game's look (`games/<id>/score.ts`), written chat (two lines on the picture, own team in team games, decided by the server), a person's card from any name, gifts in a row: `games/kit/{score,talk}/`, `docs/MATCH-TALK.md`, RULES.md J.23; tried on this machine by `tools/live/match-talk.mjs`.
Chips (17 games, each its own balance; tables with an entry, friendly tables without) and the coin balance by match length: `games/chips/`, `docs/GAME-CHIPS.md`, RULES.md L.10.
Groups before a game (up to four, the leader picks; in six team games they are one side against a rival side, a missing place filled or closed, the computer only after a yes; `settings.plan`): `games/engine/crews.ts`, `games/kit/crew.ts`, `/games/group`, `docs/GAME-GROUPS.md`, RULES.md J.21. The Games page sorts the games onto shelves: `games/engine/shelves.ts`.
Quick match of the ten arena games: a hall without an owner, a wait, a vote (with bots, without, more time), begun by the server: `game_hall_conf`, `components/HallBoard.tsx`, `docs/GAME-HALLS.md`, RULES.md J.26; its numbers and waiting times are in the staff panel, Eşleşme (`/admin/match`).
3D waiting rooms (own avatars walk, dance and chat before a match, with the same emote wheel and chat as the venue rooms: shared parts in `src/shared/venue/`; eight games: Gemideki Hain, Ejderha Geçidi, Hangisi Sahte?, Dev Top, Yakan Top, Körebe, Hırsız Polis, Balon Savaşı; closed halls baked by `tools/games/lobby/`; the list view is one tap away; movement on relay topic `game:<room>:lobby`): `games/kit/lobby/`, `games/<id>/lobby/`, `docs/GAME-LOBBY.md`.
Every game has its own look (colours, typeface, artwork; `games/<id>/look.ts`, `GameLookProvider`): `docs/GAME-LOOKS.md`, RULES.md J.12.
Table server (all 27 referee games that are not in real time, Okey included: cards, boards, word, quiz and party games, 3D physics; `TABLE_GAMES`: matches in memory on Cloudflare over a line, the computer plays for a lost one, `game-referee` is the way back, one judge per match): `src/features/games/table/`, `server/games/src/tables.ts`, `docs/TABLE-SERVER.md`, RULES.md J.19.
Voice chat in every game room, on the talking seats of the venues and in the group, where it goes along through the app (Cloudflare Realtime SFU; everybody starts muted, silence sends next to nothing, each game's engine says who hears whom, `server/voice/` carries it out; hidden in Expo Go, works on the web and in our own builds): `src/features/voice/{talk,live}/`, `docs/VOICE.md`, RULES.md J.20.
Cheating (attacks on every arena game in `npm test`, `node tools/games/cheat-arena.mjs` against the real Worker and Postgres, signs in the staff panel, what stays possible; table games and races come later): `docs/ANTI-CHEAT.md`, RULES.md J.24.
Judge of the two races (Racing, Rüzgâr Kuryeleri): the tape of a finished run is replayed on Cloudflare (`games/raceJudge.ts`, `server/games/src/races.ts`, `docs/GAMES-SERVER.md`); the Edge Functions `racing-verify` / `subway-verify` are the way back.
Servers of the real-time games: the arena games and Okey on Cloudflare (`server/games/`, `docs/GAMES-SERVER.md`; the Node servers `server/arena/`, `server/okey/` share its code and are the way back), RULES.md J.11. NIGHTFALL was removed on 2026-12-28 at the owner's request: never bring it back unasked.
Liquid Glass (floating bar, sheets, back button, composers; native on iOS 26+, blur elsewhere, flat on Android; Settings has Auto/On/Off + strength): `GlassSurface`, `src/core/theme/glass.ts`, `docs/LIQUID-GLASS.md`; never raw `BlurView`/`GlassView` in screens, not on 3D/HUD. Experimental iOS-only "native look" (Settings toggle, default off, read once at start): real `NativeTabs` bar + UIKit `formSheet` sheets with a fallback and a crash-loop marker (`src/core/navigation/nativeUi.ts`, `NativeSheet.tsx`); never run on a device.
World map (the Dünya tab: a 3D map of the venues and neighbourhoods, everything on it made by code; the venue list stands in for it; plots to take, neighbours' homes, apartment buildings of up to seven floors by agreement, knocking at a door: `supabase/migrations/20270110000000_land.sql`, `20270112000000_land_city.sql`, `20270113000000_buildings.sql`, `20270223000000_moving.sql`, `20270224000000_leaving.sql`; plots are data that never moves: `engine/plotData.ts`): `src/features/map/`, `docs/WORLD-MAP.md`, RULES.md section P.
Home tab: opens with my street (my house, up to eight friends' houses, who is in and who is out, my avatar walking from door to door; light theme = day with sun, birds and open doors, dark theme = night with moon, owl and lit windows): `src/features/map/street/`, pictures from the map's own models by `tools/street/`, one request `home_street`: `docs/HOME-STREET.md`, RULES.md P.11.
Profile page (blurred photo as the wall, avatar, framed photo, name, strip of numbers) and two people standing together on both their profiles by request and answer (friends from 200 bond points, engaged, married): `src/features/avatar/pair/`, `docs/PROFILE-PAIRS.md`.
Homes (everybody's own 3D home: plan editor, furniture, finishes, light, versions, visits in a world room): `src/features/homes/`, `tools/homes/`, `assets/homes/`, `docs/HOMES.md`, RULES.md section O; a home is one JSON document, and the renderer computes its light live.
Posts, comments, likes, hashtags and post reports live in `src/features/social/` (`docs/SOCIAL-POSTS.md`; migration `20261223000000_social_posts.sql`; no mock post data: without Supabase the module answers `not_configured`).
Demo content (16 labelled sample accounts, posts, events; ids `de300000-...`; loaded/removed in Settings → Yönetim paneli → Örnek içerik): `docs/DEMO-CONTENT.md`, `src/core/demo`.
Check `git log`, open PRs and `PROJECT_PROGRESS.md` for the current state; `docs/PHASE-*.md` say exactly what is and is not proven.
Known unverified areas: no physical-device run, no room with more than 3 real users, Supabase plan quotas, 3D performance on phones (a few readings only), voice on a phone (video: interface only).

Server jobs (one Edge Function called by the database: notifications on phones, receipts, lost files, usage of the free plan): `supabase/functions/server-jobs/`, `docs/SERVER-JOBS.md`, `docs/PUSH-NOTIFICATIONS.md`. Cards made in the chat (place, person, poll): `docs/CHAT-ARCHITECTURE.md`.
Owner's lists: phone trial `docs/PHONE-CHECK.md`, store texts and answers `docs/STORE.md`. All local database checks: `node supabase/verification/run_all.mjs` (also in CI).

## Lessons that bite
- Supabase realtime tests: a client without a session re-resolves its token to the anon key on channel re-join; pass `accessToken` in test harnesses.
- Sandbox network latencies include the agent proxy and must not be quoted as real latency.
- Two controls used at the same time (joystick + camera drag) must use `react-native-gesture-handler`, not `PanResponder` (one responder at a time: the second finger is ignored).
- Do not call `t()` in default parameters (it runs before the hook); do not concatenate translated fragments; module-level label tables use getters.
