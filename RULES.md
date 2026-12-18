# SocialHub: permanent rules

Rules that hold for every task and every session, human or Claude. `CLAUDE.md` says how to work, `PROJECT_PROGRESS.md` says where the
project stands, this file says what is never allowed or always required. If two files disagree, the stricter rule wins and the
disagreement is fixed in the same pull request. Before adding a rule, search this file: do not duplicate or contradict an existing one.

## A. General development rules
1. TypeScript strict; `npx tsc --noEmit` clean and `npm test` green before a PR is opened.
2. `app/` route files are one-line re-exports; logic lives in `src/features/<module>`. Modules talk through their public API only:
   `@/features/<module>` (`index.ts`) or `@/features/<module>/public` (`public.ts`, a small pure-TS surface with relative `.ts` imports so `node --test` can load it).
   Never import another module's internal folders, by alias or by relative path. **Enforced by `src/core/__tests__/moduleBoundaries.test.ts`** (part of `npm test`).
   Need something from another module's internals? Export it from that module's `public.ts`. An exception goes into the test's `ALLOWED_INTERNAL_IMPORTERS` with a reason
   (test files that must read module data only); production code is never an exception.
3. Styles through `useStyles(createStyles)`; no raw hex colours in screens. Import alias `@/*` → `src/*`.
4. Pure engines use relative `.ts` imports, no enums, no parameter properties (so `node --test` runs them).
5. Native-capable packages are installed with `npx expo install`, never plain `npm install`.
6. Do not rewrite a working system to add a feature; extend it. Report what is mock or missing instead of hiding it.
7. Third-party assets are added only with their licence recorded next to them (see `assets/avatars/THIRD_PARTY.md`).
8. Label features honestly: `MOCK`, `UI_ONLY`, `BACKEND_CONNECTED`, `REALTIME_CONNECTED`, `MULTI_DEVICE_TESTED`, `DEVICE_TESTED`, `PRODUCTION_READY`.
   Do not say something works on a phone unless it was run on a phone; a desktop-browser run is reported as exactly that.
9. **Internationalization (Turkish `tr` default, English `en`):**
   1. No hard-coded user-visible text in code. Every string is a key in `src/core/i18n/locales/{en,tr}/<namespace>.ts`, read with `useT()` / `translate()`.
   2. A new key is added to **both** languages in the same change, with the same `{{params}}`; plurals use `_one` / `_other`.
   3. Do not concatenate translated fragments, do not call `t()` in default parameters, module-level label tables use getters.
   4. Dates, times, numbers and relative times use `src/core/i18n/format.ts`, never `toLocale*` with the default locale.
   5. Language order: explicit user choice > device language > Turkish. The plain device default is never uploaded to the account; the newer explicit choice wins a conflict.
   6. Data-driven labels (venues, avatar catalogue, animations, landmarks, modules) are translated by id; notifications are stored as `type` + `params`, never as finished text.
   7. Use the terms in `docs/TRANSLATION-GLOSSARY.md`; add new terms there.
   8. `npm run i18n:check` passes. An entry in `src/core/i18n/allowlist.ts` or a `// i18n-ignore: reason` comment needs a stated reason; user-generated and MOCK demo content is the only standing exception.
   9. A new screen is not done until it is translated in both languages and checked for long English text.

10. **Web build:** the app is also exported for the web and published to GitHub Pages (`docs/WEB.md`). Code must not break the web export
    (`npx expo export --platform web`). `Alert.alert` does nothing on React Native Web; `installWebAlert()` in `app/_layout.tsx` maps it
    to the browser's `alert` / `confirm`, so keep Alert calls to at most one cancel and one action button (or use `showMessage` /
    `confirmAction` from `src/shared/utils/dialog.ts`). Only `EXPO_PUBLIC_*` values may reach the web bundle; the workflow strips everything else.

11. **3D views start through the shared WebGL 2 check** (added 2026-12-13 after the Android Expo Go crash, `docs/MOBILE-3D-PERFORMANCE.md`, `PROJECT_PROGRESS.md` section 10an/10ao). Every expo-gl view calls `assertWebGL2(gl)` and builds its renderer as `withWebGL2Context(gl, () => new THREE.WebGLRenderer(...))` (`src/core/gl`), never `new THREE.WebGLRenderer` on its own. An error while a 3D view starts is caught and shown on the screen (error card with the translated message), never thrown out of `onContextCreate`: an uncaught error there closes the app on Android. A new 3D view is tried on an Android phone before its PR is called done, or the report says it was not.
12. **Start-up diagnostics stay** (`src/core/diagnostics`, added 2026-12-13): the start-up trail and the report card are not removed or disabled on native; new risky start-up steps add a `markBoot('<stage>')` line. Reason: the Android crash was found only because the next launch showed where the last one stopped (no device log is available).
13. **The infrastructure seams stay seams** (added 2026-12-13, `docs/INFRASTRUCTURE-SEAMS.md`): they exist so that moving to another service later is a configuration change, not a rewrite.
    1. Public file addresses are built and read ONLY through `src/core/assets` (`publicAssetUrl`, `assetPathFromUrl`); no direct `storage.from(...).getPublicUrl(...)` in app code.
    2. The realtime transport of a 3D room is chosen ONLY by `selectMovementProvider` / `createLiveTransport` (`features/world/services`); a new provider is an id, a factory and tests, never a branch inside the engine.
    3. Errors leave the device ONLY through `reportError` (`src/core/diagnostics/errorReporter.ts`): it scrubs personal data and limits volume. No monitoring SDK is imported anywhere else; a new one is installed with `setErrorSink` in one place.
    4. The remote gate (`public.app_gate()`, `src/core/appGate`) FAILS OPEN: no answer, a slow answer or a malformed answer never blocks the app. A feature's screens are wrapped in `ModuleGate`/`withModuleGate` so it can be switched off remotely by its module id (done for account, chat, communities, discovery, events, games, social, venues, voice, world; plus avatar, friends and rewards, which use `withModuleGate` for screens and `withSectionGate` for profile cards; notifications and moderation have no screens yet, so wrap their screens the day they get any). `app_config` is edited with SQL only; never raise `min_version` above a version that is already live in the stores, or every user is locked out.

## B. Security
1. No secret in the app or in git: no `service_role` key, no personal access token, no password, no `.env` file. Only the public publishable (anon) key may appear.
2. Credentials go through the secure credential form (stored on the environment, injected by the proxy). Nobody pastes a secret into chat; never ask for one.
   A secret that was pasted anywhere is treated as exposed and revoked.
3. Row Level Security is on for every table in `public`. Authorisation lives in SQL/RLS, never only in the client. Column grants name every writable column.
4. Never guess Supabase information (ids, keys, schema). Read it from the project or ask.
5. Do not use the old `mcp__Supabase__*` connector; use the documented proxy-injected paths in `CLAUDE.md`.

## C. UI / UX
1. Mobile first (iPhone, Expo Go). Layouts must survive long English text, long Turkish words and Turkish characters (ç ğ ı İ ö ş ü) without clipping or overflow.
2. Loading, empty and error states exist for every data screen and are translated.
3. The language setting is easy to find (Settings > Language), changes instantly including navigation titles, and never signs the user out or resets state.
4. Mock content shown to users says it is demo data.
5. Full-screen 3D screens (the 3D rooms, the avatar creator) close only with their own X button: the iOS swipe-back gesture is off there (`useNoSwipeBack`, `src/core/navigation`), because sideways drags move the character or the camera.
6. In the 3D rooms the camera is controlled on the 3D view itself, like looking around in a shooter: one finger drags to turn and tilt (dragging right turns the view right), two fingers pinch to zoom, one button resets it. No separate camera pad; the joystick and buttons sit above the view and keep their own touches.
7. Controls that must work at the same time (joystick + camera) use the native gesture recogniser (`react-native-gesture-handler`: `GestureDetector`, inside a `GestureHandlerRootView`), never `PanResponder`: the React Native responder system gives touches to one view at a time, so a held joystick would freeze the camera. A change to these controls is tested with two fingers at once (CDP touch events in headless Chromium, or a phone).
8. The camera has no dead zone: the view turns from the first pixel of a drag (measured: even a 1 px drag turns it). So name tags are not touchable views; a short tap (within 10 px, under 350 ms) is matched to the tags with `tagAt` (`rendering/three/labelHit.ts`) through the surface's `onTap`. A new tappable thing inside the 3D view must be added to that tap path, not as a `Pressable` under the camera surface.
9. World controls layout (owner-approved design "H"): the second row under the top bar holds emotes, chat, people and the camera reset; there is no permanent Sit button: "Sit" (bottom right) shows only while you stand beside a free seat (`RenderState.nearbySeatId`), "Stand up" takes its place while you sit, and tapping a chair in the view still sits you there. Run is not in any button row: dragging the joystick up shows a small lightning-bolt run target above it; while the thumb is on the target the character already runs (sliding back off ends it), letting go on the target locks running on (auto-sprint), and the run button that stays above the joystick turns it off with one tap. The bottom sheets in the rooms (chat, emotes, people, profile, settings, game tables) do not dim the 3D view behind them (`Sheet`). The geometry is pure and tested (`engine/sprintLock.ts`); the joystick is still a `react-native-gesture-handler` pan (C.7).
10. **Tek tasarım sistemi (2026-12-17, bölüm 10bk, `docs/design/DESIGN_SYSTEM.md`).** Ekranlar yalnız `src/shared/components` bileşenleriyle ve `useTheme().colors` / `useStyles` ile çizilir: ham hex/rgba renk, React Native `Switch`, `Modal`, `Alert` ile menü yok. Açılır menü, seçici ve onay = `Sheet` / `ActionMenu`; açma-kapama = `Toggle`; tek seçim = `Segmented` ya da `Chip`; işaret = `Check`; sekme = `Tabs`; ayar listesi = `ListGroup` + `ListRow`; arama = `SearchField`. Mockup'ta karşılığı olmayan bir öğe de bu kurallarla çizilir; yeni bir görünüm gerekirse önce paylaşılan bileşene eklenir.

## D. Database
1. One Supabase project exists and it is production; there is no staging. Every migration is additive and idempotent where possible and ships with a rollback file
   (`supabase/rollback/`) and a verification script (`supabase/verification/`).
2. Verify a migration locally (throwaway Postgres) before merge; it is called "applied" only after it was checked against the real database.
3. The app must keep working if it is deployed before its migration (fallback to the old columns), unless the migration is explicitly breaking and the owner approved.
4. Never edit production data to make a test pass.

## E. Tests
1. `npm test` (includes the translation checks) green; new logic comes with tests; fix the cause of a failing test, never skip, disable or delete it to get green.
2. A green check is not proof. Read the log when a result is surprising (the first pipeline was green while checking the wrong database).
3. Failing tests, skipped steps and known gaps are reported plainly, in the PR and in `PROJECT_PROGRESS.md`.
4. Latencies measured through the sandbox proxy are not real latencies and are not quoted as such.

## F. Git and pull requests
1. Work on a branch; open a PR to `main`. **Never merge a pull request without the owner's explicit approval for that PR.** Open it, report, wait.
2. Code reaches GitHub by `git push` + PR, the database by `supabase db push` (workflow after merge), the phone by `eas update`. Never claim one happened because another did.
3. The PR description lists what changed, test results as run, migrations, known gaps, and ends with the attribution lines from the session instructions.
4. Commit messages end with the attribution lines from the session instructions. Do not commit secrets, `.env` files or build output (`dist/`, export folders).
5. `CLAUDE.md`, `RULES.md` and `PROJECT_PROGRESS.md` live in the repository root and are committed. A change that removes or moves one is rejected.

## I. Messaging (chat, groups, communities)
1. One message system: DMs, groups and community channels all store messages in `messages` under a `conversations` row. Do not build a second chat store; a new surface (events, venues) gets a conversation row.
2. Clients never write messaging tables. Every change goes through a SECURITY DEFINER function (`set search_path = ''`, `auth.uid()`, rank check, validation, rate limit, stable error code). Policy-facing helpers keep EXECUTE for `authenticated`; internal helpers are revoked.
3. `messages.id` is the client idempotency key; `seq` is the order, pagination cursor and catch-up cursor. Realtime is a hint, never the source: after a (re)connect fetch `after_seq`.
4. Realtime topics are private (`chat:<conversation>`, `inbox:<user>`) and authorised in `realtime.messages` policies through `can_use_chat_topic`. Never broadcast message content on a public topic.
5. Files live in private buckets under `<conversation id>/<uploader uid>/...`, are shown through signed URLs, and are re-checked by `send_message` (path, MIME, size, existence). Invite tokens are stored as a hash only and shown once.
6. Role permissions are one matrix (SQL table `chat_role_permissions`, TypeScript mirror `chat/domain/permissions.ts`, parity test). Acting on someone needs a strictly higher rank. The client mirror only decides which buttons to show.
7. System message text is built on the device from i18n (`metadata.event`); notifications are stored as `type` + `params`. Limits live in `chat_limits`, not in code.
8. A multi-user feature is not "multi-user tested" with mocks: use independent users with their own clients against the real project (`supabase/verification/live_chat.py`) and delete everything afterwards. Say how many users and machines.
9. Push must be sent by a server (Edge Function); no push secret in the app. Until it exists the in-app inbox is the only delivery and the docs say so.

## J. Games (multiplayer)
1. The server is the only judge. Clients send intents (`answer`, `word`, `flip`, ...) through `game_act`; turn order, timing (server clock), validity, points, winners and results are decided in SECURITY DEFINER functions under row locks. A client-sent score or extra field is ignored, never trusted.
2. Clients cannot read or write game tables (only the `games` catalogue is readable). Session state is secret; every player gets a per-viewer redacted view from `game_state`. Hidden information (answers before the reveal, face-down cards) is never sent to a device early, and nothing that leaks it (e.g. a score jump during an open question) is shown.
3. Realtime for games is a hint only (private topic `game:<room>`, authorised by `can_use_game_topic`); clients fetch a snapshot, and a snapshot with a lower version never replaces a newer one. Polling stays as the safety net.
4. Every move carries a client action id (idempotency); results are written once by the server and are immutable.
5. A new game = its own folder `src/features/games/games/<id>/` with `definition.ts` (manifest + settings) and `client.ts` (room view, screens), one line in `games/definitions.ts` and one in `games/clients.ts` (the catalogue and registry are derived, `docs/GAME-ENGINE.md` §5), its handler and view functions in SQL, texts in tr/en. Platform files do not import a game's folder (`games/__tests__/contract.test.ts`). The parity test (`engine/__tests__/serverParity.test.ts`) must keep client mirrors and the migration in step.
6. A game is "multiplayer tested" only after a live run with independent real users (`supabase/verification/live_games.py`), with everything deleted afterwards. A screen alone does not make a game done.
7. A game room linked to a venue (`game_rooms.venue_room_id`) is created, listed and joined only through the venue functions (`game_create_venue_room`, `game_venue_rooms`, `game_join_venue_room`), which check in SQL that the caller is in that virtual room. Venue state (positions, presence) and game state stay separate; the 3D world never decides anything about a game.
8. A game room is shared into chat only by `game_share_to_chat` (the client cannot write a `game_invite` message with `send_message`). The message carries ids only; the card asks `game_chat_invite` for the current state, and joining goes through `game_join_from_chat`, which applies the room's own rules again (friends or public, kicked, full, started, blocks, the sharer still in the room). A room code or id seen in a message grants nothing by itself.
9. **Solo games** (listed in `src/features/games/solo/catalog.ts`; each game's code is in its own folder, e.g. the Subway Game in `games/subway/`, `docs/SUBWAY-GAME.md`) run on the phone alone: no room, not in the server catalogue, no account needed (they are offered on the games home in every state). Their results (best time) stay in local storage and are never presented as a ranking: a score sent by a client is not trusted (J.1). A shared leaderboard needs the server to replay the recorded inputs first: the Subway Game does this (2026-12-12, Edge Function `subway-verify`, `docs/SUBWAY-GAME.md` §5); only the replayed time is ranked. Game code taken from a third party keeps its licence text and the list of changes next to it (A.7).
10. **Rewards are booked by the server only** (XP, coins, levels, streaks, unlocks; added 2026-12-12 with SocialHub Racing phase 6, `docs/RACING-GAME.md` §11; for every game whose results `_game_finish` writes since 2026-12-13, `docs/GAME-REWARDS.md`). A reward comes from a result the server itself wrote and verified (for racing: a trigger on the completed session, after `racing-verify`), never from a number a client sends. Reward tables have RLS on and no client privileges; clients read through a SECURITY DEFINER function and spend through one that locks the user's row (no double spend). One reward per session and user (unique index), a daily cap, and immutable event rows. The client keeps only a pure mirror of the rules, and a test compares it with the migration. A new reward rule changes the migration, the mirror and the parity table together, and it has a local SQL verification before merge; "BACKEND_CONNECTED" needs a live run with real throwaway users.

### J.1 Multiplayer Game Production Rules
1. Server Authority: Oyun sırası, süre, geçerlilik, puan, kazanan ve rastgelelik sunucuda belirlenir.
2. No Client Trust: İstemciden gelen skor ve oyun sonucu güvenilir kabul edilmez.
3. Hidden Information: Oyuncunun henüz görmemesi gereken bilgiler istemciye gönderilmez.
4. Realtime Is Not Authority: Realtime yalnızca senkronizasyon ve bildirim içindir.
5. Concurrency Safety: Eşzamanlı hamlelerde çift puan, sıra çakışması ve tekrar işlem engellenir.
6. Reconnect and Recovery: Bağlantısı kopan oyuncu güvenli şekilde oyuna geri dönebilir.
7. Real Multiplayer Verification: Gerçek multiplayer etiketi en az iki bağımsız kullanıcıyla test edilmelidir.
8. Device Verification: DEVICE_TESTED etiketi yalnızca fiziksel cihaz testiyle verilebilir.
9. No False Completion: Test edilmemiş veya mock özellikler tamamlanmış gösterilemez.
10. Abuse Protection: Oda, davet ve hamle işlemleri yetkilendirme ve hız sınırı kontrollerine tabi olmalıdır.
11. Backward Compatibility: Yeni özellikler mevcut oyunları bozmamalıdır.
12. Evidence-Based Status: Her durum etiketi gerçek test kanıtına dayanmalıdır.

## K. Dressed 3D venues (wedding hall, courtroom, cinema hall, and every venue dressed after them)
1. **Draw budget.** A dressed venue is pure data (`rendering/three/decor/<venue>.ts`) with fewer than 3000 parts, at most 20 draw groups and at most 22 merged meshes after `buildDecor`. Its test asserts this; raising a limit needs the owner's approval and a note in `docs/MOBILE-3D-PERFORMANCE.md`. No shadow maps and no point lights: painted `blob`/`pad`/`glow`/`shaft` shapes only.
2. **Ceremony seats.** Only seats that need a role are reserved for the host or a moderator (`SeatRole` other than `guest`: the wedding party, the judge's bench, the clerk). Every other seat stays open to everyone. Mockups, seat-plan texts and the code must say the same thing; where the code differs from a mockup, the report says so.
3. **Every seat is reachable.** Each dressed venue has a test that proves, on the real layout: every seat can be walked to from the first spawn point (also over ramps, steps and dais), no seat sits inside a solid piece, every spawn point is walkable, and sitting down and standing up end on walkable ground. A venue is not "dressed" until this test is green; a floor with heights also tests `groundHeight` at its seats.
4. Seats, solids and heights live in `engine/layouts/<venue>.ts` and the decoration is drawn around exactly those numbers (a chair is generated from every layout seat), so the picture and the collision cannot drift apart. Venue text on signs goes through `decor/signs.ts` and tr/en keys.
5. **No two surfaces in one plane.** A phone's depth buffer is coarse, so faces that point the same way, overlap and lie within 4.5 mm of each other flicker or tear (table feet through the planks, boards inside a brick wall, overlapping picture blocks). Keep floor layers (planks, tiles, rugs, mats) at least 8 mm apart and put anything standing on the floor above them; hang wall items clear of the wall's own layers; give a seated avatar room behind the seat (chair backs 0.27 m behind the seat centre). Every dressed venue is added to the list in `rendering/three/__tests__/surface-layers.test.ts`, and the camera's `CAMERA_NEAR` is not lowered without a new depth-precision check. Venues dressed before this rule (wedding hall, courtroom, cinema hall) still have a few overlapping faces and join the test when they are next touched.
6. **Open sky (atmosphere).** An outdoor venue may give its decoration an `atmosphere` (`decor/types.ts` `VenueAtmosphere`), drawn by `rendering/three/atmosphere.ts`: a sky dome, a sea and gulls (at most three extra meshes) and a sand material for the ground. Everything that moves on its own (these and the `sway` parts: palms, grass, flags, merged into one wind mesh per group) runs on the one `sceneClock` the render loop sets; noise is computed (no textures), no post-processing, no extra lights. The sun of `atmosphere.sun` is also the directional light's direction and the direction painted shadows fall in (`decor/sun.ts`). Approved by the owner on 2026-12-12 with the beach; another venue taking it up is checked against `docs/MOBILE-3D-PERFORMANCE.md`.

## L. Economy (progression, wallet, items, leaderboards; added 2026-12-13 with Phase 8, `docs/PHASE-8-ECONOMY.md`)
1. **Server-only ledger.** XP, coins, levels, unlocks, purchases, gifts and leaderboard values are written only by SECURITY DEFINER functions and award triggers, through the ledgers (`xp_transactions`, `wallet_transactions`) with an idempotency key. A client never sends an amount, a score or a balance; no `service_role` key is in the app.
2. **Game isolation.** Every economy row carries its `game_id` (scope). A game's XP, level, items and unlock rules never count for another game; reward settings are versioned per game and a change for one game must not touch another. Cross-game use is only by an item's explicit `usage_scope` / `contexts`.
3. **A new game needs data, not code in the engine.** Add the `games` row (the scope is created automatically) and its `game_reward_configs` row; test that it gets its own scope. If a game has no config it must say so (`rewarded: false`), never pay a default.
4. **Every economy change is additive and reversible.** New tables are RLS-on with no client grants; client access is only the listed RPCs. Every migration has a rollback and a local verification script that also runs the rollback and a second apply.
5. **The coin leaderboard counts earned coins only** (`earned_play`); spending, gifts and admin credits must not move it.
6. **Concurrency.** Purchases, gifts and claims lock the wallet row; a verification must run concurrent calls (several threads) and prove one result.
7. **Honest labels.** An economy feature is `BACKEND_CONNECTED` only after a live run with independent throwaway users that are deleted afterwards; `DEVICE_TESTED` only after a phone run. Local SQL alone is `LOCAL_SQL_VERIFIED`.

## M. Avatars (rewritten 2026-12-16: the two Meshy avatars replaced every earlier avatar model; `docs/AVATAR-CREATOR.md`, `assets/avatars/THIRD_PARTY.md`, `PROJECT_PROGRESS.md` section 10bd)
1. **Two avatars only: the man and the woman** (`assets/avatars/male.glb`, `female.glb`, the owner's Meshy models). Height and body are fixed (`AVATAR_HEIGHT_CM`); no slider, colour, item or morph may change them. **Only the face is adjustable** (added 2026-12-16 at the owner's request): eyes, brows, mouth and the face shape through the 16 sliders and the eye, brow and lip colours of `creator3d/engine/face.ts`, drawn by `runtime/faceLook.ts` from the face pictures that `tools/avatars/face_map.py` bakes from each body's own texture (`<sex>_face.jpg`, `_face_skin.jpg`, `_face_mask.png`, `engine/faceLandmarks.ts`). The shape sliders only move the head in front of the ears (tested); a new face control is a new slider in that table with both languages (`avatarCreator.face.<id>`) and a test. The owner asked on 2026-12-16 that nothing else be on the site: no other avatar, character model or character animation is added (or brought back from the git history) without the owner's explicit request.
2. **Animations are the 13 clips of `assets/avatars/clips.glb`** (the woman has the same skeleton and plays them too). A new clip is added by rebuilding that file with `tools/avatars/build_avatars.py`, recorded in `assets/avatars/THIRD_PARTY.md`, and given an English and a Turkish text (`avatarCreator.clip.<id>`); `creator3d/__tests__/avatars.test.ts` checks the files, the clip list and the texts.
3. **Source models stay out of the repository.** The full-resolution Meshy GLBs are never committed (the repository is public); only the built output in `assets/avatars/` is (pictures are separate files, the whole folder stays under 6 MB: tested). Every new source is recorded in `assets/avatars/THIRD_PARTY.md` before it is used.
4. **The stored avatar document is tiny and tolerant.** `avatars.creator_config` holds `{schemaVersion (5), sex, animation?, top?, bottom?, shoes?, hair?, face?, eyeColor?, browColor?, lipColor?, updatedAt}` (plus the character name; `top`, `bottom`, `shoes` and `hair` are the ids of the worn garments, each kept only on its own slot of its own body; `face` holds only the moved sliders, each -1..1 on a 0.05 grid; unknown sliders or colours are dropped, and the face is kept when the sex changes); documents written by the old creators are read as their sex (`normalizeCreatorConfig`), so no stored row needs migrating. The database check (`schemaVersion` digits, `sex`, 20000 bytes) is unchanged.
5. **Clothes: only the registered garments (`CLOTHES` in `creator3d/engine/clothes.ts`, files in `assets/avatars/clothes/`), one per slot: top, bottom, shoes, hair (updated 2026-12-17; accessories do not exist).** New garments come from the owner's private **garment studio** page (`docs/GARMENT-STUDIO.md`, `tools/garment-studio/`): the owner fits the file there and sends a package; Claude imports it only with `npm run studio:import` (which checks the files against the body and registers them) and never edits a sent garment by hand. No test garment is committed; Claude makes no garment for the app on its own initiative. The two first garments were made earlier with `tools/avatars/fit_garment.py`. A garment belongs to one body (the beige knit top is the woman's, the taupe knit sweater the man's) and is made from a Meshy garment file, with that body's landmark profile (`--profile`, in the old tool): re-fitted to the body (it sits 9-25 mm off the skin, never inside it), reduced to 12,000 triangles at most, with a repeating knit texture (base colour + normal map, separate JPEG files beside the GLB, UVs made by the tool so the stitches run straight) and a list of the body triangles it covers (`hidesBodyTriangles`, never the arms; the rig leaves those out so skin cannot poke through), **skinned to the body's own 52-joint skeleton with the body's weights** so every clip moves both (`avatarRig.ts` binds the garment mesh to the body's skeleton). A new garment is registered in `CLOTH_IDS`, `CLOTHES`, `avatarAssets.ts` (`CLOTH_FILES`) and both languages (`avatarCreator.cloth.<id>`), listed in `assets/avatars/THIRD_PARTY.md` (the studio's importer does all of these), and `creator3d/__tests__/avatars.test.ts` checks the file (one skinned mesh, the body's joints, valid weights, height range, size). The garment source files are not committed (M.3). A garment is shown to the owner as front, side and back renders on the body plus a few clip poses **before** it is merged; the owner asked on 2026-12-16 for no other clothing system than this.

## N. Trust & safety (added 2026-12-18 with Phase 9, `docs/PHASE-9-TRUST-SAFETY.md`)
1. **Staff power lives in the database.** Platform roles are rows in `platform_staff`, granted only by an admin function or, for the first admin, by the owner in SQL. The app never sends a role; every `admin_*` function checks it (`_staff_gate`), and a suspended staff member has none. Staff act only on lower ranks and never on themselves.
2. **Enforce restrictions where the write happens.** A new table that a person writes to (messages, rooms, gifts, posts…) gets the `_enforce_restriction` trigger with the right restriction kind (and a `chat_limits` rate where spam is possible), so no old or new function can bypass a suspension.
3. **Every staff action and every staff read of private data is written** to `admin_audit_log`; room/community/platform actions to `moderation_actions`. Both are immutable; only `trust_safety_retention_purge()` removes rows, by the documented retention.
4. **Refuse without rolling back the log.** Staff functions return `{"error":"forbidden"}` via `_deny` (logged as a security event); they do not raise for permission failures.
5. **Reports are resolved on the server.** The client sends a kind, an id and a reason; the server checks visibility, finds the owner, snapshots evidence and de-duplicates. A new reportable thing = a kind in the check list + a branch in `submit_report` + reasons + en/tr texts (`moderation.kind.*`, the parity test fails otherwise).
6. **No pretend safety.** There is no mock moderation; without a backend the safety screens say so. Labels follow A.8: local SQL alone is `LOCAL_SQL_VERIFIED`.

## G. Mandatory workflow of every task
1. **Read `CLAUDE.md`, `RULES.md` and `PROJECT_PROGRESS.md` (all three, together) before starting.** Then check the current state (`git log`, open PRs, "Devam eden işler").
2. Inspect the modules the task touches. Do not guess.
3. Plan. Do not guess missing Supabase information; ask.
4. Implement.
5. Test: `npx tsc --noEmit`, `npm test` (and `npm run i18n:check`), plus what the task needs.
6. Update the docs that the change touches.
7. **Update `PROJECT_PROGRESS.md` with the real results** at least when: a phase starts, a feature finishes, a migration is created, an architecture decision is made,
   a test result changes, a bug or technical debt is found, a PR is opened, a PR is merged, a task is stopped or blocked, a phase finishes.
   Never delete old records (mark them superseded). Never mark something done that did not happen; anything unchecked is "Doğrulanması gerekiyor".
8. If the task introduced a new architecture, security or standards decision, **update this file** in the same PR.
9. Open the PR (never merge it) and give the final report in Turkish: what changed, test results, status labels per feature, what was not verified, PR link.
10. **At the end of every task ask: is a new permanent rule needed?** If yes, add it here (checking for duplicates and contradictions) and say so in the report.
11. A phase is `COMPLETED` only when its tests, integrations and acceptance criteria were checked; `MERGED` only after the PR is on `main`.

## H. Working with the owner
1. The owner works from an iPhone and tests in Expo Go through EAS Update. Replies to the owner are in Turkish.
2. A change that the owner should try on the phone is published to the `preview` update branch only after it is merged, and the report says what was and was not verified on a device.
