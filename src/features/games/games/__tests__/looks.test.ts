import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { darkColors } from '../../../../core/theme/colors.ts';
import { LOOK_RADIUS, contrast, dotted, lookPalette } from '../../../../core/theme/gameLook.ts';
import { GAME_DEFINITIONS } from '../definitions.ts';
import { GAME_LOOKS, gameLook } from '../looks.ts';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

describe('game looks', () => {
  it('gives every game its own card on the games page', () => {
    const tones = GAME_LOOKS.map((l) => darkColors.gameCards[l.id]);
    GAME_LOOKS.forEach((l, i) => assert.ok(tones[i], `${l.id} has no card colours`));
    assert.equal(new Set(tones.map((x) => x!.top)).size, tones.length);
  });
  it('gives every game its own look: no game without one, no two alike', () => {
    for (const d of GAME_DEFINITIONS) assert.ok(gameLook(d.manifest.id), `${d.manifest.id} has no look`);
    for (const id of ['okey', 'nightfall']) assert.ok(gameLook(id), `${id} has no look`);
    for (const pick of [(l: (typeof GAME_LOOKS)[number]) => l.id, (l) => l.font, (l) => l.art, (l) => l.colors.ground, (l) => l.colors.accent] as const) {
      const values = GAME_LOOKS.map(pick);
      assert.equal(new Set(values).size, values.length, `two games share ${values.join(', ')}`);
    }
    assert.equal(gameLook('no_such_game'), null);
    assert.equal(gameLook(null), null);
  });

  it('typefaces of capitals keep the dot of the Turkish i', () => {
    assert.equal(dotted('1. istasyon', 'BebasNeue_400Regular', 'tr'), '1. İstasyon');
    assert.equal(dotted('Pişti', 'Bangers_400Regular', 'tr'), 'Pİştİ');
    assert.equal(dotted('five', 'BebasNeue_400Regular', 'en'), 'five');
    assert.equal(dotted('istasyon', 'RussoOne_400Regular', 'tr'), 'istasyon');
    assert.equal(dotted('istasyon', undefined, 'tr'), 'istasyon');
  });

  for (const look of GAME_LOOKS) {
    it(`${look.id}: every text colour is readable (WCAG AA, 4.5:1)`, () => {
      const c = look.colors;
      for (const [key, value] of Object.entries(c)) assert.match(value, /^#[0-9A-F]{6}$/, `${key} must be #RRGGBB (alpha is derived)`);
      for (const bg of ['ground', 'surface', 'well'] as const) {
        for (const ink of ['ink', 'inkSoft', 'inkDim', 'accentInk', 'danger', 'success', 'info', 'warning'] as const) {
          const r = contrast(c[ink], c[bg]);
          assert.ok(r >= 4.5, `${ink} on ${bg}: ${r.toFixed(2)}`);
        }
      }
      for (const [ink, bg] of [['onAccent', 'accent'], ['onHeader', 'header'], ['onHeaderDim', 'header'], ['ink', 'raised'], ['ground', 'danger']] as const) {
        const r = contrast(c[ink], c[bg]);
        assert.ok(r >= 4.5, `${ink} on ${bg}: ${r.toFixed(2)}`);
      }
    });
  }

  it('fills the whole palette and corner scale', () => {
    for (const look of GAME_LOOKS) {
      for (const [key, value] of Object.entries(lookPalette(look))) {
        // Some roles are groups of colours (accents, covers, the Okey tiles), and the game cards are a group of such groups.
        const flat = (x: unknown): unknown[] => (typeof x === 'object' && x !== null ? Object.values(x).flatMap(flat) : [x]);
        for (const v of flat(value)) assert.match(v as string, /^(#[0-9A-Fa-f]{6}|rgba\()/, `${look.id}.${key}`);
      }
      assert.ok(LOOK_RADIUS[look.corners].button > 0);
      assert.ok(look.fontScale > 0.7 && look.fontScale < 1.3);
    }
  });

  it('has every typeface in the repository with its licence, and the font map lists the same files', () => {
    const record = readFileSync(`${ROOT}assets/fonts/games/THIRD_PARTY.md`, 'utf8');
    const map = readFileSync(`${ROOT}src/core/theme/gameFonts.ts`, 'utf8');
    for (const look of GAME_LOOKS) {
      assert.ok(existsSync(`${ROOT}assets/fonts/games/${look.font}.ttf`), look.font);
      assert.ok(map.includes(`${look.font}.ttf`), `${look.font} is not in gameFonts.ts`);
      const line = record.split('\n').find((l) => l.includes(`\`${look.font}.ttf\``));
      assert.ok(line, `${look.font} is not in THIRD_PARTY.md`);
      const licence = /`(OFL-[a-z-]+\.txt)`/.exec(line)?.[1] ?? '';
      assert.match(readFileSync(`${ROOT}assets/fonts/games/${licence}`, 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/i);
    }
  });
});
