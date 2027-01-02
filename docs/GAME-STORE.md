# The stores of the games

Added 2026-12-22 (migration `20270104000000_game_stores.sql`, rollback `supabase/rollback/20270104000000_game_stores.down.sql`). Wave 7 (migration `20270106000000_games_wave7.sql`: Bowling, Renk Fırtınası, Yasak Kelime) brought 60 more goods, wave 8 (`20270109000000_games_wave8.sql`: Gemideki Hain) 24 more, wave 9 (`20270111000000_games_wave9.sql`: Şehrin Sahibi) 26 more, wave 10 (`20270120000000_games_wave10.sql`: Dama, Dörtle, Mangala, Domino) 76 more, wave 11 (`20270121000000_games_wave11.sql`: King, 51, Blöf) 60 more, wave 12 (`20270128000000_games_wave12.sql`: Efsane Geçitler) 31 more, wave 13 (`20270129000000_games_wave13.sql`: Hangisi Sahte?) 29 more, wave 14 (`20270130000000_games_wave14.sql`: Dev Top) 29 more, wave 15 (`20270131000000_games_wave15.sql`: Yakan Top) 35 more, wave 16 (`20270211000000_games_wave16.sql`: Hırsız Polis) 34 more, wave 17 (`20270302000000_games_wave17.sql`: Balon Savaşı) 27 more, and `20270404000000_legendary_passes.sql` twelve looks of the three new guardians of Efsane Geçitler. Every one of the 39 games has its own store, in
its own look, with goods that change what the player sees in that game. The 35 games whose results the server confirms also have missions, level rewards and achievements.
Coins are the ones of `docs/PHASE-8-ECONOMY.md`: earned by playing, missions, achievements and the daily reward. Nothing is sold for money.

## What is in it
| | Number | What |
| --- | --- | --- |
| Looks | 11 to 18 per game | boards, pieces, tables, cloths, cues, balls, courts, heads, shirts, card backs, moons, suits, liveries … (`shop/catalog.ts`) |
| Victory shows | 3 per room game (93) | play over the podium when I win (`shop/victory.ts`, `VictoryEffect`) |
| Titles and badges | 6 per judged game | earned only: levels 5 and 15, 50 wins; first win, 5 wins in a row, the collection |
| Missions | 9 per judged game | 3 a day, 3 a week, 3 once |
| Achievements | 10 per judged game | with coins; `wins_10` also gives a look |

Prices: common 100, rare 240, epic 520 (level 3), legendary 1200 (level 6). Okey joined the shared rooms on 2026-12-25 and pays coins and XP like
the others since then; its goods still cost coins only, without a level. Each store has a **set** of three; owning all three gives the collector's badge (Okey: a look).

**A look is only a look.** No item changes a rule, a speed or what another player can do. The referee and the arena server never hear of them, except the few looks the other player must
see (head football's head and shirt, air hockey's mallet), which travel as a short checked string; an app that does not know one draws the classic.

## Where things are
- `games/<id>/skins.ts` (Okey: `okey/skins.ts` and `okey/themes.ts`: its `cloth` is a whole table theme, `docs/OKEY-TABLE.md` §4a): the palettes, pure data. The game's scene, the store's pictures and the tests read the same table. Shared: `kit/stage/tables.ts` (table tops),
  `kit/stage/diceLooks.ts`, `kit/cards/styles.ts`.
- `src/features/games/shop/`: `catalog.ts` (slots, goods, rarity, set, what is earned), `shelf.ts` (pure: counters, today's three, the guest's shelf, the set), `SkinArt.tsx` (a photograph from the game's own
  3D scene, `pictures.ts`; flat games: drawn as SVG from the palette, `previews*.tsx`), `Studio.tsx` (the lit stage every picture stands on), `fitting/` (the fitting room), `Reveal.tsx` (the show after buying), `GameShopScreen` (Mağaza / Görevler / Ödül yolu), `ShopHubScreen`, `ItemSheet` (buy, use, take off, watch), `ShopEntry` (the row in menus).
- Routes: `/games/shop`, `/games/shop/<game>[?tab=missions|road]` (guests may look). `/rewards/items/global` stays the store of profile frames.
- Texts: `locales/{en,tr}/gameStores.ts` (names, missions, achievements, counters; spread into `rewards` and `gameShop`) and `gameShop.ts` (the pages).

## Fitting room (added 2026-12-22)
`/games/shop/<game>/try?item=<id>` (`FittingRoomScreen`): any look can be tried before it is bought, in the real view of the game, for everybody, guests too. `stages.tsx` chooses the stage: games of the
referee and the arena open a real practice match on the phone (`useLocalMatch`, `solo/bots.ts`); trivia, memory and word chain a sample round (`samples.ts`); Racing a car on a turning stand,
 Rüzgâr Kuryeleri a running ride, Okey its tiles, rack and theme (flat); victory shows play over the podium. The tried look lives in the `TryOn` context of `useWorn`: it reaches the scene the way a worn one does and
is never sent to the server. Buying, wearing and "not enough coins" are the same code as on the item sheet (`useShopAction.ts`).

## Offers (added 2026-12-22, migration `20270105000000_store_offers.sql`)
| Offer | Price | Who decides |
| --- | --- | --- |
| Deal of the day: one rare or epic good per game, the same for everybody, until midnight UTC | 25 % off | `_store_deal(scope, day)` |
| The set in one purchase: what is missing of the three | 20 % off | `_store_set(scope, user)` |

The app never computes a price: `store_offers(scope)` tells it, `store_buy` / `store_buy_set` charge what holds at that moment. The app sends the price it showed; if the day has turned meanwhile the server answers
`price_changed` and nothing is booked. `store_purchase` of older apps charges the price of the day too. Levels, ownership, idempotency and rate limits are as before (`docs/PHASE-8-ECONOMY.md`).

## The photographs
`assets/art/store/<game>_<slot>_<value>.webp` (one file per good, 640 x 480; they travel in packs, so their number does not count towards the 1000 files of an EAS update) are taken in the games' own scenes by `tools/store-pictures/`; nothing is generated or downloaded. When a palette or a 3D good is new or changed:
1. `EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <outside the repo>` and serve it (unknown paths -> `index.html`). Only this flag lets `src/core/gl` show its scenes to the tool.
2. `node tools/store-pictures/capture.mjs http://127.0.0.1:8099 [--force] [item, slot or game ...]` (without names: what is missing). Camera places: `shots.mjs`, one per counter.
   The photographs go to `tools/store-pictures/out/` (not in the repository). Look at them: a scene that was not ready gives an empty board. Cars and paints need `STORE_SESSION` (see the file).
3. `node tools/store-pictures/photos.mjs` brings them into the app and writes `shop/pictures.ts`; a counter is photographed as a whole. They reach the phone in the packs `store-<n>.bin`: run `node tools/packs.mjs` afterwards.

**Never one sheet for several goods** (until 2027-01-02 there was one per counter). iOS opens the whole sheet again for every tile that shows a piece of it, because React Native shares opened
pictures only up to 2 MB. Reckoned from its code, the photographs of one store page took about 50 MB (Dev Top 87 MB); with a file for each good about 10 MB. A test keeps every photograph under that limit.
`shop/__tests__/offers.test.ts` fails when a good with a camera place has no picture. Titles, badges, victory shows, the crosshair and the flat games are drawn, not photographed.

## Worn looks
- The server keeps what is worn (`game_equipped_items`); `useWorn(gameId)` (`rewards/hooks/useWorn.ts`) is the copy on this phone, ready before a scene is built.
- `useSyncWorn(gameId)` reads the server and belongs on pages **before** a match only (`ShopEntry` does it). During a match a changed answer would rebuild the 3D scene (RULES.md J.13, J.14).
- In the games of the kit a worn look lies over the free setting of the same name (`useGameOptions`). Choosing a free one in the settings takes the look off; owned looks stand in the same list.

## The bag (added 2027-01-01, migration `20270330000000_bag.sql`)
Owner's request: one's goods were seen only in the stores. Goods stay with their game (RULES.md L.2); the bag only shows them together. The name is **Çantam**.
- **The page `/games/bag`** is the other side of the page of all stores (`ShopHubScreen`, Mağaza | Çantam): how much I own, what came last ("new" for three days, until it is worn), my profile's things, and one row per game with something of mine, games in which something came last first. Ways in: the Games page, my profile, the stores. `BagList.tsx`, sorted by the pure `bag.ts`.
- **The tab "Çanta" of a game's store** (`?tab=bag`, `GameBag.tsx`) in the game's look: what I wear now with the way into the fitting room, then one shelf per place. A tap puts a thing on, "Standart" takes it off (`WearShelf.tsx`). Racing's cars and paints are still chosen in its garage, titles and badges on the profile. An empty bag shows what my coins reach today.
- **Profilim** (`/games/bag/profile`): frame, title and badge, the only things seen everywhere.
- **Görünümüm** (`MyLook.tsx`): a row under every `ShopEntry` (waiting room, game page, Racing), once I own something to wear there; its sheet changes the look without leaving the room; in the 3D waiting rooms it is in the menu. Like `ShopEntry` it stands only on pages before a match.
- After buying, the thing says that it is in the bag and leads there; the page of a thing I own says how and when it came.
- **The store side** opens with the deal of my most played game, a few goods from my games that I do not own (`forMe`), my games with how much is mine, then every store on the shelves of the Games page.
- **Server:** `my_bag()` reads only the caller's things in one answer: id, game, slot, rarity, when, worn, on the profile, and how many things each game has. Starters and collections are left out. Until the migration is there the bag shows its error state and the stores work as before.
- **Not built:** combinations saved by name (planned as the next step), a mark of "seen" kept per thing.

## Adding a good
1. The palette in `games/<id>/skins.ts` (the scene and the picture then know it). 2. The row in `shop/catalog.ts`. 3. Name in `gameStores.ts`, both languages.
4. For a 3D good its photograph (above). 5. A new migration: item `<game>_<slot>_<value>` in category `<game>_<slot>`, its rule and its `game_store_products` row, with rollback and verification.
`shop/__tests__/catalog.test.ts` fails when one of them is missing. Paint over a photographed texture must drop the texture's own colour first
(`felt` in `kit/stage/table.ts`): a green tint on red velvet is black.

## What is verified (and what is not)
- **The bag:** `supabase/verification/local_bag.py` (local Postgres), `shop/__tests__/bag.test.ts`, and the real app in Chromium by `tools/live/bag.mjs` (wearing, taking off, a frame, buying, the waiting room; Turkish, English and Arabic, both themes). Not tried on a phone.
- `supabase/verification/local_game_stores.py`, 91 checks on a local Postgres 16, also in CI: every game has a full store, buying, levels, coins, the set, missions, achievements, concurrency, refusals,
  older goods and prices untouched, second apply, rollback. `LOCAL_SQL_VERIFIED`.
- Desktop Chromium with the real SQL behind it (one local user): buying, wearing, mission list, reward road, settings list, and legendary looks inside all 22 games (3D on a software renderer), a won Word chain match
  with its victory show.
- `supabase/verification/local_store_offers.py`, 41 checks, also in CI: the deal, the set, `price_changed`, concurrency, refusals, older `store_purchase`, rollback. `LOCAL_SQL_VERIFIED`.
- Fitting room opened in desktop Chromium for all 25 games, each drew its game with the tried look.
- **Not verified:** a phone; a live run with real users on the real project.
- A good that a match shows only at certain moments (the ice, the pod and the sky of Gemideki Hain; the rope, the wings and the goal of Dev Top) is shown at once in the fitting room: `useTryingSlot(gameId)` tells the game which counter one stands at (2026-12-23).

## Rings taken out (2027-01-02, owner's request)
Nobody has a ring under their feet any more, in no game and no waiting room, so the rings (and the marks of Hangisi Sahte?) are no longer sold. `20270403000000_no_rings.sql` gives everybody back
exactly what they paid, gives the new prize to who had won one, and takes them off; the names stay in the word lists because the wallet's history shows them. Check: `supabase/verification/local_no_rings.py`.
