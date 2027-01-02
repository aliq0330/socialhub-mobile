import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { en } from '../../../../core/i18n/locales/en/index.ts';
import { tr } from '../../../../core/i18n/locales/tr/index.ts';
import { CLOTHS, RACKS, TILE_LOOKS } from '../../games/okey/skins.ts';
import * as backgammon from '../../games/backgammon/skins.ts';
import * as batak from '../../games/batak/skins.ts';
import * as battleship from '../../games/battleship/skins.ts';
import * as bowling from '../../games/bowling/skins.ts';
import * as categories from '../../games/categories/skins.ts';
import * as chess from '../../games/chess/skins.ts';
import * as colorstorm from '../../games/colorstorm/skins.ts';
import * as checkers from '../../games/checkers/skins.ts';
import * as fourup from '../../games/fourup/skins.ts';
import * as mangala from '../../games/mangala/skins.ts';
import * as dodgeball from '../../games/dodgeball/skins.ts';
import * as domino from '../../games/domino/skins.ts';
import * as king from '../../games/king/skins.ts';
import * as rummy51 from '../../games/rummy51/skins.ts';
import * as bluff from '../../games/bluff/skins.ts';
import * as estate from '../../games/estate/skins.ts';
import * as forbidden from '../../games/forbidden/skins.ts';
import * as golf from '../../games/golf/skins.ts';
import * as headball from '../../games/headball/skins.ts';
import * as hockey from '../../games/hockey/skins.ts';
import * as hoops from '../../games/hoops/skins.ts';
import * as korebe from '../../games/korebe/skins.ts';
import { GAME_LOOKS } from '../../games/looks.ts';
import * as ludo from '../../games/ludo/skins.ts';
import * as memory from '../../games/memory/skins.ts';
import * as pisti from '../../games/pisti/skins.ts';
import * as pool from '../../games/pool/skins.ts';
import * as racing from '../../games/racing/skins.ts';
import * as sketch from '../../games/sketch/skins.ts';
import * as balloons from '../../games/balloons/skins.ts';
import * as copsrobbers from '../../games/copsrobbers/skins.ts';
import * as giantball from '../../games/giantball/skins.ts';
import * as hideseek from '../../games/hideseek/skins.ts';
import * as starship from '../../games/starship/skins.ts';
import * as dragon from '../../games/dragon/skins.ts';
import * as subway from '../../games/subway/skins.ts';
import * as trivia from '../../games/trivia/skins.ts';
import * as vampire from '../../games/vampire/skins.ts';
import * as wordChain from '../../games/word_chain/skins.ts';
import * as cards from '../../kit/cards/styles.ts';
import * as dice from '../../kit/stage/diceLooks.ts';
import * as rooms from '../../kit/stage/rooms.ts';
import * as tables from '../../kit/stage/tables.ts';
import { PRICES, SHOPS } from '../catalog.ts';
import { byRarity, countersOf, featuredOf, guestShelf, setOf, valueOf } from '../shelf.ts';
import { VICTORIES, victoryShow } from '../victory.ts';
import { VICTORY_SHAPES } from '../victoryShapes.ts';

/** The store of every game (docs/GAME-STORE.md): the goods, their looks, their names and the database rows must say the same. */

const SQL = ['20270410000000_hockey_places', '20270409000000_giantball_arenas', '20270406010000_hideseek_places', '20270407000000_starship_places', '20270408000000_dodgeball_courts', '20270404000000_legendary_passes', '20270405000000_headball_pitches', '20270104000000_game_stores', '20270106000000_games_wave7', '20270109000000_games_wave8', '20270111000000_games_wave9', '20270120000000_games_wave10', '20270121000000_games_wave11', '20270128000000_games_wave12', '20270129000000_games_wave13', '20270130000000_games_wave14', '20270131000000_games_wave15', '20270211000000_games_wave16', '20270302000000_games_wave17', '20270328000000_okey_themes', '20270403000000_no_rings'].map((f) => readFileSync(new URL(`../../../../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8')).join('\n');
const SKINS: Record<string, Record<string, unknown>> = {
  backgammon, balloons, batak, battleship, bowling, categories, colorstorm, checkers, fourup, mangala, domino, estate, forbidden, chess, copsrobbers, giantball, golf, headball, hideseek, hockey, hoops, korebe, ludo, memory, pisti, pool, racing, sketch, starship, dragon, dodgeball, subway, trivia, vampire, word_chain: wordChain,
  okey: { CLOTHS, RACKS, TILE_LOOKS },
};
const GAMES = Object.keys(SHOPS);
const texts = (l: typeof en | typeof tr) => ({ items: l.rewards.items as Record<string, unknown>, slots: l.gameShop.slots as Record<string, { title: string; hint: string }>, scopes: l.rewards.scopes as Record<string, string> });

describe('the stores of the games', () => {
  it('has one for every game with a look', () => assert.deepEqual([...GAMES].sort(), GAME_LOOKS.map((l) => l.id).sort()));

  for (const id of GAMES) {
    const shop = SHOPS[id]!;
    it(`${id}: every look exists in the game, in the database and in both languages`, () => {
      // Dice, table tops and playing cards are shared by the games that have them (games/kit).
      const looks = Object.values({ ...SKINS[id]!, ...dice, ...tables, ...rooms, ...cards }).filter((t): t is object => typeof t === 'object' && t !== null).map((t) => (Array.isArray(t) ? t.map(String) : Object.keys(t)));
      for (const { slot, items } of shop.slots) {
        for (const value of Object.keys(items)) {
          const item = `${id}_${slot}_${value}`;
          assert.ok(looks.some((t) => t.includes(value)), `${item}: no palette in ${id}/skins.ts`);
          assert.ok(SQL.includes(`'${item}'`), `${item}: not in the migration`);
          for (const l of [en, tr]) assert.ok(texts(l).items[item], `${item}: no name`);
        }
        // Racing's older slots took their text from the shared list; every slot of a store needs a title and a line.
        for (const l of [en, tr]) assert.ok(texts(l).slots[`${id}_${slot}`]?.title && texts(l).slots[`${id}_${slot}`]?.hint, `${id}_${slot}: no text`);
      }
      for (const l of [en, tr]) assert.ok(texts(l).scopes[id], `${id}: no name`);
    });
    it(`${id}: something for every purse, and a set of three`, () => {
      const rarities = new Set(shop.slots.flatMap((s) => Object.values(s.items)));
      assert.ok(rarities.has('rare') && rarities.has('epic') && rarities.has('legendary'), [...rarities].join());
      const shelf = guestShelf(id);
      const set = setOf(id, shelf);
      assert.equal(set?.pieces.length, 3, `${id}: ${shop.set.join()}`);
      // One piece may be earned by winning; the prize itself is never a piece.
      assert.ok(set!.pieces.filter((p) => p.rules[0]!.kind !== 'coin').length <= 1, set!.pieces.map((p) => p.id).join());
      assert.ok(!set!.pieces.some((p) => p.rules[0]!.kind === 'collection'));
      assert.equal(new Set(shelf.map((i) => i.id)).size, shelf.length);
    });
  }

  it('offers three victory shows in every game that ends on the podium, all of them drawn', () => {
    for (const id of GAMES.filter((g) => g !== 'okey')) assert.equal(Object.keys(VICTORIES[id] ?? {}).length, 3, id);
    for (const [id, shows] of Object.entries(VICTORIES)) for (const [name, show] of Object.entries(shows)) {
      assert.ok(VICTORY_SHAPES[show.shape], `${id}/${name}: ${show.shape}`);
      assert.ok(SQL.includes(`'${id}_victory_${name}'`));
      assert.equal(victoryShow(id, name), show);
    }
    assert.equal(victoryShow('chess', undefined), null);
    assert.equal(victoryShow('no_game', 'x'), null);
  });

  it('prices rise with rarity', () => assert.ok(PRICES.common < PRICES.rare && PRICES.rare < PRICES.epic && PRICES.epic < PRICES.legendary));
});

describe('the shelf', () => {
  it('reads the value of an item, also of the older cars', () => {
    assert.equal(valueOf({ id: 'chess_board_royal', gameId: 'chess', slot: 'board' }), 'royal');
    assert.equal(valueOf({ id: 'racing_car_pulse_e', gameId: 'racing', slot: 'vehicle' }), 'pulse_e');
    assert.equal(valueOf({ id: 'word_chain_chalk_gold', gameId: 'word_chain', slot: 'chalk' }), 'gold');
  });
  it('shows only counters with goods, the game’s own first', () => {
    assert.deepEqual(countersOf('chess', guestShelf('chess')), [...SHOPS.chess!.slots.map((s) => s.slot), 'victory']);
    assert.deepEqual(countersOf('chess', []), []);
  });
  it('has the same three showpieces for everybody on one day, each buyable, and others on other days', () => {
    const shelf = guestShelf('chess');
    const a = featuredOf(shelf, '2027-01-04').map((i) => i.id);
    assert.equal(a.length, 3);
    assert.deepEqual(featuredOf([...shelf].reverse(), '2027-01-04').map((i) => i.id), a);
    for (const i of featuredOf(shelf, '2027-01-04')) assert.ok(i.rules.some((r) => r.kind === 'coin') && (i.rarity === 'epic' || i.rarity === 'legendary'));
    const days = Array.from({ length: 14 }, (_, d) => featuredOf(shelf, `2027-02-${String(d + 1).padStart(2, '0')}`).map((i) => i.id).join());
    assert.ok(new Set(days).size > 3);
  });
  it('lies from common to legendary', () => {
    const order = ['common', 'rare', 'epic', 'legendary'];
    const r = [...guestShelf('hockey')].sort(byRarity).map((i) => order.indexOf(i.rarity));
    assert.deepEqual(r, [...r].sort((x, y) => x - y));
  });
});
