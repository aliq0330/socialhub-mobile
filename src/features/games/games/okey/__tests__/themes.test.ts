import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lookOf, okeyLook } from '../look.ts';
import { CLOTHS, DEFAULT_THEME, themeOf, type OkeyTheme } from '../themes.ts';

const channel = (v: number): number => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const rgba = (c: string): [number, number, number, number] => {
  const m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m) { const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(',').map(Number); return [r, g, b, a]; }
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(1) as [number, number, number, number];
};
/** A colour as it is seen on the ground under it. */
const on = (c: string, ground: string): string => { const [r, g, b, a] = rgba(c); const under = rgba(ground); return `rgb(${[r, g, b].map((v, i) => Math.round(v * a + under[i]! * (1 - a))).join(',')})`; };
const light = (c: string): number => { const [r, g, b] = rgba(c); return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b); };
const contrast = (a: string, b: string): number => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

for (const [name, a] of Object.entries(CLOTHS) as [string, OkeyTheme][]) {
  test(`${name}: every word on the table and over it can be read`, () => {
    const plate = on(a.plate, a.cloth[1]);
    const pairs: [string, string, string, number][] = [
      ['text on a plate', a.text, plate, 4.5], ['quiet text on a plate', a.dim, plate, 4.5], ['accent on a plate', a.accent, plate, 4.5],
      ['the chip that is on', a.onText, a.on, 4.5], ['the thing to do', a.goText, a.go[0], 4.5], ['the thing to do, low', a.goText, a.go[1], 4.5],
      ...a.button.map((b): [string, string, string, number] => ['text on a button', a.text, b, 4.5]),
      ...a.panel.flatMap((b): [string, string, string, number][] => [['text on a panel', a.text, b, 4.5], ['quiet on a panel', a.dim, b, 4.5], ['danger on a panel', a.danger, b, 4.5], ['accent on a panel', a.accent, b, 4.5]]),
      ['ink of the card', a.score.ink, a.score.paper, 4.5], ['ink of this hand', a.score.ink, a.score.now, 4.5], ['quiet ink of the card', a.score.dim, a.score.paper, 4.5],
      ['icon on a button', a.icon.a, a.button[0], 3], ['icon on what is on', a.iconOn.a, a.go[1], 3],
    ];
    for (const [what, ink, ground, least] of pairs) assert.ok(contrast(ink, ground) >= least, `${what}: ${contrast(ink, ground).toFixed(2)} (${ink} on ${ground})`);
    const c = lookOf(name).colors;
    for (const ground of [c.ground, c.surface, c.well]) for (const k of ['ink', 'inkSoft', 'inkDim', 'accentInk', 'danger', 'success', 'info', 'warning'] as const) assert.ok(contrast(c[k], ground) >= 4.5, `settings, ${k} on ${ground}: ${contrast(c[k], ground).toFixed(2)}`);
    for (const [x, y] of [[c.onAccent, c.accent], [c.onHeader, c.header], [c.onHeaderDim, c.header], [c.ink, c.raised], [c.ground, c.danger]] as const) assert.ok(contrast(x, y) >= 4.5, `${x} on ${y}: ${contrast(x, y).toFixed(2)}`);
  });
}

test('the table is purple for everybody, and nothing on it is brown', () => {
  assert.equal(themeOf(undefined), CLOTHS[DEFAULT_THEME]);
  assert.equal(themeOf('blue'), CLOTHS[DEFAULT_THEME], 'a value this version does not know');
  assert.equal(okeyLook.colors, lookOf(undefined).colors);
  const [r, g, b] = rgba(themeOf(undefined).cloth[1]);
  assert.ok(b > r && r > g, 'purple');
  // brown: a dark orange. The golden theme is bought for its gold.
  for (const [name, a] of Object.entries(CLOTHS)) if (name !== 'gold') for (const c of [...a.cloth, ...a.rack.body]) {
    const [x, y, z] = rgba(c);
    assert.ok(!(x > y * 1.25 && y > z * 1.15 && x < 190), `${name}: ${c}`);
  }
});
