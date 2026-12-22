# The stores of the games

Added 2026-12-22 (migration `20270104000000_game_stores.sql`, rollback `supabase/rollback/20270104000000_game_stores.down.sql`). Every one of the 22 games has its own store, in
its own look, with goods that change what the player sees in that game. The 20 games whose results the server confirms also have missions, level rewards and achievements.
Coins are the ones of `docs/PHASE-8-ECONOMY.md`: earned by playing, missions, achievements and the daily reward. Nothing is sold for money.

## What is in it
| | Number | What |
| --- | --- | --- |
| Looks | 11 to 18 per game | boards, pieces, tables, cloths, cues, balls, courts, heads, shirts, card backs, moons, suits, liveries … (`shop/catalog.ts`) |
| Victory shows | 3 per room game (60) | play over the podium when I win (`shop/victory.ts`, `VictoryEffect`) |
| Titles and badges | 6 per judged game | earned only: levels 5 and 15, 50 wins; first win, 5 wins in a row, the collection |
| Missions | 9 per judged game | 3 a day, 3 a week, 3 once |
| Achievements | 10 per judged game | with coins; `wins_10` also gives a look |

Prices: common 100, rare 240, epic 520 (level 3), legendary 1200 (level 6). Okey and NIGHTFALL are not judged by Supabase, so they pay no coins and have no levels: their goods cost
coins only, and their pages say so. Each store has a **set** of three; owning all three gives the collector's badge (Okey, NIGHTFALL: a look).

**A look is only a look.** No item changes a rule, a speed or what another player can do. The referee and the arena server never hear of them, except the few looks the other player must
see (head football's head and shirt, air hockey's mallet), which travel as a short checked string; an app that does not know one draws the classic.

## Where things are
- `games/<id>/skins.ts` (Okey: `okey/skins.ts`): the palettes, pure data. The game's scene, the store's pictures and the tests read the same table. Shared: `kit/stage/tables.ts` (table tops),
  `kit/stage/diceLooks.ts`, `kit/cards/styles.ts`.
- `src/features/games/shop/`: `catalog.ts` (slots, goods, rarity, set, what is earned), `shelf.ts` (pure: counters, today's three, the guest's shelf, the set), `SkinArt.tsx` + `previews*.tsx`
  (every good drawn as SVG from its own palette, no picture files), `GameShopScreen` (Mağaza / Görevler / Ödül yolu), `ShopHubScreen`, `ItemSheet` (buy, use, take off, watch), `ShopEntry` (the row in menus).
- Routes: `/games/shop`, `/games/shop/<game>[?tab=missions|road]` (guests may look). `/rewards/items/global` stays the store of profile frames.
- Texts: `locales/{en,tr}/gameStores.ts` (names, missions, achievements, counters; spread into `rewards` and `gameShop`) and `gameShop.ts` (the pages).

## Worn looks
- The server keeps what is worn (`game_equipped_items`); `useWorn(gameId)` (`rewards/hooks/useWorn.ts`) is the copy on this phone, ready before a scene is built.
- `useSyncWorn(gameId)` reads the server and belongs on pages **before** a match only (`ShopEntry` does it). During a match a changed answer would rebuild the 3D scene (RULES.md J.13, J.14).
- In the games of the kit a worn look lies over the free setting of the same name (`useGameOptions`). Choosing a free one in the settings takes the look off; owned looks stand in the same list.

## Adding a good
1. The palette in `games/<id>/skins.ts` (the scene and the picture then know it). 2. The row in `shop/catalog.ts`. 3. Name in `gameStores.ts`, both languages.
4. A new migration: item `<game>_<slot>_<value>` in category `<game>_<slot>`, its rule and its `game_store_products` row, with rollback and verification.
`shop/__tests__/catalog.test.ts` fails when one of the four is missing. Paint over a photographed texture must drop the texture's own colour first
(`felt` in `kit/stage/table.ts`, `lacquer` in `okey/render3d/scene.ts`): a green tint on red velvet is black.

## What is verified (and what is not)
- `supabase/verification/local_game_stores.py`, 70 checks on a local Postgres 16, also in CI: every game has a full store, buying, levels, coins, the set, missions, achievements, concurrency, refusals,
  older goods and prices untouched, second apply, rollback. `LOCAL_SQL_VERIFIED`.
- Desktop Chromium with the real SQL behind it (one local user): buying, wearing, mission list, reward road, settings list, and legendary looks in 17 games of which the 3D ones ran on a software renderer.
- **Not verified:** a phone; a live run with real users on the real project; the looks of Trivia, Memory and Word chain inside a match (only their store pictures were seen); the victory show at the end of a
  real online match (only in the store).
