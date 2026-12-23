import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { GAME_MANIFESTS, GAME_SETTINGS } from '../../engine/catalog.ts';
import { GAME_DEFINITIONS } from '../definitions.ts';

/**
 * The game contract (docs/GAME-ENGINE.md §5): a game is one folder `games/<id>/` with its own definition (manifest + settings) and client
 * (room view + screens). The platform derives its tables from the two lists and does not import a game's insides.
 */
const GAMES = fileURLToPath(new URL('../', import.meta.url));
const MODULE = fileURLToPath(new URL('../../', import.meta.url));
const ids = GAME_DEFINITIONS.map((d) => d.manifest.id);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = dir + name;
    if (statSync(p).isDirectory()) return name === '__tests__' || name === 'games' ? [] : sourceFiles(p + '/');
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe('game contract', () => {
  it('lists every game once, with its own folder, definition and client', () => {
    assert.equal(new Set(ids).size, ids.length, 'duplicate game id');
    for (const id of ids) {
      assert.ok(existsSync(`${GAMES}${id}/definition.ts`), `${id}: games/${id}/definition.ts`);
      assert.ok(existsSync(`${GAMES}${id}/client.ts`), `${id}: games/${id}/client.ts`);
    }
  });

  it('keeps clients.ts and the definitions list in step (every game has a client, no client without a game)', () => {
    const clients = readFileSync(`${GAMES}clients.ts`, 'utf8');
    const imported = [...clients.matchAll(/from '\.\/([a-z0-9_]+)\/client'/g)].map((m) => m[1]).sort();
    assert.deepEqual(imported, [...ids].sort());
  });

  it('derives the platform tables from the definitions instead of listing games again', () => {
    assert.deepEqual(GAME_MANIFESTS.map((m) => m.id), ids);
    assert.deepEqual(Object.keys(GAME_SETTINGS), ids);
    const catalog = readFileSync(`${MODULE}engine/catalog.ts`, 'utf8');
    for (const id of ids) assert.ok(!new RegExp(`['"/]${id}['"/]`).test(catalog.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), `engine/catalog.ts names ${id}`);
  });

  it('does not let the module entry or the registry import a game folder (only clients.ts / definitions.ts)', () => {
    for (const f of ['index.ts', 'games/registry.ts', 'engine/catalog.ts']) {
      const src = readFileSync(MODULE + f, 'utf8');
      for (const id of ids) assert.ok(!new RegExp(`from '[^']*/${id}/`).test(src), `${f} imports into games/${id}/`);
    }
  });

  // The platform files below still know two games' types (the shared service speaks "racing board" and "subway board"). They are
  // listed so that a NEW leak fails this test; shrinking the list is welcome. Why each stays: docs/GAME-ENGINE.md §5.
  const KNOWN: ReadonlyMap<string, string> = new Map([
    ['hooks/gameQueries.ts', 'board query keys use the games\' period/mode types'],
    ['services/gamesService.ts', 'the service interface has racing/subway board and submit methods'],
    ['services/supabase/supabaseGamesService.ts', 'maps the racing/subway RPC answers'],
    ['labels.ts', 'status/category label tables use the games\' status types'],
    ['public.ts', 'pure public surface: racing paints for the rewards module'],
    // The store draws every game's goods from the game's own palettes (docs/GAME-STORE.md); it reads `skins.ts` and the drawings, no rules.
    ['shop/SkinArt.tsx', 'pictures of the goods: the games\' own drawings (card backs, places, crosshairs)'],
    ['shop/previewsTable.tsx', 'pictures of the goods: palettes of the board and card games'],
    ['shop/previewsWave7.tsx', 'pictures of the goods: Bowling, Renk Fırtınası and Yasak Kelime'],
    ['shop/previewsArena.tsx', 'pictures of the goods: palettes of the sport and action games'],
    ['shop/fitting/stages.tsx', 'the fitting room shows a good in the game\'s own view (car stand, rifle, ride)'],
    ['shop/garage.ts', 'colours of Racing\'s cars and paints'],
  ]);

  it('only the documented platform files import into a game folder', () => {
    const leaks = sourceFiles(MODULE)
      .filter((p) => !p.startsWith(MODULE + 'games/'))
      .filter((p) => new RegExp(`from '[^']*/games/(${ids.join('|')})/`).test(readFileSync(p, 'utf8')))
      .map((p) => p.slice(MODULE.length))
      .filter((p) => !KNOWN.has(p));
    assert.deepEqual(leaks, [], 'new platform file imports a game folder: go through games/clients.ts or games/definitions.ts');
  });
});
