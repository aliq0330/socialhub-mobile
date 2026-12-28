import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

import { darkColors, lightColors } from '../colors.ts';
import { contrast } from '../gameLook.ts';

const mix = (a: string, b: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

describe('the colourful palettes', () => {
  it('text is readable on every ground and surface, up to the lightest part of the backdrop', () => {
    for (const c of [darkColors, lightColors]) {
      const grounds = [...c.backdrop, c.background, c.surface, c.surfaceSecondary, c.glassFlat];
      for (const g of grounds) for (const k of ['text', 'textSecondary', 'textMuted', 'primaryInk'] as const) assert.ok(contrast(c[k], g) >= 4.5, `${k} on ${g}: ${contrast(c[k], g).toFixed(2)}`);
      for (const g of [c.background, c.surface, c.surfaceSecondary]) for (const k of ['success', 'warning', 'danger', 'info'] as const) assert.ok(contrast(c[k], g) >= 4.5, `${k} on ${g}`);
    }
  });
  it('labels are readable on buttons, icon squares and count bubbles', () => {
    for (const c of [darkColors, lightColors]) {
      assert.ok(contrast(c.onPrimary, c.primary) >= 7);
      assert.ok(contrast(c.onSecondary, c.secondary) >= 4.5);
      assert.ok(contrast(c.onInverse, c.inverse) >= 7);
      for (const fill of [...Object.values(c.pairWall).map((w) => w[0]), ...c.accents, ...Object.values(c.covers), c.neutralAccent, c.badge]) assert.ok(contrast(c.onAccent, fill) >= 4.5, `white on ${fill}`);
    }
  });
  it('the ground ends in the plain background, so screens without it join without a seam', () => {
    for (const c of [darkColors, lightColors]) assert.equal(c.backdrop[2], c.background);
  });
  it('white names and lines are readable where they stand on a game card', () => {
    for (const [id, tone] of Object.entries(darkColors.gameCards)) {
      assert.ok(contrast('#FFFFFF', tone.bottom) >= 4.5, `${id}: line`);
      assert.ok(contrast('#FFFFFF', mix(tone.top, tone.bottom, 0.85)) >= 3, `${id}: name (large)`);
      assert.ok(contrast(tone.edge, tone.bottom) > 1.15, `${id}: the edge must be seen`);
    }
    assert.equal(darkColors.gameCards, lightColors.gameCards);
  });
});

describe('the avatar creator', () => {
  it("wears the app's own colours, and its texts, icons and rings are readable on every ground", () => {
    for (const p of [darkColors, lightColors]) {
      const c = p.creator;
      assert.deepEqual([c.bg, c.text, c.text2, c.accent, c.accentInk, c.onAccent], [p.background, p.text, p.textSecondary, p.primary, p.primaryInk, p.onPrimary]);
      for (const g of [...p.backdrop, c.well, c.well2, c.tile]) for (const k of ['text', 'text2', 'accentInk'] as const) assert.ok(contrast(c[k], g) >= 4.5, `${k} on ${g}: ${contrast(c[k], g).toFixed(2)}`);
    }
  });
});

describe('medals', () => {
  it('the number on a winner\'s block is readable from top to bottom', () => {
    for (const m of darkColors.medals) for (const c of [m.top, m.bottom]) assert.ok(contrast(darkColors.onMedal, c) >= 4.5, c);
  });
});

describe('game card pictures', () => {
  const src = fs.readFileSync(new URL('../../../features/games/components/coverArt.ts', import.meta.url), 'utf8');
  const listed = [...src.matchAll(/^ {2}(\w+): \{ picture: require\('[./]+(assets\/art\/covers\/\w+\.webp)'\)/gm)];
  it('every game with card colours has its picture, and the other way round', () => {
    assert.deepEqual(listed.map((m) => m[1]).sort(), Object.keys(darkColors.gameCards).sort());
    for (const m of listed) assert.ok(fs.existsSync(new URL(`../../../../${m[2]}`, import.meta.url)), m[2]);
  });
  it('every picture has a transparent ground, so no card shows a square photograph', () => {
    for (const m of listed) {
      const b = fs.readFileSync(new URL(`../../../../${m[2]}`, import.meta.url));
      assert.ok(b.toString('latin1', 12, 16) === 'VP8X' && (b[20]! & 0x10) !== 0, m[2]);
    }
  });
  it('pictures stay light enough for a page that shows them all', () => {
    const dir = new URL('../../../../assets/art/', import.meta.url);
    const bytes = (d: URL): number => fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? bytes(new URL(`${f.name}/`, d)) : fs.statSync(new URL(f.name, d)).size), 0);
    assert.ok(bytes(new URL('covers/', dir)) < 700_000);
  });
});
